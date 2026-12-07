import { timingSafeEqual } from "node:crypto";
import { confirmPayment } from "@/lib/revenue";

export const runtime = "nodejs";

function sameSecret(received: string, expected: string): boolean {
  const left = Buffer.from(received);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

/** Flutterwave webhook. Set the dashboard "secret hash" to FLUTTERWAVE_WEBHOOK_HASH. */
export async function POST(request: Request) {
  const expected = process.env.FLUTTERWAVE_WEBHOOK_HASH;
  const received = request.headers.get("verif-hash") ?? "";
  if (!expected || !sameSecret(received, expected)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const payload = (await request.json().catch(() => null)) as
    | { event?: string; data?: { id?: number | string } }
    | null;
  const id = payload?.data?.id;
  if (payload?.event !== "charge.completed" || id == null) {
    return Response.json({ received: true });
  }
  try {
    // Never trust the webhook body: re-verify with Flutterwave before applying.
    const result = await confirmPayment(String(id));
    return Response.json({ received: true, status: result.status });
  } catch (error) {
    console.error("Flutterwave webhook failed", error);
    return Response.json({ error: "Could not process payment" }, { status: 500 });
  }
}
