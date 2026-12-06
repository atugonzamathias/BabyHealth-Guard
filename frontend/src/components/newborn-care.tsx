"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Activity, Add, ExportSquare, HeartTick, SearchNormal1, Warning2 } from "iconsax-reactjs";
import { successMessage } from "@/lib/success-message";
import {
  createNewbornRecord,
  updateNewbornCheckup,
  watchNewbornCheckups,
  type CareRecord,
  type MotherProfile,
  type MotherScopedRecord,
} from "@/lib/care-data";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

type Props = {
  mothers: MotherProfile[];
  newborns: MotherScopedRecord[];
  staffUid: string;
};

export function NewbornCare({ mothers, newborns, staffUid }: Props) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<MotherScopedRecord | null>(null);
  const [motherUid, setMotherUid] = useState("");
  const [name, setName] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [birthWeight, setBirthWeight] = useState("");
  const [weight, setWeight] = useState("");
  const [temperature, setTemperature] = useState("");
  const [respiratoryRate, setRespiratoryRate] = useState("");
  const [feeding, setFeeding] = useState("exclusive_breastfeeding");
  const [kmcHours, setKmcHours] = useState("");
  const [cordStatus, setCordStatus] = useState("normal");
  const [immunizationStatus, setImmunizationStatus] = useState("not_recorded");
  const [followUpPriority, setFollowUpPriority] = useState("needs_review");
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [checkups, setCheckups] = useState<CareRecord[]>([]);
  const [checkupsError, setCheckupsError] = useState("");

  const visibleNewborns = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return newborns.filter((baby) => {
      const status = text(baby.values.status, "normal").toLowerCase();
      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "attention" && status !== "normal") ||
        statusFilter === status;
      const matchesQuery =
        !normalized ||
        [text(baby.values.name), baby.motherName, text(baby.values.community)]
          .join(" ")
          .toLowerCase()
          .includes(normalized);
      return matchesStatus && matchesQuery;
    });
  }, [newborns, query, statusFilter]);

  const urgentCount = newborns.filter(
    (baby) => text(baby.values.status).toLowerCase() === "urgent",
  ).length;

  useEffect(() => {
    if (!editing) return;
    return watchNewbornCheckups(
      editing.motherUid,
      editing.id,
      setCheckups,
      (error) => setCheckupsError(`Could not load check-up history: ${error.message}`),
    );
  }, [editing]);

  function resetForm() {
    setEditing(null);
    setCheckups([]);
    setCheckupsError("");
    setMotherUid("");
    setName("");
    setBirthDate("");
    setBirthWeight("");
    setWeight("");
    setTemperature("");
    setRespiratoryRate("");
    setFeeding("exclusive_breastfeeding");
    setKmcHours("");
    setCordStatus("normal");
    setImmunizationStatus("not_recorded");
    setFollowUpPriority("needs_review");
    setNotes("");
    setFormError("");
  }

  function openNewRegistration() {
    resetForm();
    setFormOpen(true);
  }

  function startCheckup(baby: MotherScopedRecord) {
    setCheckups([]);
    setCheckupsError("");
    setEditing(baby);
    setMotherUid(baby.motherUid);
    setName(text(baby.values.name));
    setBirthDate("");
    setBirthWeight(asNumberText(baby.values.birthWeightKg));
    setWeight(asNumberText(baby.values.currentWeightKg));
    setTemperature(asNumberText(baby.values.temperatureC));
    setRespiratoryRate(asNumberText(baby.values.respiratoryRate));
    setFeeding(text(baby.values.feeding, "exclusive_breastfeeding"));
    setKmcHours(asNumberText(baby.values.kmcHours));
    setCordStatus(text(baby.values.cordStatus, "normal"));
    setImmunizationStatus(text(baby.values.immunizationStatus, "not_recorded"));
    setFollowUpPriority(text(baby.values.status, "needs_review"));
    setNotes(text(baby.values.notes));
    setFormError("");
    setFormOpen(true);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    const currentWeight = optionalNumber(weight);
    const temp = optionalNumber(temperature);
    const breathing = optionalNumber(respiratoryRate);
    const kmc = optionalNumber(kmcHours);
    if (
      [birthWeight, weight, temperature, respiratoryRate, kmcHours].some(
        (raw) => raw.trim() && optionalNumber(raw) === null,
      )
    ) {
      setFormError("Enter valid numeric values for the recorded measurements.");
      return;
    }
    if (
      (currentWeight !== null && currentWeight <= 0) ||
      (optionalNumber(birthWeight) !== null && optionalNumber(birthWeight)! <= 0)
    ) {
      setFormError("Birth and current weight must be greater than zero.");
      return;
    }
    if (kmc !== null && (kmc < 0 || kmc > 24)) {
      setFormError("Kangaroo Mother Care hours must be between 0 and 24.");
      return;
    }
    if (temp !== null && (temp < 30 || temp > 45)) {
      setFormError("Enter a valid temperature in °C.");
      return;
    }
    if (breathing !== null && breathing <= 0) {
      setFormError("Breathing rate must be greater than zero.");
      return;
    }
    setIsSaving(true);
    try {
      if (editing) {
        await updateNewbornCheckup(
          editing.motherUid,
          editing.id,
          {
            currentWeightKg: currentWeight,
            temperatureC: temp,
            respiratoryRate: breathing,
            feeding,
            kmcHours: kmc,
            cordStatus,
            immunizationStatus,
            followUpPriority,
            notes: notes.trim(),
          },
          staffUid,
        );
      } else {
        const parsedBirthDate = new Date(`${birthDate}T12:00:00`);
        if (!motherUid || !name.trim() || !birthDate || Number.isNaN(parsedBirthDate.getTime())) {
          setFormError("Choose a mother, baby name, and valid date of birth.");
          return;
        }
        await createNewbornRecord({
          motherUid,
          name: name.trim(),
          birthDate: parsedBirthDate,
          birthWeightKg: optionalNumber(birthWeight),
          currentWeightKg: currentWeight,
          temperatureC: temp,
          respiratoryRate: breathing,
          feeding,
          kmcHours: kmc,
          cordStatus,
          immunizationStatus,
          followUpPriority,
          notes: notes.trim(),
          createdBy: staffUid,
        });
      }
      successMessage("Newborn care record saved.");
      resetForm();
      setFormOpen(false);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Could not save newborn record.");
    } finally {
      setIsSaving(false);
    }
  }

  function exportRegistry() {
    const rows = [
      [
        "Baby",
        "Mother",
        "Age in days",
        "Weight kg",
        "Temperature C",
        "Breaths/min",
        "KMC hours today",
        "Feeding",
        "Cord status",
        "Immunization status",
        "Staff follow-up priority",
      ],
      ...newborns.map((baby) => [
        text(baby.values.name),
        baby.motherName,
        String(ageDays(baby.values.birthDate) ?? ""),
        text(baby.values.currentWeightKg),
        text(baby.values.temperatureC),
        text(baby.values.respiratoryRate),
        text(baby.values.kmcHours),
        text(baby.values.feeding),
        text(baby.values.cordStatus),
        text(baby.values.immunizationStatus),
        text(baby.values.status),
      ]),
    ];
    downloadCsv("newborn-care-registry.csv", rows);
  }

  return (
    <section className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h2 className="text-2xl font-bold text-[var(--foreground)]">Newborn care</h2>
          <p className="mt-1 text-sm text-[var(--muted-foreground)]">
            Track newborn checks, growth, feeding, cord care, KMC, and immunization with full audit history.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={exportRegistry} type="button" variant="outline">
            <ExportSquare size={16} />
            Export registry
          </Button>
          <Button onClick={openNewRegistration} type="button">
            <Add size={16} />
            Register newborn
          </Button>
        </div>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        <Metric
          label="Newborns registered"
          value={newborns.length}
          icon={<HeartTick size={20} variant="Bulk" />}
        />
        <Metric
          label="Urgent follow-up"
          value={urgentCount}
          tone={urgentCount > 0 ? "destructive" : "default"}
          icon={<Warning2 size={20} variant="Bulk" />}
        />
        <Metric
          label="Mothers with newborn records"
          value={new Set(newborns.map((baby) => baby.motherUid)).size}
          icon={<Activity size={20} variant="Bulk" />}
        />
      </div>

      <Card className="overflow-hidden">
        <CardHeader className="border-b border-[var(--border)]">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <SearchNormal1
                size={16}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)]"
              />
              <Input
                aria-label="Search newborns"
                className="pl-9"
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search baby, mother, or community"
                type="search"
                value={query}
              />
            </div>
            <Select
              aria-label="Filter newborns by status"
              className="sm:max-w-52"
              onChange={(event) => setStatusFilter(event.target.value)}
              value={statusFilter}
            >
              <option value="all">All statuses</option>
              <option value="attention">Needs attention</option>
              <option value="urgent">Urgent</option>
              <option value="routine">Routine</option>
              <option value="needs_review">Needs review</option>
            </Select>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {visibleNewborns.length === 0 ? (
            <p className="p-8 text-center text-sm text-[var(--muted-foreground)]">
              {newborns.length === 0
                ? "No newborn records yet. Register a baby to start tracking care."
                : "No newborns match your search or filter."}
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {visibleNewborns.map((baby) => {
                const age = ageDays(baby.values.birthDate);
                const status = text(baby.values.status, "normal");
                return (
                  <li
                    className="flex flex-col justify-between gap-4 p-5 transition-colors hover:bg-[var(--muted)] sm:flex-row sm:items-center"
                    key={`${baby.motherUid}-${baby.id}`}
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-display text-base font-bold text-[var(--foreground)]">
                          {text(baby.values.name, "Newborn")}
                        </p>
                        <Badge
                          variant={
                            status === "urgent"
                              ? "destructive"
                              : status === "attention" || status === "needs_review"
                                ? "warning"
                                : "success"
                          }
                          className="capitalize"
                        >
                          {status.replaceAll("_", " ")}
                        </Badge>
                      </div>
                      <p className="text-sm text-[var(--foreground)]">
                        Mother: <span className="font-semibold">{baby.motherName}</span> ·{" "}
                        {age === null ? "Age unknown" : `Day ${age}`}
                      </p>
                      <p className="font-mono text-xs text-[var(--muted-foreground)] bh-tabular">
                        Weight {text(baby.values.currentWeightKg, "—")} kg · Temp{" "}
                        {text(baby.values.temperatureC, "—")}°C · Breaths{" "}
                        {text(baby.values.respiratoryRate, "—")}/min
                      </p>
                      <p className="text-xs text-[var(--muted-foreground)]">
                        Feeding: {text(baby.values.feeding, "Not recorded").replaceAll("_", " ")} ·
                        Cord: {text(baby.values.cordStatus, "Not recorded")} · KMC today:{" "}
                        {text(baby.values.kmcHours, "—")} hrs
                        {age !== null ? ` · ${nextNewbornMilestone(age)}` : ""}
                      </p>
                      <p className="text-xs text-[var(--muted-foreground)]">
                        Last check: {formatRecordDate(baby.values.lastCheckedAt ?? baby.values.createdAt)}
                      </p>
                    </div>
                    <Button
                      onClick={() => startCheckup(baby)}
                      size="sm"
                      type="button"
                      variant="outline"
                    >
                      Record check
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Slide-over Sheet for Registering / Recording Newborn Checkup */}
      <Sheet
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open);
          if (!open) resetForm();
        }}
      >
        <SheetContent className="max-w-lg overflow-y-auto p-0" side="right">
          <SheetHeader>
            <SheetTitle>
              {editing ? "Record newborn check" : "Register newborn"}
            </SheetTitle>
            <SheetDescription>
              Measurements are recorded without automated clinical interpretation. Choose follow-up priority per local protocol.
            </SheetDescription>
          </SheetHeader>

          <form className="space-y-4 p-6" onSubmit={save}>
            {!editing && (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="nb-mother">Mother</Label>
                  <Select
                    id="nb-mother"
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
                  <Label htmlFor="nb-name">Baby name / identification</Label>
                  <Input
                    id="nb-name"
                    onChange={(event) => setName(event.target.value)}
                    required
                    value={name}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="nb-dob">Date of birth</Label>
                    <Input
                      id="nb-dob"
                      max={new Date().toISOString().slice(0, 10)}
                      onChange={(event) => setBirthDate(event.target.value)}
                      required
                      type="date"
                      value={birthDate}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="nb-bweight">Birth weight (kg)</Label>
                    <Input
                      id="nb-bweight"
                      min="0.1"
                      onChange={(event) => setBirthWeight(event.target.value)}
                      step="0.01"
                      type="number"
                      value={birthWeight}
                    />
                  </div>
                </div>
              </>
            )}

            {editing && (
              <div className="space-y-3">
                <div className="rounded-xl border border-[color-mix(in_oklch,var(--primary)_22%,transparent)] bg-[var(--primary-soft)] p-3.5 text-sm font-semibold text-[var(--primary)]">
                  {name} · {editing.motherName}
                </div>
                <Card className="p-3.5">
                  <CardTitle className="text-xs uppercase tracking-wider text-[var(--muted-foreground)]">
                    Check-up history
                  </CardTitle>
                  <CardDescription className="mt-1">
                    {checkupsError ? (
                      <span className="text-[var(--destructive)]">{checkupsError}</span>
                    ) : checkups.length === 0 ? (
                      "No prior check-up entries."
                    ) : (
                      <ul className="mt-2 max-h-36 space-y-1.5 overflow-y-auto">
                        {checkups.map((checkup) => (
                          <li
                            className="border-t border-[var(--border)] pt-1.5 font-mono text-xs text-[var(--foreground)]"
                            key={checkup.id}
                          >
                            {formatRecordDate(checkup.values.recordedAt)} ·{" "}
                            {text(checkup.values.currentWeightKg, "—")} kg ·{" "}
                            {text(checkup.values.temperatureC, "—")}°C ·{" "}
                            {text(checkup.values.respiratoryRate, "—")}/min
                          </li>
                        ))}
                      </ul>
                    )}
                  </CardDescription>
                </Card>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="nb-priority">Staff-assigned follow-up priority</Label>
              <Select
                id="nb-priority"
                onChange={(event) => setFollowUpPriority(event.target.value)}
                value={followUpPriority}
              >
                <option value="needs_review">Needs review</option>
                <option value="routine">Routine follow-up</option>
                <option value="attention">Priority follow-up</option>
                <option value="urgent">Urgent staff follow-up</option>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="nb-weight">Current weight (kg)</Label>
                <Input
                  id="nb-weight"
                  min="0.1"
                  onChange={(event) => setWeight(event.target.value)}
                  step="0.01"
                  type="number"
                  value={weight}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="nb-temp">Temperature (°C)</Label>
                <Input
                  id="nb-temp"
                  max="45"
                  min="30"
                  onChange={(event) => setTemperature(event.target.value)}
                  step="0.1"
                  type="number"
                  value={temperature}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="nb-rr">Resp. rate (breaths/min)</Label>
                <Input
                  id="nb-rr"
                  min="1"
                  onChange={(event) => setRespiratoryRate(event.target.value)}
                  type="number"
                  value={respiratoryRate}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="nb-kmc">KMC today (hours)</Label>
                <Input
                  id="nb-kmc"
                  max="24"
                  min="0"
                  onChange={(event) => setKmcHours(event.target.value)}
                  step="0.5"
                  type="number"
                  value={kmcHours}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="nb-feeding">Feeding</Label>
                <Select
                  id="nb-feeding"
                  onChange={(event) => setFeeding(event.target.value)}
                  value={feeding}
                >
                  <option value="exclusive_breastfeeding">Breastfeeding</option>
                  <option value="mixed_feeding">Mixed feeding</option>
                  <option value="formula">Formula</option>
                  <option value="not_assessed">Not assessed</option>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="nb-cord">Cord status</Label>
                <Select
                  id="nb-cord"
                  onChange={(event) => setCordStatus(event.target.value)}
                  value={cordStatus}
                >
                  <option value="normal">Normal</option>
                  <option value="needs_review">Needs review</option>
                  <option value="not_assessed">Not assessed</option>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="nb-imm">Newborn immunizations</Label>
              <Select
                id="nb-imm"
                onChange={(event) => setImmunizationStatus(event.target.value)}
                value={immunizationStatus}
              >
                <option value="not_recorded">Not recorded</option>
                <option value="due">Due / follow-up needed</option>
                <option value="bcg_opv0_recorded">BCG and OPV-0 recorded</option>
                <option value="review_required">Review immunization card</option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="nb-notes">Care notes</Label>
              <Textarea
                id="nb-notes"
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

            <div className="flex gap-2 pt-2">
              <Button
                className="flex-1"
                onClick={() => {
                  setFormOpen(false);
                  resetForm();
                }}
                type="button"
                variant="secondary"
              >
                Cancel
              </Button>
              <Button
                className="flex-1"
                disabled={isSaving || (!editing && mothers.length === 0)}
                type="submit"
              >
                {isSaving ? "Saving…" : editing ? "Save check-up" : "Register baby"}
              </Button>
            </div>
          </form>
        </SheetContent>
      </Sheet>
    </section>
  );
}

function Metric({
  label,
  value,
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
      <p className="mt-2.5 text-2xl font-bold text-[var(--foreground)] bh-tabular">{value}</p>
    </Card>
  );
}

function text(value: unknown, fallback = ""): string {
  return typeof value === "string" || typeof value === "number" ? String(value) : fallback;
}

function asNumberText(value: unknown): string {
  return typeof value === "number" ? String(value) : "";
}

function optionalNumber(value: string): number | null {
  if (!value.trim()) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function ageDays(value: unknown): number | null {
  const date =
    value instanceof Date
      ? value
      : value && typeof value === "object" && "toDate" in value &&
          typeof value.toDate === "function"
        ? value.toDate()
        : null;
  if (!date) return null;
  return Math.max(0, Math.floor((Date.now() - date.getTime()) / 86_400_000));
}

function formatRecordDate(value: unknown): string {
  const date =
    value instanceof Date
      ? value
      : value && typeof value === "object" && "toDate" in value &&
          typeof value.toDate === "function"
        ? value.toDate()
        : null;
  return date ? date.toLocaleString() : "Time not recorded";
}

function nextNewbornMilestone(age: number): string {
  const milestone = [1, 3, 7, 28].find((day) => day >= age);
  return milestone ? `Milestone check: day ${milestone}` : "First 28-day period complete";
}

function downloadCsv(filename: string, rows: string[][]) {
  const csv = rows
    .map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(","))
    .join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
