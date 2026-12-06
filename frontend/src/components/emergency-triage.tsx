"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { User } from "firebase/auth";
import { Call, Clock, Hospital, TickCircle, Warning2 } from "iconsax-reactjs";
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
  createdAt: string | null;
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

export function EmergencyTriage({ user }: { user: User }) {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [error, setError] = useState("");
  const [selectedAlert, setSelectedAlert] = useState<Alert | null>(null);
  const [referral, setReferral] = useState<ReferralForm>(EMPTY_REFERRAL);
  const [resolvingAlert, setResolvingAlert] = useState<Alert | null>(null);
  const [resolutionNotes, setResolutionNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/danger-signs", {
        headers: { Authorization: `Bearer ${await user.getIdToken()}` },
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Could not load emergency alerts.");
      setAlerts((await response.json()).alerts ?? []);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load emergency alerts.");
    }
  }, [user]);

  useEffect(() => {
    const initialLoad = window.setTimeout(() => void load(), 0);
    const timer = window.setInterval(() => void load(), 30000);
    return () => {
      window.clearTimeout(initialLoad);
      window.clearInterval(timer);
    };
  }, [load]);

  async function update(id: string, body: Record<string, unknown>, message?: string) {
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
    if (message) successMessage(message);
    await load();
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
      successMessage("Clinical referral logged.");
      await load();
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
      await update(
        resolvingAlert.id,
        { status: "RESOLVED", referralNotes: resolutionNotes.trim() },
        "Emergency alert marked resolved.",
      );
      setResolvingAlert(null);
      setResolutionNotes("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not resolve alert.");
    } finally {
      setSaving(false);
    }
  }

  if (error && !alerts.length) {
    return (
      <div className="mb-5 rounded-xl border border-[color-mix(in_oklch,var(--destructive)_30%,transparent)] bg-[var(--destructive-soft)] p-4 text-sm text-[var(--destructive)]">
        {error}
      </div>
    );
  }
  if (!alerts.length) return null;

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
                <span className="text-xs font-semibold text-[var(--destructive)] bh-tabular">
                  {alerts.length} active {alerts.length === 1 ? "alert" : "alerts"}
                </span>
              </div>
              <CardTitle className="mt-1">Emergency triage requires attention</CardTitle>
            </div>
          </div>
        </CardHeader>

        <CardContent className="pt-4">
          {error && (
            <p className="mb-4 rounded-xl bg-[var(--destructive-soft)] p-3 text-sm text-[var(--destructive)]">
              {error}
            </p>
          )}
          <div className="grid gap-3 md:grid-cols-2">
            {alerts.map((alert) => (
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

                <div className="mt-4 flex flex-wrap gap-2 border-t border-[var(--border)] pt-3">
                  {alert.status === "PENDING_ACTION" && (
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() =>
                        void update(
                          alert.id,
                          { status: "ACKNOWLEDGED" },
                          "Emergency alert acknowledged.",
                        )
                      }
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
                      }}
                      type="button"
                    >
                      <Hospital size={14} variant="Bulk" />
                      Log referral
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setResolvingAlert(alert);
                      setResolutionNotes("");
                    }}
                    type="button"
                  >
                    Resolve
                  </Button>
                </div>
              </article>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Referral Modal Dialog */}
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
