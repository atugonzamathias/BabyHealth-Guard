import { FieldValue } from "firebase-admin/firestore";
import { ApiAuthError, apiError, getMotherInStaffFacility, requireAdmin } from "@/lib/api-auth";
import { getAdminDb } from "@/lib/firebase-admin";
import { VOUCHER_TYPES, isVoucherType, newVoucherCode, text } from "@/lib/revenue";
import { sendSmsToMother } from "@/lib/sms-server";

export const runtime = "nodejs";

/** Issues a donor-funded voucher to a mother and deducts it from the fund. */
export async function POST(request: Request) {
  try {
    const context = await requireAdmin(request);
    const payload = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const motherUid = text(payload?.motherUid, 128);
    const type = payload?.type;
    if (!motherUid || !isVoucherType(type)) {
      return Response.json({ error: "Choose a mother and a voucher type." }, { status: 400 });
    }
    const mother = await getMotherInStaffFacility(motherUid, context);
    const amountUgx = VOUCHER_TYPES[type].amountUgx;
    const db = getAdminDb();
    const fundRef = db.collection("_metadata").doc("voucherFund");
    const code = newVoucherCode();

    await db.runTransaction(async (transaction) => {
      const fund = await transaction.get(fundRef);
      const balance = Number(fund.data()?.balanceUgx) || 0;
      if (balance < amountUgx) {
        throw new ApiAuthError(
          `The voucher fund has UGX ${balance.toLocaleString()}; this voucher needs UGX ${amountUgx.toLocaleString()}.`,
          409,
        );
      }
      transaction.set(
        fundRef,
        {
          balanceUgx: FieldValue.increment(-amountUgx),
          totalIssuedUgx: FieldValue.increment(amountUgx),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      transaction.create(db.collection("vouchers").doc(code), {
        code,
        motherUid,
        motherName: text(mother.fullName ?? mother.name, 160),
        facilityId: text(mother.facilityId, 128),
        facilityName: text(mother.facilityName, 160),
        type,
        amountUgx,
        status: "issued",
        issuedBy: context.uid,
        createdAt: FieldValue.serverTimestamp(),
      });
    });

    let smsStatus: string | null = null;
    if (payload?.notifySms === true) {
      try {
        const result = await sendSmsToMother({
          motherUid,
          message: `BabyHealth Guard: you have a free ${VOUCHER_TYPES[type].label.toLowerCase()} voucher. Show code ${code} at ${text(mother.facilityName) || "your facility"}.`,
          category: "voucher",
          sentBy: context.uid,
          consentConfirmed: payload?.consentConfirmed === true,
        });
        smsStatus = result.status;
      } catch (error) {
        smsStatus = error instanceof Error ? error.message : "SMS failed";
      }
    }
    return Response.json({ code, amountUgx, smsStatus }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}

/** Redeems a voucher, or cancels it and returns the money to the fund. */
export async function PATCH(request: Request) {
  try {
    const context = await requireAdmin(request);
    const payload = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const code = text(payload?.code, 40).toUpperCase();
    const action = payload?.action;
    if (!/^BHG-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code) || (action !== "redeem" && action !== "cancel")) {
      return Response.json({ error: "Voucher code or action is invalid." }, { status: 400 });
    }
    const db = getAdminDb();
    const voucherRef = db.collection("vouchers").doc(code);
    await db.runTransaction(async (transaction) => {
      const voucher = await transaction.get(voucherRef);
      const data = voucher.data();
      if (!voucher.exists || !data) throw new ApiAuthError("Voucher was not found.", 404);
      if (!context.isSystemAdmin && data.facilityId !== context.facilityId) {
        throw new ApiAuthError("This voucher belongs to another facility.", 403);
      }
      if (data.status !== "issued") {
        throw new ApiAuthError(`This voucher is already ${data.status}.`, 409);
      }
      if (action === "redeem") {
        transaction.update(voucherRef, {
          status: "redeemed",
          redeemedBy: context.uid,
          redeemedAt: FieldValue.serverTimestamp(),
        });
      } else {
        transaction.update(voucherRef, {
          status: "cancelled",
          cancelledBy: context.uid,
          cancelledAt: FieldValue.serverTimestamp(),
        });
        transaction.set(
          db.collection("_metadata").doc("voucherFund"),
          {
            balanceUgx: FieldValue.increment(Number(data.amountUgx) || 0),
            totalIssuedUgx: FieldValue.increment(-(Number(data.amountUgx) || 0)),
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true },
        );
      }
    });
    return Response.json({ code, status: action === "redeem" ? "redeemed" : "cancelled" });
  } catch (error) {
    return apiError(error);
  }
}
