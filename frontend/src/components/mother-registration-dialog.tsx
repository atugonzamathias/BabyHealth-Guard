"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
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
  const [step, setStep] = useState(0);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [confirmPasswordError, setConfirmPasswordError] = useState("");
  const stepContentRef = useRef<HTMLDivElement>(null);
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

  function nextStep() {
    const controls = Array.from(
      stepContentRef.current?.querySelectorAll<HTMLInputElement | HTMLSelectElement>(
        "input, select",
      ) ?? [],
    ).filter((control) => control.type !== "checkbox");
    const invalidControl = controls.find((control) => !control.checkValidity());
    if (invalidControl) {
      invalidControl.reportValidity();
      return;
    }
    setError("");
    setStep((current) => Math.min(current + 1, 2));
  }

  function changeDialogState(nextOpen: boolean) {
    if (!nextOpen) {
      setStep(0);
      setPassword("");
      setConfirmPassword("");
      setPasswordError("");
      setConfirmPasswordError("");
      setError("");
    }
    onOpenChange(nextOpen);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step < 2) {
      nextStep();
      return;
    }

    const policyError = password.length < 8
      ? "Use at least 8 characters"
      : !/[A-Z]/.test(password)
        ? "Include at least one uppercase letter"
        : !/[a-z]/.test(password)
          ? "Include at least one lowercase letter"
          : !/\d/.test(password)
            ? "Include at least one number"
            : !/[^A-Za-z0-9]/.test(password)
              ? "Include at least one special character"
              : password.trim() !== password
                ? "Password cannot start or end with a space"
                : "";
    if (policyError || !confirmPassword || confirmPassword !== password) {
      setPasswordError(policyError);
      setConfirmPasswordError(
        !confirmPassword
          ? "Please confirm your password"
          : confirmPassword !== password
            ? "Passwords do not match"
            : "",
      );
      setError("Please correct the highlighted account fields.");
      return;
    }

    setError("");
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
          password,
          age: Number(form.age),
          pregnancyStage: form.maternalStatus === "expecting" ? form.pregnancyStage : "",
          conditions,
        }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(payload.error ?? "Could not register the mother.");
      }

      successMessage("Mother account and profile created successfully.");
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
      setPassword("");
      setConfirmPassword("");
      setStep(0);
      changeDialogState(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not register the mother.");
    } finally {
      setIsSaving(false);
    }
  }

  const steps = ["Personal", "Health", "Account"];

  return (
    <Dialog open={open} onOpenChange={changeDialogState}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--primary-soft)] text-[var(--primary)]">
              <UserAdd size={20} variant="Bulk" />
            </span>
            <div>
              <DialogTitle>Register mother</DialogTitle>
              <DialogDescription>
                Create a mother profile and secure sign-in account in three steps.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div aria-label="Registration progress" className="space-y-2">
          <div
            aria-valuemax={3}
            aria-valuemin={1}
            aria-valuenow={step + 1}
            className="h-2 overflow-hidden rounded-full bg-[var(--muted)]"
            role="progressbar"
          >
            <div
              className="h-full rounded-full bg-[var(--primary)] transition-all"
              style={{ width: `${((step + 1) / steps.length) * 100}%` }}
            />
          </div>
          <p className="text-center text-xs font-medium text-[var(--muted-foreground)]">
            Step {step + 1} of {steps.length}
          </p>
          <div className="grid grid-cols-3 gap-2">
            {steps.map((label, index) => (
              <div
                aria-current={index === step ? "step" : undefined}
                className={`rounded-lg px-2 py-2 text-center text-xs font-semibold ${
                  index === step
                    ? "bg-[var(--primary-soft)] text-[var(--primary)]"
                    : "bg-[var(--muted)] text-[var(--muted-foreground)]"
                }`}
                key={label}
              >
                {index + 1}. {label}
              </div>
            ))}
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-xl bg-[var(--destructive-soft)] p-3 text-sm text-[var(--destructive)]"
          >
            {error}
          </p>
        )}

        <form className="space-y-5" onSubmit={handleSubmit}>
          <div className="max-h-[48vh] overflow-y-auto px-1" ref={stepContentRef}>
            {step === 0 && (
              <section aria-label="Personal details" className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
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
              </section>
            )}

            {step === 1 && (
              <section aria-label="Pregnancy and health" className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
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
                      <Label htmlFor="reg-midwife-phone">Midwife phone number</Label>
                      <Input
                        id="reg-midwife-phone"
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
                <p className="text-xs text-[var(--muted-foreground)]">
                  Facility recorded:{" "}
                  <strong className="text-[var(--foreground)]">{facility || "Not assigned"}</strong>
                </p>
              </section>
            )}

            {step === 2 && (
              <section aria-label="Account security" className="mx-auto max-w-lg space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="reg-email">Email</Label>
                  <Input
                    autoComplete="email"
                    id="reg-email"
                    maxLength={254}
                    onChange={(event) =>
                      setForm((current) => ({ ...current, email: event.target.value }))
                    }
                    required
                    type="email"
                    value={form.email}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="reg-password">Password</Label>
                  <div className="flex gap-2">
                    <Input
                      autoComplete="new-password"
                      className="flex-1"
                      id="reg-password"
                      onChange={(event) => {
                        setPassword(event.target.value);
                        setPasswordError("");
                        setConfirmPasswordError("");
                      }}
                      required
                      type={showPassword ? "text" : "password"}
                      value={password}
                    />
                    <Button
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      onClick={() => setShowPassword((current) => !current)}
                      type="button"
                      variant="outline"
                    >
                      {showPassword ? "Hide" : "Show"}
                    </Button>
                  </div>
                  {passwordError ? (
                    <p className="text-xs text-[var(--destructive)]">{passwordError}</p>
                  ) : (
                    <p className="text-xs text-[var(--muted-foreground)]">
                      Use 8 or more characters with uppercase, lowercase, a number, and a symbol.
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="reg-confirm-password">Confirm password</Label>
                  <div className="flex gap-2">
                    <Input
                      autoComplete="new-password"
                      className="flex-1"
                      id="reg-confirm-password"
                      onChange={(event) => {
                        setConfirmPassword(event.target.value);
                        setConfirmPasswordError("");
                      }}
                      required
                      type={showConfirmPassword ? "text" : "password"}
                      value={confirmPassword}
                    />
                    <Button
                      aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                      onClick={() => setShowConfirmPassword((current) => !current)}
                      type="button"
                      variant="outline"
                    >
                      {showConfirmPassword ? "Hide" : "Show"}
                    </Button>
                  </div>
                  {confirmPasswordError && (
                    <p className="text-xs text-[var(--destructive)]">{confirmPasswordError}</p>
                  )}
                </div>
              </section>
            )}
          </div>

          <DialogFooter className="items-center sm:justify-between">
            <div className="flex gap-2">
              <Button
                disabled={isSaving}
                onClick={() => changeDialogState(false)}
                type="button"
                variant="secondary"
              >
                Cancel
              </Button>
              {step > 0 && (
                <Button
                  disabled={isSaving}
                  onClick={() => {
                    setError("");
                    setStep((current) => current - 1);
                  }}
                  type="button"
                  variant="outline"
                >
                  Back
                </Button>
              )}
            </div>
            {step < 2 ? (
              <Button disabled={isSaving} onClick={nextStep} type="button">
                Next
              </Button>
            ) : (
              <Button disabled={isSaving} type="submit">
                {isSaving ? "Creating account…" : "Register mother"}
              </Button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
