import type { ComponentProps, ReactNode } from "react";
import type { ProvenanceLabel } from "@/lib/api";

export const cn = (...values: (string | false | null | undefined)[]) =>
  values.filter(Boolean).join(" ");

const BADGE_TONE: Record<string, string> = {
  blue: "bg-blue-100 text-blue-700",
  amber: "bg-amber-100 text-amber-800",
  green: "bg-green-100 text-green-700",
  red: "bg-red-100 text-red-700",
  purple: "bg-purple-100 text-purple-700",
  gap: "bg-gap-tint text-gap-ink",
  gray: "bg-subtle text-ink-2",
  dark: "bg-navy-900 text-white",
};

export type BadgeTone = keyof typeof BADGE_TONE;

export function Badge({
  children,
  tone = "gray",
  className,
}: {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-sm px-2 font-condensed text-[13px] font-semibold leading-4",
        BADGE_TONE[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

const LABEL_TONE: Record<ProvenanceLabel, BadgeTone> = {
  OFFICIAL: "green",
  MEASURED: "blue",
  TESTED: "blue",
  CALCULATED: "gray",
  WEAK: "amber",
  SCENARIO: "purple",
  MISSING: "red",
};

const LABEL_TEXT: Record<ProvenanceLabel, string> = {
  OFFICIAL: "Official",
  MEASURED: "Measured",
  TESTED: "Validated",
  CALCULATED: "Calculated",
  WEAK: "Weak source",
  SCENARIO: "Scenario",
  MISSING: "Missing",
};

/** Colour of a check's status or result, the same on every page. */
export function checkTone(value: string | undefined): BadgeTone {
  if (value === "pass") return "green";
  if (value === "fail") return "red";
  if (value === "inconclusive") return "amber";
  return "gray";
}

export function checkText(result: string): string {
  return result === "pass" ? "Passed" : result === "fail" ? "Did not pass" : result;
}

export function LabelBadge({
  label,
  className,
}: {
  label: ProvenanceLabel;
  className?: string;
}) {
  return (
    <Badge tone={LABEL_TONE[label]} className={className}>
      {LABEL_TEXT[label]}
    </Badge>
  );
}

export function CodeTag({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded-sm border border-line-strong px-1.5 font-condensed text-[13px] font-medium leading-4 text-ink-2">
      {children}
    </span>
  );
}

export function Card({
  children,
  className,
  padded = true,
}: {
  children: ReactNode;
  className?: string;
  padded?: boolean;
}) {
  return (
    <section
      className={cn(
        "rounded-xl border border-line bg-surface",
        padded && "p-4 md:p-5",
        className,
      )}
    >
      {children}
    </section>
  );
}

export function SectionTitle({
  children,
  right,
  className,
}: {
  children: ReactNode;
  right?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-x-3 gap-y-2", className)}>
      <h2 className="text-[20px] font-semibold leading-6 text-ink">{children}</h2>
      {right}
    </div>
  );
}

type ButtonProps = ComponentProps<"button"> & {
  variant?: "primary" | "secondary" | "ghost" | "dark";
  size?: "sm" | "md";
  icon?: ReactNode;
};

const BUTTON_VARIANT = {
  primary: "bg-blue-700 text-white hover:bg-primary-hover border border-blue-700",
  secondary: "bg-surface text-ink border border-line-strong hover:bg-bg",
  ghost: "bg-transparent text-ink-2 hover:bg-subtle border border-transparent",
  dark: "bg-navy-900 text-white hover:bg-navy-800 border border-navy-900",
};

const BUTTON_SIZE = {
  sm: "h-11 px-3.5 text-[15px] md:h-9",
  md: "h-11 px-4 text-[15px]",
};

export function Button({
  variant = "secondary",
  size = "sm",
  icon,
  children,
  className,
  ...rest
}: ButtonProps) {
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md font-semibold transition-colors active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50",
        BUTTON_VARIANT[variant],
        BUTTON_SIZE[size],
        className,
      )}
      {...rest}
    >
      {icon}
      {children}
    </button>
  );
}

