"use client";

import { useEffect, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import {
  Activity,
  LogoutCurve,
  Moon,
  People,
  SearchNormal1,
  Sun1,
  UserAdd,
  Warning2,
} from "iconsax-reactjs";
import { auth, db } from "@/lib/firebase";
import {
  watchAppointmentsForMothers,
  watchMotherRecords,
  watchMothers,
  watchNewbornsForMothers,
  watchReferralsForMothers,
  watchSmsLogsForMothers,
  type AppointmentRecord,
  type CareRecord,
  type MotherProfile,
  type MotherScopedRecord,
} from "@/lib/care-data";
import { AdminSettings } from "@/components/admin-settings";
import { AppointmentManager } from "@/components/appointment-manager";
import { BabyVisionScanner } from "@/components/baby-vision-scanner";
import { BrandLogo } from "@/components/brand-logo";
import { LoginForm } from "@/components/login-form";
import { CommandPalette, type WorkspaceView } from "@/components/command-palette";
import { Communications } from "@/components/communications";
import { DashboardOverview } from "@/components/dashboard-overview";
import { DesignIcon } from "@/components/design-icon";
import { EmergencyTriage } from "@/components/emergency-triage";
import { EnterRecord } from "@/components/enter-record";
import { MaamaCareAssistant } from "@/components/maamacare-assistant";
import { MotherDirectory } from "@/components/mother-directory";
import { MotherProfileSheet } from "@/components/mother-profile-sheet";
import { MotherRegistrationDialog } from "@/components/mother-registration-dialog";
import { NewbornCare } from "@/components/newborn-care";
import { Referrals } from "@/components/referrals";
import { Reports } from "@/components/reports";
import { SmsBilling } from "@/components/sms-billing";
import {
  PartnerReport,
  RevenueFunding,
  RevenueSubscriptions,
  RevenueVouchers,
} from "@/components/revenue";
import { StaffManagement } from "@/components/staff-management";
import { UssdRequests } from "@/components/ussd-requests";
import {
  AccountTrigger,
  WorkspaceNavbar,
  WorkspaceSidebar,
  type NavGroup,
} from "@/components/workspace-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
  TooltipProvider,
} from "@/components/ui/popover";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";

const STAFF_ROLES = new Set([
  "doctor",
  "admin",
  "system_admin",
  "health_worker",
  "health worker",
  "nurse",
  "midwife",
]);

type SessionState =
  | { status: "loading" }
  | { status: "signed-out" }
  | { status: "unauthorized"; message: string }
  | {
      status: "staff";
      user: User;
      name: string;
      role: string;
      facility: string;
      facilityId: string;
    };

type RecordsState = {
  dailyVitals: CareRecord[];
  healthLogs: CareRecord[];
  appointments: CareRecord[];
};

const EMPTY_RECORDS: RecordsState = {
  dailyVitals: [],
  healthLogs: [],
  appointments: [],
};

function describeSignInError(error: unknown): string {
  const code =
    error && typeof error === "object" && "code" in error ? String(error.code) : "";
  switch (code) {
    case "auth/network-request-failed":
      return process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === "true"
        ? "Can't reach the local sign-in server. Start the Firebase emulators (firebase emulators:start) and try again."
        : "Can't reach the sign-in server. Check your internet connection, turn off any ad or tracker blocker for this site, and try again.";
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
    case "auth/invalid-email":
      return "Email or password is incorrect.";
    case "auth/too-many-requests":
      return "Too many attempts. Wait a few minutes and try again.";
    case "auth/user-disabled":
      return "This account has been disabled. Contact your administrator.";
    default:
      return "Sign-in failed. Check your email and password and try again.";
  }
}

function subscribeTheme(callback: () => void) {
  window.addEventListener("bh-theme-change", callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener("bh-theme-change", callback);
    window.removeEventListener("storage", callback);
  };
}

function getThemeSnapshot(): "light" | "dark" {
  return window.localStorage.getItem("bh-theme") === "dark" ? "dark" : "light";
}

