"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import type { User } from "firebase/auth";
import type {
  AppointmentRecord,
  MotherProfile,
  MotherScopedRecord,
} from "@/lib/care-data";
import type { WorkspaceView } from "@/components/command-palette";
import { DesignIcon, type DesignIconName } from "@/components/design-icon";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/* --------------------------------------------------------------------------
   Overview page — implements Figma frame "BabyHealth / Overview" (19:2).
   All figures come from live Firestore data; nothing here is sample data.
   -------------------------------------------------------------------------- */

type DangerAlert = {
  id: string;
  motherName?: string;
  symptom?: string;
  urgency?: string;
  status: string;
  createdAt: string | null;
};

type Severity = "emergency" | "urgent" | "monitor";

const RANGE_OPTIONS = [7, 14, 30] as const;
type RangeDays = (typeof RANGE_OPTIONS)[number];

function toDate(value: unknown): Date | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (value && typeof value === "object" && "toDate" in value) {
    const fn = (value as { toDate?: unknown }).toDate;
    if (typeof fn === "function") return fn.call(value) as Date;
  }
  if (typeof value === "string" || typeof value === "number") {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

function text(value: unknown, fallback = ""): string {
  return typeof value === "string" && value.trim() ? value : fallback;
}

function initialsOf(name: string): string {
  return (
    name
      .split(" ")
      .filter(Boolean)
      .map((part) => part[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "—"
  );
}

function shortName(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length < 2) return name;
  return `${parts[0]} ${parts[parts.length - 1][0]}.`;
}

function startOfDay(date: Date): Date {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function severityOf(urgency: string | undefined): Severity {
  const value = (urgency ?? "").toLowerCase();
  if (/(emerg|critical|danger|high|severe|red)/.test(value)) return "emergency";
  if (/(urgent|moderate|medium|amber|yellow)/.test(value)) return "urgent";
  return "monitor";
}

const SEVERITY_RANK: Record<Severity, number> = { emergency: 0, urgent: 1, monitor: 2 };

const SEVERITY_STYLE: Record<Severity, { label: string; bar: string; pill: string }> = {
  emergency: {
    label: "Emergency",
    bar: "bg-[var(--ds-emergency)]",
    pill: "bg-[var(--ds-emergency-bg)] text-[var(--ds-emergency)]",
  },
  urgent: {
    label: "Urgent clinic",
    bar: "bg-[var(--ds-warning)]",
    pill: "bg-[var(--ds-warning-bg)] text-[var(--ds-warning)]",
  },
  monitor: {
    label: "Monitor",
    bar: "bg-[var(--ds-fg-secondary)]",
    pill: "bg-[var(--ds-bg-canvas)] text-[var(--ds-fg-secondary)]",
  },
};

function handlingLabel(status: string): string {
  if (status === "PENDING_ACTION") return "New · Awaiting review";
  if (status === "ACKNOWLEDGED") return "Acknowledged";
  if (status === "REFERRED") return "Referred";
  return status.replaceAll("_", " ").toLowerCase();
}

function appointmentStatus(appointment: AppointmentRecord): string {
  const status = text(appointment.values.status, "scheduled").toLowerCase();
  const date = toDate(appointment.values.scheduledAt);
  if (
    date &&
    date < startOfDay(new Date()) &&
    !["completed", "cancelled", "missed"].includes(status)
  ) {
    return "missed";
  }
  return status;
}

const STATUS_PILL: Record<string, string> = {
  scheduled: "bg-[var(--ds-success-bg)] text-[var(--ds-success)]",
  confirmed: "bg-[var(--ds-success-bg)] text-[var(--ds-success)]",
  missed: "bg-[var(--ds-emergency-bg)] text-[var(--ds-emergency)]",
  cancelled: "bg-[var(--ds-bg-canvas)] text-[var(--ds-fg-secondary)]",
  completed: "bg-[var(--ds-brand-tint)] text-[var(--ds-brand-deep)]",
};

/* ------------------------------ building blocks ------------------------------ */

function Panel({ className = "", children }: { className?: string; children: ReactNode }) {
  return (
    <section
      className={`min-w-0 rounded-[12px] border border-[var(--ds-border)] bg-[var(--ds-bg-surface)] ${className}`}
    >
      {children}
    </section>
  );
}

function SecondaryButton({
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-[8px] border border-[var(--ds-border)] bg-[var(--ds-bg-surface)] px-4 text-sm font-semibold text-[var(--ds-fg-primary)] transition-colors hover:bg-[var(--ds-bg-canvas)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
      type="button"
      {...props}
    >
      {children}
    </button>
  );
}

function LinkButton({ children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className="cursor-pointer rounded text-xs font-semibold text-[var(--ds-brand-primary)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
      type="button"
      {...props}
    >
      {children}
    </button>
  );
}

function MetricCard({
  label,
  value,
  caption,
  icon,
  tone = "brand",
}: {
  label: string;
  value: ReactNode;
  caption: string;
  icon: DesignIconName;
  tone?: "brand" | "emergency";
}) {
  return (
    <Panel className="flex h-[152px] flex-col gap-3 px-4 py-5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[13px] font-medium text-[var(--ds-fg-secondary)]">{label}</p>
        <span
          className={`flex size-8 shrink-0 items-center justify-center rounded-[8px] text-[var(--ds-fg-primary)] ${
            tone === "emergency" ? "bg-[var(--ds-emergency-bg)]" : "bg-[var(--ds-brand-tint)]"
          }`}
        >
          <DesignIcon name={icon} size={18} />
        </span>
      </div>
      <p
        className={`bh-tabular text-[30px] font-bold leading-none ${
          tone === "emergency" ? "text-[var(--ds-emergency)]" : "text-[var(--ds-fg-primary)]"
        }`}
      >
        {value}
      </p>
      <p className="text-[11px] text-[var(--ds-fg-secondary)]">{caption}</p>
    </Panel>
  );
}

/* ------------------------------ care activity chart ------------------------------ */

type ActivityPoint = { day: Date; maternal: number; newborn: number };

function niceMax(value: number): number {
  if (value <= 4) return 4;
  const step = Math.pow(10, Math.floor(Math.log10(value)));
  const ticks = [1, 2, 2.5, 5, 10].map((m) => m * step);
  const tickSize = ticks.find((t) => value / t <= 4) ?? step * 10;
  return Math.ceil(value / tickSize) * tickSize;
}

function CareActivityChart({ points }: { points: ActivityPoint[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const width = 664;
  const height = 264;
  const left = 44;
  const right = 16;
  const top = 8;
  const bottom = 40;
  const plotW = width - left - right;
  const plotH = height - top - bottom;
  const max = niceMax(Math.max(1, ...points.map((p) => Math.max(p.maternal, p.newborn))));
  const ticks = [0, 1, 2, 3, 4].map((i) => (max / 4) * i);
  const x = (i: number) =>
    left + (points.length === 1 ? plotW / 2 : (plotW * i) / (points.length - 1));
  const y = (v: number) => top + plotH - (v / max) * plotH;
  const labelEvery = points.length <= 7 ? 1 : points.length <= 14 ? 2 : 5;
  const dayLabel = (date: Date) =>
    points.length <= 7
      ? date.toLocaleDateString(undefined, { weekday: "short" })
      : date.toLocaleDateString(undefined, { day: "numeric", month: "short" });

  const series = [
    { key: "maternal" as const, color: "var(--ds-chart-maternal)", label: "Maternal care" },
    { key: "newborn" as const, color: "var(--ds-chart-newborn)", label: "Newborn care" },
  ];

  const hovered = hover !== null ? points[hover] : null;

  return (
    <div className="relative">
      <svg
        aria-label="Care activity line chart"
        className="h-auto w-full"
        onMouseLeave={() => setHover(null)}
        role="img"
        viewBox={`0 0 ${width} ${height}`}
      >
        {ticks.map((tick) => (
          <g key={tick}>
            <line
              stroke="var(--ds-border)"
              strokeWidth={1}
              x1={left}
              x2={width - right}
              y1={y(tick)}
              y2={y(tick)}
            />
            <text
              fill="var(--ds-fg-secondary)"
              fontSize={12}
              textAnchor="end"
              x={left - 10}
              y={y(tick) + 4}
            >
              {Number.isInteger(tick) ? tick : tick.toFixed(1)}
            </text>
          </g>
        ))}

        {points.map((point, i) =>
          i % labelEvery === 0 || i === points.length - 1 ? (
            <text
              fill="var(--ds-fg-secondary)"
              fontSize={12}
              key={point.day.toISOString()}
              textAnchor="middle"
              x={x(i)}
              y={height - 14}
            >
              {dayLabel(point.day)}
            </text>
          ) : null,
        )}

        {hover !== null && (
          <line
            stroke="var(--ds-fg-secondary)"
            strokeDasharray="3 3"
            strokeWidth={1}
            x1={x(hover)}
            x2={x(hover)}
            y1={top}
            y2={top + plotH}
          />
        )}

        {series.map((s) => (
          <g key={s.key}>
            <polyline
              fill="none"
              points={points.map((p, i) => `${x(i)},${y(p[s.key])}`).join(" ")}
              stroke={s.color}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
            />
            {points.length <= 14 &&
              points.map((p, i) => (
                <circle
                  cx={x(i)}
                  cy={y(p[s.key])}
                  fill="var(--ds-bg-surface)"
                  key={i}
                  r={hover === i ? 5 : 4}
                  stroke={s.color}
                  strokeWidth={2}
                />
              ))}
          </g>
        ))}

        {points.map((point, i) => (
          <rect
            fill="transparent"
            height={plotH + top}
            key={`hit-${point.day.toISOString()}`}
            onMouseEnter={() => setHover(i)}
            width={plotW / Math.max(1, points.length - 1)}
            x={x(i) - plotW / Math.max(1, points.length - 1) / 2}
            y={0}
          />
        ))}
      </svg>

      {hovered && hover !== null && (
        <div
          className="pointer-events-none absolute top-2 z-10 min-w-[150px] -translate-x-1/2 rounded-[8px] border border-[var(--ds-border)] bg-[var(--ds-bg-surface)] px-3 py-2 text-xs shadow-[var(--shadow-md)]"
          style={{ left: `${(x(hover) / width) * 100}%` }}
        >
          <p className="mb-1 font-semibold text-[var(--ds-fg-primary)]">
            {hovered.day.toLocaleDateString(undefined, {
              weekday: "short",
              day: "numeric",
              month: "short",
            })}
          </p>
          {series.map((s) => (
            <p className="flex items-center justify-between gap-4" key={s.key}>
              <span className="flex items-center gap-2 text-[var(--ds-fg-secondary)]">
                <span className="h-[3px] w-3 rounded-[2px]" style={{ background: s.color }} />
                {s.label}
              </span>
              <span className="bh-tabular font-semibold text-[var(--ds-fg-primary)]">
                {hovered[s.key]}
              </span>
            </p>
          ))}
        </div>
      )}

      <div className="mt-4 flex items-center justify-center gap-6">
        {series.map((s) => (
          <span
            className="flex items-center gap-2 text-xs font-medium text-[var(--ds-fg-secondary)]"
            key={s.key}
          >
            <span className="h-[3px] w-[18px] rounded-[2px]" style={{ background: s.color }} />
            {s.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------ maternal distribution donut ------------------------------ */

function DistributionDonut({
  total,
  segments,
}: {
  total: number;
  segments: Array<{ label: string; value: number; color: string }>;
}) {
  const size = 224;
  const radius = 86;
  const stroke = 30;
  const circumference = 2 * Math.PI * radius;
  const sum = segments.reduce((acc, s) => acc + s.value, 0);
  const gap = sum > 0 && segments.filter((s) => s.value > 0).length > 1 ? 2 : 0;
  let offset = 0;

  return (
    <svg
      aria-label={`Maternal distribution: ${segments
        .map((s) => `${s.label} ${s.value}`)
        .join(", ")}`}
      height={size}
      role="img"
      viewBox={`0 0 ${size} ${size}`}
      width={size}
    >
      <circle
        cx={size / 2}
        cy={size / 2}
        fill="none"
        r={radius}
        stroke="var(--ds-bg-canvas)"
        strokeWidth={stroke}
      />
      {sum > 0 &&
        segments.map((segment) => {
          const length = (segment.value / sum) * circumference;
          const dash = Math.max(0, length - gap);
          const element = (
            <circle
              cx={size / 2}
              cy={size / 2}
              fill="none"
              key={segment.label}
              r={radius}
              stroke={segment.color}
              strokeDasharray={`${dash} ${circumference - dash}`}
              strokeDashoffset={-offset}
              strokeWidth={stroke}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            >
              <title>{`${segment.label}: ${segment.value}`}</title>
            </circle>
          );
          offset += length;
          return element;
        })}
      <text
        fill="var(--ds-fg-primary)"
        fontSize={36}
        fontWeight={700}
        textAnchor="middle"
        x={size / 2}
        y={size / 2 + 6}
      >
        {total}
      </text>
      <text
        fill="var(--ds-fg-primary)"
        fontSize={12}
        textAnchor="middle"
        x={size / 2}
        y={size / 2 + 28}
      >
        Total mothers
      </text>
    </svg>
  );
}

/* ------------------------------ page ------------------------------ */

export function DashboardOverview({
  user,
  mothers,
  newborns,
  appointments,
  referrals,
  isLoadingMothers,
  onRegisterMother,
  onNavigate,
  onOpenMother,
}: {
  user: User;
  mothers: MotherProfile[];
  newborns: MotherScopedRecord[];
  appointments: AppointmentRecord[];
  referrals: MotherScopedRecord[];
  isLoadingMothers: boolean;
  onRegisterMother: () => void;
  onNavigate: (view: WorkspaceView) => void;
  onOpenMother: (uid: string) => void;
}) {
  const [range, setRange] = useState<RangeDays>(7);
  const [alerts, setAlerts] = useState<DangerAlert[]>([]);
  const [alertsState, setAlertsState] = useState<"loading" | "ready" | "error">("loading");

  const loadAlerts = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/danger-signs", {
        headers: { Authorization: `Bearer ${await user.getIdToken()}` },
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Could not load alerts");
      setAlerts((await response.json()).alerts ?? []);
      setAlertsState("ready");
    } catch {
      setAlertsState("error");
    }
  }, [user]);

  useEffect(() => {
    const first = window.setTimeout(() => void loadAlerts(), 0);
    const timer = window.setInterval(() => void loadAlerts(), 30000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [loadAlerts]);

  const expecting = mothers.filter((m) => m.maternalStatus === "expecting").length;
  const postnatal = mothers.filter((m) => m.maternalStatus === "baby").length;

  const { todayCount, upcoming } = useMemo(() => {
    const now = new Date();
    const todayStart = startOfDay(now);
    const todayEnd = new Date(todayStart);
    todayEnd.setDate(todayEnd.getDate() + 1);
    const active = appointments.filter(
      (a) => !["cancelled", "completed"].includes(appointmentStatus(a)),
    );
    const withDates = active
      .map((a) => ({ appointment: a, date: toDate(a.values.scheduledAt) }))
      .filter((a): a is { appointment: AppointmentRecord; date: Date } => a.date !== null);
    return {
      todayCount: withDates.filter((a) => a.date >= todayStart && a.date < todayEnd).length,
      upcoming: withDates
        .filter((a) => a.date >= now)
        .sort((a, b) => a.date.getTime() - b.date.getTime())
        .slice(0, 3),
    };
  }, [appointments]);

  const priorityAlerts = useMemo(
    () =>
      [...alerts]
        .sort(
          (a, b) =>
            SEVERITY_RANK[severityOf(a.urgency)] - SEVERITY_RANK[severityOf(b.urgency)],
        )
        .slice(0, 3),
    [alerts],
  );

  const activity = useMemo<ActivityPoint[]>(() => {
    const today = startOfDay(new Date());
    const days = Array.from({ length: range }, (_, i) => {
      const day = new Date(today);
      day.setDate(day.getDate() - (range - 1 - i));
      return { day, maternal: 0, newborn: 0 };
    });
    const first = days[0].day.getTime();
    const bucket = (value: unknown) => {
      const date = toDate(value);
      if (!date) return -1;
      return Math.floor((startOfDay(date).getTime() - first) / 86_400_000);
    };
    const add = (index: number, key: "maternal" | "newborn") => {
      if (index >= 0 && index < days.length) days[index][key] += 1;
    };
    for (const record of [...appointments, ...referrals]) {
      add(bucket(record.values.createdAt ?? record.values.scheduledAt), "maternal");
    }
    for (const record of newborns) {
      add(bucket(record.values.createdAt ?? record.values.birthDate), "newborn");
    }
    return days;
  }, [appointments, referrals, newborns, range]);

  const loadingValue = (value: number) => (isLoadingMothers ? "…" : value);
  const pct = (value: number) =>
    mothers.length ? `${Math.round((value / mothers.length) * 100)}%` : "0%";

  return (
    <div className="flex flex-col gap-6">
      {/* Overview heading (36:1449) */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="flex flex-1 flex-col gap-1">
          <h1 className="text-[28px] font-bold leading-tight text-[var(--ds-fg-primary)]">
            Overview
          </h1>
          <p className="text-[13px] text-[var(--ds-fg-secondary)]">
            Monitor maternal and newborn care across your facilities.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <SecondaryButton aria-label="Change reporting period">
                Last {range} days
              </SecondaryButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {RANGE_OPTIONS.map((option) => (
                <DropdownMenuItem key={option} onClick={() => setRange(option)}>
                  Last {option} days
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <button
            className="inline-flex h-11 cursor-pointer items-center justify-center rounded-[8px] bg-[var(--ds-brand-primary)] px-4 text-sm font-semibold text-[var(--ds-fg-inverse)] transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
            onClick={onRegisterMother}
            type="button"
          >
            + Register mother
          </button>
        </div>
      </div>

      {/* Metrics (36:1237) */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          caption={`${expecting} expecting · ${postnatal} postnatal`}
          icon="customers"
          label="Registered mothers"
          value={loadingValue(mothers.length)}
        />
        <MetricCard
          caption="Linked newborn records"
          icon="user-add"
          label="Registered newborns"
          value={newborns.length}
        />
        <MetricCard
          caption="Scheduled visits"
          icon="clock"
          label="Appointments today"
          value={todayCount}
        />
        <MetricCard
          caption={
            alertsState === "error" ? "Alerts unavailable" : "See priority alerts below"
          }
          icon="warning-2"
          label="Unresolved alerts"
          tone="emergency"
          value={alertsState === "loading" ? "…" : alertsState === "error" ? "—" : alerts.length}
        />
      </div>

      {/* Today’s work (45:1526) */}
      <div className="grid gap-4 xl:grid-cols-[656fr_456fr]">
        <Panel className="flex min-h-[380px] flex-col gap-1.5 p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex flex-col gap-1">
              <h3 className="text-[17px] font-semibold text-[var(--ds-fg-primary)]">
                Upcoming appointments
              </h3>
              <p className="text-[11px] text-[var(--ds-fg-secondary)]">
                Scheduled visits · next 3 appointments
              </p>
            </div>
            <SecondaryButton onClick={() => onNavigate("appointments")}>View all</SecondaryButton>
          </div>

          <div className="mt-2 overflow-x-auto">
            <div className="min-w-[560px]">
              <div className="grid h-9 grid-cols-[180fr_106fr_112fr_120fr_98fr] items-center rounded-[8px] bg-[var(--ds-bg-canvas)] text-[10px] font-semibold text-[var(--ds-fg-secondary)]">
                {["PATIENT", "VISIT TYPE", "DATE & TIME", "STATUS", "ACTION"].map((h) => (
                  <span className="pl-2" key={h}>
                    {h}
                  </span>
                ))}
              </div>

              {upcoming.length === 0 ? (
                <div className="flex h-[216px] flex-col items-center justify-center gap-2 text-center">
                  <span className="flex size-10 items-center justify-center rounded-full bg-[var(--ds-brand-tint)] text-[var(--ds-brand-deep)]">
                    <DesignIcon name="clock" />
                  </span>
                  <p className="text-[13px] font-semibold text-[var(--ds-fg-primary)]">
                    No upcoming appointments
                  </p>
                  <p className="text-xs text-[var(--ds-fg-secondary)]">
                    Scheduled visits will appear here.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-[var(--ds-border)]">
                  {upcoming.map(({ appointment, date }) => {
                    const status = appointmentStatus(appointment);
                    return (
                      <li
                        className="grid h-[72px] grid-cols-[180fr_106fr_112fr_120fr_98fr] items-center"
                        key={appointment.id}
                      >
                        <div className="flex min-w-0 items-center gap-1.5 pl-2 pr-1">
                          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[var(--ds-brand-tint)] text-[11px] font-semibold text-[var(--ds-brand-deep)]">
                            {initialsOf(appointment.motherName)}
                          </span>
                          <div className="flex min-w-0 flex-col gap-1">
                            <p className="truncate text-[13px] font-semibold text-[var(--ds-fg-primary)]">
                              {shortName(appointment.motherName)}
                            </p>
                            <p className="truncate text-[11px] text-[var(--ds-fg-secondary)]">
                              {text(appointment.values.clinic, "Main clinic")}
                            </p>
                          </div>
                        </div>
                        <p className="truncate pl-2 pr-1 text-xs text-[var(--ds-fg-primary)] first-letter:uppercase">
                          {text(appointment.values.type, "Visit").replaceAll("_", " ")}
                        </p>
                        <div className="flex flex-col gap-1 pl-2 pr-1">
                          <p className="bh-tabular text-xs font-medium text-[var(--ds-fg-primary)]">
                            {date.toLocaleTimeString(undefined, {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </p>
                          <p className="bh-tabular text-[11px] text-[var(--ds-fg-secondary)]">
                            {date.toLocaleDateString(undefined, {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                            })}
                          </p>
                        </div>
                        <div className="pl-2 pr-1">
                          <span
                            className={`inline-flex h-7 min-w-[96px] items-center justify-center rounded-full px-4 text-xs font-medium capitalize ${
                              STATUS_PILL[status] ?? STATUS_PILL.scheduled
                            }`}
                          >
                            {status}
                          </span>
                        </div>
                        <div className="pl-2 pr-1">
                          <LinkButton onClick={() => onOpenMother(appointment.motherUid)}>
                            View details
                          </LinkButton>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </Panel>

        <Panel className="flex min-h-[380px] flex-col gap-4 p-5">
          <div className="flex h-11 items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h3 className="text-[17px] font-semibold text-[var(--ds-fg-primary)]">
                Priority alerts
              </h3>
              {alertsState === "ready" && alerts.length > 0 && (
                <span className="inline-flex h-6 items-center rounded-full bg-[var(--ds-emergency-bg)] px-2.5 text-[11px] font-medium text-[var(--ds-emergency)]">
                  {alerts.length} open
                </span>
              )}
            </div>
            <LinkButton onClick={() => onNavigate("emergencies")}>View queue</LinkButton>
          </div>

          {alertsState === "loading" ? (
            <div className="flex flex-col gap-3" aria-busy="true">
              {[0, 1, 2].map((i) => (
                <div className="h-20 animate-pulse rounded-[8px] bg-[var(--ds-bg-canvas)]" key={i} />
              ))}
            </div>
          ) : alertsState === "error" ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
              <p className="text-[13px] font-semibold text-[var(--ds-fg-primary)]">
                Alerts could not be loaded
              </p>
              <SecondaryButton onClick={() => void loadAlerts()}>Try again</SecondaryButton>
            </div>
          ) : priorityAlerts.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
              <span className="flex size-10 items-center justify-center rounded-full bg-[var(--ds-success-bg)] text-[var(--ds-success)]">
                <DesignIcon name="warning-2" />
              </span>
              <p className="text-[13px] font-semibold text-[var(--ds-fg-primary)]">
                No open alerts
              </p>
              <p className="text-xs text-[var(--ds-fg-secondary)]">
                New danger-sign reports will appear here.
              </p>
            </div>
          ) : (
            <ul className="flex flex-col gap-3">
              {priorityAlerts.map((alert) => {
                const severity = SEVERITY_STYLE[severityOf(alert.urgency)];
                return (
                  <li
                    className="flex h-20 items-center gap-3 rounded-[8px] pl-2.5 pr-2"
                    key={alert.id}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-[42px] w-[3px] shrink-0 rounded-[2px] ${severity.bar}`}
                    />
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <p className="truncate text-[13px] font-semibold text-[var(--ds-fg-primary)]">
                        {shortName(alert.motherName ?? "Unknown mother")}
                      </p>
                      <p className="truncate text-xs text-[var(--ds-fg-secondary)]">
                        {alert.symptom || "Reported danger sign"}
                      </p>
                      <p className="truncate text-[11px] font-medium text-[var(--ds-fg-secondary)]">
                        {handlingLabel(alert.status)}
                      </p>
                    </div>
                    <div className="flex w-[110px] shrink-0 flex-col items-end gap-[5px]">
                      <span
                        className={`inline-flex h-6 w-[108px] items-center justify-center rounded-full text-[11px] font-medium ${severity.pill}`}
                      >
                        {severity.label}
                      </span>
                      <LinkButton onClick={() => onNavigate("emergencies")}>
                        Review alert
                      </LinkButton>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>

      {/* Overview panels (36:1279) */}
      <div className="grid gap-4 xl:grid-cols-[704fr_408fr]">
        <Panel className="flex flex-col gap-4 p-5">
          <div className="flex flex-col gap-2">
            <h3 className="text-lg font-semibold text-[var(--ds-fg-primary)]">Care activity</h3>
            <p className="text-xs text-[var(--ds-fg-secondary)]">
              Maternal and newborn records · last {range} days
            </p>
          </div>
          <CareActivityChart points={activity} />
        </Panel>

        <Panel className="flex flex-col gap-3 px-4 py-5">
          <div className="flex flex-col gap-2">
            <h3 className="text-lg font-semibold text-[var(--ds-fg-primary)]">
              Maternal distribution
            </h3>
            <p className="text-xs text-[var(--ds-fg-secondary)]">Registered mothers by status</p>
          </div>
          <div className="flex justify-center">
            <DistributionDonut
              segments={[
                { label: "Expecting", value: expecting, color: "var(--ds-chart-maternal)" },
                { label: "Postnatal", value: postnatal, color: "var(--ds-chart-postnatal)" },
              ]}
              total={mothers.length}
            />
          </div>
          {[
            { label: "Expecting", value: expecting, color: "var(--ds-chart-maternal)" },
            { label: "Postnatal", value: postnatal, color: "var(--ds-chart-postnatal)" },
          ].map((row) => (
            <div className="flex items-center justify-between" key={row.label}>
              <span className="flex w-[170px] items-center gap-2 text-[13px] font-medium text-[var(--ds-fg-primary)]">
                <span className="size-2.5 rounded-[3px]" style={{ background: row.color }} />
                {row.label}
              </span>
              <span className="bh-tabular text-[13px] font-medium text-[var(--ds-fg-secondary)]">
                {pct(row.value)}
              </span>
              <span className="bh-tabular text-sm font-semibold text-[var(--ds-fg-primary)]">
                {row.value}
              </span>
            </div>
          ))}
        </Panel>
      </div>
    </div>
  );
}
