import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase-admin";
import { apiError, ApiAuthError, requireStaffContext } from "@/lib/api-auth";
import { sendSmsToMother } from "@/lib/sms-server";

type RouteContext = { params: Promise<{ id: string }> };

function text(value: unknown, max = 1000): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function isoDate(value: unknown): string | null {
  if (
    value &&
    typeof value === "object" &&
    "toDate" in value &&
    typeof value.toDate === "function"
  ) {
    return value.toDate().toISOString();
  }
  return null;
}

async function authorizedAlert(context: Awaited<ReturnType<typeof requireStaffContext>>, id: string) {
  const ref = getAdminDb().collection("dangerSignReports").doc(id);
  const snapshot = await ref.get();
  if (!snapshot.exists) throw new ApiAuthError("Danger alert was not found.", 404);
  const alert = snapshot.data() ?? {};
  if (!context.isSystemAdmin && alert.facilityId !== context.facilityId) {
    throw new ApiAuthError("This danger alert is outside your facility.", 403);
  }
  if (alert.assignedMidwifeId && alert.assignedMidwifeId !== context.uid) {
    throw new ApiAuthError("This danger alert is assigned to another staff member.", 403);
  }
  if (!alert.assignedMidwifeId && !context.isSystemAdmin) {
    throw new ApiAuthError("Only a global administrator can handle an unassigned alert.", 403);
  }
  return { ref, alert };
}

export async function GET(request: Request, routeContext: RouteContext): Promise<Response> {
  try {
    const context = await requireStaffContext(request);
    const { id } = await routeContext.params;
    if (!/^[A-Za-z0-9_-]{1,150}$/.test(id)) {
      throw new ApiAuthError("Danger alert was not found.", 404);
    }
    const { ref, alert } = await authorizedAlert(context, id);
    const snapshot = await ref.collection("actionLogs").orderBy("createdAt", "asc").get();
    const actionLogs: Array<{
      id: string;
      action: string;
      notes: string;
      staffName: string;
      createdAt: string | null;
      referredToFacility: string | null;
      transportPhone: string | null;
      smsStatus: string | null;
    }> = snapshot.docs.map((document) => {
      const data = document.data();
      return {
        id: document.id,
        action: data.action,
        notes: data.notes ?? "",
        staffName: data.staffName ?? "Staff member",
        createdAt: isoDate(data.createdAt),
        referredToFacility: data.referredToFacility ?? null,
        transportPhone: data.transportPhone ?? null,
        smsStatus: data.smsStatus ?? null,
      };
    });
    const legacyActions: typeof actionLogs = [
      {
        id: "acknowledged",
        action: "ACKNOWLEDGED",
        notes: "",
        staffName: alert.acknowledgedByName ?? "Staff member",
        createdAt: isoDate(alert.acknowledgedAt),
        referredToFacility: null,
        transportPhone: null,
        smsStatus: null,
      },
      {
        id: "referral",
        action: "REFERRED",
        notes: alert.referralNotes ?? "",
        staffName: alert.referredByName ?? "Staff member",
        createdAt: isoDate(alert.referredAt),
        referredToFacility: alert.referredToFacility ?? null,
        transportPhone: alert.transportPhone ?? null,
        smsStatus: null,
      },
      {
        id: "resolved",
        action: "RESOLVED",
        notes: alert.resolutionNotes ?? "",
        staffName: alert.resolvedByName ?? "Staff member",
        createdAt: isoDate(alert.resolvedAt),
        referredToFacility: null,
        transportPhone: null,
        smsStatus: alert.resolutionSmsStatus ?? null,
      },
    ];
    for (const action of legacyActions) {
      if (action.createdAt && !actionLogs.some((log) => log.action === action.action)) {
        actionLogs.push(action);
      }
    }
    actionLogs.sort(
      (a, b) =>
        (a.createdAt ? new Date(a.createdAt).getTime() : 0) -
        (b.createdAt ? new Date(b.createdAt).getTime() : 0),
    );
    return Response.json({
      alert: {
        id,
        motherId: alert.motherId ?? "",
        motherName: alert.motherName ?? "Unknown mother",
        phone: alert.phone ?? "",
        symptom: alert.symptom ?? "Reported danger sign",
        urgency: alert.urgency ?? "CRITICAL",
        status: alert.status,
        facilityName: alert.facilityName ?? "",
        referredToFacility: alert.referredToFacility ?? null,
        transportPhone: alert.transportPhone ?? null,
        createdAt: isoDate(alert.createdAt),
        acknowledgedAt: isoDate(alert.acknowledgedAt),
        referredAt: isoDate(alert.referredAt),
        resolvedAt: isoDate(alert.resolvedAt),
        resolutionSmsStatus: alert.resolutionSmsStatus ?? null,
        actionLogs,
      },
    });
  } catch (error) {
    return apiError(error);
  }
}

