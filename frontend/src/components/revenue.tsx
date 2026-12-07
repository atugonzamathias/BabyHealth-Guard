"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Copy, DocumentDownload, Refresh } from "iconsax-reactjs";
import { auth } from "@/lib/firebase";
import type { MotherProfile } from "@/lib/care-data";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/* ------------------------------------------------------------------ */
/* Data                                                                */
/* ------------------------------------------------------------------ */

type PlanId = "starter" | "clinic" | "district";
type Plan = { name: string; priceUgx: number; mothers: number | null; smsPerMonth: number; summary: string };

type Facility = {
  id: string;
  name: string;
  plan: PlanId;
  status: "free" | "active" | "expired" | "sponsored";
  sponsor: string | null;
  currentPeriodEnd: string | null;
  mothers: number;
  motherLimit: number | null;
};

type Funder = {
  id: string;
  name: string;
  type: "government" | "ngo" | "grant";
  amountUgx: number;
  receivedUgx: number;
  startDate: string;
  endDate: string;
  facilityIds: string[];
  reference: string;
  notes: string;
  current: boolean;
};

type Voucher = {
  code: string;
  motherName: string;
  facilityName: string;
  type: string;
  amountUgx: number;
  status: "issued" | "redeemed" | "cancelled";
  createdAt: string | null;
};

type Payment = {
  id: string;
  kind: string;
  status: string;
  amountUgx: number;
  label: string;
  createdAt: string | null;
};

type RevenueData = {
  paymentsConfigured: boolean;
  plans: Record<PlanId, Plan>;
  voucherTypes: Record<string, { label: string; amountUgx: number }>;
  facilities: Facility[];
  funders: Funder[];
  fund: { balanceUgx: number; totalDonatedUgx: number };
  vouchers: Voucher[];
  payments: Payment[];
  totals: {
    monthlyRecurringUgx: number;
    collectedLast30DaysUgx: number;
    contractValueUgx: number;
    grantValueUgx: number;
  };
};

async function authedFetch(path: string, init?: RequestInit): Promise<Response> {
  const user = auth.currentUser;
  if (!user) throw new Error("Sign in again to continue.");
  const token = await user.getIdToken();
  return fetch(path, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
}

async function sendJson<T>(path: string, method: string, body?: unknown): Promise<T> {
  const response = await authedFetch(path, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const result = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok) throw new Error(result?.error ?? "The request could not be completed.");
  return result as T;
}

function useRevenue() {
  const [data, setData] = useState<RevenueData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setData(await sendJson<RevenueData>("/api/admin/revenue", "GET"));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load revenue data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void reload(), 0);
    return () => window.clearTimeout(timer);
  }, [reload]);

  return { data, error, loading, reload };
}

/* ------------------------------------------------------------------ */
/* Shared pieces                                                       */
/* ------------------------------------------------------------------ */

export function formatUgx(value: number): string {
  return `UGX ${Math.round(value).toLocaleString("en-UG")}`;
}

function formatDate(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-UG", { day: "numeric", month: "short", year: "numeric" });
}

const fieldLabel = "flex flex-col gap-1.5 text-[13px] font-medium text-[var(--ds-fg-primary)]";
const selectClass =
  "h-10 rounded-[8px] border border-[var(--ds-border)] bg-[var(--ds-bg-surface)] px-3 text-sm text-[var(--ds-fg-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]";

function PageHeader({
  title,
  description,
  onRefresh,
  loading,
  actions,
}: {
  title: string;
  description: string;
  onRefresh: () => void;
  loading: boolean;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold text-[var(--ds-fg-primary)]">{title}</h1>
        <p className="mt-1 max-w-2xl text-sm text-[var(--ds-fg-secondary)]">{description}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {actions}
        <Button disabled={loading} onClick={onRefresh} type="button" variant="outline">
          <Refresh size={16} />
          {loading ? "Refreshing…" : "Refresh"}
        </Button>
      </div>
    </div>
  );
}

