import "server-only";
import { randomBytes } from "node:crypto";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { ApiAuthError } from "@/lib/api-auth";
import { getAdminDb } from "@/lib/firebase-admin";

/* ------------------------------------------------------------------ */
/* Plans                                                               */
/* ------------------------------------------------------------------ */

export type PlanId = "starter" | "clinic" | "district";

export const PLANS: Record<
  PlanId,
  { name: string; priceUgx: number; mothers: number | null; smsPerMonth: number; summary: string }
> = {
  starter: {
    name: "Starter",
    priceUgx: 0,
    mothers: 25,
    smsPerMonth: 100,
    summary: "For a single health worker trying the system.",
  },
  clinic: {
    name: "Clinic",
    priceUgx: 150_000,
    mothers: 500,
    smsPerMonth: 1_500,
    summary: "For a health centre with a small maternity team.",
  },
  district: {
    name: "District",
    priceUgx: 600_000,
    mothers: null,
    smsPerMonth: 8_000,
    summary: "For hospitals and district programmes with many facilities.",
  },
};

export function isPlanId(value: unknown): value is PlanId {
  return value === "starter" || value === "clinic" || value === "district";
}

export const VOUCHER_TYPES = {
  "mama-kit": { label: "Mama kit", amountUgx: 25_000 },
  transport: { label: "Emergency transport", amountUgx: 10_000 },
  ultrasound: { label: "Ultrasound scan", amountUgx: 15_000 },
} as const;

export type VoucherType = keyof typeof VOUCHER_TYPES;

export function isVoucherType(value: unknown): value is VoucherType {
  return typeof value === "string" && value in VOUCHER_TYPES;
}

export const FUNDER_TYPES = new Set(["government", "ngo", "grant"]);

const DAY_MS = 24 * 60 * 60 * 1000;

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

export function text(value: unknown, max = 200): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export function toIso(value: unknown): string | null {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (value && typeof value === "object" && "toDate" in value) {
    const date = (value as { toDate: () => Date }).toDate();
    return date.toISOString();
  }
  if (typeof value === "string") return value;
  return null;
}

export function toMillis(value: unknown): number {
  const iso = toIso(value);
  return iso ? new Date(iso).getTime() : 0;
}

export function appOrigin(request: Request): string {
  const configured = process.env.APP_URL?.replace(/\/$/, "");
  if (configured) return configured;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto") ?? "https";
  return host ? `${proto}://${host}` : new URL(request.url).origin;
}

export function newReference(prefix: string): string {
  return `${prefix}-${Date.now()}-${randomBytes(4).toString("hex")}`;
}

export function newVoucherCode(): string {
  // Unambiguous characters so codes can be read over the phone.
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(8);
  let code = "";
  for (const byte of bytes) code += alphabet[byte % alphabet.length];
  return `BHG-${code.slice(0, 4)}-${code.slice(4)}`;
}

/* ------------------------------------------------------------------ */
/* Flutterwave                                                         */
/* ------------------------------------------------------------------ */

const FLUTTERWAVE_API = "https://api.flutterwave.com/v3";

export function paymentsConfigured(): boolean {
  return Boolean(process.env.FLUTTERWAVE_SECRET_KEY);
}

function secretKey(): string {
  const key = process.env.FLUTTERWAVE_SECRET_KEY;
  if (!key) {
    throw new ApiAuthError(
      "Online payments are not configured. Set FLUTTERWAVE_SECRET_KEY on the server.",
      503,
    );
  }
  return key;
}

type PaymentKind = "subscription" | "donation";

export type PendingPayment = {
  kind: PaymentKind;
  amountUgx: number;
  facilityId?: string;
  facilityName?: string;
  plan?: PlanId;
  months?: number;
  donorName?: string;
  donorEmail?: string;
  createdBy?: string;
};

