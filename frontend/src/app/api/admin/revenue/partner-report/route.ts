import { apiError, requireAdmin } from "@/lib/api-auth";
import { getAdminDb } from "@/lib/firebase-admin";
import { text, toMillis } from "@/lib/revenue";

export const runtime = "nodejs";

/** Counts from 1 to this number are hidden so no mother can be singled out. */
const SUPPRESS_BELOW = 5;

type Row = {
  facility: string;
  month: string;
  mothersRegistered: number;
  appointmentsBooked: number;
  appointmentsCompleted: number;
  dangerSignsReported: number;
};
const METRICS = [
  "mothersRegistered",
  "appointmentsBooked",
  "appointmentsCompleted",
  "dangerSignsReported",
] as const;

function monthKey(millis: number): string {
  const date = new Date(millis);
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function suppress(value: number): string {
  return value > 0 && value < SUPPRESS_BELOW ? `<${SUPPRESS_BELOW}` : String(value);
}

/** Anonymized facility × month totals for funders and health programmes. */
export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    const url = new URL(request.url);
    const months = Math.min(24, Math.max(1, Number(url.searchParams.get("months")) || 6));
    const since = new Date();
    since.setUTCDate(1);
    since.setUTCHours(0, 0, 0, 0);
    since.setUTCMonth(since.getUTCMonth() - (months - 1));
    const sinceMs = since.getTime();

    const db = getAdminDb();
    const [facilities, mothers, appointments, dangerSigns] = await Promise.all([
      db.collection("facilities").get(),
      db.collection("users").where("role", "==", "mother").get(),
      db.collectionGroup("appointments").get(),
      db.collection("dangerSignReports").get(),
    ]);
    const facilityNames = new Map(facilities.docs.map((doc) => [doc.id, text(doc.data().name)]));
    const motherFacility = new Map(mothers.docs.map((doc) => [doc.id, text(doc.data().facilityId)]));
    const rows = new Map<string, Row>();

    function bump(facilityId: string, createdAt: unknown, metric: (typeof METRICS)[number]) {
      const millis = toMillis(createdAt);
      if (!millis || millis < sinceMs) return;
      const facility = facilityNames.get(facilityId) || "Unassigned facility";
      const month = monthKey(millis);
      const key = `${facility}|${month}`;
      const row =
        rows.get(key) ??
        { facility, month, mothersRegistered: 0, appointmentsBooked: 0, appointmentsCompleted: 0, dangerSignsReported: 0 };
      row[metric] += 1;
      rows.set(key, row);
    }

    for (const mother of mothers.docs) {
      const data = mother.data();
      bump(text(data.facilityId), data.createdAt, "mothersRegistered");
    }
    for (const appointment of appointments.docs) {
      const data = appointment.data();
      const facilityId =
        text(data.facilityId) || motherFacility.get(appointment.ref.parent.parent?.id ?? "") || "";
      bump(facilityId, data.createdAt, "appointmentsBooked");
      if (data.status === "completed") {
        bump(facilityId, data.updatedAt ?? data.createdAt, "appointmentsCompleted");
      }
    }
    for (const report of dangerSigns.docs) {
      const data = report.data();
      bump(text(data.facilityId), data.createdAt, "dangerSignsReported");
    }

    const sorted = [...rows.values()].sort(
      (a, b) => b.month.localeCompare(a.month) || a.facility.localeCompare(b.facility),
    );
    const published = sorted.map((row) => ({
      facility: row.facility,
      month: row.month,
      ...Object.fromEntries(METRICS.map((metric) => [metric, suppress(row[metric])])),
    }));

    if (url.searchParams.get("format") === "csv") {
      const header = ["Facility", "Month", "Mothers registered", "Appointments booked", "Appointments completed", "Danger signs reported"];
      const escape = (value: string) => (/[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
      const lines = [
        header.join(","),
        ...published.map((row) =>
          [row.facility, row.month, ...METRICS.map((metric) => String((row as Record<string, string>)[metric]))]
            .map(escape)
            .join(","),
        ),
        "",
        `"Counts between 1 and ${SUPPRESS_BELOW - 1} are shown as <${SUPPRESS_BELOW} to protect privacy. No names, phone numbers or individual records are included."`,
      ];
      return new Response(lines.join("\n"), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="babyhealth-partner-report-${monthKey(Date.now())}.csv"`,
        },
      });
    }

    return Response.json({ months, suppressBelow: SUPPRESS_BELOW, rows: published });
  } catch (error) {
    return apiError(error);
  }
}