function Panel({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="min-w-0 rounded-[12px] border border-[var(--ds-border)] bg-[var(--ds-bg-surface)] p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-[var(--ds-fg-primary)]">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-[12px] border border-[var(--ds-border)] bg-[var(--ds-bg-surface)] p-5">
      <p className="text-[13px] font-medium text-[var(--ds-fg-secondary)]">{label}</p>
      <p className="mt-2 text-2xl font-bold text-[var(--ds-fg-primary)] tabular-nums">{value}</p>
      {hint && <p className="mt-1 text-xs text-[var(--ds-fg-secondary)]">{hint}</p>}
    </div>
  );
}

const PILL_TONES: Record<string, string> = {
  active: "bg-[var(--ds-success-bg)] text-[var(--ds-success)]",
  paid: "bg-[var(--ds-success-bg)] text-[var(--ds-success)]",
  redeemed: "bg-[var(--ds-success-bg)] text-[var(--ds-success)]",
  sponsored: "bg-[var(--ds-brand-tint)] text-[var(--ds-brand-deep)]",
  issued: "bg-[var(--ds-brand-tint)] text-[var(--ds-brand-deep)]",
  current: "bg-[var(--ds-brand-tint)] text-[var(--ds-brand-deep)]",
  pending: "bg-[var(--ds-warning-bg)] text-[var(--ds-warning)]",
  expired: "bg-[var(--ds-warning-bg)] text-[var(--ds-warning)]",
  failed: "bg-[var(--ds-emergency-bg)] text-[var(--ds-emergency)]",
  cancelled: "bg-[var(--ds-bg-canvas)] text-[var(--ds-fg-secondary)]",
  free: "bg-[var(--ds-bg-canvas)] text-[var(--ds-fg-secondary)]",
  ended: "bg-[var(--ds-bg-canvas)] text-[var(--ds-fg-secondary)]",
};

