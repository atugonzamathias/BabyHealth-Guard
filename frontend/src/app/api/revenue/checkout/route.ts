import { apiError, requireAdmin } from "@/lib/api-auth";
import { getAdminDb } from "@/lib/firebase-admin";
import { PLANS, isPlanId, startCheckout, text } from "@/lib/revenue";

export const runtime = "nodejs";

/** Starts a Flutterwave checkout for a facility subscription. */
export async function POST(request: Request) {
  try {
    const context = await requireAdmin(request);
    const payload = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const plan = payload?.plan;
    const months = Number(payload?.months ?? 1);
    if (!isPlanId(plan) || plan === "starter") {
      return Response.json({ error: "Choose a paid plan." }, { status: 400 });
    }
    if (![1, 3, 6, 12].includes(months)) {
      return Response.json({ error: "Choose 1, 3, 6 or 12 months." }, { status: 400 });
    }

    const facilityId = text(payload?.facilityId) || context.facilityId;
    if (!facilityId) {
      return Response.json({ error: "Choose the facility to pay for." }, { status: 400 });
    }
    const facility = await getAdminDb().collection("facilities").doc(facilityId).get();
    if (!facility.exists) {
      return Response.json({ error: "Facility was not found." }, { status: 404 });
    }
    const facilityName = text(facility.data()?.name);

    // 12 months are billed as 10: two months free on annual plans.
    const billedMonths = months === 12 ? 10 : months;
    const amountUgx = PLANS[plan].priceUgx * billedMonths;
    const email = context.token.email ?? "";
    if (!email) {
      return Response.json({ error: "Your account needs an email address to pay online." }, { status: 400 });
    }

    const { link, txRef } = await startCheckout({
      request,
      payment: {
        kind: "subscription",
        amountUgx,
        facilityId,
        facilityName,
        plan,
        months,
        createdBy: context.uid,
      },
      customer: { name: String(context.token.name ?? facilityName), email },
      title: `${PLANS[plan].name} plan · ${months} month${months > 1 ? "s" : ""} · ${facilityName}`,
    });
    return Response.json({ link, txRef });
  } catch (error) {
    return apiError(error);
  }
}
