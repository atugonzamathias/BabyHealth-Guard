"use client";

import { useMemo, useState } from "react";
import { ArrowRight2, Call, Location, People, SearchNormal1 } from "iconsax-reactjs";
import type { MotherProfile } from "@/lib/care-data";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export function MotherDirectory({
  mothers,
  loading,
  onOpen,
}: {
  mothers: MotherProfile[];
  loading: boolean;
  onOpen: (id: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [facility, setFacility] = useState("");
  const [staff, setStaff] = useState("");

  const facilities = useMemo(
    () => [...new Set(mothers.map((m) => m.facilityName))].filter(Boolean),
    [mothers],
  );
  const staffOptions = useMemo(
    () => [...new Set(mothers.map((m) => m.assignedStaffName))].filter(Boolean),
    [mothers],
  );

  const rows = useMemo(
    () =>
      mothers.filter(
        (m) =>
          (!status || m.maternalStatus === status) &&
          (!facility || m.facilityName === facility) &&
          (!staff || m.assignedStaffName === staff) &&
          [m.fullName, m.phone, m.village]
            .join(" ")
            .toLowerCase()
            .includes(search.toLowerCase()),
      ),
    [mothers, search, status, facility, staff],
  );

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 border-b border-[var(--border)] sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--primary-soft)] text-[var(--primary)]">
            <People size={20} variant="Bulk" />
          </div>
          <div>
            <CardTitle>All mothers</CardTitle>
            <CardDescription>
              Search, filter, and open quick-view patient records
            </CardDescription>
          </div>
        </div>
        <Badge variant="default" className="bh-tabular self-start sm:self-auto">
          {rows.length} {rows.length === 1 ? "record" : "records"}
        </Badge>
      </CardHeader>

      <CardContent className="pt-5">
        <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.6fr)_1fr_1fr_1fr]">
          <div className="relative">
            <SearchNormal1
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)]"
            />
            <Input
              aria-label="Search mothers"
              className="pl-9"
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, phone, village…"
              value={search}
            />
          </div>
          <Select
            aria-label="Maternal status"
            onChange={(e) => setStatus(e.target.value)}
            value={status}
          >
            <option value="">All maternal statuses</option>
            <option value="expecting">Expecting</option>
            <option value="baby">Postnatal</option>
          </Select>
          <Select
            aria-label="Facility"
            onChange={(e) => setFacility(e.target.value)}
            value={facility}
          >
            <option value="">All facilities</option>
            {facilities.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Assigned staff"
            onChange={(e) => setStaff(e.target.value)}
            value={staff}
          >
            <option value="">All assigned staff</option>
            {staffOptions.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </Select>
        </div>

        <div className="overflow-hidden rounded-xl border border-[var(--border)]">
          {loading ? (
            <div className="space-y-3 p-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : rows.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--muted)] text-[var(--muted-foreground)]">
                <People size={20} variant="Bulk" />
              </div>
              <p className="text-sm font-medium text-[var(--foreground)]">
                No matching mother records
              </p>
              <p className="text-xs text-[var(--muted-foreground)]">
                Try clearing a filter or register a new mother profile.
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Patient</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Maternal status</TableHead>
                  <TableHead>Facility</TableHead>
                  <TableHead>Assigned staff</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((m) => {
                  const initials = m.fullName
                    .split(" ")
                    .filter(Boolean)
                    .map((n) => n[0])
                    .slice(0, 2)
                    .join("")
                    .toUpperCase();
                  return (
                    <TableRow
                      key={m.uid}
                      className="cursor-pointer"
                      onClick={() => onOpen(m.uid)}
                    >
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--primary-soft)] text-xs font-bold text-[var(--primary)]">
                            {initials || "M"}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-[var(--foreground)]">
                              {m.fullName}
                            </p>
                            <p className="flex items-center gap-1 text-xs text-[var(--muted-foreground)]">
                              <Location size={12} variant="Linear" />
                              {m.village || "Village not recorded"}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-[var(--muted-foreground)]">
                        <span className="inline-flex items-center gap-1.5">
                          <Call size={13} className="text-[var(--primary)]" />
                          {m.phone || "Not recorded"}
                        </span>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={m.maternalStatus === "baby" ? "accent" : "success"}
                        >
                          {m.maternalStatus === "baby" ? "Postnatal" : "Expecting"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-[var(--muted-foreground)]">
                        {m.facilityName || "Unassigned"}
                      </TableCell>
                      <TableCell className="text-sm text-[var(--foreground)]">
                        {m.assignedStaffName || m.midwifeName || (
                          <span className="text-[var(--muted-foreground)]">Unassigned</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpen(m.uid);
                          }}
                          type="button"
                        >
                          View profile
                          <ArrowRight2 size={14} />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </div>

        <p className="mt-4 text-xs text-[var(--muted-foreground)] bh-tabular">
          Showing {rows.length} of {mothers.length} registered mothers
        </p>
      </CardContent>
    </Card>
  );
}