function Pill({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex h-6 items-center rounded-full px-2.5 text-xs font-semibold capitalize ${
        PILL_TONES[status] ?? PILL_TONES.free
      }`}
    >
      {status}
    </span>
  );
}

function Notice({ tone, children }: { tone: "error" | "success" | "info"; children: ReactNode }) {
  const tones = {
    error: "bg-[var(--ds-emergency-bg)] text-[var(--ds-emergency)]",
    success: "bg-[var(--ds-success-bg)] text-[var(--ds-success)]",
    info: "bg-[var(--ds-warning-bg)] text-[var(--ds-warning)]",
  };
  return (
    <p className={`rounded-[8px] p-3.5 text-sm ${tones[tone]}`} role={tone === "error" ? "alert" : "status"}>
      {children}
    </p>
  );
}

function SimpleTable({ head, rows, empty }: { head: string[]; rows: ReactNode[][]; empty: string }) {
  if (rows.length === 0) {
    return <p className="py-6 text-center text-sm text-[var(--ds-fg-secondary)]">{empty}</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-[13px]">
        <thead>
          <tr className="border-b border-[var(--ds-border)] text-xs font-semibold text-[var(--ds-fg-secondary)]">
            {head.map((cell) => (
              <th className="px-3 py-2.5 font-semibold" key={cell}>
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr className="border-b border-[var(--ds-border)] last:border-0" key={index}>
              {row.map((cell, cellIndex) => (
                <td className="px-3 py-3 align-middle text-[var(--ds-fg-primary)]" key={cellIndex}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 1. Facility subscriptions                                           */
/* ------------------------------------------------------------------ */

export function RevenueSubscriptions() {
  const { data, error, loading, reload } = useRevenue();
  const [facilityId, setFacilityId] = useState("");
  const [months, setMonths] = useState(1);
  const [busyPlan, setBusyPlan] = useState<PlanId | null>(null);
  const [actionError, setActionError] = useState("");
  const [offline, setOffline] = useState({ facilityId: "", plan: "clinic", periodEnd: "", reference: "" });
  const [offlineMessage, setOfflineMessage] = useState("");

  const selectedFacility = facilityId || data?.facilities[0]?.id || "";

  async function checkout(plan: PlanId) {
    setBusyPlan(plan);
    setActionError("");
    try {
      const { link } = await sendJson<{ link: string }>("/api/revenue/checkout", "POST", {
        plan,
        months,
        facilityId: selectedFacility,
      });
      window.location.assign(link);
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : "Checkout failed.");
      setBusyPlan(null);
    }
  }

  async function recordOffline(event: FormEvent) {
    event.preventDefault();
    setOfflineMessage("");
    setActionError("");
    try {
      await sendJson("/api/admin/revenue/subscriptions", "PATCH", offline);
      setOfflineMessage("Payment recorded.");
      await reload();
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : "Could not record the payment.");
    }
  }

  const plans = data ? (Object.entries(data.plans) as Array<[PlanId, Plan]>) : [];

  return (
    <section className="space-y-6">
      <PageHeader
        description="Facilities pay a monthly fee for the dashboard and an SMS allowance. Pay online with MTN MoMo, Airtel Money or card. Annual plans are billed as 10 months."
        loading={loading}
        onRefresh={() => void reload()}
        title="Facility subscriptions"
      />
      {error && <Notice tone="error">{error}</Notice>}
      {actionError && <Notice tone="error">{actionError}</Notice>}
      {data && !data.paymentsConfigured && (
        <Notice tone="info">
          Online payments are off until FLUTTERWAVE_SECRET_KEY is set on the server. You can still record
          offline payments below.
        </Notice>
      )}

      {data && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat label="Monthly recurring revenue" value={formatUgx(data.totals.monthlyRecurringUgx)} />
          <Stat label="Collected, last 30 days" value={formatUgx(data.totals.collectedLast30DaysUgx)} />
          <Stat
            label="Paying facilities"
            value={String(data.facilities.filter((facility) => facility.status === "active").length)}
          />
          <Stat
            label="Sponsored facilities"
            value={String(data.facilities.filter((facility) => facility.status === "sponsored").length)}
            hint="Covered by a government, NGO or grant contract"
          />
        </div>
      )}

      <Panel
        action={
          <div className="flex flex-wrap gap-3">
            <label className={fieldLabel}>
              <span className="sr-only">Facility</span>
              <select className={selectClass} onChange={(event) => setFacilityId(event.target.value)} value={selectedFacility}>
                {data?.facilities.map((facility) => (
                  <option key={facility.id} value={facility.id}>
                    {facility.name}
                  </option>
                ))}
              </select>
            </label>
            <label className={fieldLabel}>
              <span className="sr-only">Billing period</span>
              <select className={selectClass} onChange={(event) => setMonths(Number(event.target.value))} value={months}>
                <option value={1}>Monthly</option>
                <option value={3}>3 months</option>
                <option value={6}>6 months</option>
                <option value={12}>12 months (2 free)</option>
              </select>
            </label>
          </div>
        }
        title="Plans"
      >
        <div className="grid gap-4 md:grid-cols-3">
          {plans.map(([id, plan]) => {
            const billed = months === 12 ? 10 : months;
            return (
              <div
                className={`flex flex-col gap-3 rounded-[12px] border p-5 ${
                  id === "clinic" ? "border-[var(--ds-brand-primary)]" : "border-[var(--ds-border)]"
                }`}
                key={id}
              >
                <div>
                  <p className="text-sm font-semibold text-[var(--ds-fg-primary)]">{plan.name}</p>
                  <p className="mt-1 text-xs text-[var(--ds-fg-secondary)]">{plan.summary}</p>
                </div>
                <p className="text-2xl font-bold text-[var(--ds-fg-primary)] tabular-nums">
                  {plan.priceUgx === 0 ? "Free" : formatUgx(plan.priceUgx)}
                  {plan.priceUgx > 0 && <span className="text-sm font-medium text-[var(--ds-fg-secondary)]"> /month</span>}
                </p>
                <ul className="space-y-1 text-[13px] text-[var(--ds-fg-secondary)]">
                  <li>{plan.mothers == null ? "Unlimited mothers" : `Up to ${plan.mothers.toLocaleString()} mothers`}</li>
                  <li>{plan.smsPerMonth.toLocaleString()} SMS reminders a month</li>
                  <li>Dashboard, alerts, appointments and reports</li>
                </ul>
                {plan.priceUgx > 0 && (
                  <Button
                    className="mt-auto"
                    disabled={!data?.paymentsConfigured || busyPlan !== null || !selectedFacility}
                    onClick={() => void checkout(id)}
                    type="button"
                  >
                    {busyPlan === id ? "Opening checkout…" : `Pay ${formatUgx(plan.priceUgx * billed)}`}
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      </Panel>

      <Panel title="Facilities">
        <SimpleTable
          empty="No facilities yet. Add one under Settings → Facilities."
          head={["Facility", "Plan", "Status", "Mothers", "Paid until"]}
          rows={(data?.facilities ?? []).map((facility) => [
            facility.name,
            data?.plans[facility.plan].name ?? facility.plan,
            <span className="flex flex-wrap items-center gap-2" key="status">
              <Pill status={facility.status} />
              {facility.sponsor && <span className="text-xs text-[var(--ds-fg-secondary)]">{facility.sponsor}</span>}
            </span>,
            <span
              className={
                facility.motherLimit != null && facility.mothers > facility.motherLimit
                  ? "font-semibold text-[var(--ds-warning)]"
                  : ""
              }
              key="mothers"
            >
              {facility.mothers.toLocaleString()}
              {facility.motherLimit != null && ` / ${facility.motherLimit.toLocaleString()}`}
            </span>,
            formatDate(facility.currentPeriodEnd),
          ])}
        />
      </Panel>

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="Record an offline payment">
          <form className="grid gap-4 sm:grid-cols-2" onSubmit={(event) => void recordOffline(event)}>
            <label className={fieldLabel}>
              Facility
              <select
                className={selectClass}
                onChange={(event) => setOffline({ ...offline, facilityId: event.target.value })}
                required
                value={offline.facilityId}
              >
                <option value="">Choose…</option>
                {data?.facilities.map((facility) => (
                  <option key={facility.id} value={facility.id}>
                    {facility.name}
                  </option>
                ))}
              </select>
            </label>
            <label className={fieldLabel}>
              Plan
              <select className={selectClass} onChange={(event) => setOffline({ ...offline, plan: event.target.value })} value={offline.plan}>
                <option value="clinic">Clinic</option>
                <option value="district">District</option>
              </select>
            </label>
            <label className={fieldLabel}>
              Paid until
              <Input onChange={(event) => setOffline({ ...offline, periodEnd: event.target.value })} required type="date" value={offline.periodEnd} />
            </label>
            <label className={fieldLabel}>
              Receipt or invoice number
              <Input onChange={(event) => setOffline({ ...offline, reference: event.target.value })} value={offline.reference} />
            </label>
            <div className="flex items-center gap-3 sm:col-span-2">
              <Button type="submit">Record payment</Button>
              {offlineMessage && <span className="text-sm text-[var(--ds-success)]">{offlineMessage}</span>}
            </div>
          </form>
        </Panel>

        <Panel title="Recent payments">
          <SimpleTable
            empty="No payments yet."
            head={["Payment", "Amount", "Status", "Date"]}
            rows={(data?.payments ?? []).slice(0, 8).map((payment) => [
              payment.label,
              <span className="tabular-nums" key="amount">{formatUgx(payment.amountUgx)}</span>,
              <Pill key="status" status={payment.status} />,
              formatDate(payment.createdAt),
            ])}
          />
        </Panel>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* 2 & 3. Government / NGO contracts and grants                        */
/* ------------------------------------------------------------------ */

const EMPTY_FUNDER = {
  id: "",
  name: "",
  type: "government" as Funder["type"],
  amountUgx: "",
  receivedUgx: "",
  startDate: "",
  endDate: "",
  reference: "",
  notes: "",
  facilityIds: [] as string[],
};

const FUNDER_TYPE_LABEL: Record<Funder["type"], string> = {
  government: "Government contract",
  ngo: "NGO / programme contract",
  grant: "Grant",
};

export function RevenueFunding() {
  const { data, error, loading, reload } = useRevenue();
  const [form, setForm] = useState(EMPTY_FUNDER);
  const [message, setMessage] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    setFormError("");
    try {
      await sendJson("/api/admin/revenue/funders", form.id ? "PATCH" : "POST", {
        ...form,
        amountUgx: Number(form.amountUgx),
        receivedUgx: Number(form.receivedUgx || 0),
      });
      setMessage(form.id ? "Funder updated." : "Funder added.");
      setForm(EMPTY_FUNDER);
      await reload();
    } catch (caught) {
      setFormError(caught instanceof Error ? caught.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    setFormError("");
    try {
      await sendJson(`/api/admin/revenue/funders?id=${encodeURIComponent(id)}`, "DELETE");
      if (form.id === id) setForm(EMPTY_FUNDER);
      await reload();
    } catch (caught) {
      setFormError(caught instanceof Error ? caught.message : "Could not delete.");
    }
  }

  function edit(funder: Funder) {
    setForm({
      ...funder,
      amountUgx: String(funder.amountUgx),
      receivedUgx: String(funder.receivedUgx),
    });
    setMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const facilityName = (id: string) => data?.facilities.find((facility) => facility.id === id)?.name ?? id;

  return (
    <section className="space-y-6">
      <PageHeader
        description="Track Ministry of Health, district and NGO contracts and grants. Facilities a current contract or grant covers get the District plan for free."
        loading={loading}
        onRefresh={() => void reload()}
        title="Contracts & grants"
      />
      {error && <Notice tone="error">{error}</Notice>}

      {data && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat label="Current contract value" value={formatUgx(data.totals.contractValueUgx)} />
          <Stat label="Current grant value" value={formatUgx(data.totals.grantValueUgx)} />
          <Stat
            label="Received to date"
            value={formatUgx(data.funders.reduce((sum, funder) => sum + funder.receivedUgx, 0))}
          />
          <Stat
            label="Facilities covered"
            value={String(data.facilities.filter((facility) => facility.status === "sponsored").length)}
          />
        </div>
      )}

      <Panel title={form.id ? `Edit ${form.name}` : "Add a contract or grant"}>
        <form className="grid gap-4 md:grid-cols-2 xl:grid-cols-4" onSubmit={(event) => void save(event)}>
          <label className={fieldLabel}>
            Funder name
            <Input onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="e.g. Ministry of Health" required value={form.name} />
          </label>
          <label className={fieldLabel}>
            Type
            <select className={selectClass} onChange={(event) => setForm({ ...form, type: event.target.value as Funder["type"] })} value={form.type}>
              {Object.entries(FUNDER_TYPE_LABEL).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className={fieldLabel}>
            Total value (UGX)
            <Input inputMode="numeric" min={0} onChange={(event) => setForm({ ...form, amountUgx: event.target.value })} required type="number" value={form.amountUgx} />
          </label>
          <label className={fieldLabel}>
            Received so far (UGX)
            <Input inputMode="numeric" min={0} onChange={(event) => setForm({ ...form, receivedUgx: event.target.value })} type="number" value={form.receivedUgx} />
          </label>
          <label className={fieldLabel}>
            Start date
            <Input onChange={(event) => setForm({ ...form, startDate: event.target.value })} type="date" value={form.startDate} />
          </label>
          <label className={fieldLabel}>
            End date
            <Input onChange={(event) => setForm({ ...form, endDate: event.target.value })} type="date" value={form.endDate} />
          </label>
          <label className={fieldLabel}>
            Contract or grant number
            <Input onChange={(event) => setForm({ ...form, reference: event.target.value })} value={form.reference} />
          </label>
          <label className={fieldLabel}>
            Notes
            <Input onChange={(event) => setForm({ ...form, notes: event.target.value })} value={form.notes} />
          </label>

          <fieldset className="md:col-span-2 xl:col-span-4">
            <legend className="mb-2 text-[13px] font-medium text-[var(--ds-fg-primary)]">Facilities covered</legend>
            <div className="flex flex-wrap gap-2">
              {data?.facilities.map((facility) => {
                const checked = form.facilityIds.includes(facility.id);
                return (
                  <label
                    className={`flex h-9 cursor-pointer items-center gap-2 rounded-[8px] border px-3 text-[13px] ${
                      checked
                        ? "border-[var(--ds-brand-primary)] bg-[var(--ds-brand-tint)] text-[var(--ds-brand-deep)]"
                        : "border-[var(--ds-border)] text-[var(--ds-fg-primary)]"
                    }`}
                    key={facility.id}
                  >
                    <input
                      checked={checked}
                      className="accent-[var(--ds-brand-primary)]"
                      onChange={() =>
                        setForm({
                          ...form,
                          facilityIds: checked
                            ? form.facilityIds.filter((id) => id !== facility.id)
                            : [...form.facilityIds, facility.id],
                        })
                      }
                      type="checkbox"
                    />
                    {facility.name}
                  </label>
                );
              })}
              {data?.facilities.length === 0 && (
                <span className="text-sm text-[var(--ds-fg-secondary)]">No facilities yet.</span>
              )}
            </div>
          </fieldset>

          <div className="flex flex-wrap items-center gap-3 md:col-span-2 xl:col-span-4">
            <Button disabled={saving} type="submit">
              {saving ? "Saving…" : form.id ? "Save changes" : "Add funder"}
            </Button>
            {form.id && (
              <Button onClick={() => setForm(EMPTY_FUNDER)} type="button" variant="outline">
                Cancel edit
              </Button>
            )}
            {message && <span className="text-sm text-[var(--ds-success)]">{message}</span>}
            {formError && <span className="text-sm text-[var(--ds-emergency)]">{formError}</span>}
          </div>
        </form>
      </Panel>

      <Panel title="Funders">
        <SimpleTable
          empty="No contracts or grants recorded yet."
          head={["Funder", "Type", "Value", "Received", "Period", "Facilities", ""]}
          rows={(data?.funders ?? []).map((funder) => [
            <span className="flex flex-col" key="name">
              <span className="font-semibold">{funder.name}</span>
              {funder.reference && <span className="text-xs text-[var(--ds-fg-secondary)]">{funder.reference}</span>}
            </span>,
            FUNDER_TYPE_LABEL[funder.type],
            <span className="tabular-nums" key="value">{formatUgx(funder.amountUgx)}</span>,
            <span className="tabular-nums" key="received">
              {funder.amountUgx > 0 ? `${Math.round((funder.receivedUgx / funder.amountUgx) * 100)}%` : "—"}
            </span>,
            <span className="flex flex-col gap-1" key="period">
              <Pill status={funder.current ? "current" : "ended"} />
              <span className="text-xs text-[var(--ds-fg-secondary)]">
                {funder.startDate || "…"} → {funder.endDate || "open"}
              </span>
            </span>,
            <span className="text-xs text-[var(--ds-fg-secondary)]" key="facilities">
              {funder.facilityIds.length ? funder.facilityIds.map(facilityName).join(", ") : "None"}
            </span>,
            <span className="flex gap-2" key="actions">
              <Button onClick={() => edit(funder)} size="sm" type="button" variant="outline">
                Edit
              </Button>
              <Button onClick={() => void remove(funder.id)} size="sm" type="button" variant="ghost">
                Delete
              </Button>
            </span>,
          ])}
        />
      </Panel>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* 4. Donor-funded vouchers                                            */
/* ------------------------------------------------------------------ */

export function RevenueVouchers({ mothers }: { mothers: MotherProfile[] }) {
  const { data, error, loading, reload } = useRevenue();
  const [motherUid, setMotherUid] = useState("");
  const [type, setType] = useState("mama-kit");
  const [notifySms, setNotifySms] = useState(true);
  const [consent, setConsent] = useState(false);
  const [redeemCode, setRedeemCode] = useState("");
  const [message, setMessage] = useState("");
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const sortedMothers = useMemo(
    () => [...mothers].sort((a, b) => a.fullName.localeCompare(b.fullName)),
    [mothers],
  );

  async function issue(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setFormError("");
    try {
      const result = await sendJson<{ code: string; smsStatus: string | null }>(
        "/api/admin/revenue/vouchers",
        "POST",
        { motherUid, type, notifySms, consentConfirmed: consent },
      );
      setMessage(
        `Voucher ${result.code} issued.${result.smsStatus ? ` SMS: ${result.smsStatus}.` : ""}`,
      );
      setMotherUid("");
      setConsent(false);
      await reload();
    } catch (caught) {
      setFormError(caught instanceof Error ? caught.message : "Could not issue the voucher.");
    } finally {
      setBusy(false);
    }
  }

  async function update(code: string, action: "redeem" | "cancel") {
    setMessage("");
    setFormError("");
    try {
      await sendJson("/api/admin/revenue/vouchers", "PATCH", { code, action });
      setMessage(`Voucher ${code.toUpperCase()} ${action === "redeem" ? "redeemed" : "cancelled"}.`);
      setRedeemCode("");
      await reload();
    } catch (caught) {
      setFormError(caught instanceof Error ? caught.message : "Could not update the voucher.");
    }
  }

  const donateUrl = typeof window === "undefined" ? "/donate" : `${window.location.origin}/donate`;
  const issued = data?.vouchers.filter((voucher) => voucher.status === "issued") ?? [];
  const redeemed = data?.vouchers.filter((voucher) => voucher.status === "redeemed") ?? [];

  return (
    <section className="space-y-6">
      <PageHeader
        actions={
          <Button
            onClick={() => {
              void navigator.clipboard.writeText(donateUrl).then(() => setCopied(true));
            }}
            type="button"
            variant="outline"
          >
            <Copy size={16} />
            {copied ? "Link copied" : "Copy donation link"}
          </Button>
        }
        description="Donors give to a shared fund through the public donation page. Staff turn the fund into vouchers for mama kits, transport and scans. Mothers never pay."
        loading={loading}
        onRefresh={() => void reload()}
        title="Donor vouchers"
      />
      {error && <Notice tone="error">{error}</Notice>}
      {message && <Notice tone="success">{message}</Notice>}
      {formError && <Notice tone="error">{formError}</Notice>}

      {data && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat label="Fund balance" value={formatUgx(data.fund.balanceUgx)} />
          <Stat label="Total donated" value={formatUgx(data.fund.totalDonatedUgx)} />
          <Stat label="Vouchers waiting to be used" value={String(issued.length)} hint={formatUgx(issued.reduce((sum, v) => sum + v.amountUgx, 0))} />
          <Stat label="Vouchers redeemed" value={String(redeemed.length)} hint={formatUgx(redeemed.reduce((sum, v) => sum + v.amountUgx, 0))} />
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="Issue a voucher">
          <form className="grid gap-4" onSubmit={(event) => void issue(event)}>
            <label className={fieldLabel}>
              Mother
              <select className={selectClass} onChange={(event) => setMotherUid(event.target.value)} required value={motherUid}>
                <option value="">Choose a mother…</option>
                {sortedMothers.map((mother) => (
                  <option key={mother.uid} value={mother.uid}>
                    {mother.fullName}
                    {mother.village ? ` · ${mother.village}` : ""}
                  </option>
                ))}
              </select>
            </label>
            <label className={fieldLabel}>
              Voucher
              <select className={selectClass} onChange={(event) => setType(event.target.value)} value={type}>
                {Object.entries(data?.voucherTypes ?? {}).map(([value, voucher]) => (
                  <option key={value} value={value}>
                    {voucher.label} · {formatUgx(voucher.amountUgx)}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2 text-[13px] text-[var(--ds-fg-primary)]">
              <input checked={notifySms} className="accent-[var(--ds-brand-primary)]" onChange={(event) => setNotifySms(event.target.checked)} type="checkbox" />
              Send the code to the mother by SMS
            </label>
            {notifySms && (
              <label className="flex items-center gap-2 text-[13px] text-[var(--ds-fg-primary)]">
                <input checked={consent} className="accent-[var(--ds-brand-primary)]" onChange={(event) => setConsent(event.target.checked)} required type="checkbox" />
                The mother agreed to receive SMS messages
              </label>
            )}
            <div>
              <Button disabled={busy || !motherUid} type="submit">
                {busy ? "Issuing…" : "Issue voucher"}
              </Button>
            </div>
          </form>
        </Panel>

        <Panel title="Redeem a voucher">
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              void update(redeemCode.trim(), "redeem");
            }}
          >
            <label className={`${fieldLabel} min-w-[220px] flex-1`}>
              Voucher code
              <Input
                autoCapitalize="characters"
                onChange={(event) => setRedeemCode(event.target.value.toUpperCase())}
                placeholder="BHG-XXXX-XXXX"
                required
                value={redeemCode}
              />
            </label>
            <Button type="submit">Redeem</Button>
          </form>
          <p className="mt-3 text-xs text-[var(--ds-fg-secondary)]">
            Redeem when the mother receives the kit, ride or scan. Each code works once.
          </p>
        </Panel>
      </div>

      <Panel title="Vouchers">
        <SimpleTable
          empty="No vouchers issued yet."
          head={["Code", "Mother", "Voucher", "Amount", "Status", "Issued", ""]}
          rows={(data?.vouchers ?? []).map((voucher) => [
            <span className="font-mono text-xs" key="code">{voucher.code}</span>,
            <span className="flex flex-col" key="mother">
              <span>{voucher.motherName || "—"}</span>
              <span className="text-xs text-[var(--ds-fg-secondary)]">{voucher.facilityName}</span>
            </span>,
            data?.voucherTypes[voucher.type]?.label ?? voucher.type,
            <span className="tabular-nums" key="amount">{formatUgx(voucher.amountUgx)}</span>,
            <Pill key="status" status={voucher.status} />,
            formatDate(voucher.createdAt),
            voucher.status === "issued" ? (
              <span className="flex gap-2" key="actions">
                <Button onClick={() => void update(voucher.code, "redeem")} size="sm" type="button" variant="outline">
                  Redeem
                </Button>
                <Button onClick={() => void update(voucher.code, "cancel")} size="sm" type="button" variant="ghost">
                  Cancel
                </Button>
              </span>
            ) : (
              ""
            ),
          ])}
        />
      </Panel>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* 5. Anonymized partner report                                        */
/* ------------------------------------------------------------------ */

type ReportRow = {
  facility: string;
  month: string;
  mothersRegistered: string;
  appointmentsBooked: string;
  appointmentsCompleted: string;
  dangerSignsReported: string;
};

export function PartnerReport() {
  const [months, setMonths] = useState(6);
  const [rows, setRows] = useState<ReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [downloading, setDownloading] = useState(false);

  const load = useCallback(async (range: number) => {
    setLoading(true);
    setError("");
    try {
      const result = await sendJson<{ rows: ReportRow[] }>(`/api/admin/revenue/partner-report?months=${range}`, "GET");
      setRows(result.rows);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load the report.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(months), 0);
    return () => window.clearTimeout(timer);
  }, [load, months]);

  async function download() {
    setDownloading(true);
    setError("");
    try {
      const response = await authedFetch(`/api/admin/revenue/partner-report?months=${months}&format=csv`);
      if (!response.ok) throw new Error("Could not download the report.");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `babyhealth-partner-report.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not download the report.");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <section className="space-y-6">
      <PageHeader
        actions={
          <>
            <select aria-label="Report period" className={selectClass} onChange={(event) => setMonths(Number(event.target.value))} value={months}>
              <option value={3}>Last 3 months</option>
              <option value={6}>Last 6 months</option>
              <option value={12}>Last 12 months</option>
            </select>
            <Button disabled={downloading || rows.length === 0} onClick={() => void download()} type="button">
              <DocumentDownload size={16} />
              {downloading ? "Preparing…" : "Download CSV"}
            </Button>
          </>
        }
        description="Facility-level monthly totals to share with funders, the Ministry of Health and research partners. It has no names, phone numbers or individual records."
        loading={loading}
        onRefresh={() => void load(months)}
        title="Partner data report"
      />
      <Notice tone="info">
        Counts from 1 to 4 show as “&lt;5” so no mother can be identified. Share only under a signed data-sharing
        agreement, and only for programme monitoring or research.
      </Notice>
      {error && <Notice tone="error">{error}</Notice>}
      <Panel title="Facility totals by month">
        <SimpleTable
          empty={loading ? "Loading…" : "No activity in this period."}
          head={["Facility", "Month", "Mothers registered", "Appointments booked", "Appointments completed", "Danger signs reported"]}
          rows={rows.map((row) => [
            row.facility,
            row.month,
            <span className="tabular-nums" key="a">{row.mothersRegistered}</span>,
            <span className="tabular-nums" key="b">{row.appointmentsBooked}</span>,
            <span className="tabular-nums" key="c">{row.appointmentsCompleted}</span>,
            <span className="tabular-nums" key="d">{row.dangerSignsReported}</span>,
          ])}
        />
      </Panel>
    </section>
  );
}
