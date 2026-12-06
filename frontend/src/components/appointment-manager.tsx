"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Calendar, CalendarAdd, CalendarTick, Clock, ExportSquare, SearchNormal1 } from "iconsax-reactjs";
import {
  createMotherAppointment,
  updateMotherAppointmentStatus,
  type AppointmentRecord,
  type MotherProfile,
} from "@/lib/care-data";
import { successMessage } from "@/lib/success-message";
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

const APPOINTMENT_TYPES = [
  { value: "ANTENATAL", label: "Antenatal care" },
  { value: "DELIVERY", label: "Delivery planning" },
  { value: "POSTNATAL", label: "Postnatal care" },
  { value: "IMMUNIZATION", label: "Newborn immunization" },
];

const REMINDER_INTERVALS = [
  { minutes: 5, label: "5 minutes before" },
  { minutes: 30, label: "30 minutes before" },
  { minutes: 60, label: "1 hour before" },
  { minutes: 720, label: "12 hours before" },
  { minutes: 1440, label: "24 hours before" },
];

type AppointmentFilter = "ALL" | "TODAY" | "MISSED";

function defaultAppointmentDate(): string {
  const date = new Date();
  date.setDate(date.getDate() + 7);
  date.setHours(9, 0, 0, 0);
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return localDate.toISOString().slice(0, 16);
}

function appointmentDate(appointment: AppointmentRecord): Date | null {
  const value = appointment.values.scheduledAt;
  return value instanceof Date
    ? value
    : value && typeof value === "object" && "toDate" in value &&
        typeof value.toDate === "function"
      ? value.toDate()
      : null;
}

function appointmentStatus(appointment: AppointmentRecord): string {
  const status = stringValue(appointment.values.status, "scheduled").toLowerCase();
  const date = appointmentDate(appointment);
  if (
    date &&
    date < new Date(new Date().setHours(0, 0, 0, 0)) &&
    !["completed", "cancelled", "missed"].includes(status)
  ) {
    return "missed";
  }
  return status;
}

