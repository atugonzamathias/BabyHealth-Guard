"use client";

import { useMemo, useState } from "react";
import { CalendarTick, Chart2, ExportSquare, Hospital, People, Printer, Warning2 } from "iconsax-reactjs";
import type {
  AppointmentRecord,
  MotherProfile,
  MotherScopedRecord,
} from "@/lib/care-data";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type Props = {
  mothers: MotherProfile[];
  newborns: MotherScopedRecord[];
  referrals: MotherScopedRecord[];
  appointments: AppointmentRecord[];
  facility: string;
};

export function Reports({ mothers, newborns, referrals, appointments, facility }: Props) {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const period = useMemo(() => {
    const [year, selectedMonth] = month.split("-").map(Number);
    return {
      start: new Date(year, selectedMonth - 1, 1),
      end: new Date(year, selectedMonth, 1),
    };
  }, [month]);

  const periodAppointments = appointments.filter((appointment) => {
    const date = asDate(appointment.values.scheduledAt);
    return date !== null && date >= period.start && date < period.end;
  });
  const completedAppointments = periodAppointments.filter(
    (appointment) => stringValue(appointment.values.status).toLowerCase() === "completed",
  ).length;
  const periodNewborns = newborns.filter((baby) => {
    const date = asDate(baby.values.createdAt);
    return date !== null && date >= period.start && date < period.end;
  });
  const periodReferrals = referrals.filter((referral) => {
    const date = asDate(referral.values.createdAt);
    return date !== null && date >= period.start && date < period.end;
  });
  const highRiskMothers = mothers.filter((mother) => {
    const status = `${mother.maternalStatus} ${mother.conditions.join(" ")}`.toLowerCase();
    return (
      status.includes("high risk") ||
      status.includes("hypertension") ||
      status.includes("preeclampsia") ||
      status.includes("anemia")
    );
  }).length;
  const completionRate = periodAppointments.length
    ? Math.round((completedAppointments / periodAppointments.length) * 100)
    : 0;
  const urgentNewborns = newborns.filter(
    (baby) => stringValue(baby.values.status).toLowerCase() === "urgent",
  ).length;

  function exportReport() {
    const rows = [
      ["Indicator", "Count", "Reporting period"],
      ["Registered mothers", String(mothers.length), "Current registry"],
      ["Mothers with risk indicators", String(highRiskMothers), "Current registry; rule-based summary"],
      ["Appointments scheduled", String(periodAppointments.length), month],
      ["Appointments completed", String(completedAppointments), month],
      ["Appointment completion rate (%)", String(completionRate), month],
      ["Newborns registered", String(periodNewborns.length), month],
      ["Newborns currently flagged urgent", String(urgentNewborns), "Current registry"],
      ["Referrals created", String(periodReferrals.length), month],
      ["Facility", facility, month],
      ["Generated at", new Date().toISOString(), ""],
    ];
    const csv = rows
      .map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(","))
      .join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `babyhealth-facility-report-${month}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h2 className="text-2xl font-bold text-[var(--foreground)]">Reporting &amp; analytics</h2>
          <p className="mt-1 text-sm text-[var(--muted-foreground)]">
            Operational indicators calculated from live Firebase care records.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="sr-only" htmlFor="report-month">
            Reporting month
          </label>
          <Input
            className="w-44"
            id="report-month"
            onChange={(event) => setMonth(event.target.value)}
            type="month"
            value={month}
          />
          <Button onClick={() => window.print()} type="button" variant="outline">
            <Printer size={16} />
            Print
          </Button>
          <Button onClick={exportReport} type="button">
            <ExportSquare size={16} />
            Export CSV
          </Button>
        </div>
      </header>

      <div className="rounded-xl border border-[color-mix(in_oklch,var(--warning)_32%,transparent)] bg-[var(--warning-soft)] p-3.5 text-xs leading-5 text-[var(--foreground)]">
        These are operational summaries, not validated Ministry of Health/HMIS submissions or clinical diagnoses. Review source records before official reporting.
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          label="Registered mothers"
          value={mothers.length}
          detail="Current registry"
          icon={<People size={20} variant="Bulk" />}
        />
        <Metric
          label="Risk indicators"
          value={highRiskMothers}
          detail="Derived from profile fields"
          icon={<Warning2 size={20} variant="Bulk" />}
        />
        <Metric
          label="Visits this month"
          value={periodAppointments.length}
          detail={`${completedAppointments} completed · ${completionRate}%`}
          icon={<CalendarTick size={20} variant="Bulk" />}
        />
        <Metric
          label="Referrals this month"
          value={periodReferrals.length}
          detail={`${urgentNewborns} newborns flagged urgent`}
          icon={<Hospital size={20} variant="Bulk" />}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader className="border-b border-[var(--border)]">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Maternal care activity</CardTitle>
                <CardDescription>{monthLabel(month)}</CardDescription>
              </div>
              <Chart2 size={20} variant="Bulk" className="text-[var(--primary)]" />
            </div>
          </CardHeader>
          <CardContent className="pt-5 space-y-4">
            <Progress
              label="Appointment completion"
              count={completedAppointments}
              total={periodAppointments.length}
              color="bg-[var(--primary)]"
            />
            <Progress
              label="Open referrals"
              count={
                referrals.filter(
                  (item) => !["completed", "cancelled"].includes(stringValue(item.values.status).toLowerCase()),
                ).length
              }
              total={referrals.length}
              color="bg-[var(--accent-warm)]"
            />
            <Progress
              label="Mothers with recorded phone"
              count={mothers.filter((mother) => mother.phone.trim()).length}
              total={mothers.length}
              color="bg-[var(--success)]"
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="border-b border-[var(--border)]">
            <CardTitle>Newborn care activity</CardTitle>
            <CardDescription>{monthLabel(month)}</CardDescription>
          </CardHeader>
          <CardContent className="pt-5">
            <dl className="grid grid-cols-2 gap-3">
              <ReportValue label="Registered this month" value={periodNewborns.length} />
              <ReportValue label="Currently monitored" value={newborns.length} />
              <ReportValue
                label="Attention flags"
                value={
                  newborns.filter((baby) =>
                    ["attention", "urgent"].includes(stringValue(baby.values.status).toLowerCase()),
                  ).length
                }
              />
              <ReportValue label="Urgent flags" value={urgentNewborns} />
            </dl>
          </CardContent>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <CardHeader className="border-b border-[var(--border)]">
          <CardTitle>Appointment activity</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {periodAppointments.length === 0 ? (
            <p className="p-8 text-center text-sm text-[var(--muted-foreground)]">
              No appointments are scheduled in this reporting period.
            </p>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Mother</TableHead>
                    <TableHead>Visit</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {periodAppointments.slice(0, 100).map((appointment) => {
                    const statusVal = stringValue(appointment.values.status, "scheduled").toLowerCase();
                    return (
                      <TableRow key={`${appointment.motherUid}-${appointment.id}`}>
                        <TableCell className="font-semibold text-[var(--foreground)]">
                          {appointment.motherName}
                        </TableCell>
                        <TableCell className="text-[var(--muted-foreground)]">
                          {stringValue(appointment.values.type, "Clinic visit")}
                        </TableCell>
                        <TableCell className="text-[var(--muted-foreground)]">
                          {asDate(appointment.values.scheduledAt)?.toLocaleString() ?? "Not recorded"}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              statusVal === "completed"
                                ? "success"
                                : statusVal === "cancelled"
                                  ? "destructive"
                                  : "default"
                            }
                            className="capitalize"
                          >
                            {statusVal.replaceAll("_", " ")}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              {periodAppointments.length > 100 && (
                <p className="border-t border-[var(--border)] p-3 text-xs text-[var(--muted-foreground)]">
                  Showing first 100 appointments. CSV export includes the aggregate indicators.
                </p>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </section>
  );
}

function Metric({
  label,
  value,
  detail,
  icon,
}: {
  label: string;
  value: number;
  detail: string;
  icon: React.ReactNode;
}) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between text-xs font-semibold text-[var(--muted-foreground)]">
        <span>{label}</span>
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--primary-soft)] text-[var(--primary)]">
          {icon}
        </span>
      </div>
      <p className="mt-2.5 text-2xl font-bold text-[var(--foreground)] bh-tabular">{value}</p>
      <p className="mt-1 text-xs text-[var(--muted-foreground)]">{detail}</p>
    </Card>
  );
}

function Progress({
  label,
  count,
  total,
  color,
}: {
  label: string;
  count: number;
  total: number;
  color: string;
}) {
  const percent = total ? Math.round((count / total) * 100) : 0;
  return (
    <div>
      <div className="mb-1.5 flex justify-between gap-3 text-sm">
        <span className="text-[var(--foreground)]">{label}</span>
        <span className="font-mono text-xs font-semibold text-[var(--foreground)] bh-tabular">
          {count}/{total} · {percent}%
        </span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-[var(--muted)]">
        <div className={`h-full rounded-full transition-all ${color}`} style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

function ReportValue({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--muted)] p-3.5">
      <dt className="text-xs font-medium text-[var(--muted-foreground)]">{label}</dt>
      <dd className="mt-1 text-xl font-bold text-[var(--foreground)] bh-tabular">{value}</dd>
    </div>
  );
}

function monthLabel(value: string): string {
  const date = new Date(`${value}-01T12:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

function stringValue(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asDate(value: unknown): Date | null {
  if (value instanceof Date) return value;
  return value && typeof value === "object" && "toDate" in value &&
    typeof value.toDate === "function"
    ? value.toDate()
    : null;
}
