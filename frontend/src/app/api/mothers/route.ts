import { FieldValue } from "firebase-admin/firestore";
import { getAuth, type UserRecord } from "firebase-admin/auth";
import { apiError, requireStaff } from "@/lib/api-auth";
import { getAdminApp, getAdminDb } from "@/lib/firebase-admin";

export const runtime = "nodejs";

const LANGUAGES = new Set(["Luganda", "English", "Swahili"]);
const MATERNAL_STATUSES = new Set(["expecting", "baby"]);
const PREGNANCY_STAGES = new Set(["1 - 3 Mo", "4 - 6 Mo", "7 - 9 Mo"]);
const PARITIES = new Set(["First Baby (1st)", "2nd or More"]);
const CONDITIONS = new Set(["None", "High BP", "Anemia", "Other"]);

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function errorCode(error: unknown): string {
  if (
    error &&
    typeof error === "object" &&
    "code" in error &&
    typeof error.code === "string"
  ) {
    return error.code;
  }
  return "";
}

export async function POST(request: Request) {
  try {
    const context = await requireStaff(request);
    const payload = (await request.json().catch(() => null)) as
      | Record<string, unknown>
      | null;
    if (!payload || Array.isArray(payload)) {
      return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
    }

    const fullName = text(payload.fullName);
    const email = text(payload.email).toLowerCase();
    const password = typeof payload.password === "string" ? payload.password : "";
    const age = payload.age;
    const village = text(payload.village);
    const phoneDigits = text(payload.phone).replace(/\s/g, "");
    const language = text(payload.language);
    const maternalStatus = text(payload.maternalStatus);
    const pregnancyStage = text(payload.pregnancyStage);
    const parity = text(payload.parity);
    const conditions = Array.isArray(payload.conditions)
      ? payload.conditions.filter((value): value is string => typeof value === "string")
      : [];
    const midwifeUid = text(payload.midwifeUid);

    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return Response.json({ error: "Enter a valid email address." }, { status: 400 });
    }
    if (
      password.length < 8 ||
      !/[A-Z]/.test(password) ||
      !/[a-z]/.test(password) ||
      !/\d/.test(password) ||
      !/[^A-Za-z0-9]/.test(password) ||
      password.trim() !== password
    ) {
      return Response.json(
        {
          error:
            "Password must have at least 8 characters, uppercase and lowercase letters, a number, a special character, and no leading or trailing spaces.",
        },
        { status: 400 },
      );
    }

    if (
      !fullName ||
      fullName.length > 120 ||
      !Number.isInteger(age) ||
      (age as number) < 10 ||
      (age as number) > 120 ||
      !village ||
      village.length > 120 ||
      !/^\d{9}$/.test(phoneDigits) ||
      !LANGUAGES.has(language) ||
      !MATERNAL_STATUSES.has(maternalStatus) ||
      (maternalStatus === "expecting" && !PREGNANCY_STAGES.has(pregnancyStage)) ||
      (maternalStatus === "baby" && pregnancyStage !== "") ||
      !PARITIES.has(parity) ||
      conditions.length === 0 ||
      conditions.some((condition) => !CONDITIONS.has(condition)) ||
      (conditions.includes("None") && conditions.length > 1) ||
      (midwifeUid && !/^[A-Za-z0-9_-]{1,128}$/.test(midwifeUid))
    ) {
      return Response.json({ error: "Mother profile details are invalid." }, { status: 400 });
    }

    const db = getAdminDb();
    let facilityId = context.facilityId;
    let facilityName = context.facilityName;

    let midwifeName = "";
    let midwifePhone = "";
    if (midwifeUid) {
      const midwifeProfile = await db.doc(`users/${midwifeUid}`).get();
      const role = text(midwifeProfile.data()?.role).toLowerCase();
      const isDisabled =
        midwifeProfile.data()?.disabled === true ||
        (await getAuth(getAdminApp()).getUser(midwifeUid)).disabled;
      if (!midwifeProfile.exists || role !== "midwife" || isDisabled) {
        return Response.json({ error: "Selected midwife is no longer active. Refresh the list." }, { status: 400 });
      }
      const midwifeFacilityId = text(midwifeProfile.data()?.facilityId);
      const midwifeFacilityName = text(midwifeProfile.data()?.facilityName);
      if (!midwifeFacilityId || !midwifeFacilityName) {
        return Response.json({ error: "Selected midwife has no valid facility assignment." }, { status: 403 });
      }
      if (!context.isSystemAdmin && midwifeFacilityId !== facilityId) {
        return Response.json({ error: "Selected midwife does not belong to your facility." }, { status: 403 });
      }
      if (context.isSystemAdmin) {
        facilityId = midwifeFacilityId;
        facilityName = midwifeFacilityName;
      }
      midwifeName = text(midwifeProfile.data()?.fullName);
      midwifePhone = text(midwifeProfile.data()?.phone);
      if (!midwifeName) {
        return Response.json({ error: "Selected midwife profile has no name." }, { status: 400 });
      }
    }
    if (!facilityId || !facilityName) {
      return Response.json(
        { error: "Select an active midwife so the mother can receive a valid facility assignment." },
        { status: 400 },
      );
    }
    const adminAuth = getAuth(getAdminApp());
    let motherAccount: UserRecord;
    try {
      motherAccount = await adminAuth.createUser({
        email,
        password,
        displayName: fullName,
        disabled: false,
      });
    } catch (error) {
      if (errorCode(error) === "auth/email-already-exists") {
        return Response.json(
          { error: "An account already uses this email. Please use another email." },
          { status: 409 },
        );
      }
      if (errorCode(error) === "auth/invalid-password") {
        return Response.json(
          { error: "Choose a stronger password that meets the password requirements." },
          { status: 400 },
        );
      }
      throw error;
    }

    const profileRef = db.collection("users").doc(motherAccount.uid);
    const profile = {
      uid: motherAccount.uid,
      fullName,
      email,
      age,
      village,
      phone: `+256 ${phoneDigits}`,
      language,
      maternalStatus,
      pregnancyStage,
      parity,
      conditions: [...new Set(conditions)],
      role: "mother",
      facilityId,
      facilityName,
      midwifeName,
      midwifePhone,
      createdBy: context.uid,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    };

    try {
      await profileRef.create(profile);
    } catch (error) {
      await adminAuth.deleteUser(motherAccount.uid).catch((rollbackError: unknown) => {
        console.error("Could not remove mother account after profile creation failed", rollbackError);
      });
      throw error;
    }

    return Response.json({ ...profile, created: true }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}