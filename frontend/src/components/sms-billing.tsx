"use client";

import { useCallback, useEffect, useState } from "react";
import { ExportSquare, MessageText1, Refresh, Sms, Wallet3, Warning2 } from "iconsax-reactjs";
import { auth } from "@/lib/firebase";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type SmsLog = {
  id: string;
  recipient: string;
  message: string;
  category: string;
  status: "accepted" | "failed";
  deliveryStatus: string;
  providerStatus: string | null;
  segmentCount: number;
  cost: number;
  createdAt: string | null;
};

type SmsBillingData = {
  balance: string;
  currency: string | null;
  balanceAmount: number | null;
  estimatedSmsRemaining: number | null;
  totalSent: number;
  totalAttempts: number;
  successful: number;
  failed: number;
  totalSegments: number;
  estimatedCost: number;
  costPerSegment: number;
  smsLogs: SmsLog[];
  page: number;
  pageSize: number;
  totalLogs: number;
  hasMore: boolean;
};

function formatUgx(value: number): string {
  return new Intl.NumberFormat("en-UG", {
    style: "currency",
    currency: "UGX",
    maximumFractionDigits: 0,
  }).format(value);
}

function formatDate(value: string | null): string {
  if (!value) return "Date not recorded";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date not recorded"
    : date.toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      });
}

export function SmsBilling() {
  const [data, setData] = useState<SmsBillingData | null>(null);
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const loadBilling = useCallback(async (requestedPage: number) => {
    const user = auth.currentUser;
    if (!user) {
      setError("Sign in again to view SMS billing.");
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError("");
    try {
      const token = await user.getIdToken();
      const response = await fetch(
        `/api/admin/sms-billing?page=${requestedPage}&pageSize=25`,
        {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        },
      );
      const result = (await response.json().catch(() => null)) as
        | (SmsBillingData & { error?: string })
        | null;
      if (!response.ok) {
        throw new Error(result?.error ?? "Could not load SMS billing information.");
      }
      if (!result) throw new Error("The SMS billing response was invalid.");
      setData(result);
      setPage(requestedPage);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Could not load SMS billing information.",
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadBilling(1), 0);
    return () => window.clearTimeout(timer);
  }, [loadBilling]);

  const balanceDisplay = data
    ? data.balance
    : isLoading
      ? "Loading…"
      : "Unavailable";

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-xl font-bold text-[var(--foreground)]">SMS billing &amp; usage</h3>
          <p className="mt-1 text-sm text-[var(--muted-foreground)]">
            Africa&apos;s Talking wallet balance and estimated message usage.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--primary-foreground)] shadow-[var(--shadow-xs)] transition hover:bg-[var(--primary-strong)]"
            href="https://account.africastalking.com/"
            rel="noopener noreferrer"
            target="_blank"
          >
            <ExportSquare size={16} />
            Top up on Africa&apos;s Talking
          </a>
          <Button
            disabled={isLoading}
            onClick={() => void loadBilling(page)}
            type="button"
            variant="outline"
          >
            <Refresh size={16} />
            {isLoading ? "Refreshing…" : "Refresh"}
          </Button>
        </div>
      </div>

      {error && (
        <p className="rounded-xl bg-[var(--destructive-soft)] p-3.5 text-sm text-[var(--destructive)]" role="alert">
          {error}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Current wallet balance"
          value={balanceDisplay}
          icon={<Wallet3 size={18} variant="Bulk" />}
        />
        <MetricCard
          label="Est. SMS remaining"
          value={
            data?.estimatedSmsRemaining == null
              ? "—"
              : data.estimatedSmsRemaining.toLocaleString()
          }
          icon={<MessageText1 size={18} variant="Bulk" />}
        />
        <MetricCard
          label="Total messages sent"
          value={data ? data.totalSent.toLocaleString() : "—"}
          icon={<Sms size={18} variant="Bulk" />}
        />
        <MetricCard
          label="Failed messages"
          value={data ? data.failed.toLocaleString() : "—"}
          icon={<Warning2 size={18} variant="Bulk" />}
        />
      </div>

      {data && (
        <div className="flex flex-wrap gap-x-6 gap-y-2 rounded-xl border border-[var(--border)] bg-[var(--muted)] px-4 py-3 text-xs text-[var(--muted-foreground)] bh-tabular">
          <span>SMS attempts: <strong className="text-[var(--foreground)]">{data.totalAttempts.toLocaleString()}</strong></span>
          <span>Accepted by provider: <strong className="text-[var(--foreground)]">{data.successful.toLocaleString()}</strong></span>
          <span>Estimated cost: <strong className="text-[var(--foreground)]">{formatUgx(data.estimatedCost)}</strong></span>
          <span>Segments: <strong className="text-[var(--foreground)]">{data.totalSegments.toLocaleString()}</strong></span>
          <span>Rate: <strong className="text-[var(--foreground)]">{formatUgx(data.costPerSegment)}/seg</strong></span>
        </div>
      )}

      <Card className="overflow-hidden">
        <CardHeader className="border-b border-[var(--border)]">
          <CardTitle>Recent SMS activity</CardTitle>
          <CardDescription>
            Segment costs are estimates. Provider acceptance does not confirm handset delivery.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading && !data ? (
            <p className="p-6 text-sm text-[var(--muted-foreground)]">
              Loading wallet and SMS activity…
            </p>
          ) : data?.smsLogs.length ? (
            <>
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Date</TableHead>
                    <TableHead>Recipient</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Segments</TableHead>
                    <TableHead className="text-right">Est. cost</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.smsLogs.map((log) => (
                    <TableRow key={`${log.id}-${log.recipient}`}>
                      <TableCell className="whitespace-nowrap text-xs text-[var(--muted-foreground)]">
                        {formatDate(log.createdAt)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap font-mono text-xs font-semibold text-[var(--foreground)]">
                        {log.recipient || "Not recorded"}
                      </TableCell>
                      <TableCell className="capitalize text-[var(--muted-foreground)]">
                        {log.category.replaceAll("_", " ")}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            log.status === "failed"
                              ? "destructive"
                              : log.deliveryStatus === "pending"
                                ? "warning"
                                : "success"
                          }
                        >
                          {log.status === "failed" ? "Failed" : "Success"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs bh-tabular text-[var(--muted-foreground)]">
                        {log.segmentCount}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right font-mono text-xs font-semibold bh-tabular text-[var(--foreground)]">
                        {formatUgx(log.cost)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <div className="flex items-center justify-between border-t border-[var(--border)] px-4 py-3">
                <p className="text-xs text-[var(--muted-foreground)] bh-tabular">
                  Page {data.page} · {data.totalLogs.toLocaleString()} total messages
                </p>
                <div className="flex gap-2">
                  <Button
                    disabled={isLoading || page <= 1}
                    onClick={() => void loadBilling(page - 1)}
                    size="sm"
                    type="button"
                    variant="outline"
                  >
                    Previous
                  </Button>
                  <Button
                    disabled={isLoading || !data.hasMore}
                    onClick={() => void loadBilling(page + 1)}
                    size="sm"
                    type="button"
                    variant="outline"
                  >
                    Next
                  </Button>
                </div>
              </div>
            </>
          ) : (
            <p className="p-6 text-sm text-[var(--muted-foreground)]">
              No outbound SMS activity has been recorded yet.
            </p>
          )}
        </CardContent>
      </Card>
    </section>
  );
}

function MetricCard({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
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
      <p className="mt-2.5 break-words text-xl font-bold text-[var(--foreground)] bh-tabular">
        {value}
      </p>
    </Card>
  );
}
