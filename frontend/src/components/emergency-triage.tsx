"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { User } from "firebase/auth";
import { Call, Clock, ExportSquare, Eye, Hospital, Printer, SearchNormal1, TickCircle, Warning2 } from "iconsax-reactjs";
import { successMessage } from "@/lib/success-message";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Label, Textarea } from "@/components/ui/input";

type Alert = {
  id: string;
  motherName: string;
  phone: string;
  symptom: string;
  urgency: string;
  status: string;
  referredToFacility?: string;
  facilityName?: string;
  createdAt: string | null;
  acknowledgedAt?: string | null;
  referredAt?: string | null;
  resolvedAt?: string | null;
  resolutionSmsStatus?: string | null;
  actionLogs?: ActionLog[];
};

type ActionLog = {
  id: string;
  action: string;
  notes?: string;
  staffName?: string;
  createdAt: string | null;
  referredToFacility?: string | null;
  transportPhone?: string | null;
  smsStatus?: string | null;
};

type ReferralForm = {
  referredToFacility: string;
  transportPhone: string;
  referralNotes: string;
  notifyMother: boolean;
};

const EMPTY_REFERRAL: ReferralForm = {
  referredToFacility: "",
  transportPhone: "",
  referralNotes: "",
  notifyMother: true,
};

function elapsed(value: string | null): string {
  if (!value) return "just now";
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.floor(minutes / 60);
  return `${hours} hr${hours === 1 ? "" : "s"} ago`;
}

function dateTime(value: string | null): string {
  if (!value) return "Time not recorded";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Time not recorded"
    : date.toLocaleString("en-UG", { dateStyle: "medium", timeStyle: "short" });
}

function actionLabel(action: string): string {
  if (action === "ACKNOWLEDGED") return "Alert acknowledged";
  if (action === "REFERRED") return "Referral logged";
  if (action === "RESOLVED") return "Alert resolved";
  return action.replaceAll("_", " ");
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });
}

