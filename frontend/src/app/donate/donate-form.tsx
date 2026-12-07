"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const AMOUNTS = [10_000, 25_000, 50_000, 100_000];

export function DonateForm() {
  const [amount, setAmount] = useState(25_000);
  const [custom, setCustom] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const total = custom ? Number(custom) : amount;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/revenue/donate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amountUgx: total, name, email, phone }),
      });
      const result = (await response.json().catch(() => null)) as { link?: string; error?: string } | null;
      if (!response.ok || !result?.link) throw new Error(result?.error ?? "Could not start the payment.");
      window.location.assign(result.link);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not start the payment.");
      setBusy(false);
    }
  }

  const label = "flex flex-col gap-1.5 text-[13px] font-medium text-[var(--ds-fg-primary)]";

  return (
    <form
      className="space-y-5 rounded-[16px] border border-[var(--ds-border)] bg-[var(--ds-bg-surface)] p-6"
      onSubmit={(event) => void submit(event)}
    >
      <fieldset>
        <legend className="mb-2 text-[13px] font-medium text-[var(--ds-fg-primary)]">Amount</legend>
        <div className="grid grid-cols-2 gap-2">
          {AMOUNTS.map((value) => (
            <button
              aria-pressed={!custom && amount === value}
              className={`h-11 cursor-pointer rounded-[8px] border text-sm font-semibold tabular-nums transition-colors ${
                !custom && amount === value
                  ? "border-[var(--ds-brand-primary)] bg-[var(--ds-brand-tint)] text-[var(--ds-brand-deep)]"
                  : "border-[var(--ds-border)] text-[var(--ds-fg-primary)] hover:bg-[var(--ds-bg-canvas)]"
              }`}
              key={value}
              onClick={() => {
                setAmount(value);
                setCustom("");
              }}
              type="button"
            >
              UGX {value.toLocaleString()}
            </button>
          ))}
        </div>
      </fieldset>
      <label className={label}>
        Other amount (UGX)
        <Input inputMode="numeric" min={5000} onChange={(event) => setCustom(event.target.value)} placeholder="Minimum 5,000" type="number" value={custom} />
      </label>
      <label className={label}>
        Your name
        <Input autoComplete="name" onChange={(event) => setName(event.target.value)} required value={name} />
      </label>
      <label className={label}>
        Email for your receipt
        <Input autoComplete="email" onChange={(event) => setEmail(event.target.value)} required type="email" value={email} />
      </label>
      <label className={label}>
        Phone (for mobile money, optional)
        <Input autoComplete="tel" onChange={(event) => setPhone(event.target.value)} placeholder="07XX XXX XXX" type="tel" value={phone} />
      </label>
      {error && (
        <p className="rounded-[8px] bg-[var(--ds-emergency-bg)] p-3 text-sm text-[var(--ds-emergency)]" role="alert">
          {error}
        </p>
      )}
      <Button className="h-11 w-full" disabled={busy || !(total >= 5000)} type="submit">
        {busy ? "Opening secure checkout…" : `Donate UGX ${(total || 0).toLocaleString()}`}
      </Button>
      <p className="text-center text-xs text-[var(--ds-fg-secondary)]">
        Paid securely through Flutterwave with MTN MoMo, Airtel Money or card.
      </p>
    </form>
  );
}
