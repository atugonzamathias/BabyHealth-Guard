"use client";

import { CalendarAdd, DocumentText, MessageText1 } from "iconsax-reactjs";
import type { CareRecord, MotherProfile, MotherScopedRecord } from "@/lib/care-data";
import { MotherCareAssignment } from "@/components/mother-care-assignment";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type RecordsState = {
  dailyVitals: CareRecord[];
  healthLogs: CareRecord[];
  appointments: CareRecord[];
};

function displayDate(value: unknown): string {
  if (!value || typeof value !== "object" || !("toDate" in value)) return "Date not recorded";
  const date = (value as { toDate: () => Date }).toDate();
  return Number.isNaN(date.getTime())
    ? "Date not recorded"
    : date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function recordSummary(record: CareRecord): string {
  const values = record.values;
  if (typeof values.type === "string") {
    return values.type.replaceAll("_", " ");
  }
  if (typeof values.day === "object" && values.day !== null) {
    return `Daily check-in · ${displayDate(values.day)}`;
  }
  return "Health record";
}

export function MotherProfileSheet({
  open,
  onOpenChange,
  mother,
  records,
  newborns,
  facility,
  canManageStaff,
  onRecordCare,
  onScheduleVisit,
  onSendSms,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mother: MotherProfile | null;
  records: RecordsState;
  newborns: MotherScopedRecord[];
  facility: string;
  canManageStaff: boolean;
  onRecordCare: () => void;
  onScheduleVisit: () => void;
  onSendSms: () => void;
}) {
  const initials =
    mother?.fullName
      .split(" ")
      .filter(Boolean)
      .map((n) => n[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() ?? "M";

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="max-w-2xl overflow-y-auto p-0" side="right">
        <SheetHeader className="bh-mesh-panel">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[var(--primary)] text-lg font-bold text-[var(--primary-foreground)] shadow-[var(--shadow-sm)]">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <SheetTitle>{mother?.fullName ?? "Mother profile"}</SheetTitle>
                {mother && (
                  <Badge variant={mother.maternalStatus === "baby" ? "accent" : "success"}>
                    {mother.maternalStatus === "baby" ? "Postnatal" : "Expecting"}
                  </Badge>
                )}
              </div>
              <SheetDescription className="mt-1">
                {mother
                  ? [
                      mother.age ? `${mother.age} years` : "Age not recorded",
                      mother.village,
                      mother.language,
                    ]
                      .filter(Boolean)
                      .join(" · ")
                  : "Select a mother to review her care records."}
              </SheetDescription>
            </div>
          </div>

          {mother && (
            <div className="mt-4 flex flex-wrap gap-2">
              <Button onClick={onRecordCare} size="sm" type="button">
                <DocumentText size={15} variant="Bulk" />
                Record care
              </Button>
              <Button onClick={onScheduleVisit} size="sm" type="button" variant="outline">
                <CalendarAdd size={15} />
                Schedule visit
              </Button>
              <Button onClick={onSendSms} size="sm" type="button" variant="outline">
                <MessageText1 size={15} />
                Send SMS
              </Button>
            </div>
          )}
        </SheetHeader>

        {mother && (
          <div className="space-y-6 p-6">
            <dl className="grid gap-3 rounded-2xl border border-[var(--border)] bg-[var(--muted)] p-4 text-sm sm:grid-cols-2">
              <ProfileField label="Pregnancy stage" value={mother.pregnancyStage || "Not recorded"} />
              <ProfileField
                label="Recorded conditions"
                value={mother.conditions.join(", ") || "None recorded"}
              />
              <ProfileField
                label="Assigned staff"
                value={mother.assignedStaffName || mother.midwifeName || "Unassigned"}
              />
              <ProfileField label="Facility" value={mother.facilityName || facility} />
            </dl>

            {canManageStaff && (
              <MotherCareAssignment
                key={`${mother.uid}-${mother.assignedStaffUid ?? ""}`}
                mother={mother}
              />
            )}

            <Tabs defaultValue="daily">
              <TabsList className="w-full justify-start overflow-x-auto">
                <TabsTrigger value="daily">Daily records</TabsTrigger>
                <TabsTrigger value="overview">Health logs</TabsTrigger>
                <TabsTrigger value="appointments">Appointments</TabsTrigger>
                <TabsTrigger value="newborns">Newborns</TabsTrigger>
              </TabsList>

              <TabsContent value="daily">
                <div className="rounded-xl border border-[var(--border)] bg-[var(--card)]">
                  <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
                    <h3 className="text-sm font-bold text-[var(--foreground)]">
                      Daily care records
                    </h3>
                    <Button onClick={onRecordCare} size="sm" type="button" variant="soft">
                      + Add record
                    </Button>
                  </div>
                  {records.dailyVitals.length === 0 ? (
                    <p className="p-6 text-center text-sm text-[var(--muted-foreground)]">
                      No daily care records have been recorded.
                    </p>
                  ) : (
                    <div className="divide-y divide-[var(--border)]">
                      {records.dailyVitals.map((record) => (
                        <div
                          key={record.id}
                          className="grid items-center gap-3 p-4 text-sm sm:grid-cols-3"
                        >
                          <div>
                            <strong className="text-[var(--foreground)]">
                              {displayDate(record.values.day)}
                            </strong>
                            <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
                              Daily check-in
                            </p>
                          </div>
                          <div className="font-mono text-xs text-[var(--foreground)] bh-tabular">
                            BP {String(record.values.systolic ?? "—")}/
                            {String(record.values.diastolic ?? "—")} mmHg
                            <p className="mt-0.5 font-sans text-[var(--muted-foreground)]">
                              Kicks: {String(record.values.kicks ?? "Not recorded")}
                            </p>
                          </div>
                          <Badge variant="success" className="justify-self-start sm:justify-self-end">
                            Recorded
                          </Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </TabsContent>

              <TabsContent value="overview">
                <RecordSection
                  emptyText="No health logs have been recorded."
                  records={records.healthLogs}
                  title="Recent health logs"
                />
              </TabsContent>

              <TabsContent value="appointments">
                <RecordSection
                  emptyText="No appointments have been scheduled."
                  records={records.appointments}
                  title="Appointments"
                />
              </TabsContent>

              <TabsContent value="newborns">
                <RecordSection
                  emptyText="No newborns have been registered."
                  records={newborns.filter((item) => item.motherUid === mother.uid)}
                  title="Newborns"
                />
              </TabsContent>
            </Tabs>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

function ProfileField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
        {label}
      </dt>
      <dd className="mt-0.5 font-semibold text-[var(--foreground)]">{value}</dd>
    </div>
  );
}

function RecordSection({
  title,
  records,
  emptyText,
}: {
  title: string;
  records: CareRecord[];
  emptyText: string;
}) {
  return (
    <section className="rounded-xl border border-[var(--border)] bg-[var(--card)]">
      <div className="border-b border-[var(--border)] px-4 py-3">
        <h3 className="text-sm font-bold text-[var(--foreground)]">{title}</h3>
      </div>
      {records.length === 0 ? (
        <p className="p-6 text-center text-sm text-[var(--muted-foreground)]">{emptyText}</p>
      ) : (
        <ul className="divide-y divide-[var(--border)]">
          {records.slice(0, 8).map((record) => (
            <li className="flex flex-wrap justify-between gap-2 px-4 py-3" key={record.id}>
              <span className="text-sm font-medium capitalize text-[var(--foreground)]">
                {recordSummary(record)}
              </span>
              <span className="text-xs text-[var(--muted-foreground)]">
                {displayDate(
                  record.values.updatedAt ??
                    record.values.createdAt ??
                    record.values.scheduledAt,
                )}
              </span>
              {typeof record.values.systolic === "number" &&
                typeof record.values.diastolic === "number" && (
                  <span className="w-full font-mono text-xs text-[var(--muted-foreground)]">
                    BP {record.values.systolic}/{record.values.diastolic}
                    {typeof record.values.kicks === "number" &&
                      ` · ${record.values.kicks} kicks`}
                    {typeof record.values.ironTaken === "boolean" &&
                      ` · Iron ${record.values.ironTaken ? "taken" : "not taken"}`}
                  </span>
                )}
              {typeof record.values.sign === "string" && (
                <span className="w-full text-xs text-[var(--destructive)]">
                  Reported sign: {record.values.sign}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
