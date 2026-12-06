"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { UserAdd } from "iconsax-reactjs";
import { auth } from "@/lib/firebase";
import { successMessage, swalConfirm } from "@/lib/success-message";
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
import { Input, Label, Select } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const STAFF_ROLE_OPTIONS = [
  { value: "doctor", label: "Doctor" },
  { value: "nurse", label: "Nurse" },
  { value: "midwife", label: "Midwife" },
  { value: "health_worker", label: "Health worker" },
  { value: "admin", label: "Administrator" },
] as const;

type StaffMember = {
  uid: string;
  fullName: string;
  email: string;
  phone: string;
  role: string;
  facilityName: string;
  facilityId: string;
  disabled: boolean;
};

type FacilityOption = {
  id: string;
  name: string;
};

export function StaffManagement() {
  const [staffMembers, setStaffMembers] = useState<StaffMember[]>([]);
  const [facilities, setFacilities] = useState<FacilityOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingAction, setPendingAction] = useState<string>("");
  const [form, setForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    password: "",
    role: "doctor",
    facilityId: "",
  });

  const currentUserUid = auth.currentUser?.uid ?? "";

  const loadStaffMembers = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) return;
    setLoading(true);
    setError("");
    try {
      const token = await user.getIdToken();
      const response = await fetch("/api/admin/staff", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const payload = (await response.json()) as { staff?: StaffMember[]; error?: string };
      if (!response.ok) {
        throw new Error(payload.error ?? "Could not load staff accounts.");
      }
      setStaffMembers(payload.staff ?? []);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not load staff accounts.";
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadFacilities = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) return;
    try {
      const token = await user.getIdToken();
      const response = await fetch("/api/admin/facilities", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const payload = (await response.json()) as {
        facilities?: FacilityOption[];
        error?: string;
      };
      if (!response.ok) {
        throw new Error(payload.error ?? "Could not load facilities.");
      }
      setFacilities(payload.facilities ?? []);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not load facilities.";
      setError(message);
    }
  }, []);

  useEffect(() => {
    const runLoad = async () => {
      await Promise.all([loadStaffMembers(), loadFacilities()]);
    };
    void runLoad();
  }, [loadFacilities, loadStaffMembers]);

  async function handleCreateStaff(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const user = auth.currentUser;
    if (!user) {
      setError("You need to be signed in to add staff.");
      return;
    }

    setIsSubmitting(true);
    setError("");
    setNotice("");

    try {
      const token = await user.getIdToken();
      const response = await fetch("/api/admin/staff", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          fullName: form.fullName,
          email: form.email,
          phone: form.phone,
          password: form.password,
          role: form.role,
          facilityId: form.facilityId,
        }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(payload.error ?? "Could not create the staff account.");
      }
      setNotice(`Staff member ${form.fullName} was added successfully.`);
      successMessage(`Staff member ${form.fullName} was added successfully.`);
      setForm({
        fullName: "",
        email: "",
        phone: "",
        password: "",
        role: "doctor",
        facilityId: "",
      });
      setIsFormOpen(false);
      await loadStaffMembers();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not create the staff account.";
      setError(message);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleRoleChange(member: StaffMember, role: string) {
    const user = auth.currentUser;
    if (!user) return;
    setPendingAction(`${member.uid}-role`);
    setError("");
    setNotice("");
    try {
      const token = await user.getIdToken();
      const response = await fetch("/api/admin/staff", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ uid: member.uid, role }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(payload.error ?? "Could not update the staff role.");
      }
      setNotice(`${member.fullName}'s role was updated to ${role}.`);
      successMessage(`${member.fullName}'s role was updated to ${role}.`);
      await loadStaffMembers();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not update the staff role.";
      setError(message);
    } finally {
      setPendingAction("");
    }
  }

  async function handleAccessToggle(member: StaffMember) {
    if (member.uid === currentUserUid) {
      setError("You cannot disable your own administrator account.");
      return;
    }
    const confirmed = await swalConfirm({
      title: member.disabled ? "Reactivate staff account?" : "Deactivate staff account?",
      text: member.disabled
        ? `Allow ${member.fullName} to sign in to the clinical workspace again?`
        : `Revoke dashboard sign-in access for ${member.fullName}?`,
      confirmText: member.disabled ? "Reactivate" : "Deactivate",
      tone: member.disabled ? "primary" : "destructive",
    });
    if (!confirmed) return;

    const user = auth.currentUser;
    if (!user) return;
    setPendingAction(`${member.uid}-toggle`);
    setError("");
    setNotice("");
    try {
      const token = await user.getIdToken();
      const response = await fetch("/api/admin/staff", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ uid: member.uid, disabled: !member.disabled }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(payload.error ?? "Could not update staff access.");
      }
      const msg = member.disabled
        ? `${member.fullName} was reactivated.`
        : `${member.fullName} was deactivated.`;
      setNotice(msg);
      successMessage(msg);
      await loadStaffMembers();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not update staff access.";
      setError(message);
    } finally {
      setPendingAction("");
    }
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-[var(--foreground)]">Staff management</h2>
          <p className="mt-1 text-sm text-[var(--muted-foreground)]">
            Manage authorized clinical staff and secure dashboard access.
          </p>
        </div>
        <Button onClick={() => setIsFormOpen(true)} type="button">
          <UserAdd size={16} variant="Bulk" />
          Add staff member
        </Button>
      </div>

      {error && (
        <p role="alert" className="rounded-xl bg-[var(--destructive-soft)] p-3.5 text-sm text-[var(--destructive)]">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-xl bg-[var(--success-soft)] p-3.5 text-sm text-[var(--success)]">
          {notice}
        </p>
      )}

      <Card className="overflow-hidden">
        <CardHeader className="border-b border-[var(--border)]">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-[var(--foreground)]">
              Authorized staff accounts
            </h3>
            <Badge variant="default" className="bh-tabular">
              {staffMembers.length} staff
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <p className="p-6 text-sm text-[var(--muted-foreground)]">Loading staff accounts…</p>
          ) : staffMembers.length === 0 ? (
            <p className="p-6 text-sm text-[var(--muted-foreground)]">
              No staff accounts have been added yet.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Facility</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {staffMembers.map((member) => (
                  <TableRow key={member.uid}>
                    <TableCell className="font-semibold text-[var(--foreground)]">
                      {member.fullName}
                    </TableCell>
                    <TableCell className="text-[var(--muted-foreground)]">{member.email}</TableCell>
                    <TableCell className="font-mono text-xs text-[var(--muted-foreground)]">
                      {member.phone || "Not recorded"}
                    </TableCell>
                    <TableCell>
                      <Select
                        className="h-8 w-36 text-xs"
                        disabled={pendingAction !== ""}
                        onChange={(event) => handleRoleChange(member, event.target.value)}
                        value={member.role}
                      >
                        {STAFF_ROLE_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </Select>
                    </TableCell>
                    <TableCell className="text-[var(--muted-foreground)]">
                      {member.facilityName || member.facilityId || "Not assigned"}
                    </TableCell>
                    <TableCell>
                      <Badge variant={member.disabled ? "destructive" : "success"}>
                        {member.disabled ? "Disabled" : "Active"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      {member.uid === currentUserUid ? (
                        <Badge variant="neutral">Current user</Badge>
                      ) : (
                        <Button
                          disabled={pendingAction !== ""}
                          onClick={() => void handleAccessToggle(member)}
                          size="sm"
                          type="button"
                          variant={member.disabled ? "soft" : "destructive-outline"}
                        >
                          {pendingAction === `${member.uid}-toggle`
                            ? member.disabled
                              ? "Reactivating…"
                              : "Deactivating…"
                            : member.disabled
                              ? "Reactivate"
                              : "Deactivate"}
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Add Staff Modal Dialog */}
      <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Add staff member</DialogTitle>
            <DialogDescription>
              Create a verified clinical account for a doctor, nurse, midwife, or administrator.
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={handleCreateStaff}>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="st-name">Full name</Label>
                <Input
                  id="st-name"
                  onChange={(event) =>
                    setForm((current) => ({ ...current, fullName: event.target.value }))
                  }
                  required
                  value={form.fullName}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="st-email">Email</Label>
                <Input
                  id="st-email"
                  onChange={(event) =>
                    setForm((current) => ({ ...current, email: event.target.value }))
                  }
                  required
                  type="email"
                  value={form.email}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="st-phone">Phone number</Label>
                <Input
                  autoComplete="tel"
                  id="st-phone"
                  onChange={(event) =>
                    setForm((current) => ({ ...current, phone: event.target.value }))
                  }
                  required
                  type="tel"
                  value={form.phone}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="st-pass">Password</Label>
                <Input
                  id="st-pass"
                  minLength={8}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, password: event.target.value }))
                  }
                  required
                  type="password"
                  value={form.password}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="st-role">Role</Label>
                <Select
                  id="st-role"
                  onChange={(event) =>
                    setForm((current) => ({ ...current, role: event.target.value }))
                  }
                  value={form.role}
                >
                  {STAFF_ROLE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="st-fac">Facility</Label>
                <Select
                  disabled={facilities.length === 0}
                  id="st-fac"
                  onChange={(event) =>
                    setForm((current) => ({ ...current, facilityId: event.target.value }))
                  }
                  required
                  value={form.facilityId}
                >
                  <option value="" disabled>
                    {facilities.length === 0 ? "Add facilities in Settings first" : "Select a facility"}
                  </option>
                  {facilities.map((facility) => (
                    <option key={facility.id} value={facility.id}>
                      {facility.name}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button
                onClick={() => setIsFormOpen(false)}
                type="button"
                variant="secondary"
              >
                Cancel
              </Button>
              <Button disabled={isSubmitting || facilities.length === 0} type="submit">
                {isSubmitting ? "Creating…" : "Create staff account"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