export async function PATCH(request: Request, routeContext: RouteContext): Promise<Response> {
  try {
    const context = await requireStaffContext(request);
    const { id } = await routeContext.params;
    const { ref, alert } = await authorizedAlert(context, id);

    const body = await request.json() as {
      status?: string;
      referralSent?: boolean;
      referralNotes?: string;
    };
    const status = text(body.status, 30).toUpperCase();
    const staffName = text(context.token.name) || context.uid;
    const actionLogs = ref.collection("actionLogs");
    const updates: Record<string, unknown> = {
      updatedAt: FieldValue.serverTimestamp(),
      lastActionBy: context.uid,
      lastActionByName: staffName,
    };
    const batch = getAdminDb().batch();
    let resolutionLogRef: ReturnType<typeof actionLogs.doc> | undefined;
    if (status === "ACKNOWLEDGED") {
      if (alert.status !== "PENDING_ACTION") {
        throw new ApiAuthError("Only pending alerts can be acknowledged.", 409);
      }
      updates.status = status;
      updates.acknowledgedBy = context.uid;
      updates.acknowledgedByName = staffName;
      updates.acknowledgedAt = FieldValue.serverTimestamp();
      batch.update(ref, updates);
      batch.create(actionLogs.doc("acknowledged"), {
        action: "ACKNOWLEDGED",
        staffUid: context.uid,
        staffName,
        createdAt: FieldValue.serverTimestamp(),
      });
      batch.create(getAdminDb().doc(`users/${alert.motherId}/healthLogs/${id}_acknowledged`), {
        type: "danger_sign_acknowledged",
        description: "Emergency danger-sign alert acknowledged by staff.",
        severity: "CRITICAL",
        source: "web_staff",
        status: "acknowledged",
        facilityId: alert.facilityId,
        facilityName: alert.facilityName,
        recordedBy: context.uid,
        recordedByName: staffName,
        createdAt: FieldValue.serverTimestamp(),
      });
    } else if (status === "RESOLVED") {
      const notes = text(body.referralNotes);
      if (!notes) throw new ApiAuthError("Clinical resolution notes are required.", 400);
      if (!["PENDING_ACTION", "ACKNOWLEDGED", "REFERRED"].includes(String(alert.status))) {
        throw new ApiAuthError("Only active emergency alerts can be resolved.", 409);
      }
      updates.status = status;
      updates.resolutionNotes = notes;
      updates.resolvedBy = context.uid;
      updates.resolvedByName = staffName;
      updates.resolvedAt = FieldValue.serverTimestamp();
      updates.resolutionSmsStatus = "pending";
      resolutionLogRef = actionLogs.doc("resolved");
      batch.update(ref, updates);
      batch.create(resolutionLogRef, {
        action: "RESOLVED",
        notes,
        staffUid: context.uid,
        staffName,
        smsStatus: "pending",
        createdAt: FieldValue.serverTimestamp(),
      });
      batch.create(getAdminDb().doc(`users/${alert.motherId}/healthLogs/${id}_resolved`), {
        type: "danger_sign_resolution",
        description: notes,
        severity: "CRITICAL",
        source: "web_staff",
        status: "resolved",
        facilityId: alert.facilityId,
        facilityName: alert.facilityName,
        recordedBy: context.uid,
        recordedByName: staffName,
        createdAt: FieldValue.serverTimestamp(),
      });
    } else if (body.referralSent === true) {
      const notes = text(body.referralNotes);
      if (!notes) throw new ApiAuthError("Referral notes are required.", 400);
      updates.referralSent = true;
      updates.referralNotes = notes;
      updates.referredBy = context.uid;
      updates.referredByName = staffName;
      updates.referredAt = FieldValue.serverTimestamp();
      batch.update(ref, updates);
      batch.create(actionLogs.doc("referral_sent"), {
        action: "REFERRED",
        notes,
        staffUid: context.uid,
        staffName,
        createdAt: FieldValue.serverTimestamp(),
      });
    } else {
      throw new ApiAuthError("Use ACKNOWLEDGED, RESOLVED, or referralSent.", 400);
    }
    await batch.commit();

    if (status === "RESOLVED" && resolutionLogRef) {
      let smsStatus: "accepted" | "failed" = "failed";
      try {
        const result = await sendSmsToMother({
          motherUid: String(alert.motherId),
          message: "BabyHealthGuard: Your emergency alert has been reviewed and marked resolved by the clinic team. Contact your health worker if you need further help.",
          category: "danger_resolution",
          sentBy: context.uid,
          consentConfirmed: true,
        });
        smsStatus = result.status;
      } catch (error) {
        console.error("Emergency resolution mother SMS failed", error);
      }
      await Promise.all([
        ref.update({ resolutionSmsStatus: smsStatus }),
        resolutionLogRef.update({ smsStatus }),
      ]);
      return Response.json({ ok: true, status: "RESOLVED", smsStatus });
    }
    return Response.json({ ok: true, status });
  } catch (error) {
    return apiError(error);
  }
}
