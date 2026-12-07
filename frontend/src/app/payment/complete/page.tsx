import Link from "next/link";
import { confirmPayment } from "@/lib/revenue";

export const metadata = { title: "Payment · BabyHealth Guard" };

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

export default async function PaymentCompletePage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const transactionId = first(params.transaction_id);
  const providerStatus = first(params.status);

  let outcome: Awaited<ReturnType<typeof confirmPayment>> = { status: "failed" };
  if (transactionId && providerStatus !== "cancelled") {
    try {
      outcome = await confirmPayment(transactionId);
    } catch (error) {
      console.error("Payment confirmation failed", error);
      outcome = { status: "pending" };
    }
  }

  const copy =
    outcome.status === "paid"
      ? outcome.kind === "donation"
        ? {
            title: "Thank you for your gift",
            body: `Your donation of UGX ${(outcome.amountUgx ?? 0).toLocaleString()} is now in the voucher fund. Health workers will use it for mothers who need care.`,
            href: "/donate",
            cta: "Back to the donation page",
          }
        : {
            title: "Payment received",
            body: "Your facility plan is active. You can see the new end date under Revenue → Subscriptions.",
            href: "/",
            cta: "Back to the dashboard",
          }
      : outcome.status === "pending"
        ? {
            title: "Payment is processing",
            body: "Mobile money can take a few minutes. We will apply it automatically when it clears.",
            href: "/",
            cta: "Back to BabyHealth Guard",
          }
        : {
            title: providerStatus === "cancelled" ? "Payment cancelled" : "Payment not completed",
            body: "No money was taken. You can try again.",
            href: "/",
            cta: "Back to BabyHealth Guard",
          };

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[var(--ds-bg-canvas)] px-4">
      <div className="w-full max-w-md space-y-4 rounded-[16px] border border-[var(--ds-border)] bg-[var(--ds-bg-surface)] p-8 text-center">
        <h1 className="text-2xl font-bold text-[var(--ds-fg-primary)]">{copy.title}</h1>
        <p className="text-sm text-[var(--ds-fg-secondary)]">{copy.body}</p>
        <Link
          className="inline-flex h-10 items-center justify-center rounded-[8px] bg-[var(--ds-brand-primary)] px-5 text-sm font-semibold text-[var(--ds-fg-inverse)]"
          href={copy.href}
        >
          {copy.cta}
        </Link>
      </div>
    </main>
  );
}