function alertDetailsDocument(alert: Alert): string {
  const field = (label: string, value: string) =>
    `<p><strong>${escapeHtml(label)}:</strong> ${escapeHtml(value)}</p>`;
  const logs = alert.actionLogs?.length
    ? `<ol>${alert.actionLogs.map((log) => `
        <li>
          <div class="log-heading">
            <strong>${escapeHtml(actionLabel(log.action))}${log.referredToFacility ? ` · ${escapeHtml(log.referredToFacility)}` : ""}</strong>
            <time>${escapeHtml(dateTime(log.createdAt))}</time>
          </div>
          <p class="muted">By ${escapeHtml(log.staffName || "Staff member")}</p>
          ${log.notes ? `<p class="notes">${escapeHtml(log.notes).replace(/\n/g, "<br>")}</p>` : ""}
          ${log.transportPhone ? field("Transport phone", log.transportPhone) : ""}
          ${log.smsStatus && log.action === "RESOLVED"
            ? field("Mother SMS", log.smsStatus === "accepted" ? "accepted for delivery" : log.smsStatus)
            : ""}
        </li>`).join("")}</ol>`
    : "<p>None</p>";

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Emergency alert - ${escapeHtml(alert.motherName)}</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; padding: 32px; color: #162635; background: #f3f6f7; font: 14px/1.5 Arial, sans-serif; }
    main { max-width: 760px; margin: 0 auto; padding: 32px; border: 1px solid #d5dfe3; border-radius: 12px; background: #fff; }
    h1 { margin: 0 0 4px; font-size: 24px; }
    .subtitle, .muted, time { color: #53636e; }
    .summary { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 24px; margin-top: 24px; padding: 16px; border-radius: 8px; background: #f3f6f7; }
    .summary p, .log p { margin: 0; overflow-wrap: anywhere; }
    h2 { margin: 24px 0 8px; font-size: 16px; }
    ol { margin: 0; padding: 0; list-style: none; }
    li { margin-top: 12px; padding: 12px 0 0 14px; border-top: 1px solid #d5dfe3; border-left: 3px solid #0b7a84; break-inside: avoid; }
    .log-heading { display: flex; justify-content: space-between; gap: 12px; }
    .notes { margin-top: 8px !important; white-space: pre-wrap; }
    @page { size: auto; margin: 16mm; }
    @media print {
      body { padding: 0; background: #fff; }
      main { max-width: none; padding: 0; border: 0; border-radius: 0; }
      .summary { background: #f3f6f7 !important; print-color-adjust: exact; }
    }
    @media (max-width: 560px) {
      body { padding: 12px; }
      main { padding: 20px; }
      .summary { grid-template-columns: 1fr; }
      .log-heading { display: block; }
    }
  </style>
</head>
<body>
  <main>
    <h1>Emergency alert details</h1>
    <p class="subtitle">${escapeHtml(alert.motherName)} · ${escapeHtml(alert.symptom)}</p>
    <section class="summary" aria-label="Alert summary">
      ${field("Status", alert.status.replaceAll("_", " "))}
      ${field("Urgency", alert.urgency)}
      ${field("Mother's phone", alert.phone)}
      ${field("Facility", alert.facilityName || "None")}
      ${field("Reported", dateTime(alert.createdAt))}
      ${field("Acknowledged", dateTime(alert.acknowledgedAt ?? null))}
      ${field("Referred", dateTime(alert.referredAt ?? null))}
      ${field("Resolved", dateTime(alert.resolvedAt ?? null))}
      ${alert.referredToFacility ? field("Referred to", alert.referredToFacility) : ""}
      ${alert.resolutionSmsStatus ? field("Resolution SMS", alert.resolutionSmsStatus) : ""}
    </section>
    <section class="log">
      <h2>Action log</h2>
      ${logs}
    </section>
  </main>
</body>
</html>`;
}

function printAlertDetails(alert: Alert): void {
  const printWindow = window.open("", "_blank");
  if (!printWindow) throw new Error("Allow pop-ups to print emergency alert details.");
  printWindow.addEventListener("load", () => {
    printWindow.focus();
    printWindow.print();
  }, { once: true });
  printWindow.document.open();
  printWindow.document.write(alertDetailsDocument(alert));
  printWindow.document.close();
}

function downloadAlertDetails(alert: Alert): void {
  const file = new Blob([alertDetailsDocument(alert)], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = `emergency-alert-${alert.id}.html`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function fetchWithFreshToken(
  user: User,
  input: RequestInfo | URL,
  init: RequestInit,
): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${await user.getIdToken(true)}`);
  return fetch(input, { ...init, headers });
}

export function EmergencyTriage({ user }: { user: User }) {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [history, setHistory] = useState({ page: 1, total: 0, totalPages: 1 });
  const [historySearch, setHistorySearch] = useState("");
  const [historyPage, setHistoryPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedAlert, setSelectedAlert] = useState<Alert | null>(null);
  const [detailsAlert, setDetailsAlert] = useState<Alert | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState("");
  const detailsRequest = useRef(0);
  const [referral, setReferral] = useState<ReferralForm>(EMPTY_REFERRAL);
  const [resolvingAlert, setResolvingAlert] = useState<Alert | null>(null);
  const [resolutionNotes, setResolutionNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams({
        includeResolved: "true",
        search: historySearch,
        page: String(historyPage),
        pageSize: "10",
      });
      const response = await fetch(`/api/admin/danger-signs?${params}`, {
        headers: { Authorization: `Bearer ${await user.getIdToken()}` },
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Could not load emergency alerts.");
      const result = await response.json();
      setAlerts(result.alerts ?? []);
      setHistory(result.history ?? { page: 1, total: 0, totalPages: 1 });
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load emergency alerts.");
    } finally {
      setLoading(false);
    }
  }, [historyPage, historySearch, user]);

  useEffect(() => {
    const initialLoad = window.setTimeout(() => void load(), 0);
    const timer = window.setInterval(() => void load(), 30000);
    return () => {
      window.clearTimeout(initialLoad);
      window.clearInterval(timer);
    };
  }, [load]);

  async function update(id: string, body: Record<string, unknown>) {
    const response = await fetch(`/api/admin/danger-signs/${id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${await user.getIdToken()}`,
      },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      const payload = await response.json().catch(() => null);
      throw new Error(payload?.error || "Could not update emergency alert.");
    }
    await load();
    return response.json();
  }

  async function handleUpdate(id: string, body: Record<string, unknown>, message: string) {
    setError("");
    try {
      await update(id, body);
      successMessage(message);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update emergency alert.");
    }
  }

  async function viewDetails(alert: Alert) {
    const requestId = ++detailsRequest.current;
    setDetailsAlert(null);
    setDetailsLoading(true);
    setDetailsError("");
    setError("");
    try {
      const response = await fetchWithFreshToken(user, `/api/admin/danger-signs/${alert.id}`, {
        headers: { Authorization: `****** user.getIdToken()}` },
        cache: "no-store",
      });
      const result = await response.json().catch(() => null);
      if (requestId !== detailsRequest.current) return;
      if (!response.ok) {
        throw new Error(result?.error || `Could not load alert details (HTTP ${response.status}).`);
      }
      setDetailsAlert(result.alert);
    } catch (reason) {
      if (requestId !== detailsRequest.current) return;
      setDetailsError(reason instanceof Error ? reason.message : "Could not load alert details.");
    } finally {
      if (requestId === detailsRequest.current) setDetailsLoading(false);
    }
  }

  async function submitReferral(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedAlert) return;
    setSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/danger-signs/${selectedAlert.id}/refer`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${await user.getIdToken()}`,
        },
        body: JSON.stringify(referral),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error || "Could not log referral.");
      setSelectedAlert(null);
      setReferral(EMPTY_REFERRAL);
      await load();
      window.setTimeout(() => successMessage("Clinical referral logged."), 0);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not log referral.");
    } finally {
      setSaving(false);
    }
  }

  async function submitResolution(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!resolvingAlert || !resolutionNotes.trim()) return;
    setSaving(true);
    setError("");
    try {
      const result = await update(resolvingAlert.id, {
        status: "RESOLVED",
        referralNotes: resolutionNotes.trim(),
      });
      setResolvingAlert(null);
      setResolutionNotes("");
      const message = result?.smsStatus === "accepted"
          ? "Alert resolved. Resolution SMS was accepted by the provider for delivery."
          : "Alert resolved, but the SMS could not be sent. Please contact the mother directly.";
      window.setTimeout(() => successMessage(message), 0);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not resolve alert.");
    } finally {
      setSaving(false);
    }
  }

  const activeAlerts = alerts.filter((alert) =>
    ["PENDING_ACTION", "ACKNOWLEDGED", "REFERRED"].includes(alert.status),
  );
  const resolvedAlerts = alerts.filter((alert) => alert.status === "RESOLVED");

  return (
    <>
      <Card
        aria-label="Emergency triage"
        className="mb-6 border-[color-mix(in_oklch,var(--destructive)_36%,transparent)] bg-[color-mix(in_oklch,var(--destructive-soft)_60%,var(--card))]"
      >
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b border-[color-mix(in_oklch,var(--destructive)_18%,transparent)] pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--destructive)] text-[var(--destructive-foreground)] shadow-[var(--shadow-xs)]">
              <Warning2 size={20} variant="Bold" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <Badge variant="destructive">CRITICAL TRIAGE</Badge>
                <span
                  aria-live="assertive"
                  className={`inline-flex items-center gap-2 text-xs font-semibold bh-tabular ${
                    activeAlerts.length ? "text-[var(--destructive)]" : "text-[var(--muted-foreground)]"
                  }`}
                  role={activeAlerts.length ? "alert" : undefined}
                >
                  {activeAlerts.length > 0 && (
                    <span className="size-2 animate-pulse rounded-full bg-[var(--destructive)]" />
                  )}
                  {activeAlerts.length} active {activeAlerts.length === 1 ? "alert" : "alerts"}
                </span>
              </div>
              <CardTitle className="mt-1">
                {activeAlerts.length ? "Emergency triage requires attention" : "Emergency alert history"}
              </CardTitle>
            </div>
          </div>
          <Button
            className="emergency-print-control"
            onClick={() => window.print()}
            size="sm"
            type="button"
            variant="outline"
          >
            <Printer size={15} />
            Print logs
          </Button>
        </CardHeader>

        <CardContent className="pt-4">
          {error && !selectedAlert && !resolvingAlert && (
            <p role="alert" className="mb-4 rounded-xl bg-[var(--destructive-soft)] p-3 text-sm text-[var(--destructive)]">
              {error}
            </p>
          )}
          {loading ? (
            <p className="mb-7 rounded-lg border border-[var(--border)] px-4 py-5 text-center text-sm text-[var(--muted-foreground)]">
              Loading emergency alerts…
            </p>
          ) : activeAlerts.length > 0 ? (
            <section aria-label="Active emergency alerts" className="mb-7">
              <div className="mb-3 flex items-center gap-2">
                <Warning2 size={17} className="text-[var(--destructive)]" variant="Bold" />
                <h3 className="text-sm font-bold text-[var(--foreground)]">Active alerts</h3>
                <Badge variant="destructive">{activeAlerts.length}</Badge>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                {activeAlerts.map((alert) => (
              <article
                className="flex flex-col justify-between rounded-xl border border-[color-mix(in_oklch,var(--destructive)_22%,var(--border))] bg-[var(--card)] p-4 shadow-[var(--shadow-xs)]"
                key={alert.id}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-display text-base font-bold text-[var(--foreground)]">
                        {alert.motherName}
                      </p>
                      <a
                        className="mt-1 inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[var(--destructive)] hover:underline"
                        href={`tel:${alert.phone}`}
                      >
                        <Call size={13} variant="Bold" />
                        {alert.phone}
                      </a>
                    </div>
                    <Badge variant="neutral" className="bh-tabular">
                      <Clock size={12} />
                      {elapsed(alert.createdAt)}
                    </Badge>
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-[var(--foreground)]">
                    {alert.symptom}
                  </p>
                  <div className="mt-2.5">
                    <Badge variant={alert.status === "REFERRED" ? "accent" : "destructive"}>
                      {alert.status === "REFERRED"
                        ? `REFERRED → ${alert.referredToFacility}`
                        : alert.status.replaceAll("_", " ")}
                    </Badge>
                  </div>
                </div>

                <div className="emergency-print-control mt-4 flex flex-wrap gap-2 border-t border-[var(--border)] pt-3">
                  {alert.status === "PENDING_ACTION" && (
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => void handleUpdate(
                          alert.id,
                          { status: "ACKNOWLEDGED" },
                          "Emergency alert acknowledged.",
                        )}
                      type="button"
                    >
                      <TickCircle size={14} variant="Bold" />
                      Acknowledge
                    </Button>
                  )}
                  {alert.status !== "REFERRED" && (
                    <Button
                      size="sm"
                      variant="destructive-outline"
                      onClick={() => {
                        setSelectedAlert(alert);
                        setReferral(EMPTY_REFERRAL);
                        setError("");
                      }}
                      type="button"
                    >
                      <Hospital size={14} variant="Bulk" />
                      Log referral
                    </Button>
                  )}
                  <Button
                    className="emergency-print-control"
                    onClick={() => void viewDetails(alert)}
                    size="sm"
                    type="button"
                    variant="soft"
                  >
                    <Eye size={14} />
                    View
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setResolvingAlert(alert);
                      setResolutionNotes("");
                      setError("");
                    }}
                    type="button"
                  >
                    Resolve
                  </Button>
                </div>
              </article>
                ))}
              </div>
            </section>
          ) : (
            <div className="mb-7 rounded-xl border border-dashed border-[var(--border)] bg-[var(--muted)]/40 px-4 py-6 text-center">
              <p className="text-sm font-semibold text-[var(--foreground)]">No active emergency alerts</p>
              <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                New USSD danger-sign reports will be highlighted here.
              </p>
            </div>
          )}

          <section aria-label="Resolved emergency alerts" className="emergency-print-area border-t border-[var(--border)] pt-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[var(--foreground)]">Resolved alerts & action logs</h3>
                <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                  Search the history by day, month, or year. Open a row to view its full audit trail.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-[var(--muted-foreground)]">
                  {history.total} record{history.total === 1 ? "" : "s"}
                </span>
                <Button
                  className="emergency-print-control"
                  onClick={() => window.print()}
                  size="sm"
                  type="button"
                  variant="outline"
                >
                  <Printer size={15} />
                  Print history
                </Button>
              </div>
            </div>
            <label className="emergency-print-control mb-4 flex max-w-md items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 focus-within:ring-2 focus-within:ring-[var(--ring)]">
              <SearchNormal1 size={17} className="shrink-0 text-[var(--muted-foreground)]" />
              <span className="sr-only">Search resolved alerts by day, month, or year</span>
              <input
                className="min-w-0 flex-1 bg-transparent text-sm text-[var(--foreground)] outline-none placeholder:text-[var(--muted-foreground)]"
                onChange={(event) => {
                  setHistorySearch(event.target.value);
                  setHistoryPage(1);
                }}
                placeholder="Search day, month, or year (e.g. 7, Dec, 2026)"
                type="search"
                value={historySearch}
              />
            </label>
            {loading ? (
              <p className="rounded-lg border border-dashed border-[var(--border)] px-4 py-5 text-center text-sm text-[var(--muted-foreground)]">
                Loading resolved alerts…
              </p>
            ) : resolvedAlerts.length === 0 ? (
              <p className="rounded-lg border border-dashed border-[var(--border)] px-4 py-5 text-center text-sm text-[var(--muted-foreground)]">
                None
              </p>
            ) : (
              <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card)]">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] border-collapse text-left text-sm">
                    <thead className="bg-[var(--muted)] text-xs uppercase tracking-wide text-[var(--muted-foreground)]">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Resolved</th>
                        <th className="px-4 py-3 font-semibold">Mother</th>
                        <th className="px-4 py-3 font-semibold">Danger sign</th>
                        <th className="px-4 py-3 font-semibold">Actions</th>
                        <th className="px-4 py-3 font-semibold">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {resolvedAlerts.map((alert) => (
                        <tr className="align-middle" key={alert.id}>
                          <td className="whitespace-nowrap px-4 py-3 text-[var(--foreground)]">
                            {dateTime(alert.resolvedAt ?? alert.createdAt)}
                          </td>
                          <td className="px-4 py-3 font-medium text-[var(--foreground)]">
                            {alert.motherName}
                          </td>
                          <td className="max-w-[260px] truncate px-4 py-3 text-[var(--muted-foreground)]">
                            {alert.symptom}
                          </td>
                          <td className="px-4 py-3">
                            <span className="text-xs text-[var(--muted-foreground)]">
                              {[
                                alert.acknowledgedAt && "Acknowledged",
                                alert.referredAt && "Referred",
                                alert.resolvedAt && "Resolved",
                              ].filter(Boolean).join(" · ") || "Resolved"}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <Button
                              className="emergency-print-control"
                              onClick={() => void viewDetails(alert)}
                              size="sm"
                              type="button"
                              variant="soft"
                            >
                              <Eye size={14} />
                              View
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] px-4 py-3">
                  <p className="text-xs text-[var(--muted-foreground)]">
                    Page {history.page} of {history.totalPages}
                  </p>
                  <div className="emergency-print-control flex gap-2">
                    <Button
                      disabled={history.page <= 1 || loading}
                      onClick={() => setHistoryPage((current) => Math.max(1, current - 1))}
                      size="sm"
                      type="button"
                      variant="outline"
                    >
                      Previous
                    </Button>
                    <Button
                      disabled={history.page >= history.totalPages || loading}
                      onClick={() => setHistoryPage((current) => Math.min(history.totalPages, current + 1))}
                      size="sm"
                      type="button"
                      variant="outline"
                    >
                      Next
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </section>
        </CardContent>
      </Card>

      {/* Referral Modal Dialog */}
      <Dialog
        open={Boolean(detailsAlert) || detailsLoading || Boolean(detailsError)}
        onOpenChange={(open) => {
          if (!open) {
            detailsRequest.current += 1;
            setDetailsAlert(null);
            setDetailsLoading(false);
            setDetailsError("");
          }
        }}
      >
        <DialogContent className="emergency-detail-print-area max-h-[85vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Emergency alert details</DialogTitle>
            <DialogDescription>
              {detailsAlert
                ? `${detailsAlert.motherName} · ${detailsAlert.symptom}`
                : detailsError
                  ? "Unable to load alert details"
                  : "Loading alert details…"}
            </DialogDescription>
          </DialogHeader>
          {detailsLoading ? (
            <p className="py-8 text-center text-sm text-[var(--muted-foreground)]">
              Loading full action history…
            </p>
          ) : detailsAlert ? (
            <div className="space-y-4">
              <div className="grid gap-3 rounded-xl bg-[var(--muted)] p-4 text-sm sm:grid-cols-2">
                <p><span className="font-semibold">Status:</span> {detailsAlert.status.replaceAll("_", " ")}</p>
                <p><span className="font-semibold">Facility:</span> {detailsAlert.facilityName || "None"}</p>
                <p><span className="font-semibold">Reported:</span> {dateTime(detailsAlert.createdAt)}</p>
                <p><span className="font-semibold">Resolved:</span> {dateTime(detailsAlert.resolvedAt ?? null)}</p>
                {detailsAlert.referredToFacility && (
                  <p><span className="font-semibold">Referred to:</span> {detailsAlert.referredToFacility}</p>
                )}
              </div>
              <ActionLogList logs={detailsAlert.actionLogs ?? []} />
              {detailsError && (
                <p className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-800" role="alert">
                  {detailsError}
                </p>
              )}
            </div>
          ) : detailsError ? (
            <p className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-800" role="alert">
              {detailsError}
            </p>
          ) : null}
          <DialogFooter className="emergency-print-control">
            {detailsAlert && (
              <>
                <Button
                  onClick={() => {
                    setDetailsError("");
                    try {
                      printAlertDetails(detailsAlert);
                    } catch (reason) {
                      setDetailsError(reason instanceof Error ? reason.message : "Could not open the print view.");
                    }
                  }}
                  size="sm"
                  type="button"
                  variant="outline"
                >
                  <Printer size={15} />
                  Print details
                </Button>
                <Button
                  onClick={() => {
                    setDetailsError("");
                    try {
                      downloadAlertDetails(detailsAlert);
                    } catch (reason) {
                      setDetailsError(reason instanceof Error ? reason.message : "Could not download alert details.");
                    }
                  }}
                  size="sm"
                  type="button"
                  variant="outline"
                >
                  <ExportSquare size={15} />
                  Download
                </Button>
              </>
            )}
            <Button
              onClick={() => {
                detailsRequest.current += 1;
                setDetailsAlert(null);
                setDetailsLoading(false);
                setDetailsError("");
              }}
              size="sm"
              type="button"
              variant="outline"
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(selectedAlert)}
        onOpenChange={(open) => {
          if (!open) setSelectedAlert(null);
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Log clinical referral</DialogTitle>
            <DialogDescription>
              {selectedAlert?.motherName} · {selectedAlert?.symptom}
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={(event) => void submitReferral(event)}>
            {error && (
              <p role="alert" className="rounded-lg bg-[var(--destructive-soft)] p-3 text-sm text-[var(--destructive)]">
                {error}
              </p>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="triage-facility">Receiving facility</Label>
              <Input
                id="triage-facility"
                onChange={(event) =>
                  setReferral({ ...referral, referredToFacility: event.target.value })
                }
                placeholder="Kawempe National Referral Hospital"
                required
                value={referral.referredToFacility}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="triage-phone">Emergency transport / receiving desk phone</Label>
              <Input
                id="triage-phone"
                inputMode="tel"
                onChange={(event) =>
                  setReferral({ ...referral, transportPhone: event.target.value })
                }
                placeholder="+256 700 000 000"
                value={referral.transportPhone}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="triage-notes">Clinical referral notes</Label>
              <Textarea
                id="triage-notes"
                onChange={(event) =>
                  setReferral({ ...referral, referralNotes: event.target.value })
                }
                placeholder="Active heavy vaginal bleeding, urgent obstetric review required"
                required
                rows={4}
                value={referral.referralNotes}
              />
            </div>
            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--muted)] px-3.5 py-2.5 text-sm font-medium text-[var(--foreground)]">
              <input
                checked={referral.notifyMother}
                className="h-4 w-4 accent-[var(--primary)]"
                onChange={(event) =>
                  setReferral({ ...referral, notifyMother: event.target.checked })
                }
                type="checkbox"
              />
              Notify mother via SMS
            </label>
            <DialogFooter>
              <Button
                onClick={() => setSelectedAlert(null)}
                type="button"
                variant="secondary"
              >
                Cancel
              </Button>
              <Button disabled={saving} type="submit" variant="destructive">
                {saving ? "Saving…" : "Save referral"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Clinical Resolution Modal Dialog (replaces window.prompt) */}
      <Dialog
        open={Boolean(resolvingAlert)}
        onOpenChange={(open) => {
          if (!open) setResolvingAlert(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Resolve emergency alert</DialogTitle>
            <DialogDescription>
              Record clinical resolution notes for{" "}
              <span className="font-semibold text-[var(--foreground)]">
                {resolvingAlert?.motherName}
              </span>
              .
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={(event) => void submitResolution(event)}>
            {error && (
              <p role="alert" className="rounded-lg bg-[var(--destructive-soft)] p-3 text-sm text-[var(--destructive)]">
                {error}
              </p>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="resolve-notes">Clinical resolution notes</Label>
              <Textarea
                autoFocus
                id="resolve-notes"
                onChange={(event) => setResolutionNotes(event.target.value)}
                placeholder="Patient stabilized, vitals checked, follow-up plan documented…"
                required
                rows={4}
                value={resolutionNotes}
              />
            </div>
            <DialogFooter>
              <Button
                onClick={() => setResolvingAlert(null)}
                type="button"
                variant="secondary"
              >
                Cancel
              </Button>
              <Button disabled={saving || !resolutionNotes.trim()} type="submit">
                {saving ? "Resolving…" : "Mark resolved"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

function ActionLogList({ logs }: { logs: ActionLog[] }) {
  return (
    <div className="mt-4 border-t border-[var(--border)] pt-3">
      <h4 className="text-xs font-bold uppercase tracking-wide text-[var(--muted-foreground)]">
        Action log
      </h4>
      {logs.length === 0 ? (
        <p className="mt-2 text-sm text-[var(--muted-foreground)]">None</p>
      ) : (
        <ol className="mt-2 space-y-3">
          {logs.map((log) => (
            <li className="border-l-2 border-[var(--primary)] pl-3" key={log.id}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <p className="text-sm font-semibold text-[var(--foreground)]">
                  {actionLabel(log.action)}
                  {log.referredToFacility ? ` · ${log.referredToFacility}` : ""}
                </p>
                <time className="text-xs text-[var(--muted-foreground)]">
                  {dateTime(log.createdAt)}
                </time>
              </div>
              <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
                By {log.staffName || "Staff member"}
              </p>
              {log.notes && <p className="mt-1 whitespace-pre-wrap text-sm text-[var(--foreground)]">{log.notes}</p>}
              {log.smsStatus && log.action === "RESOLVED" && (
                <p className={`mt-1 text-xs font-medium ${
                  log.smsStatus === "accepted" ? "text-[var(--success)]" : "text-[var(--destructive)]"
                }`}>
                  Mother SMS: {log.smsStatus === "accepted" ? "accepted for delivery" : log.smsStatus}
                </p>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