function stringValue(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

export function AppointmentManager({
  appointments,
  mothers,
  initialMotherUid,
  staffName,
  facility,
  isLoading,
}: {
  appointments: AppointmentRecord[];
  mothers: MotherProfile[];
  initialMotherUid: string;
  staffName: string;
  facility: string;
  isLoading: boolean;
}) {
  const [filter, setFilter] = useState<AppointmentFilter>("ALL");
  const [search, setSearch] = useState("");
  const [bookOpen, setBookOpen] = useState(false);
  const [motherUid, setMotherUid] = useState(initialMotherUid);
  const [type, setType] = useState(APPOINTMENT_TYPES[0].value);
  const [scheduledAt, setScheduledAt] = useState(() => defaultAppointmentDate());
  const [reminderMinutes, setReminderMinutes] = useState(60);
  const [sendSms, setSendSms] = useState(false);
  const [clinic, setClinic] = useState(facility);
  const [agenda, setAgenda] = useState("");
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState("");
  const [currentTime, setCurrentTime] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setCurrentTime(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const selectedMotherUid = mothers.some((mother) => mother.uid === motherUid)
    ? motherUid
    : "";
  const selectedMother = mothers.find((mother) => mother.uid === selectedMotherUid);
  const scheduledDate = new Date(scheduledAt);
  const remainingMilliseconds = scheduledDate.getTime() - currentTime.getTime();

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date(todayStart);
  todayEnd.setDate(todayEnd.getDate() + 1);
  const missedCount = appointments.filter((appointment) => {
    const date = appointmentDate(appointment);
    return (
      date !== null &&
      date < todayStart &&
      !["completed", "cancelled", "missed"].includes(appointmentStatus(appointment))
    );
  }).length;
  const todayCount = appointments.filter((appointment) => {
    const date = appointmentDate(appointment);
    return date !== null && date >= todayStart && date < todayEnd;
  }).length;

  const visibleAppointments = appointments.filter((appointment) => {
    const date = appointmentDate(appointment);
    const status = appointmentStatus(appointment);
    const matchesFilter =
      filter === "ALL" ||
      (filter === "TODAY" && date !== null && date >= todayStart && date < todayEnd) ||
      (filter === "MISSED" &&
        date !== null &&
        date < todayStart &&
        !["completed", "cancelled", "missed"].includes(status));
    const searchText = [
      appointment.motherName,
      appointment.motherPhone,
      appointment.values.clinic,
      appointment.values.type,
      appointment.values.agenda,
    ]
      .filter((value): value is string => typeof value === "string")
      .join(" ")
      .toLowerCase();
    return matchesFilter && searchText.includes(search.trim().toLowerCase());
  });

  async function handleSchedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    setNotice("");
    const date = new Date(scheduledAt);
    if (!selectedMotherUid || Number.isNaN(date.getTime())) {
      setFormError("Select a mother and a valid appointment date.");
      return;
    }
    if (date <= new Date()) {
      setFormError("Choose a date and time in the future.");
      return;
    }
    if (sendSms && reminderMinutes * 60_000 > date.getTime() - Date.now()) {
      setFormError("Choose a shorter reminder interval or a later appointment time.");
      return;
    }
    if (sendSms && !selectedMother?.phone) {
      setFormError(
        "This mother has no phone number on her profile. Add it or turn off appointment SMS.",
      );
      return;
    }
    setIsSaving(true);
    try {
      const result = await createMotherAppointment({
        motherUid: selectedMotherUid,
        scheduledAt: date,
        type,
        clinic: clinic.trim() || facility,
        agenda: agenda.trim(),
        staffName,
        reminderMinutes,
        sendSms,
      });
      setMotherUid("");
      setType(APPOINTMENT_TYPES[0].value);
      setScheduledAt(defaultAppointmentDate());
      setReminderMinutes(60);
      setSendSms(false);
      setClinic("");
      setAgenda("");
      const msg =
        result.confirmationStatus === "accepted"
          ? "Appointment saved. Confirmation SMS accepted and reminder queued."
          : result.confirmationStatus === "failed"
            ? "Appointment saved, but confirmation SMS was not accepted."
            : "Appointment saved without SMS.";
      setNotice(msg);
      successMessage(msg);
      setBookOpen(false);
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : "Could not schedule the appointment.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function handleStatusChange(appointment: AppointmentRecord, status: string) {
    setActionError("");
    setUpdatingId(appointment.id);
    try {
      await updateMotherAppointmentStatus(appointment.motherUid, appointment.id, status);
      successMessage(`Appointment marked ${status}.`);
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : "Could not update appointment status.",
      );
    } finally {
      setUpdatingId("");
    }
  }

  function downloadTodaysSchedule() {
    const rows = [
      ["Mother", "Phone", "Visit type", "Date and time", "Clinic", "Status"],
      ...appointments
        .filter((appointment) => {
          const date = appointmentDate(appointment);
          return date !== null && date >= todayStart && date < todayEnd;
        })
        .map((appointment) => [
          appointment.motherName,
          appointment.motherPhone,
          stringValue(appointment.values.type),
          appointmentDate(appointment)?.toLocaleString() ?? "",
          stringValue(appointment.values.clinic),
          appointmentStatus(appointment),
        ]),
    ];
    const csv = rows
      .map((row) =>
        row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(","),
      )
      .join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `clinic-schedule-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h2 className="text-2xl font-bold text-[var(--foreground)]">Visits &amp; reminders</h2>
          <p className="mt-1 text-sm text-[var(--muted-foreground)]">
            Schedule clinic visits, send optional SMS reminders, and track appointment attendance.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={downloadTodaysSchedule} type="button" variant="outline">
            <ExportSquare size={16} />
            Download today&apos;s schedule
          </Button>
          <Button onClick={() => setBookOpen(true)} type="button">
            <CalendarAdd size={16} variant="Bulk" />
            Book a visit
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-[var(--muted-foreground)]">
            <span>All appointments</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--primary-soft)] text-[var(--primary)]">
              <Calendar size={18} variant="Bulk" />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-bold text-[var(--foreground)] bh-tabular">
            {appointments.length}
          </p>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-[var(--muted-foreground)]">
            <span>Scheduled today</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--success-soft)] text-[var(--success)]">
              <CalendarTick size={18} variant="Bulk" />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-bold text-[var(--foreground)] bh-tabular">
            {todayCount}
          </p>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-[var(--muted-foreground)]">
            <span>Follow-up needed</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-warm)]">
              <Clock size={18} variant="Bulk" />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-bold text-[var(--foreground)] bh-tabular">
            {missedCount}
          </p>
        </Card>
      </div>

      {notice && (
        <p role="status" className="rounded-xl bg-[var(--success-soft)] p-3.5 text-sm text-[var(--success)]">
          {notice}
        </p>
      )}

      <Card className="overflow-hidden">
        <CardHeader className="space-y-4 border-b border-[var(--border)]">
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["ALL", `All (${appointments.length})`],
                ["TODAY", `Today (${todayCount})`],
                ["MISSED", `Missed (${missedCount})`],
              ] as const
            ).map(([value, label]) => (
              <Button
                aria-pressed={filter === value}
                key={value}
                onClick={() => setFilter(value)}
                size="sm"
                type="button"
                variant={filter === value ? "default" : "secondary"}
              >
                {label}
              </Button>
            ))}
          </div>
          <div className="relative">
            <SearchNormal1
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)]"
            />
            <Input
              aria-label="Search appointments"
              className="pl-9"
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search mother, phone, visit, or clinic…"
              type="search"
              value={search}
            />
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {actionError && (
            <p role="alert" className="m-4 rounded-xl bg-[var(--destructive-soft)] p-3 text-sm text-[var(--destructive)]">
              {actionError}
            </p>
          )}
          {isLoading ? (
            <p className="p-6 text-sm text-[var(--muted-foreground)]">Loading appointments…</p>
          ) : visibleAppointments.length === 0 ? (
            <p className="p-8 text-center text-sm text-[var(--muted-foreground)]">
              {appointments.length === 0
                ? "No appointments have been scheduled."
                : "No appointments match this filter."}
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {visibleAppointments.map((appointment) => {
                const status = appointmentStatus(appointment);
                const date = appointmentDate(appointment);
                return (
                  <li
                    className="flex flex-col gap-3 p-5 transition-colors hover:bg-[var(--muted)] sm:flex-row sm:items-center sm:justify-between"
                    key={`${appointment.motherUid}-${appointment.id}`}
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="font-display text-base font-bold text-[var(--foreground)]">
                        {appointment.motherName}
                      </p>
                      <p className="text-sm text-[var(--foreground)]">
                        {stringValue(appointment.values.type, "Clinic visit")}
                        {appointment.motherPhone ? ` · ${appointment.motherPhone}` : ""}
                      </p>
                      <p className="text-xs text-[var(--muted-foreground)]">
                        {date?.toLocaleString() ?? "Date not recorded"} ·{" "}
                        {stringValue(appointment.values.clinic, "Clinic not recorded")}
                      </p>
                      {typeof appointment.values.agenda === "string" &&
                        appointment.values.agenda && (
                          <p className="text-xs text-[var(--muted-foreground)]">
                            {appointment.values.agenda}
                          </p>
                        )}
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <Badge
                        variant={
                          status === "completed"
                            ? "success"
                            : status === "missed" || status === "cancelled"
                              ? "destructive"
                              : "default"
                        }
                        className="capitalize"
                      >
                        {status.replaceAll("_", " ")}
                      </Badge>
                      {status !== "completed" && status !== "cancelled" && (
                        <>
                          <Button
                            disabled={updatingId === appointment.id}
                            onClick={() => handleStatusChange(appointment, "completed")}
                            size="sm"
                            type="button"
                            variant="outline"
                          >
                            {updatingId === appointment.id ? "Saving…" : "Complete"}
                          </Button>
                          <Button
                            disabled={updatingId === appointment.id}
                            onClick={() => handleStatusChange(appointment, "cancelled")}
                            size="sm"
                            type="button"
                            variant="destructive-outline"
                          >
                            Cancel
                          </Button>
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Book Visit Modal Dialog */}
      <Dialog open={bookOpen} onOpenChange={setBookOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Book a clinic visit</DialogTitle>
            <DialogDescription>
              Saved to the mother&apos;s Firestore profile. SMS confirmation is optional and requires verified consent.
            </DialogDescription>
          </DialogHeader>

          <form className="space-y-4" onSubmit={handleSchedule}>
            <div className="space-y-1.5">
              <Label htmlFor="appt-mother">Mother</Label>
              <Select
                id="appt-mother"
                onChange={(event) => setMotherUid(event.target.value)}
                required
                value={selectedMotherUid}
              >
                <option value="">Select a mother</option>
                {mothers.map((mother) => (
                  <option key={mother.uid} value={mother.uid}>
                    {mother.fullName}
                  </option>
                ))}
              </Select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="appt-type">Visit type</Label>
                <Select
                  id="appt-type"
                  onChange={(event) => setType(event.target.value)}
                  value={type}
                >
                  {APPOINTMENT_TYPES.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="appt-date">Date and time</Label>
                <Input
                  id="appt-date"
                  min={new Date(
                    currentTime.getTime() - currentTime.getTimezoneOffset() * 60_000,
                  )
                    .toISOString()
                    .slice(0, 16)}
                  onChange={(event) => setScheduledAt(event.target.value)}
                  required
                  type="datetime-local"
                  value={scheduledAt}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="appt-clinic">Clinic</Label>
                <Input
                  id="appt-clinic"
                  onChange={(event) => setClinic(event.target.value)}
                  value={clinic}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="appt-reminder">Reminder time</Label>
                <Select
                  id="appt-reminder"
                  onChange={(event) => setReminderMinutes(Number(event.target.value))}
                  value={reminderMinutes}
                >
                  {REMINDER_INTERVALS.map((option) => (
                    <option
                      disabled={sendSms && option.minutes * 60_000 > remainingMilliseconds}
                      key={option.minutes}
                      value={option.minutes}
                    >
                      {option.label}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--muted)] p-3 text-xs leading-5 text-[var(--foreground)]">
              <input
                checked={sendSms}
                className="mt-0.5 h-4 w-4 accent-[var(--primary)]"
                onChange={(event) => setSendSms(event.target.checked)}
                type="checkbox"
              />
              <span>
                Send confirmation SMS now and schedule reminder. Mother consented to SMS.
                {selectedMother && !selectedMother.phone && (
                  <span className="mt-1 block text-[var(--warning)]">
                    No phone number is recorded for this mother.
                  </span>
                )}
              </span>
            </label>

            <div className="space-y-1.5">
              <Label htmlFor="appt-agenda">Visit notes</Label>
              <Textarea
                id="appt-agenda"
                onChange={(event) => setAgenda(event.target.value)}
                rows={3}
                value={agenda}
              />
            </div>

            {formError && (
              <p role="alert" className="rounded-xl bg-[var(--destructive-soft)] p-3 text-sm text-[var(--destructive)]">
                {formError}
              </p>
            )}

            <DialogFooter>
              <Button
                onClick={() => setBookOpen(false)}
                type="button"
                variant="secondary"
              >
                Cancel
              </Button>
              <Button disabled={isSaving || mothers.length === 0} type="submit">
                {isSaving ? "Scheduling…" : "Schedule appointment"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
