import { apiError } from "@/lib/api-auth";
import { startCheckout, text } from "@/lib/revenue";

export const runtime = "nodejs";

/** Public: starts a Flutterwave checkout for a donation to the voucher fund. */
export async function POST(request: Request) {
  try {
    const payload = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const amountUgx = Math.round(Number(payload?.amountUgx));
    const name = text(payload?.name, 120);
    const email = text(payload?.email, 160);
    const phone = text(payload?.phone, 20);
    if (!Number.isFinite(amountUgx) || amountUgx < 5_000 || amountUgx > 10_000_000) {
      return Response.json({ error: "Donations must be between UGX 5,000 and UGX 10,000,000." }, { status: 400 });
    }
    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return Response.json({ error: "Enter your name and a valid email address." }, { status: 400 });
    }
    const { link } = await startCheckout({
      request,
      payment: { kind: "donation", amountUgx, donorName: name, donorEmail: email },
      customer: { name, email, phone },
      title: "Donation to the mother voucher fund",
    });
    return Response.json({ link });
  } catch (error) {
    return apiError(error);
  }
}
