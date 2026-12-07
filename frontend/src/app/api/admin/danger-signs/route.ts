import { getAdminDb } from "@/lib/firebase-admin";
import type { DocumentData, DocumentReference } from "firebase-admin/firestore";
import { apiError, requireStaffContext } from "@/lib/api-auth";

const OPEN_STATUSES = new Set(["PENDING_ACTION", "ACKNOWLEDGED", "REFERRED"]);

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

function matchesDateSearch(value: string | null, search: string): boolean {
  if (!value) return false;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return false;
  const tokens = search.replace(/[,.\/-]/g, " ").split(/\s+/).filter(Boolean);
  const day = new Intl.DateTimeFormat("en-UG", {
    day: "numeric",
    timeZone: "Africa/Kampala",
  }).format(date);
  const monthLong = new Intl.DateTimeFormat("en-UG", {
    month: "long",
    timeZone: "Africa/Kampala",
  }).format(date).toLowerCase();
  const monthShort = new Intl.DateTimeFormat("en-UG", {
    month: "short",
    timeZone: "Africa/Kampala",
  }).format(date).toLowerCase();
  const monthNumber = new Intl.DateTimeFormat("en-UG", {
    month: "2-digit",
    timeZone: "Africa/Kampala",
  }).format(date);
  const year = new Intl.DateTimeFormat("en-UG", {
    year: "numeric",
    timeZone: "Africa/Kampala",
  }).format(date);
  const numericDay = Number(day);
  const numericMonth = Number(monthNumber);
  const numericYear = Number(year);
  return tokens.every((token) =>
    token === day ||
    token === monthNumber ||
    token === year ||
    (/^\d{1,4}$/.test(token) &&
      [numericDay, numericMonth, numericYear].includes(Number(token))) ||
    monthLong.includes(token) ||
    monthShort.includes(token),
  );
}

export async function GET(request: Request): Promise<Response> {
  try {
    const context = await requireStaffContext(request);
    const url = new URL(request.url);
    const includeResolved = url.searchParams.get("includeResolved") === "true";
    const search = (url.searchParams.get("search") ?? "").trim().toLowerCase();
    const page = Math.max(1, Number.parseInt(url.searchParams.get("page") ?? "1", 10) || 1);
    const pageSize = Math.min(50, Math.max(1, Number.parseInt(url.searchParams.get("pageSize") ?? "10", 10) || 10));
    const snapshot = await getAdminDb().collection("dangerSignReports").get();
    const scopedAlerts = snapshot.docs
      .map((document) => ({
        ...document.data(),
        id: document.id,
        ref: document.ref,
      } as DocumentData & { id: string; ref: DocumentReference }))
      .filter((alert) => {
        if (
          !OPEN_STATUSES.has(String(alert.status)) &&
          !(includeResolved && alert.status === "RESOLVED")
        ) {
          return false;
        }
        const sameFacility =
          context.isSystemAdmin || alert.facilityId === context.facilityId;
        if (!sameFacility) return false;
        if (alert.assignedMidwifeId) return alert.assignedMidwifeId === context.uid;
        return context.isSystemAdmin;
      });
    const activeAlerts = scopedAlerts
      .filter((alert) => OPEN_STATUSES.has(String(alert.status)))
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
    let history = includeResolved
      ? scopedAlerts.filter((alert) => alert.status === "RESOLVED")
      : [];
    if (search) {
      history = history.filter((alert) => {
        return (
          matchesDateSearch(isoDate(alert.createdAt), search) ||
          matchesDateSearch(isoDate(alert.resolvedAt), search)
        );
      });
    }
    history.sort(
      (a, b) =>
        (b.resolvedAt?.toMillis?.() ?? b.createdAt?.toMillis?.() ?? 0) -
        (a.resolvedAt?.toMillis?.() ?? a.createdAt?.toMillis?.() ?? 0),
    );
    const total = history.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const currentPage = Math.min(page, totalPages);
    const historyPage = history.slice((currentPage - 1) * pageSize, currentPage * pageSize);
    const serializeSummary = (alert: DocumentData & { id: string; ref: DocumentReference }) => ({
      id: alert.id,
      motherId: alert.motherId ?? "",
      motherName: alert.motherName ?? "Unknown mother",
      phone: alert.phone ?? "",
      symptom: alert.symptom ?? "Reported danger sign",
      urgency: alert.urgency ?? "CRITICAL",
      status: alert.status,
      facilityName: alert.facilityName ?? "",
      referredToFacility: alert.referredToFacility ?? null,
      createdAt: isoDate(alert.createdAt),
      acknowledgedAt: isoDate(alert.acknowledgedAt),
      referredAt: isoDate(alert.referredAt),
      resolvedAt: isoDate(alert.resolvedAt),
      resolutionSmsStatus: alert.resolutionSmsStatus ?? null,
    });
    return Response.json({
      alerts: [
        ...activeAlerts.map(serializeSummary),
        ...historyPage.map(serializeSummary),
      ],
      history: { page: currentPage, pageSize, total, totalPages },
    });
  } catch (error) {
    return apiError(error);
  }
}
