import { apiError, requireAdmin } from "@/lib/api-auth";
import { getAdminDb } from "@/lib/firebase-admin";
import {
  PLANS,
  VOUCHER_TYPES,
  isPlanId,
  paymentsConfigured,
  text,
  toIso,
  toMillis,
} from "@/lib/revenue";

export const runtime = "nodejs";

/** Everything the Revenue pages need in one read. */
export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    const db = getAdminDb();
    const [facilities, subscriptions, funders, fund, vouchers, payments, mothers] =
      await Promise.all([
        db.collection("facilities").get(),
        db.collection("subscriptions").get(),
        db.collection("funders").get(),
        db.collection("_metadata").doc("voucherFund").get(),
        db.collection("vouchers").orderBy("createdAt", "desc").limit(200).get(),
        db.collection("payments").orderBy("createdAt", "desc").limit(50).get(),
        db.collection("users").where("role", "==", "mother").get(),
      ]);

    const now = Date.now();
    const funderList = funders.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        name: text(data.name),
        type: text(data.type),
        amountUgx: Number(data.amountUgx) || 0,
        receivedUgx: Number(data.receivedUgx) || 0,
        startDate: text(data.startDate),
        endDate: text(data.endDate),
        facilityIds: Array.isArray(data.facilityIds) ? data.facilityIds.map(String) : [],
        reference: text(data.reference),
        notes: text(data.notes, 1000),
      };
    });
    const isCurrent = (funder: (typeof funderList)[number]) =>
      (!funder.startDate || new Date(funder.startDate).getTime() <= now) &&
      (!funder.endDate || new Date(`${funder.endDate}T23:59:59`).getTime() >= now);

    const mothersByFacility = new Map<string, number>();
    for (const mother of mothers.docs) {
      const id = text(mother.data().facilityId);
      mothersByFacility.set(id, (mothersByFacility.get(id) ?? 0) + 1);
    }

    const subscriptionById = new Map(subscriptions.docs.map((doc) => [doc.id, doc.data()]));
    const facilityList = facilities.docs
      .map((doc) => {
        const data = doc.data();
        const subscription = subscriptionById.get(doc.id);
        const sponsor = funderList.find(
          (funder) => isCurrent(funder) && funder.facilityIds.includes(doc.id),
        );
        const periodEnd = toMillis(subscription?.currentPeriodEnd);
        const paidActive = Boolean(subscription && periodEnd > now);
        const plan = sponsor
          ? "district"
          : paidActive && isPlanId(subscription?.plan)
            ? subscription.plan
            : "starter";
        return {
          id: doc.id,
          name: text(data.name),
          plan,
          status: sponsor ? "sponsored" : paidActive ? "active" : subscription ? "expired" : "free",
          sponsor: sponsor?.name ?? null,
          currentPeriodEnd: paidActive ? toIso(subscription?.currentPeriodEnd) : null,
          mothers: mothersByFacility.get(doc.id) ?? 0,
          motherLimit: PLANS[plan].mothers,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));

    const paymentList = payments.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        kind: text(data.kind),
        status: text(data.status),
        amountUgx: Number(data.amountUgx) || 0,
        label:
          data.kind === "donation"
            ? `Donation · ${text(data.donorName)}`
            : `${PLANS[isPlanId(data.plan) ? data.plan : "starter"].name} · ${text(data.facilityName)}`,
        createdAt: toIso(data.createdAt),
      };
    });

    const monthAgo = now - 30 * 24 * 60 * 60 * 1000;
    const monthlyRecurringUgx = facilityList
      .filter((facility) => facility.status === "active")
      .reduce((sum, facility) => sum + PLANS[facility.plan].priceUgx, 0);

    return Response.json({
      paymentsConfigured: paymentsConfigured(),
      plans: PLANS,
      voucherTypes: VOUCHER_TYPES,
      facilities: facilityList,
      funders: funderList.map((funder) => ({ ...funder, current: isCurrent(funder) })),
      fund: {
        balanceUgx: Number(fund.data()?.balanceUgx) || 0,
        totalDonatedUgx: Number(fund.data()?.totalDonatedUgx) || 0,
      },
      vouchers: vouchers.docs.map((doc) => {
        const data = doc.data();
        return {
          code: doc.id,
          motherUid: text(data.motherUid),
          motherName: text(data.motherName),
          facilityName: text(data.facilityName),
          type: text(data.type),
          amountUgx: Number(data.amountUgx) || 0,
          status: text(data.status),
          createdAt: toIso(data.createdAt),
          redeemedAt: toIso(data.redeemedAt),
        };
      }),
      payments: paymentList,
      totals: {
        monthlyRecurringUgx,
        collectedLast30DaysUgx: paymentList
          .filter((payment) => payment.status === "paid" && toMillis(payment.createdAt) >= monthAgo)
          .reduce((sum, payment) => sum + payment.amountUgx, 0),
        contractValueUgx: funderList
          .filter((funder) => funder.type !== "grant" && isCurrent(funder))
          .reduce((sum, funder) => sum + funder.amountUgx, 0),
        grantValueUgx: funderList
          .filter((funder) => funder.type === "grant" && isCurrent(funder))
          .reduce((sum, funder) => sum + funder.amountUgx, 0),
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