/** Saves the pending payment and returns a Flutterwave hosted checkout link. */
export async function startCheckout({
  request,
  payment,
  customer,
  title,
}: {
  request: Request;
  payment: PendingPayment;
  customer: { name: string; email: string; phone?: string };
  title: string;
}): Promise<{ link: string; txRef: string }> {
  const key = secretKey();
  const txRef = newReference(payment.kind === "subscription" ? "BHG-SUB" : "BHG-DON");

  await getAdminDb()
    .collection("payments")
    .doc(txRef)
    .create({
      ...payment,
      txRef,
      currency: "UGX",
      status: "pending",
      createdAt: FieldValue.serverTimestamp(),
    });

  const response = await fetch(`${FLUTTERWAVE_API}/payments`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      tx_ref: txRef,
      amount: payment.amountUgx,
      currency: "UGX",
      redirect_url: `${appOrigin(request)}/payment/complete`,
      payment_options: "mobilemoneyuganda,card",
      customer: {
        name: customer.name,
        email: customer.email,
        phonenumber: customer.phone ?? "",
      },
      customizations: { title: "BabyHealth Guard", description: title },
      meta: { kind: payment.kind },
    }),
  });
  const result = (await response.json().catch(() => null)) as
    | { status?: string; message?: string; data?: { link?: string } }
    | null;
  if (!response.ok || result?.status !== "success" || !result.data?.link) {
    await getAdminDb().collection("payments").doc(txRef).update({
      status: "failed",
      failureReason: result?.message ?? `Flutterwave HTTP ${response.status}`,
    });
    throw new ApiAuthError("The payment provider did not accept this checkout. Try again.", 502);
  }
  return { link: result.data.link, txRef };
}

/**
 * Confirms a transaction with Flutterwave and applies it exactly once.
 * Safe to call from the redirect page and the webhook for the same payment.
 */
export async function confirmPayment(transactionId: string): Promise<{
  status: "paid" | "failed" | "pending";
  kind?: PaymentKind;
  amountUgx?: number;
}> {
  if (!/^\d{1,20}$/.test(transactionId)) return { status: "failed" };
  const response = await fetch(
    `${FLUTTERWAVE_API}/transactions/${transactionId}/verify`,
    { headers: { Authorization: `Bearer ${secretKey()}` }, cache: "no-store" },
  );
  const result = (await response.json().catch(() => null)) as
    | {
        status?: string;
        data?: { status?: string; tx_ref?: string; amount?: number; currency?: string };
      }
    | null;
  const data = result?.data;
  if (!response.ok || result?.status !== "success" || !data?.tx_ref) {
    return { status: "failed" };
  }

  const db = getAdminDb();
  const paymentRef = db.collection("payments").doc(data.tx_ref);

  return db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(paymentRef);
    const payment = snapshot.data() as (PendingPayment & { status?: string }) | undefined;
    if (!snapshot.exists || !payment) return { status: "failed" as const };
    if (payment.status === "paid") {
      return { status: "paid" as const, kind: payment.kind, amountUgx: payment.amountUgx };
    }
    if (data.status !== "successful") {
      return { status: data.status === "pending" ? ("pending" as const) : ("failed" as const) };
    }
    if (data.currency !== "UGX" || Number(data.amount) < payment.amountUgx) {
      transaction.update(paymentRef, {
        status: "failed",
        failureReason: "Amount or currency did not match the checkout.",
        transactionId,
      });
      return { status: "failed" as const };
    }

    // Reads must happen before writes inside a Firestore transaction.
    const subscriptionRef =
      payment.kind === "subscription" && payment.facilityId
        ? db.collection("subscriptions").doc(payment.facilityId)
        : null;
    const subscription = subscriptionRef ? await transaction.get(subscriptionRef) : null;

    transaction.update(paymentRef, {
      status: "paid",
      transactionId,
      paidAt: FieldValue.serverTimestamp(),
    });

    if (subscriptionRef && payment.plan) {
      const currentEnd = toMillis(subscription?.data()?.currentPeriodEnd);
      const start = Math.max(Date.now(), currentEnd);
      const months = payment.months ?? 1;
      transaction.set(
        subscriptionRef,
        {
          facilityId: payment.facilityId,
          facilityName: payment.facilityName ?? "",
          plan: payment.plan,
          status: "active",
          currentPeriodEnd: Timestamp.fromMillis(start + months * 30 * DAY_MS),
          lastPaymentRef: data.tx_ref,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    }

    if (payment.kind === "donation") {
      transaction.set(
        db.collection("_metadata").doc("voucherFund"),
        {
          balanceUgx: FieldValue.increment(payment.amountUgx),
          totalDonatedUgx: FieldValue.increment(payment.amountUgx),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    }

    return { status: "paid" as const, kind: payment.kind, amountUgx: payment.amountUgx };
  });
}
