import { FieldValue } from "firebase-admin/firestore";
import { apiError, requireAdmin } from "@/lib/api-auth";
import { getAdminDb } from "@/lib/firebase-admin";
import { FUNDER_TYPES, text } from "@/lib/revenue";

export const runtime = "nodejs";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function parseFunder(payload: Record<string, unknown> | null) {
  const name = text(payload?.name, 160);
  const type = text(payload?.type);
  const amountUgx = Math.round(Number(payload?.amountUgx));
  const receivedUgx = Math.round(Number(payload?.receivedUgx ?? 0));
  const startDate = text(payload?.startDate);
  const endDate = text(payload?.endDate);
  const facilityIds = Array.isArray(payload?.facilityIds)
    ? payload.facilityIds.map((id) => text(id, 128)).filter(Boolean).slice(0, 500)
    : [];
  if (!name) return { error: "Funder name is required." };
  if (!FUNDER_TYPES.has(type)) return { error: "Funder type is invalid." };
  if (!Number.isFinite(amountUgx) || amountUgx < 0) return { error: "Amount is invalid." };
  if (!Number.isFinite(receivedUgx) || receivedUgx < 0) return { error: "Amount received is invalid." };
  if ((startDate && !DATE.test(startDate)) || (endDate && !DATE.test(endDate))) {
    return { error: "Dates must be YYYY-MM-DD." };
  }
  if (startDate && endDate && endDate < startDate) return { error: "End date is before start date." };
  return {
    value: {
      name,
      type,
      amountUgx,
      receivedUgx,
      startDate,
      endDate,
      facilityIds,
      reference: text(payload?.reference, 120),
      notes: text(payload?.notes, 1000),
    },
  };
}

export async function POST(request: Request) {
  try {
    const context = await requireAdmin(request);
    const parsed = parseFunder(await request.json().catch(() => null));
    if (!parsed.value) return Response.json({ error: parsed.error }, { status: 400 });
    const ref = await getAdminDb().collection("funders").add({
      ...parsed.value,
      createdBy: context.uid,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    return Response.json({ id: ref.id }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    await requireAdmin(request);
    const payload = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const id = text(payload?.id, 128);
    if (!/^[A-Za-z0-9_-]+$/.test(id)) return Response.json({ error: "Funder ID is invalid." }, { status: 400 });
    const parsed = parseFunder(payload);
    if (!parsed.value) return Response.json({ error: parsed.error }, { status: 400 });
    const ref = getAdminDb().collection("funders").doc(id);
    if (!(await ref.get()).exists) return Response.json({ error: "Funder was not found." }, { status: 404 });
    await ref.update({ ...parsed.value, updatedAt: FieldValue.serverTimestamp() });
    return Response.json({ id });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    await requireAdmin(request);
    const id = text(new URL(request.url).searchParams.get("id"), 128);
    if (!/^[A-Za-z0-9_-]+$/.test(id)) return Response.json({ error: "Funder ID is invalid." }, { status: 400 });
    await getAdminDb().collection("funders").doc(id).delete();
    return Response.json({ id });
  } catch (error) {
    return apiError(error);
  }
}
