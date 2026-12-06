import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors whitespace-nowrap",
  {
    variants: {
      variant: {
        default:
          "border-[color-mix(in_oklch,var(--primary)_24%,transparent)] bg-[var(--primary-soft)] text-[var(--primary)]",
        accent:
          "border-[color-mix(in_oklch,var(--accent-warm)_26%,transparent)] bg-[var(--accent-soft)] text-[var(--accent-warm)]",
        success:
          "border-[color-mix(in_oklch,var(--success)_24%,transparent)] bg-[var(--success-soft)] text-[var(--success)]",
        warning:
          "border-[color-mix(in_oklch,var(--warning)_26%,transparent)] bg-[var(--warning-soft)] text-[var(--warning)]",
        destructive:
          "border-[color-mix(in_oklch,var(--destructive)_28%,transparent)] bg-[var(--destructive-soft)] text-[var(--destructive)]",
        neutral:
          "border-[var(--border)] bg-[var(--muted)] text-[var(--muted-foreground)]",
        outline:
          "border-[var(--border-strong)] bg-transparent text-[var(--foreground)]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
