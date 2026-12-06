"use client";

import { useMemo, useState } from "react";
import { Activity, DocumentText, SearchNormal1, TickCircle } from "iconsax-reactjs";
import { successMessage } from "@/lib/success-message";
import { auth } from "@/lib/firebase";
import type { MotherProfile } from "@/lib/care-data";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";

type Props = { mothers: MotherProfile[] };
type Action = "vitals" | "kick" | "iron" | "danger";

function today() {
  return new Date().toISOString().slice(0, 10);
}

export function EnterRecord({ mothers }: Props) {
  const [query, setQuery] = useState("");
  const [motherUid, setMotherUid] = useState("");
  const [action, setAction] = useState<Action>("vitals");
  const [day, setDay] = useState(today);
  const [systolic, setSystolic] = useState("");
  const [diastolic, setDiastolic] = useState("");
  const [kicks, setKicks] = useState("0");
  const [amount, setAmount] = useState("1");
  const [taken, setTaken] = useState("true");
  const [sign, setSign] = useState("Bleeding");
  const [description, setDescription] = useState("");
  const [severity, setSeverity] = useState("urgent");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);

  const filteredMothers = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return mothers.filter(
      (mother) =>
        !normalized ||
        [mother.fullName, mother.phone, mother.village]
          .join(" ")
          .toLowerCase()
          .includes(normalized),
    );
  }, [mothers, query]);
  const selectedMother = mothers.find((mother) => mother.uid === motherUid);

  async function save() {
    setError("");
    setNotice("");
    if (!selectedMother) {
      setError("Select a mother first.");
      return;
    }
    const user = auth.currentUser;
    if (!user) {
      setError("Sign in again before entering a record.");
      return;
    }
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        motherUid,
        action,
        day,
        sign,
        description,
        severity,
        systolic: systolic ? Number(systolic) : null,
        diastolic: diastolic ? Number(diastolic) : null,
        kicks: Number(kicks),
        amount: Number(amount),
        taken: taken === "true",
      };
      const response = await fetch("/api/mother-records", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${await user.getIdToken()}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
      const result = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) throw new Error(result?.error ?? "Could not save the record.");
      const msg = `${action === "danger" ? "Danger sign" : "Health record"} saved for ${selectedMother.fullName}.`;
      setNotice(msg);
      successMessage(msg);
      setDescription("");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save the record.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-[var(--foreground)]">Record care</h2>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          Record the same daily maternal health activities available in the mobile app.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(260px,0.8fr)_minmax(0,1.4fr)] items-start">
        <Card className="overflow-hidden">
          <CardHeader className="border-b border-[var(--border)] space-y-3">
            <CardTitle>Select mother</CardTitle>
            <div className="relative">
              <SearchNormal1
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)]"
              />
              <Input
                aria-label="Search mothers"
                className="pl-9"
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search name or phone…"
                value={query}
              />
            </div>
          </CardHeader>
          <div className="max-h-[55vh] overflow-y-auto divide-y divide-[var(--border)]">
            {filteredMothers.map((mother) => {
              const active = mother.uid === motherUid;
              return (
                <button
                  className={`flex w-full items-center justify-between px-4 py-3 text-left transition-colors cursor-pointer ${
                    active
                      ? "bg-[var(--primary-soft)] text-[var(--primary)]"
                      : "hover:bg-[var(--muted)]"
                  }`}
                  key={mother.uid}
                  onClick={() => setMotherUid(mother.uid)}
                  type="button"
                >
                  <div className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-[var(--foreground)]">
                      {mother.fullName}
                    </span>
                    <span className="block truncate font-mono text-xs text-[var(--muted-foreground)]">
                      {mother.phone || mother.village || "No contact recorded"}
                    </span>
                  </div>
                  {active && <TickCircle size={16} variant="Bold" className="shrink-0 text-[var(--primary)]" />}
                </button>
              );
            })}
          </div>
        </Card>

        <Card>
          <CardHeader className="border-b border-[var(--border)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--primary-soft)] text-[var(--primary)]">
                  <DocumentText size={18} variant="Bulk" />
                </span>
                <div>
                  <CardTitle>Clinical entry</CardTitle>
                  <CardDescription>
                    {selectedMother
                      ? `Recording for ${selectedMother.fullName}`
                      : "Choose a mother from the left list first"}
                  </CardDescription>
                </div>
              </div>
              {selectedMother && (
                <Badge variant="default">
                  <Activity size={12} />
                  {selectedMother.maternalStatus === "baby" ? "Postnatal" : "Expecting"}
                </Badge>
              )}
            </div>
          </CardHeader>

          <CardContent className="pt-5 space-y-5">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["vitals", "Blood pressure & kicks"],
                  ["kick", "Add kick count"],
                  ["iron", "Iron & folic"],
                  ["danger", "Danger sign"],
                ] as const
              ).map(([value, label]) => (
                <Button
                  key={value}
                  onClick={() => setAction(value)}
                  size="sm"
                  type="button"
                  variant={
                    action === value
                      ? value === "danger"
                        ? "destructive"
                        : "default"
                      : "secondary"
                  }
                >
                  {label}
                </Button>
              ))}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="rec-day">Date</Label>
                <Input
                  id="rec-day"
                  onChange={(event) => setDay(event.target.value)}
                  type="date"
                  value={day}
                />
              </div>

              {action === "vitals" && (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="rec-sys">Systolic BP (mmHg)</Label>
                    <Input
                      id="rec-sys"
                      inputMode="numeric"
                      onChange={(event) => setSystolic(event.target.value)}
                      placeholder="e.g. 120"
                      value={systolic}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="rec-dia">Diastolic BP (mmHg)</Label>
                    <Input
                      id="rec-dia"
                      inputMode="numeric"
                      onChange={(event) => setDiastolic(event.target.value)}
                      placeholder="e.g. 80"
                      value={diastolic}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="rec-kicks">Total kicks today</Label>
                    <Input
                      id="rec-kicks"
                      inputMode="numeric"
                      onChange={(event) => setKicks(event.target.value)}
                      value={kicks}
                    />
                  </div>
                </>
              )}

              {action === "kick" && (
                <div className="space-y-1.5">
                  <Label htmlFor="rec-amount">Kicks to add</Label>
                  <Input
                    id="rec-amount"
                    inputMode="numeric"
                    min="1"
                    onChange={(event) => setAmount(event.target.value)}
                    type="number"
                    value={amount}
                  />
                </div>
              )}

              {action === "iron" && (
                <div className="space-y-1.5">
                  <Label htmlFor="rec-iron">Medication status</Label>
                  <Select
                    id="rec-iron"
                    onChange={(event) => setTaken(event.target.value)}
                    value={taken}
                  >
                    <option value="true">Taken</option>
                    <option value="false">Not taken</option>
                  </Select>
                </div>
              )}

              {action === "danger" && (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="rec-sign">Danger sign</Label>
                    <Select
                      id="rec-sign"
                      onChange={(event) => setSign(event.target.value)}
                      value={sign}
                    >
                      <option>Bleeding</option>
                      <option>Severe Headache</option>
                      <option>Baby Not Moving</option>
                      <option>High Fever</option>
                      <option>Severe abdominal pain</option>
                      <option>Reduced fetal movement</option>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="rec-sev">Severity</Label>
                    <Select
                      id="rec-sev"
                      onChange={(event) => setSeverity(event.target.value)}
                      value={severity}
                    >
                      <option value="urgent">Urgent</option>
                      <option value="emergency">Emergency</option>
                      <option value="moderate">Moderate</option>
                    </Select>
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="rec-desc">Description</Label>
                    <Textarea
                      id="rec-desc"
                      maxLength={500}
                      onChange={(event) => setDescription(event.target.value)}
                      required
                      rows={4}
                      value={description}
                    />
                  </div>
                </>
              )}
            </div>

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

            <Button
              disabled={saving}
              onClick={() => void save()}
              type="button"
              variant={action === "danger" ? "destructive" : "default"}
            >
              {saving ? "Saving…" : "Save record"}
            </Button>
          </CardContent>
        </Card>
      </div>
    </section>
  );
}
