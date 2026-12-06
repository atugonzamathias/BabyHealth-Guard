"use client";

import { useMemo, useState, type FormEvent } from "react";
import { MessageText1, People, Send2, Sms } from "iconsax-reactjs";
import { successMessage, swalConfirm } from "@/lib/success-message";
import {
  sendSmsToMother,
  type MotherProfile,
  type MotherScopedRecord,
} from "@/lib/care-data";
import { MAX_BASE_MESSAGE_CHARACTERS } from "@/lib/sms-metrics";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label, Select, Textarea } from "@/components/ui/input";

type Props = {
  mothers: MotherProfile[];
  smsLogs: MotherScopedRecord[];
};

export function Communications({ mothers, smsLogs }: Props) {
  const [motherUid, setMotherUid] = useState("");
  const [message, setMessage] = useState("");
  const [category, setCategory] = useState("staff_message");
  const [consentConfirmed, setConsentConfirmed] = useState(false);
  const [filter, setFilter] = useState("all");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [isSending, setIsSending] = useState(false);

  const selectedMother = mothers.find((mother) => mother.uid === motherUid) ?? null;
  const filteredLogs = useMemo(
    () =>
      smsLogs.filter((log) => {
        const direction = stringValue(log.values.direction, "outbound").toLowerCase();
        return filter === "all" || direction === filter;
      }),
    [filter, smsLogs],
  );
  const outboundCount = smsLogs.filter(
    (log) => stringValue(log.values.direction).toLowerCase() === "outbound",
  ).length;

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (!selectedMother || !message.trim()) {
      setError("Select a mother and enter a message.");
      return;
    }
    if (message.trim().length > MAX_BASE_MESSAGE_CHARACTERS) {
      setError(
        `Keep the message to ${MAX_BASE_MESSAGE_CHARACTERS} characters or fewer because staff details use the remaining SMS space.`,
      );
      return;
    }
    if (!consentConfirmed) {
      setError("Confirm that the mother has agreed to receive this SMS.");
      return;
    }
    const confirmed = await swalConfirm({
      title: "Send live SMS?",
      text: `Send this SMS to ${selectedMother.fullName} (${selectedMother.phone || "registered phone"})? Carrier charges may apply.`,
      confirmText: "Send live SMS",
      cancelText: "Review",
    });
    if (!confirmed) return;

    setIsSending(true);
    try {
      await sendSmsToMother(selectedMother.uid, message.trim(), category, true);
      setNotice("Africa's Talking accepted the SMS request. Delivery confirmation may arrive separately.");
      successMessage("Africa's Talking accepted the SMS request. Delivery confirmation may arrive separately.");
      setMessage("");
      setConsentConfirmed(false);
    } catch (sendError) {
      setError(
        sendError instanceof Error
          ? sendError.message
          : "The SMS could not be sent. Check the messaging configuration and try again.",
      );
    } finally {
      setIsSending(false);
    }
  }

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-[var(--foreground)]">SMS &amp; USSD</h2>
          <p className="mt-1 text-sm text-[var(--muted-foreground)]">
            Send a live, staff-initiated SMS. Mothers can access the USSD service via Africa&apos;s Talking.
          </p>
        </div>
        <Badge variant="accent" className="font-mono text-xs px-3 py-1">
          USSD *384*24073#
        </Badge>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        <Metric label="Registered mothers" value={mothers.length} icon={<People size={20} variant="Bulk" />} />
        <Metric label="Outbound SMS entries" value={outboundCount} icon={<Sms size={20} variant="Bulk" />} />
        <Metric label="USSD short code" value="*384*24073#" mono icon={<MessageText1 size={20} variant="Bulk" />} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] items-start">
        <Card>
          <CardHeader className="border-b border-[var(--border)]">
            <CardTitle>Send a live SMS</CardTitle>
            <CardDescription>
              The server resolves the recipient&apos;s phone from Firestore. Confirm consent before sending.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-5">
            <form className="space-y-4" onSubmit={sendMessage}>
              <div className="space-y-1.5">
                <Label htmlFor="sms-mother">Mother</Label>
                <Select
                  id="sms-mother"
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
                      {mother.phone ? ` · ${mother.phone}` : " · no phone recorded"}
                    </option>
                  ))}
                </Select>
              </div>
              {selectedMother && !selectedMother.phone && (
                <p
                  className="rounded-xl border border-[color-mix(in_oklch,var(--warning)_35%,transparent)] bg-[var(--warning-soft)] p-3 text-xs text-[var(--warning)]"
                  role="status"
                >
                  This profile has no phone number. Add one to the mother&apos;s Firestore profile before sending.
                </p>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="sms-category">Message category</Label>
                <Select
                  id="sms-category"
                  onChange={(event) => setCategory(event.target.value)}
                  value={category}
                >
                  <option value="staff_message">Staff message</option>
                  <option value="appointment_reminder">Appointment reminder</option>
                  <option value="care_guidance">Care guidance</option>
                  <option value="follow_up">Follow-up</option>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sms-message">SMS message</Label>
                <Textarea
                  id="sms-message"
                  maxLength={MAX_BASE_MESSAGE_CHARACTERS}
                  onChange={(event) => setMessage(event.target.value)}
                  placeholder="Write clear, concise maternal health guidance…"
                  required
                  rows={5}
                  value={message}
                />
                <span className="block text-right font-mono text-xs text-[var(--muted-foreground)] bh-tabular">
                  {message.length}/{MAX_BASE_MESSAGE_CHARACTERS}
                </span>
              </div>
              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--muted)] p-3 text-sm text-[var(--foreground)]">
                <input
                  checked={consentConfirmed}
                  className="mt-0.5 h-4 w-4 accent-[var(--primary)]"
                  onChange={(event) => setConsentConfirmed(event.target.checked)}
                  type="checkbox"
                />
                <span>I confirmed that this mother agreed to receive this message.</span>
              </label>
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
                className="w-full"
                disabled={isSending || !selectedMother?.phone}
                type="submit"
              >
                <Send2 size={16} variant="Bold" />
                {isSending ? "Sending…" : "Send live SMS"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b border-[var(--border)]">
            <div>
              <CardTitle>SMS activity</CardTitle>
              <CardDescription>
                Provider acceptance is not a handset delivery receipt.
              </CardDescription>
            </div>
            <Select
              aria-label="Filter SMS activity"
              className="w-40"
              onChange={(event) => setFilter(event.target.value)}
              value={filter}
            >
              <option value="all">All activity</option>
              <option value="outbound">Outbound</option>
              <option value="inbound">Inbound</option>
            </Select>
          </CardHeader>
          <CardContent className="p-0">
            {filteredLogs.length === 0 ? (
              <p className="p-6 text-sm text-[var(--muted-foreground)]">
                No SMS activity is recorded yet.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--border)]">
                {filteredLogs.map((log) => {
                  const statusText = stringValue(
                    log.values.deliveryStatus,
                    stringValue(log.values.status, "queued"),
                  );
                  return (
                    <li className="p-4 transition-colors hover:bg-[var(--muted)]" key={`${log.motherUid}-${log.id}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-[var(--foreground)]">
                          {log.motherName} ·{" "}
                          <span className="capitalize text-[var(--muted-foreground)]">
                            {stringValue(log.values.direction, "outbound")}
                          </span>
                        </p>
                        <Badge
                          variant={
                            statusText === "failed"
                              ? "destructive"
                              : statusText === "pending"
                                ? "warning"
                                : "success"
                          }
                          className="capitalize"
                        >
                          {statusText}
                        </Badge>
                      </div>
                      <p className="mt-1.5 text-sm text-[var(--foreground)]">
                        {stringValue(log.values.message, "Message content not recorded")}
                      </p>
                      <p className="mt-1.5 text-xs text-[var(--muted-foreground)]">
                        {stringValue(log.values.category, "SMS").replaceAll("_", " ")} ·{" "}
                        {formatDate(log.values.createdAt)}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </section>
  );
}

function Metric({
  label,
  value,
  icon,
  mono = false,
}: {
  label: string;
  value: number | string;
  icon: React.ReactNode;
  mono?: boolean;
}) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between text-xs font-semibold text-[var(--muted-foreground)]">
        <span>{label}</span>
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--primary-soft)] text-[var(--primary)]">
          {icon}
        </span>
      </div>
      <p
        className={`mt-2.5 text-2xl font-bold text-[var(--foreground)] bh-tabular ${
          mono ? "font-mono text-xl" : ""
        }`}
      >
        {value}
      </p>
    </Card>
  );
}

function stringValue(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function formatDate(value: unknown): string {
  if (value instanceof Date) return value.toLocaleString();
  return value && typeof value === "object" && "toDate" in value &&
    typeof value.toDate === "function"
    ? value.toDate().toLocaleString()
    : "Time not recorded";
}
