"use client";

import { useEffect, useState, type FormEvent } from "react";
import { UserAdd } from "iconsax-reactjs";
import { auth } from "@/lib/firebase";
import { successMessage } from "@/lib/success-message";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Label, Select } from "@/components/ui/input";

type MidwifeOption = {
  uid: string;
  fullName: string;
  phone: string;
  facilityName: string;
};

export function MotherRegistrationDialog({
  open,
  onOpenChange,
  facility,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  facility: string;
}) {
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    fullName: "",
    email: "",
    age: "",
    village: "",
    phone: "",
    language: "Luganda",
    maternalStatus: "expecting",
    pregnancyStage: "4 - 6 Mo",
    parity: "First Baby (1st)",
    midwifeUid: "",
  });
  const [conditions, setConditions] = useState<string[]>(["None"]);
  const [midwives, setMidwives] = useState<MidwifeOption[]>([]);
  const conditionOptions = ["None", "High BP", "Anemia", "Other"];

  useEffect(() => {
    if (!open) return;
    let active = true;
    const loadMidwives = async () => {
      const user = auth.currentUser;
      if (!user) return;
      try {
        const token = await user.getIdToken();
        const response = await fetch("/api/midwives", {
          headers: { Authorization: `Bearer ${token}` },
        });
        const payload = (await response.json()) as {
          midwives?: MidwifeOption[];
          error?: string;
        };
        if (!response.ok) {
          throw new Error(payload.error ?? "Could not load midwives.");
        }
        if (active) setMidwives(payload.midwives ?? []);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Could not load midwives.");
        }
      }
    };
    void loadMidwives();
    return () => {
      active = false;
    };
  }, [open]);

  function toggleCondition(condition: string) {
    setConditions((current) => {
      if (condition === "None") return ["None"];
      const selected = current.filter((value) => value !== "None");
      const updated = selected.includes(condition)
        ? selected.filter((value) => value !== condition)
        : [...selected, condition];
      return updated.length ? updated : ["None"];
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const user = auth.currentUser;
    if (!user) {
      setError("Sign in with an approved staff account to register a mother.");
      return;
    }

    setIsSaving(true);
    setError("");
    try {
      const token = await user.getIdToken();
      const response = await fetch("/api/mothers", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...form,
          age: Number(form.age),
          pregnancyStage: form.maternalStatus === "expecting" ? form.pregnancyStage : "",
          conditions,
        }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(payload.error ?? "Could not register the mother.");
      }

      successMessage("Mother profile created. No sign-in account was created.");
      setForm({
        fullName: "",
        email: "",
        age: "",
        village: "",
        phone: "",
        language: "Luganda",
        maternalStatus: "expecting",
        pregnancyStage: "4 - 6 Mo",
        parity: "First Baby (1st)",
        midwifeUid: "",
      });
      setConditions(["None"]);
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not register the mother.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--primary-soft)] text-[var(--primary)]">
              <UserAdd size={20} variant="Bulk" />
            </span>
            <div>
              <DialogTitle>Register mother</DialogTitle>
              <DialogDescription>
                Create a maternal care profile for a mother without a smartphone (no login account created).
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {error && (
          <p
            role="alert"
            className="rounded-xl bg-[var(--destructive-soft)] p-3 text-sm text-[var(--destructive)]"
          >
            {error}
          </p>
        )}

        <form className="space-y-5" onSubmit={handleSubmit}>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="reg-name">Full name</Label>
              <Input
                autoComplete="name"
                id="reg-name"
                maxLength={120}
                onChange={(event) =>
                  setForm((current) => ({ ...current, fullName: event.target.value }))
                }
                required
                value={form.fullName}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reg-age">Age</Label>
              <Input
                id="reg-age"
                max={120}
                min={10}
                onChange={(event) =>
                  setForm((current) => ({ ...current, age: event.target.value }))
                }
                required
                type="number"
                value={form.age}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reg-village">Village</Label>
              <Input
                id="reg-village"
                maxLength={120}
                onChange={(event) =>
                  setForm((current) => ({ ...current, village: event.target.value }))
                }
                required
                value={form.village}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reg-phone">Phone (Uganda)</Label>
              <div className="flex h-10 overflow-hidden rounded-lg border border-[var(--input)] bg-[var(--card)] focus-within:border-[var(--primary)] focus-within:ring-2 focus-within:ring-[var(--ring)]">
                <span className="flex items-center border-r border-[var(--border)] bg-[var(--muted)] px-3 font-mono text-xs font-semibold text-[var(--muted-foreground)]">
                  +256
                </span>
                <input
                  className="min-w-0 flex-1 bg-transparent px-3 text-sm font-mono text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none"
                  id="reg-phone"
                  inputMode="numeric"
                  maxLength={9}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      phone: event.target.value.replace(/\D/g, ""),
                    }))
                  }
                  pattern="[0-9]{9}"
                  placeholder="7XXXXXXXX"
                  required
                  value={form.phone}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reg-email">Email (optional)</Label>
              <Input
                autoComplete="email"
                id="reg-email"
                onChange={(event) =>
                  setForm((current) => ({ ...current, email: event.target.value }))
                }
                type="email"
                value={form.email}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reg-lang">Preferred SMS language</Label>
              <Select
                id="reg-lang"
                onChange={(event) =>
                  setForm((current) => ({ ...current, language: event.target.value }))
                }
                value={form.language}
              >
                {["Luganda", "English", "Swahili"].map((language) => (
                  <option key={language} value={language}>
                    {language}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reg-status">Maternal status</Label>
              <Select
                id="reg-status"
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    maternalStatus: event.target.value,
                    pregnancyStage:
                      event.target.value === "expecting"
                        ? current.pregnancyStage || "4 - 6 Mo"
                        : "",
                  }))
                }
                value={form.maternalStatus}
              >
                <option value="expecting">Expecting</option>
                <option value="baby">Newborn baby</option>
              </Select>
            </div>

            {form.maternalStatus === "expecting" && (
              <div className="space-y-1.5">
                <Label htmlFor="reg-stage">Pregnancy stage</Label>
                <Select
                  id="reg-stage"
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      pregnancyStage: event.target.value,
                    }))
                  }
                  value={form.pregnancyStage}
                >
                  {["1 - 3 Mo", "4 - 6 Mo", "7 - 9 Mo"].map((stage) => (
                    <option key={stage} value={stage}>
                      {stage}
                    </option>
                  ))}
                </Select>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="reg-parity">Number of births (parity)</Label>
              <Select
                id="reg-parity"
                onChange={(event) =>
                  setForm((current) => ({ ...current, parity: event.target.value }))
                }
                value={form.parity}
              >
                <option value="First Baby (1st)">First Baby (1st)</option>
                <option value="2nd or More">2nd or More</option>
              </Select>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="reg-midwife">Assigned midwife (optional)</Label>
              <Select
                id="reg-midwife"
                onChange={(event) =>
                  setForm((current) => ({ ...current, midwifeUid: event.target.value }))
                }
                value={form.midwifeUid}
              >
                <option value="">No midwife assigned</option>
                {midwives.map((midwife) => (
                  <option key={midwife.uid} value={midwife.uid}>
                    {midwife.fullName}
                    {midwife.facilityName ? ` · ${midwife.facilityName}` : ""}
                  </option>
                ))}
              </Select>
              {midwives.length === 0 && (
                <span className="block text-xs text-[var(--muted-foreground)]">
                  No active midwives are currently listed.
                </span>
              )}
            </div>

            {form.midwifeUid && (
              <div className="space-y-1.5">
                <Label>Midwife phone number</Label>
                <Input
                  readOnly
                  className="bg-[var(--muted)] font-mono"
                  value={
                    midwives.find((midwife) => midwife.uid === form.midwifeUid)?.phone ??
                    "Phone not recorded"
                  }
                />
              </div>
            )}
          </div>

          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
              Known health conditions
            </legend>
            <div className="flex flex-wrap gap-2">
              {conditionOptions.map((condition) => {
                const checked = conditions.includes(condition);
                return (
                  <label
                    className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                      checked
                        ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]"
                        : "border-[var(--border)] bg-[var(--muted)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                    }`}
                    key={condition}
                  >
                    <input
                      checked={checked}
                      className="sr-only"
                      onChange={() => toggleCondition(condition)}
                      type="checkbox"
                    />
                    {condition}
                  </label>
                );
              })}
            </div>
          </fieldset>

          <DialogFooter className="items-center sm:justify-between">
            <p className="text-xs text-[var(--muted-foreground)]">
              Facility recorded: <strong className="text-[var(--foreground)]">{facility || "Not assigned"}</strong>
            </p>
            <div className="flex gap-2">
              <Button
                onClick={() => onOpenChange(false)}
                type="button"
                variant="secondary"
              >
                Cancel
              </Button>
              <Button disabled={isSaving} type="submit">
                {isSaving ? "Saving profile…" : "Save mother profile"}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
