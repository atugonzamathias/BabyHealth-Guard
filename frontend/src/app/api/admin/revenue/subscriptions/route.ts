import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { apiError, requireAdmin } from "@/lib/api-auth";
import { getAdminDb } from "@/lib/firebase-admin";
import { isPlanId, text } from "@/lib/revenue";

export const runtime = "nodejs";

/**
 * Records a subscription paid outside Flutterwave (bank transfer, invoice,
 * cash). Only a system administrator may do this.
 */
export async function PATCH(request: Request) {
  try {
    const context = await requireAdmin(request);
    if (context.role !== "system_admin" && context.facilityId) {
      return Response.json(
        { error: "Only a system administrator can record offline payments." },
        { status: 403 },
      );
    }
    const payload = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const facilityId = text(payload?.facilityId, 128);
    const plan = payload?.plan;
    const periodEnd = text(payload?.periodEnd);
    if (!facilityId || !isPlanId(plan) || !/^\d{4}-\d{2}-\d{2}$/.test(periodEnd)) {
      return Response.json({ error: "Facility, plan and end date are required." }, { status: 400 });
    }
    const db = getAdminDb();
    const facility = await db.collection("facilities").doc(facilityId).get();
    if (!facility.exists) return Response.json({ error: "Facility was not found." }, { status: 404 });
    await db.collection("subscriptions").doc(facilityId).set(
      {
        facilityId,
        facilityName: text(facility.data()?.name),
        plan,
        status: "active",
        currentPeriodEnd: Timestamp.fromDate(new Date(`${periodEnd}T23:59:59`)),
        recordedOfflineBy: context.uid,
        reference: text(payload?.reference, 120),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
    return Response.json({ facilityId });
  } catch (error) {
    return apiError(error);
  }
}
