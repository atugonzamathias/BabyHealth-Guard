"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Add, Edit2, Hospital, Trash } from "iconsax-reactjs";
import { auth } from "@/lib/firebase";
import { successMessage, swalConfirm } from "@/lib/success-message";
import { SmsBilling } from "@/components/sms-billing";
import { UssdRequests } from "@/components/ussd-requests";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Label } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type FacilityOption = {
  id: string;
  name: string;
};

export function AdminSettings() {
  const [settingsTab, setSettingsTab] = useState<"facilities" | "sms" | "ussd">("facilities");
  const [facilities, setFacilities] = useState<FacilityOption[]>([]);
  const [facilityName, setFacilityName] = useState("");
  const [editingId, setEditingId] = useState("");
  const [editingName, setEditingName] = useState("");
  const [pendingFacilityId, setPendingFacilityId] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadFacilities = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) {
      setIsLoading(false);
      return;
    }

    setError("");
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
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const runLoad = async () => {
      await loadFacilities();
    };
    void runLoad();
  }, [loadFacilities]);

  async function handleAddFacility(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const user = auth.currentUser;
    if (!user) {
      setError("You need to be signed in to manage facilities.");
      return;
    }

    setIsSaving(true);
    setError("");
    setNotice("");
    try {
      const token = await user.getIdToken();
      const response = await fetch("/api/admin/facilities", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ name: facilityName }),
      });
      const payload = (await response.json()) as {
        facility?: FacilityOption;
        error?: string;
      };
      if (!response.ok) {
        throw new Error(payload.error ?? "Could not add the facility.");
      }
      setFacilityName("");
      const msg = `${payload.facility?.name ?? "Facility"} added.`;
      setNotice(msg);
      successMessage(msg);
      await loadFacilities();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not add the facility.";
      setError(message);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleUpdateFacility(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const user = auth.currentUser;
    if (!user || !editingId) {
      setError("Select a facility to edit.");
      return;
    }

    setPendingFacilityId(editingId);
    setError("");
    setNotice("");
    try {
      const token = await user.getIdToken();
      const response = await fetch("/api/admin/facilities", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ id: editingId, name: editingName }),
      });
      const payload = (await response.json()) as {
        facility?: FacilityOption;
        error?: string;
      };
      if (!response.ok) {
        throw new Error(payload.error ?? "Could not update the facility.");
      }
      const msg = `${payload.facility?.name ?? "Facility"} updated.`;
      setNotice(msg);
      successMessage(msg);
      setEditingId("");
      setEditingName("");
      await loadFacilities();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not update the facility.";
      setError(message);
    } finally {
      setPendingFacilityId("");
    }
  }

  async function handleDeleteFacility(facility: FacilityOption) {
    const confirmed = await swalConfirm({
      title: `Delete "${facility.name}"?`,
      text: "This removes the facility from the registry and cannot be undone.",
      confirmText: "Delete facility",
      tone: "destructive",
    });
    if (!confirmed) return;

    const user = auth.currentUser;
    if (!user) {
      setError("You need to be signed in to manage facilities.");
      return;
    }

    setPendingFacilityId(facility.id);
    setError("");
    setNotice("");
    try {
      const token = await user.getIdToken();
      const response = await fetch("/api/admin/facilities", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ id: facility.id }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(payload.error ?? "Could not delete the facility.");
      }
      if (editingId === facility.id) {
        setEditingId("");
        setEditingName("");
      }
      setNotice(`${facility.name} deleted.`);
      successMessage(`${facility.name} deleted.`);
      await loadFacilities();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not delete the facility.";
      setError(message);
    } finally {
      setPendingFacilityId("");
    }
  }

  return (
    <section className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-[var(--foreground)]">Settings &amp; administration</h2>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          Manage hospitals and health facilities, USSD requests, and Africa&apos;s Talking SMS billing.
        </p>
      </div>

      <Tabs
        onValueChange={(val) => setSettingsTab(val as typeof settingsTab)}
        value={settingsTab}
      >
        <TabsList>
          <TabsTrigger value="facilities">Facilities</TabsTrigger>
          <TabsTrigger value="ussd">USSD visit requests</TabsTrigger>
          <TabsTrigger value="sms">SMS billing &amp; top up</TabsTrigger>
        </TabsList>

        {error && (
          <p role="alert" className="mt-4 rounded-xl bg-[var(--destructive-soft)] p-3.5 text-sm text-[var(--destructive)]">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="mt-4 rounded-xl bg-[var(--success-soft)] p-3.5 text-sm text-[var(--success)]">
            {notice}
          </p>
        )}

        <TabsContent className="space-y-5" value="facilities">
          <Card className="p-5">
            <form
              className="flex flex-col gap-3 sm:flex-row sm:items-end"
              onSubmit={handleAddFacility}
            >
              <div className="flex-1 space-y-1.5">
                <Label htmlFor="add-facility-name">Add new facility</Label>
                <Input
                  id="add-facility-name"
                  maxLength={120}
                  onChange={(event) => setFacilityName(event.target.value)}
                  placeholder="e.g. Kanyanya Health Centre"
                  required
                  value={facilityName}
                />
              </div>
              <Button disabled={isSaving} type="submit">
                <Add size={16} />
                {isSaving ? "Adding…" : "Add facility"}
              </Button>
            </form>
          </Card>

          <Card className="overflow-hidden">
            <CardHeader className="border-b border-[var(--border)]">
              <div className="flex items-center gap-2.5">
                <Hospital size={18} variant="Bulk" className="text-[var(--primary)]" />
                <CardTitle>Registered facilities</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {isLoading ? (
                <p className="p-6 text-sm text-[var(--muted-foreground)]">Loading facilities…</p>
              ) : facilities.length === 0 ? (
                <p className="p-6 text-sm text-[var(--muted-foreground)]">
                  No facilities have been added. Add one above to enable staff registration.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--border)]">
                  {facilities.map((facility) => (
                    <li
                      className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                      key={facility.id}
                    >
                      <span className="text-sm font-semibold text-[var(--foreground)]">
                        {facility.name}
                      </span>
                      <div className="flex gap-2">
                        <Button
                          disabled={pendingFacilityId !== ""}
                          onClick={() => {
                            setEditingId(facility.id);
                            setEditingName(facility.name);
                          }}
                          size="sm"
                          type="button"
                          variant="outline"
                        >
                          <Edit2 size={14} />
                          Edit
                        </Button>
                        <Button
                          disabled={pendingFacilityId !== ""}
                          onClick={() => void handleDeleteFacility(facility)}
                          size="sm"
                          type="button"
                          variant="destructive-outline"
                        >
                          <Trash size={14} />
                          {pendingFacilityId === facility.id ? "Deleting…" : "Delete"}
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="ussd">
          <UssdRequests />
        </TabsContent>

        <TabsContent value="sms">
          <SmsBilling />
        </TabsContent>
      </Tabs>

      {/* Edit Facility Modal Dialog */}
      <Dialog
        open={Boolean(editingId)}
        onOpenChange={(open) => {
          if (!open) {
            setEditingId("");
            setEditingName("");
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Edit facility name</DialogTitle>
            <DialogDescription>
              Update how this facility appears across staff and mother profiles.
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={handleUpdateFacility}>
            <div className="space-y-1.5">
              <Label htmlFor="edit-facility-name">Facility name</Label>
              <Input
                autoFocus
                id="edit-facility-name"
                maxLength={120}
                onChange={(event) => setEditingName(event.target.value)}
                required
                value={editingName}
              />
            </div>
            <DialogFooter>
              <Button
                disabled={pendingFacilityId !== ""}
                onClick={() => {
                  setEditingId("");
                  setEditingName("");
                }}
                type="button"
                variant="secondary"
              >
                Cancel
              </Button>
              <Button disabled={pendingFacilityId !== ""} type="submit">
                {pendingFacilityId === editingId ? "Saving…" : "Save changes"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
