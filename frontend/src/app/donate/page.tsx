import type { Metadata } from "next";
import { DonateForm } from "./donate-form";

export const metadata: Metadata = {
  title: "Donate · BabyHealth Guard",
  description: "Fund mama kits, emergency transport and scans for mothers in Uganda.",
};

export default function DonatePage() {
  return (
    <main className="min-h-dvh bg-[var(--ds-bg-canvas)] px-4 py-12 sm:py-20">
      <div className="mx-auto grid max-w-4xl gap-10 md:grid-cols-[1.1fr_1fr] md:items-start">
        <div className="space-y-5">
          <p className="text-[13px] font-semibold tracking-wide text-[var(--ds-brand-primary)]">BABYHEALTH GUARD</p>
          <h1 className="text-3xl font-bold leading-tight text-[var(--ds-fg-primary)] sm:text-4xl">
            Help a mother get safe care
          </h1>
          <p className="text-base text-[var(--ds-fg-secondary)]">
            Your gift goes into a shared voucher fund. Health workers give the vouchers to mothers who need them,
            and the mothers pay nothing.
          </p>
          <ul className="space-y-3 text-sm text-[var(--ds-fg-primary)]">
            <li className="rounded-[12px] border border-[var(--ds-border)] bg-[var(--ds-bg-surface)] p-4">
              <strong>UGX 25,000</strong> buys a mama kit: a clean delivery pack for a safe birth.
            </li>
            <li className="rounded-[12px] border border-[var(--ds-border)] bg-[var(--ds-bg-surface)] p-4">
              <strong>UGX 15,000</strong> pays for an antenatal ultrasound scan.
            </li>
            <li className="rounded-[12px] border border-[var(--ds-border)] bg-[var(--ds-bg-surface)] p-4">
              <strong>UGX 10,000</strong> pays for a boda ride to the clinic in an emergency.
            </li>
          </ul>
        </div>
        <DonateForm />
      </div>
    </main>
  );
}
