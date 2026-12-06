"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Call, Refresh, SecurityUser } from "iconsax-reactjs";
import { successMessage } from "@/lib/success-message";
import { auth } from "@/lib/firebase";
import type { MotherProfile } from "@/lib/care-data";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";

type AssignableStaff = {
  uid: string;
  fullName: string;
  phone: string;
  role: string;
  facilityName: string;
};

async function requestAssignment<T>(
  method: "GET" | "PATCH",
  payload?: Record<string, string>,
): Promise<T> {
  const user = auth.currentUser;
  if (!user) throw new Error("Sign in again to manage mother assignments.");
  const token = await user.getIdToken();

  const response = await fetch("/api/admin/mother-assignment", {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(payload ? { "Content-Type": "application/json" } : {}),
    },
    ...(payload ? { body: JSON.stringify(payload) } : {}),
    cache: "no-store",
  });
  const result = (await response.json().catch(() => ({}))) as T & {
    error?: string;
  };
  if (!response.ok) {
    throw new Error(result.error ?? "Could not update the care-team assignment.");
  }
  return result;
}

export function MotherCareAssignment({ mother }: { mother: MotherProfile }) {
  const [staff, setStaff] = useState<AssignableStaff[]>([]);
  const [staffUid, setStaffUid] = useState(mother.assignedStaffUid ?? "");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const fetchStaff = useCallback(async () => {
    const result = await requestAssignment<{ staff?: AssignableStaff[] }>("GET");
    return result.staff ?? [];
  }, []);

  useEffect(() => {
    let active = true;
    fetchStaff()
      .then((members) => {
        if (active) setStaff(members);
      })
      .catch((err: unknown) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Could not load active staff members.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchStaff]);

  async function loadStaff() {
    setLoading(true);
    setError("");
    try {
      setStaff(await fetchStaff());
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load active staff members.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function saveAssignment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!staffUid) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await requestAssignment("PATCH", {
        motherUid: mother.uid,
        staffUid,
      });
      const msg =
        "Care-team member assigned. Their phone number is now available to the mother.";
      setNotice(msg);
      successMessage(msg);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not assign the selected staff member.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function clearAssignment() {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await requestAssignment("PATCH", {
        motherUid: mother.uid,
        staffUid: "",
      });
      setStaffUid("");
      const msg = "Assigned care-team member removed.";
      setNotice(msg);
      successMessage(msg);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not remove the staff assignment.",
      );
    } finally {
      setSaving(false);
    }
  }

  const assignedContactName = mother.assignedStaffName || mother.midwifeName || "";
  const assignedContactPhone = mother.assignedStaffPhone || mother.midwifePhone || "";

  return (
    <section className="mt-5 rounded-xl border border-[color-mix(in_oklch,var(--primary)_22%,transparent)] bg-[var(--primary-soft)] p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--card)] text-[var(--primary)]">
            <SecurityUser size={16} variant="Bulk" />
          </span>
          <div>
            <h3 className="text-sm font-bold text-[var(--foreground)]">
              Assigned care-team contact
            </h3>
            <p className="text-xs leading-5 text-[var(--muted-foreground)]">
              The mother&apos;s mobile app uses this staff member&apos;s phone for call and SMS buttons.
            </p>
          </div>
        </div>
        {!loading && (
          <Button
            onClick={() => void loadStaff()}
            size="sm"
            type="button"
            variant="ghost"
          >
            <Refresh size={14} />
            Refresh
          </Button>
        )}
      </div>

      <dl className="mt-3 grid gap-3 rounded-lg border border-[var(--border)] bg-[var(--card)] p-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs font-medium text-[var(--muted-foreground)]">Current contact</dt>
          <dd className="mt-0.5 font-semibold text-[var(--foreground)]">
            {assignedContactName || "No care-team contact assigned"}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-[var(--muted-foreground)]">Phone number</dt>
          <dd className="mt-0.5 inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[var(--foreground)]">
            <Call size={13} className="text-[var(--primary)]" />
            {assignedContactPhone || "Not recorded"}
          </dd>
        </div>
      </dl>

      <form className="mt-4 flex flex-col gap-2 sm:flex-row" onSubmit={saveAssignment}>
        <label className="sr-only" htmlFor={`assigned-staff-${mother.uid}`}>
          Assign staff member
        </label>
        <Select
          className="min-w-0 flex-1"
          disabled={loading || saving || staff.length === 0}
          id={`assigned-staff-${mother.uid}`}
          onChange={(event) => setStaffUid(event.target.value)}
          value={staffUid}
        >
          <option value="">
            {loading ? "Loading active staff…" : "Select a staff member with a phone"}
          </option>
          {staff.map((member) => (
            <option key={member.uid} value={member.uid}>
              {member.fullName} · {member.role.replaceAll("_", " ")} · {member.phone}
              {member.facilityName ? ` · ${member.facilityName}` : ""}
            </option>
          ))}
        </Select>
        <Button
          disabled={!staffUid || saving || loading}
          type="submit"
        >
          {saving ? "Saving…" : "Assign staff"}
        </Button>
        {mother.assignedStaffUid && (
          <Button
            disabled={saving}
            onClick={() => void clearAssignment()}
            type="button"
            variant="outline"
          >
            Clear
          </Button>
        )}
      </form>

      {staff.length === 0 && !loading && !error && (
        <p className="mt-2 text-xs text-[var(--warning)]">
          No active staff members with valid phone numbers are available to assign.
        </p>
      )}
      {error && (
        <p className="mt-2 text-sm text-[var(--destructive)]" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="mt-2 text-sm text-[var(--success)]" role="status">
          {notice}
        </p>
      )}
    </section>
  );
}
