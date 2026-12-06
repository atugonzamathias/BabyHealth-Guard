"use client";

import { useCallback, useEffect, useState } from "react";
import { MessageText1, Refresh, TickCircle } from "iconsax-reactjs";
import { successMessage } from "@/lib/success-message";
import { auth } from "@/lib/firebase";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Label, Select } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type UssdRequest = {
  id: string;
  motherName: string;
  phone: string;
  clinic: string;
  requestType: string;
  appointmentType: string;
  preferredWindow: string;
  createdAt: string | null;
};

type ApprovalForm = {
  type: string;
  scheduledAt: string;
  clinic: string;
  agenda: string;
  reminderEnabled: boolean;
  reminderMinutes: number;
};

function defaultDate(): string {
  const date = new Date(Date.now() + 24 * 60 * 60 * 1000);
  date.setMinutes(0, 0, 0);
  return localDateTimeValue(date);
}

function localDateTimeValue(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return [
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    `${pad(date.getHours())}:${pad(date.getMinutes())}`,
  ].join("T");
}

export function UssdRequests() {
  const [requests, setRequests] = useState<UssdRequest[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [pendingId, setPendingId] = useState("");
  const [selected, setSelected] = useState<UssdRequest | null>(null);
  const [approval, setApproval] = useState<ApprovalForm>({
    type: "ANTENATAL",
    scheduledAt: defaultDate(),
    clinic: "",
    agenda: "",
    reminderEnabled: true,
    reminderMinutes: 60,
  });
  const [declineReason, setDeclineReason] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadRequests = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) {
      setError("Sign in again to view USSD requests.");
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const response = await fetch("/api/admin/ussd-requests", {
        headers: { Authorization: `Bearer ${await user.getIdToken()}` },
        cache: "no-store",
      });
      const result = (await response.json().catch(() => null)) as
        | { requests?: UssdRequest[]; error?: string }
        | null;
      if (!response.ok) throw new Error(result?.error ?? "Could not load USSD requests.");
      setRequests(result?.requests ?? []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load USSD requests.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadRequests(), 0);
    return () => window.clearTimeout(timer);
  }, [loadRequests]);

  function openApproval(entry: UssdRequest) {
    setSelected(entry);
    setApproval({
      type: entry.appointmentType || "Not specified",
      scheduledAt: defaultDate(),
      clinic: entry.clinic,
      agenda:
        entry.requestType === "reschedule"
          ? "Rescheduled visit requested by mother via USSD."
          : "",
      reminderEnabled: true,
      reminderMinutes: 60,
    });
    setDeclineReason("");
    setError("");
  }

  async function approve() {
    if (!selected) return;
    const user = auth.currentUser;
    if (!user) return setError("Sign in again to approve requests.");
    setPendingId(selected.id);
    setError("");
    try {
      const response = await fetch(`/api/admin/ussd-requests/${selected.id}/approve`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${await user.getIdToken()}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...approval,
          scheduledAtMillis: new Date(approval.scheduledAt).getTime(),
        }),
      });
      const result = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) throw new Error(result?.error ?? "Could not schedule the visit.");
      setRequests((current) => current.filter((entry) => entry.id !== selected.id));
      setSelected(null);
      setNotice("Visit scheduled and confirmation SMS sent.");
      successMessage("Visit scheduled and confirmation SMS sent.");
    } catch (approvalError) {
      setError(
        approvalError instanceof Error ? approvalError.message : "Could not schedule the visit.",
      );
    } finally {
      setPendingId("");
    }
  }

  async function decline() {
    if (!selected || !declineReason.trim()) {
      setError("Enter a reason before declining the request.");
      return;
    }
    const user = auth.currentUser;
    if (!user) return setError("Sign in again to decline requests.");
    setPendingId(selected.id);
    setError("");
    try {
      const response = await fetch(`/api/admin/ussd-requests/${selected.id}/decline`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${await user.getIdToken()}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ reason: declineReason }),
      });
      const result = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) throw new Error(result?.error ?? "Could not decline the request.");
      setRequests((current) => current.filter((entry) => entry.id !== selected.id));
      setSelected(null);
      setDeclineReason("");
      setNotice("Request declined and the mother was notified.");
      successMessage("Request declined and the mother was notified.");
    } catch (declineError) {
      setError(
        declineError instanceof Error ? declineError.message : "Could not decline the request.",
      );
    } finally {
      setPendingId("");
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 border-b border-[var(--border)]">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-warm)]">
            <MessageText1 size={20} variant="Bulk" />
          </div>
          <div>
            <CardTitle>USSD visit requests</CardTitle>
            <CardDescription>
              Approve and schedule visits or decline them with a clear reason.
            </CardDescription>
          </div>
        </div>
        <Button
          disabled={isLoading}
          onClick={() => void loadRequests()}
          size="sm"
          type="button"
          variant="outline"
        >
          <Refresh size={14} />
          {isLoading ? "Refreshing…" : "Refresh"}
        </Button>
      </CardHeader>

      <CardContent className="pt-5 space-y-4">
        {error && (
          <p className="rounded-xl bg-[var(--destructive-soft)] p-3 text-sm text-[var(--destructive)]" role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className="rounded-xl bg-[var(--success-soft)] p-3 text-sm text-[var(--success)]" role="status">
            {notice}
          </p>
        )}

        {requests.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[var(--border-strong)] p-8 text-center text-sm text-[var(--muted-foreground)]">
            {isLoading ? "Loading pending requests…" : "There are no pending USSD visit requests."}
          </p>
        ) : (
          <div className="overflow-hidden rounded-xl border border-[var(--border)]">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Mother</TableHead>
                  <TableHead>Visit type</TableHead>
                  <TableHead>Preferred time</TableHead>
                  <TableHead>Facility</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {requests.map((entry) => (
                  <TableRow key={entry.id}>
                    <TableCell>
                      <p className="font-semibold text-[var(--foreground)]">{entry.motherName}</p>
                      <p className="font-mono text-xs text-[var(--muted-foreground)]">{entry.phone}</p>
                    </TableCell>
                    <TableCell>
                      <Badge variant="default">{entry.appointmentType || "Not specified"}</Badge>
                    </TableCell>
                    <TableCell className="text-sm text-[var(--muted-foreground)]">
                      {entry.preferredWindow || "Not specified"}
                    </TableCell>
                    <TableCell className="text-sm text-[var(--foreground)]">
                      {entry.clinic || "Not assigned"}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        disabled={pendingId !== ""}
                        onClick={() => openApproval(entry)}
                        size="sm"
                        type="button"
                      >
                        Review
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>

      <Dialog
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Review USSD visit request</DialogTitle>
            <DialogDescription>
              Confirm the appointment schedule or decline this request with a reason sent via SMS.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Mother</Label>
              <Input readOnly className="bg-[var(--muted)]" value={selected?.motherName ?? ""} />
            </div>
            <div className="space-y-1">
              <Label>Phone</Label>
              <Input readOnly className="bg-[var(--muted)] font-mono" value={selected?.phone ?? ""} />
            </div>
            <div className="space-y-1">
              <Label>Visit type</Label>
              <Input readOnly className="bg-[var(--muted)]" value={approval.type} />
            </div>
            <div className="space-y-1">
              <Label>Facility</Label>
              <Input readOnly className="bg-[var(--muted)]" value={approval.clinic} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="ussd-date">Date and time</Label>
              <Input
                id="ussd-date"
                onChange={(event) =>
                  setApproval({ ...approval, scheduledAt: event.target.value })
                }
                type="datetime-local"
                value={approval.scheduledAt}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="ussd-agenda">Agenda</Label>
              <Input
                id="ussd-agenda"
                onChange={(event) => setApproval({ ...approval, agenda: event.target.value })}
                value={approval.agenda}
              />
            </div>
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--muted)] px-3 py-2 text-sm font-medium">
              <input
                checked={approval.reminderEnabled}
                className="h-4 w-4 accent-[var(--primary)]"
                onChange={(event) =>
                  setApproval({ ...approval, reminderEnabled: event.target.checked })
                }
                type="checkbox"
              />
              Enable reminder SMS
            </label>
            {approval.reminderEnabled && (
              <div className="space-y-1">
                <Label htmlFor="ussd-reminder">Reminder window</Label>
                <Select
                  id="ussd-reminder"
                  onChange={(event) =>
                    setApproval({ ...approval, reminderMinutes: Number(event.target.value) })
                  }
                  value={approval.reminderMinutes}
                >
                  <option value={5}>5 minutes before</option>
                  <option value={30}>30 minutes before</option>
                  <option value={60}>1 hour before</option>
                  <option value={720}>12 hours before</option>
                  <option value={1440}>1 day before</option>
                </Select>
              </div>
            )}
          </div>

          <p className="text-xs text-[var(--muted-foreground)]">
            Mother, phone, visit type, and facility come directly from the USSD session and are locked.
          </p>

          <div className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--muted)] p-3.5">
            <Label htmlFor="ussd-decline">Decline reason (only if declining)</Label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                id="ussd-decline"
                onChange={(event) => setDeclineReason(event.target.value)}
                placeholder="Required reason for declining…"
                value={declineReason}
              />
              <Button
                disabled={pendingId !== ""}
                onClick={() => void decline()}
                type="button"
                variant="destructive-outline"
              >
                Decline &amp; notify
              </Button>
            </div>
          </div>

          <DialogFooter>
            <Button onClick={() => setSelected(null)} type="button" variant="secondary">
              Cancel
            </Button>
            <Button disabled={pendingId !== ""} onClick={() => void approve()} type="button">
              <TickCircle size={16} variant="Bold" />
              Approve &amp; schedule
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
