"use client";

import { useMemo, useState, type FormEvent } from "react";
import { Activity, Add, Hospital, Printer, SearchNormal1, Warning2 } from "iconsax-reactjs";
import { successMessage } from "@/lib/success-message";
import {
  createReferralRecord,
  updateReferralStatus,
  type MotherProfile,
  type MotherScopedRecord,
} from "@/lib/care-data";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Label, Select, Textarea } from "@/components/ui/input";

type Props = {
  mothers: MotherProfile[];
  referrals: MotherScopedRecord[];
  staffUid: string;
  staffName: string;
  facility: string;
};

export function Referrals({ mothers, referrals, staffUid, staffName, facility }: Props) {
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [motherUid, setMotherUid] = useState("");
  const [patientType, setPatientType] = useState<"mother" | "newborn">("mother");
  const [patientName, setPatientName] = useState("");
  const [reason, setReason] = useState("");
  const [destination, setDestination] = useState("");
  const [receivingUnit, setReceivingUnit] = useState("");
  const [receivingContact, setReceivingContact] = useState("");
  const [urgency, setUrgency] = useState<"routine" | "urgent" | "emergency">("urgent");
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState("");
  const [actionError, setActionError] = useState("");
  const [savingId, setSavingId] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const activeCount = referrals.filter(
    (referral) => !["completed", "cancelled"].includes(status(referral)),
  ).length;
  const emergencyCount = referrals.filter(
    (item) =>
      value(item.values.urgency) === "emergency" &&
      !["completed", "cancelled"].includes(status(item)),
  ).length;

  const visibleReferrals = useMemo(() => {
    const normalized = search.trim().toLowerCase();
    return referrals.filter((referral) => {
      const currentStatus = status(referral);
      const matchesFilter =
        filter === "all" ||
        (filter === "active" && !["completed", "cancelled"].includes(currentStatus)) ||
        currentStatus === filter;
      const matchesSearch =
        !normalized ||
        [
          referral.motherName,
          value(referral.values.patientName),
          value(referral.values.destination),
          value(referral.values.reason),
        ]
          .join(" ")
          .toLowerCase()
          .includes(normalized);
      return matchesFilter && matchesSearch;
    });
  }, [filter, referrals, search]);

  const selectedMother = mothers.find((mother) => mother.uid === motherUid) ?? null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    if (!selectedMother || !reason.trim() || !destination.trim()) {
      setFormError("Select a mother and provide the reason and receiving facility.");
      return;
    }
    if (urgency === "emergency" && !receivingContact.trim()) {
      setFormError("Add the receiving facility contact for an emergency referral.");
      return;
    }
    setIsSaving(true);
    try {
      await createReferralRecord({
        motherUid: selectedMother.uid,
        patientName:
          patientType === "mother"
            ? selectedMother.fullName
            : patientName.trim() || `Newborn of ${selectedMother.fullName}`,
        patientType,
        reason: reason.trim(),
        destination: destination.trim(),
        receivingUnit: receivingUnit.trim(),
        receivingContact: receivingContact.trim(),
        urgency,
        notes: notes.trim(),
        staffUid,
      });
      successMessage("Referral created.");
      setPatientName("");
      setReason("");
      setDestination("");
      setReceivingUnit("");
      setReceivingContact("");
      setNotes("");
      setCreateOpen(false);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Could not create referral.");
    } finally {
      setIsSaving(false);
    }
  }

  async function changeStatus(referral: MotherScopedRecord, nextStatus: string) {
    setActionError("");
    setSavingId(referral.id);
    try {
      await updateReferralStatus(referral.motherUid, referral.id, nextStatus);
      successMessage(`Referral marked ${nextStatus.replaceAll("_", " ")}.`);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Could not update referral.");
    } finally {
      setSavingId("");
    }
  }

  function printReferral(referral: MotherScopedRecord) {
    const printWindow = window.open("", "_blank", "width=800,height=700");
    if (!printWindow) {
      setActionError("Allow pop-ups to print a referral slip.");
      return;
    }
    const fields = [
      ["Patient", value(referral.values.patientName, referral.motherName)],
      ["Patient type", value(referral.values.patientType).replaceAll("_", " ")],
      ["Referral reason", value(referral.values.reason)],
      ["Destination", value(referral.values.destination)],
      ["Receiving unit", value(referral.values.receivingUnit, "Not specified")],
      ["Urgency", value(referral.values.urgency).toUpperCase()],
      ["Status", status(referral)],
      ["Referring worker", staffName],
      ["Facility", facility],
    ];
    const safeText = (text: string) =>
      text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
    printWindow.document.write(
      `<html><head><title>Referral slip</title><style>body{font:16px Arial;max-width:760px;margin:40px auto;color:#0f172a}h1{font-size:22px;border-bottom:1px solid #cbd5e1;padding-bottom:12px}.row{padding:10px 0;border-bottom:1px solid #e2e8f0}.label{color:#64748b;font-size:12px;text-transform:uppercase}.value{margin-top:4px}</style></head><body><h1>BabyHealth Guard · Referral note</h1>${fields
        .map(
          ([label, content]) =>
            `<div class="row"><div class="label">${safeText(label)}</div><div class="value">${safeText(content)}</div></div>`,
        )
        .join("")}<script>window.onload=()=>window.print()</script></body></html>`,
    );
    printWindow.document.close();
  }

  return (
    <section className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h2 className="text-2xl font-bold text-[var(--foreground)]">Patient referrals</h2>
          <p className="mt-1 text-sm text-[var(--muted-foreground)]">
            Create, track, and print maternal or newborn referral slips.
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)} type="button">
          <Add size={16} />
          Create referral
        </Button>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        <Metric label="Total referrals" value={referrals.length} icon={<Hospital size={20} variant="Bulk" />} />
        <Metric label="Active referrals" value={activeCount} icon={<Activity size={20} variant="Bulk" />} />
        <Metric
          label="Emergency referrals"
          value={emergencyCount}
          tone={emergencyCount > 0 ? "destructive" : "default"}
          icon={<Warning2 size={20} variant="Bulk" />}
        />
      </div>

      <Card className="overflow-hidden">
        <CardHeader className="border-b border-[var(--border)]">
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <SearchNormal1
                size={16}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)]"
              />
              <Input
                aria-label="Search referrals"
                className="pl-9"
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search patient, reason, or destination"
                type="search"
                value={search}
              />
            </div>
            <Select
              aria-label="Filter referrals"
              className="sm:max-w-52"
              onChange={(event) => setFilter(event.target.value)}
              value={filter}
            >
              <option value="all">All referrals</option>
              <option value="active">Active</option>
              <option value="referred">Referred</option>
              <option value="in_transit">In transit</option>
              <option value="received">Received</option>
              <option value="completed">Completed</option>
            </Select>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {actionError && (
            <p className="m-4 rounded-xl bg-[var(--destructive-soft)] p-3 text-sm text-[var(--destructive)]" role="alert">
              {actionError}
            </p>
          )}
          {visibleReferrals.length === 0 ? (
            <p className="p-8 text-center text-sm text-[var(--muted-foreground)]">
              {referrals.length === 0
                ? "No referrals have been recorded."
                : "No referrals match this filter."}
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {visibleReferrals.map((referral) => {
                const currentStatus = status(referral);
                const urgencyVal = value(referral.values.urgency, "routine");
                return (
                  <li className="space-y-3 p-5 transition-colors hover:bg-[var(--muted)]" key={`${referral.motherUid}-${referral.id}`}>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-display text-base font-bold text-[var(--foreground)]">
                          {value(referral.values.patientName, referral.motherName)}
                          <span className="ml-2 text-xs font-medium capitalize text-[var(--muted-foreground)]">
                            ({value(referral.values.patientType, "mother")})
                          </span>
                        </p>
                        <p className="mt-1 text-sm text-[var(--foreground)]">
                          {value(referral.values.reason)} ·{" "}
                          <span className="font-semibold text-[var(--primary)]">
                            {value(referral.values.destination)}
                          </span>
                        </p>
                        <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                          Mother profile: {referral.motherName}
                          {value(referral.values.receivingUnit)
                            ? ` · ${value(referral.values.receivingUnit)}`
                            : ""}
                        </p>
                      </div>
                      <Badge
                        variant={
                          urgencyVal === "emergency"
                            ? "destructive"
                            : urgencyVal === "urgent"
                              ? "warning"
                              : "default"
                        }
                        className="capitalize"
                      >
                        {urgencyVal} · {currentStatus.replaceAll("_", " ")}
                      </Badge>
                    </div>
                    {value(referral.values.notes) && (
                      <p className="text-sm text-[var(--muted-foreground)]">
                        {value(referral.values.notes)}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        onClick={() => printReferral(referral)}
                        size="sm"
                        type="button"
                        variant="outline"
                      >
                        <Printer size={14} />
                        Print referral slip
                      </Button>
                      {currentStatus !== "completed" && currentStatus !== "cancelled" && (
                        <Select
                          aria-label={`Update status for ${value(referral.values.patientName, referral.motherName)}`}
                          className="h-8 w-40 text-xs"
                          disabled={savingId === referral.id}
                          onChange={(event) => changeStatus(referral, event.target.value)}
                          value={currentStatus}
                        >
                          <option value="referred">Referred</option>
                          <option value="in_transit">In transit</option>
                          <option value="received">Received</option>
                          <option value="completed">Completed</option>
                          <option value="cancelled">Cancelled</option>
                        </Select>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Create Referral Modal Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Create patient referral</DialogTitle>
            <DialogDescription>
              Referral records are attached to the mother&apos;s profile for authorized clinical staff.
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={submit}>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ref-mother">Mother profile</Label>
                <Select
                  id="ref-mother"
                  onChange={(event) => setMotherUid(event.target.value)}
                  required
                  value={motherUid}
                >
                  <option value="" disabled>
                    Select a mother
                  </option>
                  {mothers.map((mother) => (
                    <option key={mother.uid} value={mother.uid}>
                      {mother.fullName}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ref-patient-type">Referred patient</Label>
                <Select
                  id="ref-patient-type"
                  onChange={(event) =>
                    setPatientType(event.target.value as "mother" | "newborn")
                  }
                  value={patientType}
                >
                  <option value="mother">Mother</option>
                  <option value="newborn">Newborn linked to mother</option>
                </Select>
              </div>
            </div>

            {patientType === "newborn" && (
              <div className="space-y-1.5">
                <Label htmlFor="ref-baby-name">Baby name / identifier</Label>
                <Input
                  id="ref-baby-name"
                  onChange={(event) => setPatientName(event.target.value)}
                  required
                  value={patientName}
                />
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="ref-reason">Reason for referral</Label>
              <Input
                id="ref-reason"
                onChange={(event) => setReason(event.target.value)}
                required
                value={reason}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ref-dest">Destination facility</Label>
                <Input
                  id="ref-dest"
                  onChange={(event) => setDestination(event.target.value)}
                  required
                  value={destination}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ref-unit">Receiving unit</Label>
                <Input
                  id="ref-unit"
                  onChange={(event) => setReceivingUnit(event.target.value)}
                  value={receivingUnit}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ref-contact">Receiving facility contact</Label>
                <Input
                  id="ref-contact"
                  onChange={(event) => setReceivingContact(event.target.value)}
                  type="tel"
                  value={receivingContact}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ref-urgency">Urgency</Label>
                <Select
                  id="ref-urgency"
                  onChange={(event) =>
                    setUrgency(event.target.value as typeof urgency)
                  }
                  value={urgency}
                >
                  <option value="routine">Routine</option>
                  <option value="urgent">Urgent</option>
                  <option value="emergency">Emergency</option>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ref-notes">Clinical notes</Label>
              <Textarea
                id="ref-notes"
                onChange={(event) => setNotes(event.target.value)}
                rows={3}
                value={notes}
              />
            </div>

            {formError && (
              <p className="rounded-xl bg-[var(--destructive-soft)] p-3 text-sm text-[var(--destructive)]" role="alert">
                {formError}
              </p>
            )}

            <DialogFooter>
              <Button
                onClick={() => setCreateOpen(false)}
                type="button"
                variant="secondary"
              >
                Cancel
              </Button>
              <Button disabled={isSaving || mothers.length === 0} type="submit">
                {isSaving ? "Creating…" : "Create referral"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function Metric({
  label,
  value: count,
  icon,
  tone = "default",
}: {
  label: string;
  value: number;
  icon: React.ReactNode;
  tone?: "default" | "destructive";
}) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between text-xs font-semibold text-[var(--muted-foreground)]">
        <span>{label}</span>
        <span
          className={`flex h-8 w-8 items-center justify-center rounded-lg ${
            tone === "destructive"
              ? "bg-[var(--destructive-soft)] text-[var(--destructive)]"
              : "bg-[var(--primary-soft)] text-[var(--primary)]"
          }`}
        >
          {icon}
        </span>
      </div>
      <p className="mt-2.5 text-2xl font-bold text-[var(--foreground)] bh-tabular">{count}</p>
    </Card>
  );
}

function value(raw: unknown, fallback = ""): string {
  return typeof raw === "string" || typeof raw === "number" ? String(raw) : fallback;
}

function status(referral: MotherScopedRecord): string {
  return value(referral.values.status, "referred").toLowerCase();
}
