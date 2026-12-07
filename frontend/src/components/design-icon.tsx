"use client";

import {
  Activity,
  Chart2,
  DocumentText,
  EmptyWallet,
  Home,
  Logout,
  Notification,
  People,
  Setting3,
  SmsNotification,
  UserAdd,
  Warning2,
  Watch,
} from "iconsax-reactjs";

/**
 * Icons used by the Figma "05 — Screens" file. Every Figma icon layer is an
 * `Iconsax/Linear/*` instance, so each name below maps to the exact Iconsax
 * glyph (Linear variant) drawn in the design.
 */
export type DesignIconName =
  | "overview"
  | "customers"
  | "document-text"
  | "warning-2"
  | "message"
  | "activity"
  | "chart-2"
  | "settings"
  | "logout"
  | "notification"
  | "user-add"
  | "clock"
  | "wallet";

const ICON_MAP = {
  overview: Home,
  customers: People,
  "document-text": DocumentText,
  "warning-2": Warning2,
  message: SmsNotification,
  activity: Activity,
  "chart-2": Chart2,
  settings: Setting3,
  logout: Logout,
  notification: Notification,
  "user-add": UserAdd,
  clock: Watch,
  wallet: EmptyWallet,
} as const;

export function DesignIcon({
  name,
  size = 20,
  className,
}: {
  name: DesignIconName;
  size?: number;
  className?: string;
}) {
  const Icon = ICON_MAP[name];
  return (
    <Icon
      aria-hidden="true"
      className={className}
      color="currentColor"
      size={size}
      variant="Linear"
    />
  );
}