export default function Home() {
  const [session, setSession] = useState<SessionState>({ status: "loading" });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const theme = useSyncExternalStore(subscribeTheme, getThemeSnapshot, () => "light");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);

  const [mothers, setMothers] = useState<MotherProfile[]>([]);
  const [profileOpen, setProfileOpen] = useState(false);
  const [registrationOpen, setRegistrationOpen] = useState(false);
  const [selectedUid, setSelectedUid] = useState("");
  const [recordsByMother, setRecordsByMother] = useState<Record<string, RecordsState>>({});
  const [activeView, setActiveView] = useState<WorkspaceView>("overview");
  const [appointments, setAppointments] = useState<AppointmentRecord[]>([]);
  const [newborns, setNewborns] = useState<MotherScopedRecord[]>([]);
  const [referrals, setReferrals] = useState<MotherScopedRecord[]>([]);
  const [smsLogs, setSmsLogs] = useState<MotherScopedRecord[]>([]);
  const [dataError, setDataError] = useState("");
  const [isLoadingMothers, setIsLoadingMothers] = useState(false);
  const [isLoadingAppointments, setIsLoadingAppointments] = useState(true);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    window.localStorage.setItem("bh-theme", next);
    window.dispatchEvent(new Event("bh-theme-change"));
  }

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      if (!user) {
        setIsLoadingMothers(false);
        setDataError("");
        setActiveView("overview");
        setSession({ status: "signed-out" });
        return;
      }

      setIsLoadingMothers(true);
      setDataError("");
      try {
        const profileSnapshot = await getDoc(doc(db, "users", user.uid));
        if (!active || auth.currentUser?.uid !== user.uid) return;
        if (!profileSnapshot.exists()) {
          await signOut(auth);
          setSession({
            status: "unauthorized",
            message: "Your staff profile is missing. Contact your administrator.",
          });
          return;
        }

        const profile = profileSnapshot.data();
        const role =
          typeof profile.role === "string" ? profile.role.trim().toLowerCase() : "";
        if (!STAFF_ROLES.has(role)) {
          await signOut(auth);
          setSession({
            status: "unauthorized",
            message: "This account is not authorized for the health-worker dashboard.",
          });
          return;
        }

        setSession({
          status: "staff",
          user,
          name:
            typeof profile.fullName === "string" && profile.fullName.trim()
              ? profile.fullName
              : user.email ?? "Health worker",
          role,
          facility:
            typeof profile.facilityName === "string"
              ? profile.facilityName
              : typeof profile.facilityId === "string"
                ? profile.facilityId
                : "Health facility",
          facilityId:
            typeof profile.facilityId === "string"
              ? profile.facilityId
              : typeof profile.facilityName === "string"
                ? profile.facilityName
                : "",
        });
      } catch (error) {
        if (!active || auth.currentUser?.uid !== user.uid) return;
        const message =
          error instanceof Error ? error.message : "Could not load your staff profile.";
        await signOut(auth);
        setSession({ status: "unauthorized", message });
      }
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (session.status !== "staff") return;
    return watchMothers(
      session.facilityId,
      session.role === "admin" || session.role === "system_admin",
      (nextMothers) => {
        setMothers(nextMothers);
        setSelectedUid((current) =>
          current && nextMothers.some((mother) => mother.uid === current)
            ? current
            : (nextMothers[0]?.uid ?? ""),
        );
        setIsLoadingMothers(false);
      },
      (error) => {
        setDataError(`Could not load mother profiles: ${error.message}`);
        setIsLoadingMothers(false);
      },
    );
  }, [session]);

  useEffect(() => {
    if (session.status !== "staff") return;
    return watchAppointmentsForMothers(
      mothers,
      (nextAppointments) => {
        setAppointments(nextAppointments);
        setIsLoadingAppointments(false);
      },
      (error) => {
        setDataError(`Could not load appointments: ${error.message}`);
        setIsLoadingAppointments(false);
      },
    );
  }, [session, mothers]);

  useEffect(() => {
    if (session.status !== "staff") return;
    return watchNewbornsForMothers(mothers, setNewborns, (error) =>
      setDataError(`Could not load newborn records: ${error.message}`),
    );
  }, [session, mothers]);

  useEffect(() => {
    if (session.status !== "staff") return;
    return watchReferralsForMothers(mothers, setReferrals, (error) =>
      setDataError(`Could not load referrals: ${error.message}`),
    );
  }, [session, mothers]);

  useEffect(() => {
    if (session.status !== "staff") return;
    return watchSmsLogsForMothers(mothers, setSmsLogs, (error) =>
      setDataError(`Could not load SMS activity: ${error.message}`),
    );
  }, [session, mothers]);

  useEffect(() => {
    if (!selectedUid) return;
    const subscriptions = (Object.keys(EMPTY_RECORDS) as Array<keyof RecordsState>).map(
      (collectionName) =>
        watchMotherRecords(
          selectedUid,
          collectionName,
          (nextRecords) =>
            setRecordsByMother((current) => ({
              ...current,
              [selectedUid]: {
                ...(current[selectedUid] ?? EMPTY_RECORDS),
                [collectionName]: nextRecords,
              },
            })),
          (error) =>
            setDataError(
              `Could not load ${collectionName} for the selected mother: ${error.message}`,
            ),
        ),
    );
    return () => subscriptions.forEach((unsubscribe) => unsubscribe());
  }, [selectedUid]);

  const selectedMother =
    mothers.find((mother) => mother.uid === selectedUid) ?? null;
  const records = recordsByMother[selectedUid] ?? EMPTY_RECORDS;
  const canManageStaff =
    session.status === "staff" &&
    (session.role === "admin" || session.role === "system_admin");

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSubmitting(true);
    setLoginError("");
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      setPassword("");
    } catch (error) {
      setLoginError(describeSignInError(error));
    } finally {
      setIsSubmitting(false);
    }
  }

  if (session.status === "loading") {
    return (
      <main className="grid min-h-screen place-items-center bg-[var(--background)] p-6">
        <div className="w-full max-w-sm space-y-5 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-[var(--shadow-md)]">
          <div className="flex items-center justify-between">
            <BrandLogo size={38} />
            <span className="h-2.5 w-2.5 animate-ping rounded-full bg-[var(--primary)]" />
          </div>
          <div className="space-y-2.5">
            <div className="h-3 w-3/4 animate-pulse rounded-full bg-[var(--muted)]" />
            <div className="h-3 w-1/2 animate-pulse rounded-full bg-[var(--muted)]" />
          </div>
          <p className="text-xs font-medium text-[var(--muted-foreground)]">
            Verifying clinical session…
          </p>
        </div>
      </main>
    );
  }

  if (session.status !== "staff") {
    return (
      <div className="bg-muted flex min-h-svh flex-col items-center justify-center p-6 md:p-10">
        <div className="w-full max-w-sm md:max-w-4xl">
          <LoginForm
            email={email}
            errorMessage={
              loginError ||
              (session.status === "unauthorized" ? session.message : dataError)
            }
            isSubmitting={isSubmitting}
            onEmailChange={setEmail}
            onLoginSubmit={handleLogin}
            onPasswordChange={setPassword}
            password={password}
          />
        </div>
      </div>
    );
  }

  const navGroups: NavGroup[] = [
    { label: "Overview", icon: "overview", items: [["overview", "Overview"]] },
    {
      label: "Patients",
      icon: "customers",
      items: [
        ["mothers", "Mothers"],
        ["newborns", "Newborn care"],
      ],
    },
    {
      label: "Care delivery",
      icon: "document-text",
      items: [
        ["enter-record", "Record care"],
        ["appointments", "Appointments"],
        ["referrals", "Referrals"],
      ],
    },
    {
      label: "Emergency alerts",
      icon: "warning-2",
      items: [["emergencies", "Emergency alerts"]],
    },
    {
      label: "Communications",
      icon: "message",
      items: [
        ["communications", "SMS"],
        ...(canManageStaff ? ([["ussd", "USSD requests"]] as Array<[WorkspaceView, string]>) : []),
      ],
    },
    {
      label: "Clinical tools",
      icon: "activity",
      items: [
        ["baby-vision", "Image analysis"],
        ["assistant", "MaamaCare"],
      ],
    },
    { label: "Reports", icon: "chart-2", items: [["reports", "Reports"]] },
    ...(canManageStaff
      ? [
          {
            label: "Settings",
            icon: "settings",
            items: [
              ["staff", "Staff"],
              ["settings", "Facilities"],
              ["billing", "SMS billing"],
            ],
          } satisfies NavGroup,
          {
            label: "Revenue",
            icon: "wallet",
            items: [
              ["subscriptions", "Subscriptions"],
              ["funding", "Contracts & grants"],
              ["vouchers", "Donor vouchers"],
              ["partner-data", "Partner data"],
            ],
          } satisfies NavGroup,
        ]
      : []),
  ];

  const handleNavClick = (view: WorkspaceView) => {
    setActiveView(view);
    setMobileNavOpen(false);
    if (view === "mothers") {
      setProfileOpen(false);
    }
  };

  const activeGroup =
    navGroups.find((group) => group.items.some(([view]) => view === activeView)) ??
    navGroups[0];
  const activeLabel =
    activeGroup.items.find(([view]) => view === activeView)?.[1] ?? activeGroup.label;

  const sidebarNav = (
    <WorkspaceSidebar
      activeView={activeView}
      groups={navGroups}
      onLogout={() => void signOut(auth)}
      onNavigate={handleNavClick}
    />
  );

  const initials = session.name
    .split(" ")
    .filter(Boolean)
    .map((n) => n[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <TooltipProvider>
      <main className="min-h-screen bg-[var(--ds-bg-canvas)] lg:pl-[248px]">
        {/* Desktop Sidebar — Figma: Sidebar (248px) */}
        <aside className="fixed inset-y-0 left-0 z-40 hidden w-[248px] bg-[var(--ds-bg-surface)] p-4 lg:block">
          {sidebarNav}
        </aside>

        {/* Mobile Drawer Sidebar */}
        <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
          <SheetContent className="bg-[var(--ds-bg-surface)] p-4" side="left">
            <SheetTitle className="sr-only">Workspace navigation</SheetTitle>
            {sidebarNav}
          </SheetContent>
        </Sheet>

        {/* Top navbar — Figma: Navigation / Top navbar */}
        <WorkspaceNavbar
          account={
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <AccountTrigger
                  initials={initials || "HW"}
                  name={session.name}
                  subtitle={session.role.replaceAll("_", " ")}
                />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>
                  <p className="font-bold text-[var(--foreground)]">{session.name}</p>
                  <p className="font-normal text-[var(--muted-foreground)]">
                    {session.facility}
                  </p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setCommandOpen(true)}>
                  <SearchNormal1 size={16} />
                  Quick search (⌘K)
                </DropdownMenuItem>
                <DropdownMenuItem onClick={toggleTheme}>
                  {theme === "dark" ? <Sun1 size={16} /> : <Moon size={16} />}
                  {theme === "dark" ? "Light appearance" : "Dark appearance"}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-[var(--destructive)] focus:bg-[var(--destructive-soft)] focus:text-[var(--destructive)]"
                  onClick={() => void signOut(auth)}
                >
                  <LogoutCurve size={16} />
                  Log out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          }
          facility={session.facility}
          groupIcon={activeGroup.icon}
          notifications={
            <Popover>
              <PopoverTrigger asChild>
                <button
                  aria-label="Clinical notifications"
                  className="flex size-11 cursor-pointer items-center justify-center rounded-[8px] border border-[var(--ds-border)] text-[var(--ds-fg-primary)] transition-colors hover:bg-[var(--ds-bg-canvas)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                  type="button"
                >
                  <DesignIcon name="notification" size={24} />
                </button>
              </PopoverTrigger>
              <PopoverContent className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[var(--ds-fg-primary)]">
                    Clinical pulse
                  </h3>
                  <Badge variant="accent">Live</Badge>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-[8px] border border-[var(--ds-border)] bg-[var(--ds-bg-canvas)] p-2.5">
                    <p className="text-[var(--ds-fg-secondary)]">Mothers</p>
                    <p className="mt-0.5 text-base font-bold text-[var(--ds-fg-primary)] bh-tabular">
                      {mothers.length}
                    </p>
                  </div>
                  <div className="rounded-[8px] border border-[var(--ds-border)] bg-[var(--ds-bg-canvas)] p-2.5">
                    <p className="text-[var(--ds-fg-secondary)]">Appointments</p>
                    <p className="mt-0.5 text-base font-bold text-[var(--ds-fg-primary)] bh-tabular">
                      {appointments.length}
                    </p>
                  </div>
                </div>
                <Button
                  className="w-full"
                  onClick={() => handleNavClick("emergencies")}
                  size="sm"
                  type="button"
                  variant="destructive-outline"
                >
                  <Warning2 size={15} />
                  Open emergency triage
                </Button>
              </PopoverContent>
            </Popover>
          }
          onOpenMenu={() => setMobileNavOpen(true)}
          pageLabel={activeLabel}
        />

        {/* Main Content Canvas */}
        <div className="mx-auto max-w-[1440px] px-4 pb-10 pt-6 sm:px-8 sm:pt-8">
          {dataError && (
            <p
              role="alert"
              className="mb-6 rounded-xl border border-[color-mix(in_oklch,var(--destructive)_30%,transparent)] bg-[var(--destructive-soft)] p-3.5 text-sm text-[var(--destructive)]"
            >
              {dataError}
            </p>
          )}

          {activeView === "emergencies" && <EmergencyTriage user={session.user} />}

          {activeView === "overview" && (
            <DashboardOverview
              appointments={appointments}
              isLoadingMothers={isLoadingMothers}
              mothers={mothers}
              newborns={newborns}
              onNavigate={handleNavClick}
              onOpenMother={(uid) => {
                setSelectedUid(uid);
                setProfileOpen(true);
              }}
              onRegisterMother={() => setRegistrationOpen(true)}
              referrals={referrals}
              user={session.user}
            />
          )}

          {activeView === "mothers" && (
            <div className="space-y-6">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <h1 className="font-display text-2xl font-extrabold text-[var(--foreground)] sm:text-3xl">
                    Mothers
                  </h1>
                  <p className="mt-1 text-sm text-[var(--muted-foreground)]">
                    Manage maternal patient records, care contacts, and daily check-ins.
                  </p>
                </div>
                <Button onClick={() => setRegistrationOpen(true)} type="button">
                  <UserAdd size={16} variant="Bulk" />
                  Register mother
                </Button>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <SummaryCard
                  icon={<People size={20} variant="Bulk" />}
                  label="Registered mothers"
                  tone="primary"
                  value={isLoadingMothers ? "…" : mothers.length}
                />
                <SummaryCard
                  icon={<UserAdd size={20} variant="Bulk" />}
                  label="Expecting"
                  tone="primary"
                  value={mothers.filter((m) => m.maternalStatus === "expecting").length}
                />
                <SummaryCard
                  icon={<Activity size={20} variant="Bulk" />}
                  label="Postnatal"
                  tone="accent"
                  value={mothers.filter((m) => m.maternalStatus === "baby").length}
                />
              </div>

              <MotherDirectory
                loading={isLoadingMothers}
                mothers={mothers}
                onOpen={(id) => {
                  setSelectedUid(id);
                  setProfileOpen(true);
                }}
              />
            </div>
          )}

          {activeView === "staff" && canManageStaff && <StaffManagement />}
          {activeView === "settings" && canManageStaff && <AdminSettings />}
          {activeView === "ussd" && canManageStaff && <UssdRequests />}
          {activeView === "billing" && canManageStaff && <SmsBilling />}
          {activeView === "subscriptions" && canManageStaff && <RevenueSubscriptions />}
          {activeView === "funding" && canManageStaff && <RevenueFunding />}
          {activeView === "vouchers" && canManageStaff && <RevenueVouchers mothers={mothers} />}
          {activeView === "partner-data" && canManageStaff && <PartnerReport />}
          {activeView === "assistant" && <MaamaCareAssistant embedded />}
          {activeView === "enter-record" && <EnterRecord mothers={mothers} />}

          {activeView === "baby-vision" && (
            <BabyVisionScanner
              currentFacilityName={session.facility}
              currentStaffName={session.name}
              mothers={mothers}
              onEscalateDangerSign={async (motherId, result) => {
                const token = await session.user.getIdToken();
                await fetch("/api/mother-records", {
                  method: "POST",
                  headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`,
                  },
                  body: JSON.stringify({
                    motherId,
                    activityType: "danger_sign",
                    dangerSign: `AI Screening Alert: ${result.condition_name}`,
                    description:
                      result.clinical_explanation ||
                      "Critical neonatal sign requiring immediate triage.",
                    severity: "emergency",
                  }),
                });
              }}
              onSaveToHealthLog={async (motherId, result) => {
                const token = await session.user.getIdToken();
                await fetch("/api/mother-records", {
                  method: "POST",
                  headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`,
                  },
                  body: JSON.stringify({
                    motherId,
                    activityType: "danger_sign",
                    dangerSign: `Baby AI Screening: ${result.condition_name} (${result.severity})`,
                    description: `${result.clinical_explanation || ""} | Advice: ${result.mother_guidance || ""}`,
                    severity:
                      result.severity === "EMERGENCY_DANGER" ? "emergency" : "moderate",
                  }),
                });
              }}
            />
          )}

          {activeView === "appointments" && (
            <AppointmentManager
              appointments={appointments}
              facility={session.facility}
              initialMotherUid={selectedUid}
              isLoading={isLoadingAppointments}
              mothers={mothers}
              staffName={session.name}
            />
          )}

          {activeView === "newborns" && (
            <NewbornCare
              mothers={mothers}
              newborns={newborns}
              staffUid={session.user.uid}
            />
          )}

          {activeView === "referrals" && (
            <Referrals
              facility={session.facility}
              mothers={mothers}
              referrals={referrals}
              staffName={session.name}
              staffUid={session.user.uid}
            />
          )}

          {activeView === "communications" && (
            <Communications mothers={mothers} smsLogs={smsLogs} />
          )}

          {activeView === "reports" && (
            <Reports
              appointments={appointments}
              facility={session.facility}
              mothers={mothers}
              newborns={newborns}
              referrals={referrals}
            />
          )}
        </div>

        {/* Overlays & Modal Dialogs */}
        <MotherRegistrationDialog
          facility={session.facility}
          onOpenChange={setRegistrationOpen}
          open={registrationOpen}
        />

        <MotherProfileSheet
          canManageStaff={canManageStaff}
          facility={session.facility}
          mother={selectedMother}
          newborns={newborns}
          onOpenChange={setProfileOpen}
          onRecordCare={() => {
            setProfileOpen(false);
            setActiveView("enter-record");
          }}
          onScheduleVisit={() => {
            setProfileOpen(false);
            setActiveView("appointments");
          }}
          onSendSms={() => {
            setProfileOpen(false);
            setActiveView("communications");
          }}
          open={profileOpen}
          records={records}
        />

        <CommandPalette
          canManageStaff={canManageStaff}
          mothers={mothers}
          onNavigate={handleNavClick}
          onOpenChange={setCommandOpen}
          onRegisterMother={() => setRegistrationOpen(true)}
          onSelectMother={(uid) => {
            setSelectedUid(uid);
            setProfileOpen(true);
          }}
          open={commandOpen}
        />

        {activeView !== "assistant" && <MaamaCareAssistant />}
      </main>
    </TooltipProvider>
  );
}

function SummaryCard({
  label,
  value,
  icon,
  tone = "primary",
}: {
  label: string;
  value: string | number;
  icon: ReactNode;
  tone?: "primary" | "accent";
}) {
  return (
    <Card className="p-5 transition-shadow hover:shadow-[var(--shadow-md)]">
      <div className="flex items-center justify-between text-xs font-semibold text-[var(--muted-foreground)]">
        <span>{label}</span>
        <span
          className={`flex h-9 w-9 items-center justify-center rounded-xl ${
            tone === "accent"
              ? "bg-[var(--accent-soft)] text-[var(--accent-warm)]"
              : "bg-[var(--primary-soft)] text-[var(--primary)]"
          }`}
        >
          {icon}
        </span>
      </div>
      <p className="mt-3 font-display text-3xl font-extrabold text-[var(--foreground)] bh-tabular">
        {value}
      </p>
    </Card>
  );
}
