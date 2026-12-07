"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowRight2,
  CalendarAdd,
  Camera,
  Chart2,
  Command,
  DocumentText,
  Home2,
  Hospital,
  MessageText1,
  Messages3,
  People,
  SearchNormal1,
  Setting2,
  UserAdd,
  Warning2,
} from "iconsax-reactjs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import type { MotherProfile } from "@/lib/care-data";

export type WorkspaceView =
  | "ussd"
  | "billing"
  | "assistant"
  | "overview"
  | "emergencies"
  | "mothers"
  | "enter-record"
  | "baby-vision"
  | "newborns"
  | "appointments"
  | "referrals"
  | "communications"
  | "reports"
  | "staff"
  | "settings"
  | "subscriptions"
  | "funding"
  | "vouchers"
  | "partner-data";

type CommandPaletteProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mothers: MotherProfile[];
  canManageStaff: boolean;
  onNavigate: (view: WorkspaceView) => void;
  onSelectMother: (uid: string) => void;
  onRegisterMother: () => void;
};

export function CommandPalette({
  open,
  onOpenChange,
  mothers,
  canManageStaff,
  onNavigate,
  onSelectMother,
  onRegisterMother,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        onOpenChange(!open);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onOpenChange]);

  const navItems = useMemo(() => {
    const base: Array<{
      id: WorkspaceView;
      label: string;
      group: string;
      icon: typeof Home2;
    }> = [
      { id: "overview", label: "Overview & triage", group: "Workspace", icon: Home2 },
      { id: "mothers", label: "Mothers directory", group: "Patients", icon: People },
      { id: "newborns", label: "Newborn care", group: "Patients", icon: Activity },
      { id: "enter-record", label: "Record maternal care", group: "Care delivery", icon: DocumentText },
      { id: "appointments", label: "Appointments & visits", group: "Care delivery", icon: CalendarAdd },
      { id: "referrals", label: "Patient referrals", group: "Care delivery", icon: Hospital },
      { id: "emergencies", label: "Emergency alerts", group: "Alerts", icon: Warning2 },
      { id: "communications", label: "SMS messages", group: "Comms", icon: MessageText1 },
      { id: "baby-vision", label: "Baby Vision AI scanner", group: "Clinical tools", icon: Camera },
      { id: "assistant", label: "MaamaCare assistant", group: "Clinical tools", icon: Messages3 },
      { id: "reports", label: "Reporting & analytics", group: "Reports", icon: Chart2 },
    ];
    if (canManageStaff) {
      base.push(
        { id: "ussd", label: "USSD visit requests", group: "Admin", icon: MessageText1 },
        { id: "staff", label: "Staff accounts", group: "Admin", icon: People },
        { id: "settings", label: "Facilities & settings", group: "Admin", icon: Setting2 },
        { id: "billing", label: "SMS billing & wallet", group: "Admin", icon: Chart2 },
        { id: "subscriptions", label: "Facility subscriptions", group: "Revenue", icon: Chart2 },
        { id: "funding", label: "Contracts & grants", group: "Revenue", icon: DocumentText },
        { id: "vouchers", label: "Donor vouchers", group: "Revenue", icon: Activity },
        { id: "partner-data", label: "Partner data report", group: "Revenue", icon: Chart2 },
      );
    }
    return base;
  }, [canManageStaff]);

  const normalized = query.trim().toLowerCase();

  const matchingNav = useMemo(
    () =>
      navItems.filter(
        (item) =>
          !normalized ||
          item.label.toLowerCase().includes(normalized) ||
          item.group.toLowerCase().includes(normalized),
      ),
    [navItems, normalized],
  );

  const matchingMothers = useMemo(() => {
    if (!normalized) return mothers.slice(0, 5);
    return mothers
      .filter((m) =>
        [m.fullName, m.phone, m.village, m.facilityName]
          .join(" ")
          .toLowerCase()
          .includes(normalized),
      )
      .slice(0, 6);
  }, [mothers, normalized]);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setQuery("");
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-w-xl gap-0 overflow-hidden p-0">
        <DialogHeader className="sr-only">
          <DialogTitle>Quick command palette</DialogTitle>
          <DialogDescription>
            Jump to a section, quick action, or maternal profile.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-3 border-b border-[var(--border)] px-4 py-3.5 pr-12">
          <SearchNormal1 size={18} className="text-[var(--primary)]" variant="Linear" />
          <input
            autoFocus
            className="w-full bg-transparent text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none"
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search mothers, phone numbers, villages, or jump to module…"
            value={query}
          />
          <Badge variant="neutral" className="font-mono text-[10px]">
            <Command size={11} /> K
          </Badge>
        </div>

        <div className="max-h-[62vh] space-y-4 overflow-y-auto p-3">
          {!normalized && (
            <div>
              <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                Quick action
              </p>
              <button
                className="flex w-full items-center justify-between rounded-xl border border-[color-mix(in_oklch,var(--primary)_22%,transparent)] bg-[var(--primary-soft)] px-3 py-2.5 text-left text-sm font-semibold text-[var(--primary)] transition hover:opacity-90 cursor-pointer"
                onClick={() => {
                  onOpenChange(false);
                  onRegisterMother();
                }}
                type="button"
              >
                <span className="flex items-center gap-2.5">
                  <UserAdd size={18} variant="Bulk" />
                  Register a new mother profile
                </span>
                <ArrowRight2 size={16} />
              </button>
            </div>
          )}

          <div>
            <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
              Mothers ({matchingMothers.length})
            </p>
            {matchingMothers.length === 0 ? (
              <p className="px-2 py-2 text-xs text-[var(--muted-foreground)]">
                No matching mothers found.
              </p>
            ) : (
              <div className="space-y-1">
                {matchingMothers.map((mother) => (
                  <button
                    key={mother.uid}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition-colors hover:bg-[var(--muted)] cursor-pointer"
                    onClick={() => {
                      onOpenChange(false);
                      onSelectMother(mother.uid);
                    }}
                    type="button"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[var(--foreground)]">
                        {mother.fullName}
                      </p>
                      <p className="truncate text-xs text-[var(--muted-foreground)]">
                        {[mother.phone || "No phone", mother.village || "No village"]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                    <Badge
                      variant={mother.maternalStatus === "baby" ? "accent" : "default"}
                    >
                      {mother.maternalStatus === "baby" ? "Postnatal" : "Expecting"}
                    </Badge>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
              Workspace navigation
            </p>
            <div className="grid gap-1 sm:grid-cols-2">
              {matchingNav.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    className="flex items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition-colors hover:bg-[var(--muted)] cursor-pointer"
                    onClick={() => {
                      onOpenChange(false);
                      onNavigate(item.id);
                    }}
                    type="button"
                  >
                    <span className="flex items-center gap-2.5 font-medium text-[var(--foreground)]">
                      <Icon size={17} variant="Bulk" className="text-[var(--primary)]" />
                      {item.label}
                    </span>
                    <span className="text-[11px] text-[var(--muted-foreground)]">
                      {item.group}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
