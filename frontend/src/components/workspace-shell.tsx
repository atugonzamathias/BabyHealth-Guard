"use client";

import { useState, type ReactNode } from "react";
import { ArrowDown2, Menu } from "iconsax-reactjs";
import type { WorkspaceView } from "@/components/command-palette";
import { DesignIcon, type DesignIconName } from "@/components/design-icon";

export type NavGroup = {
  label: string;
  icon: DesignIconName;
  items: Array<[WorkspaceView, string]>;
};

/** Figma: Brand / BabyHealth Guard (20:536) */
export function SidebarBrand() {
  return (
    <div className="flex h-[72px] items-center gap-[10px]">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-[12px] text-[var(--ds-fg-primary)]">
        <DesignIcon name="user-add" size={24} />
      </span>
      <span className="flex flex-col gap-1 leading-none">
        <span className="text-[19px] font-bold text-[var(--ds-brand-deep)]">BabyHealth</span>
        <span className="text-[11px] font-semibold text-[var(--ds-brand-primary)]">GUARD</span>
      </span>
    </div>
  );
}

const navItemBase =
  "flex h-[42px] w-full cursor-pointer items-center gap-3 rounded-[8px] px-3 text-left text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]";

/** Figma: Sidebar (24:1220 … 56:4168) */
export function WorkspaceSidebar({
  groups,
  activeView,
  onNavigate,
  onLogout,
}: {
  groups: NavGroup[];
  activeView: WorkspaceView;
  onNavigate: (view: WorkspaceView) => void;
  onLogout: () => void;
}) {
  const activeGroup = groups.find((group) =>
    group.items.some(([view]) => view === activeView),
  )?.label;
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  return (
    <div className="flex h-full flex-col gap-2">
      <SidebarBrand />

      <nav
        aria-label="Dashboard sections"
        className="flex min-h-0 flex-col gap-1 overflow-y-auto"
      >
        <p className="pb-1 text-[10px] font-semibold tracking-wide text-[var(--ds-fg-secondary)]">
          WORKSPACE
        </p>

        {groups.map((group) => {
          const isSingle = group.items.length === 1;
          const groupActive = group.label === activeGroup;

          if (isSingle) {
            const [view] = group.items[0];
            return (
              <button
                aria-current={groupActive ? "page" : undefined}
                className={`${navItemBase} ${
                  groupActive
                    ? "bg-[var(--ds-brand-tint)] font-semibold text-[var(--ds-brand-deep)]"
                    : "font-medium text-[var(--ds-fg-primary)] hover:bg-[var(--ds-bg-canvas)]"
                }`}
                key={group.label}
                onClick={() => onNavigate(view)}
                type="button"
              >
                <DesignIcon name={group.icon} />
                <span className="truncate">{group.label}</span>
              </button>
            );
          }

          const open = expanded[group.label] ?? groupActive;
          return (
            <div className="flex flex-col gap-1" key={group.label}>
              <button
                aria-expanded={open}
                className={`${navItemBase} font-medium text-[var(--ds-fg-primary)] ${
                  groupActive
                    ? "bg-[var(--ds-brand-tint)]"
                    : "hover:bg-[var(--ds-bg-canvas)]"
                }`}
                onClick={() =>
                  setExpanded((current) => ({ ...current, [group.label]: !open }))
                }
                type="button"
              >
                <DesignIcon name={group.icon} />
                <span className="truncate">{group.label}</span>
                <span
                  aria-hidden="true"
                  className={`text-[18px] leading-none text-[var(--ds-fg-secondary)] transition-transform ${
                    open ? "rotate-90" : ""
                  }`}
                >
                  ›
                </span>
              </button>

              {open &&
                group.items.map(([view, label]) => {
                  const active = view === activeView;
                  return (
                    <button
                      aria-current={active ? "page" : undefined}
                      className={`flex h-[34px] w-full cursor-pointer items-center rounded-[8px] pl-11 text-left text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] ${
                        active
                          ? "bg-[var(--ds-brand-tint)] font-semibold text-[var(--ds-brand-deep)]"
                          : "font-normal text-[var(--ds-fg-secondary)] hover:bg-[var(--ds-bg-canvas)] hover:text-[var(--ds-fg-primary)]"
                      }`}
                      key={view}
                      onClick={() => onNavigate(view)}
                      type="button"
                    >
                      {label}
                    </button>
                  );
                })}
            </div>
          );
        })}
      </nav>

      <div className="flex flex-col">
        <button
          className={`${navItemBase} font-medium text-[var(--ds-fg-primary)] hover:bg-[var(--ds-emergency-bg)] hover:text-[var(--ds-emergency)]`}
          onClick={onLogout}
          type="button"
        >
          <DesignIcon name="logout" />
          Log out
        </button>
      </div>
    </div>
  );
}

/** Figma: Navigation / Top navbar (38:1270) */
export function WorkspaceNavbar({
  groupIcon,
  pageLabel,
  facility,
  notifications,
  account,
  onOpenMenu,
}: {
  groupIcon: DesignIconName;
  pageLabel: string;
  facility: string;
  notifications: ReactNode;
  account: ReactNode;
  onOpenMenu: () => void;
}) {
  return (
    <header className="sticky top-0 z-30 flex h-20 items-center justify-between gap-4 bg-[var(--ds-bg-surface)] px-4 sm:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button
          aria-label="Open navigation menu"
          className="flex size-11 cursor-pointer items-center justify-center rounded-[8px] border border-[var(--ds-border)] text-[var(--ds-fg-primary)] lg:hidden"
          onClick={onOpenMenu}
          type="button"
        >
          <Menu size={20} />
        </button>
        <span className="hidden text-[var(--ds-fg-secondary)] sm:inline-flex">
          <DesignIcon name={groupIcon} />
        </span>
        <span className="hidden text-[13px] font-medium text-[var(--ds-fg-secondary)] sm:inline">
          Workspace
        </span>
        <span aria-hidden="true" className="hidden text-sm text-[var(--ds-fg-secondary)] sm:inline">
          /
        </span>
        <h2 className="truncate text-sm font-semibold text-[var(--ds-fg-primary)]">{pageLabel}</h2>
      </div>

      <div className="flex shrink-0 items-center gap-4">
        <div
          className="hidden h-10 max-w-[220px] items-center gap-3 rounded-[8px] border border-[var(--ds-border)] px-3 text-[var(--ds-fg-primary)] md:flex"
          title={facility}
        >
          <DesignIcon name="document-text" size={18} />
          <span className="truncate text-[13px] font-medium">{facility}</span>
        </div>
        {notifications}
        {account}
      </div>
    </header>
  );
}

export function AccountTrigger({
  initials,
  name,
  subtitle,
  ...props
}: {
  initials: string;
  name: string;
  subtitle: string;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className="flex h-12 cursor-pointer items-center gap-2 rounded-[8px] px-1 text-left transition-colors hover:bg-[var(--ds-bg-canvas)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
      type="button"
      {...props}
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[var(--ds-brand-tint)] text-xs font-semibold text-[var(--ds-brand-deep)]">
        {initials}
      </span>
      <span className="hidden w-[140px] flex-col gap-1 md:flex">
        <span className="truncate text-[13px] font-semibold leading-none text-[var(--ds-fg-primary)]">
          {name}
        </span>
        <span className="truncate text-[11px] capitalize leading-none text-[var(--ds-fg-secondary)]">
          {subtitle}
        </span>
      </span>
      <ArrowDown2 className="hidden text-[var(--ds-fg-secondary)] md:block" size={14} />
    </button>
  );
}