/** A magnitude bar. A single value fills from zero; a range fills only its own stretch. */
export function RangeBar({
  low,
  high,
  ceiling,
  tone = "gap",
  className,
}: {
  low: number | null;
  high: number | null;
  ceiling: number;
  /** navy = volumes on record, blue = estimates, gap = undeclared use or its tax */
  tone?: "gap" | "blue" | "navy";
  className?: string;
}) {
  const at = (value: number) => Math.max(0, Math.min(100, (value / (ceiling > 0 ? ceiling : 1)) * 100));
  const left = low === high ? 0 : at(low ?? 0);
  const width = Math.max(1.5, at(high ?? 0) - left);
  const colour = tone === "blue" ? "bg-blue-500" : tone === "navy" ? "bg-navy-900" : "bg-gap";
  return (
    <div className={cn("h-1.5 overflow-hidden rounded-sm bg-subtle", className)}>
      <div className={cn("h-full rounded-sm", colour)} style={{ marginLeft: `${left}%`, width: `${width}%` }} />
    </div>
  );
}

export function Stat({
  label,
  value,
  unit,
  sub,
  badge,
  className,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  sub?: ReactNode;
  badge?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("rounded-xl border border-line bg-surface p-4", className)}>
      <p className="text-[15px] font-medium leading-5 text-ink-2">{label}</p>
      <div className="mt-2 flex flex-wrap items-baseline gap-x-2">
        <p className="text-[30px] font-semibold leading-9 text-ink">{value}</p>
        {unit && <p className="text-[14px] text-ink-3">{unit}</p>}
      </div>
      {sub && <div className="mt-1 text-[14px] leading-5 text-ink-3">{sub}</div>}
      {badge && <div className="mt-3">{badge}</div>}
    </div>
  );
}

export function InfoNote({
  children,
  tone = "blue",
  icon,
  className,
}: {
  children: ReactNode;
  tone?: "blue" | "amber" | "green" | "gray";
  icon?: ReactNode;
  className?: string;
}) {
  const palette = {
    blue: "border-blue-200 bg-blue-50 text-blue-700",
    amber: "border-amber-200 bg-amber-50 text-amber-800",
    green: "border-green-100 bg-green-100 text-green-700",
    gray: "border-line bg-bg text-ink-2",
  };
  return (
    <div
      className={cn(
        "flex gap-2.5 rounded-lg border px-3.5 py-3 text-[14px] leading-5",
        palette[tone],
        className,
      )}
    >
      {icon && <div className="mt-0.5 shrink-0">{icon}</div>}
      <div>{children}</div>
    </div>
  );
}

export function EmptyState({
  title,
  children,
  icon,
  action,
}: {
  title: string;
  children: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line-strong bg-bg/60 px-5 py-8 text-center">
      {icon && <div className="mb-3 text-ink-3">{icon}</div>}
      <h3 className="text-[17px] font-semibold text-ink">{title}</h3>
      <div className="mt-2 max-w-[460px] text-[15px] leading-[22px] text-ink-2">{children}</div>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function LoadingBlock({ label = "Loading data" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 rounded-xl border border-line bg-surface px-6 py-10 text-[15px] text-ink-3" role="status">
      <span className="size-4 animate-spin rounded-full border-2 border-line-strong border-t-blue-700" />
      {label}
    </div>
  );
}

export function ErrorBlock({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div className="rounded-xl border border-red-100 bg-red-100/50 px-4 py-3 text-[15px] leading-[22px] text-red-700" role="alert">
      <p className="font-medium">This could not be loaded.</p>
      <p className="mt-1">{message}</p>
      {retry && (
        <button className="mt-1 min-h-11 font-semibold underline md:min-h-0" onClick={retry}>
          Try again
        </button>
      )}
    </div>
  );
}
