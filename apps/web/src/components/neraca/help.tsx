"use client";

import { useId, useRef, type ReactNode, type ToggleEvent } from "react";
import { ChevronDown, CircleHelp } from "lucide-react";
import type { ProvenanceLabel } from "@/lib/api";
import { Badge, cn, type BadgeTone } from "@/components/neraca/ui";

/**
 * A short explanation that opens on tap, from a "?" or from any other trigger.
 * The panel is a native popover: Escape and a tap outside close it, and no pane can clip it.
 */
export function Tip({
  label,
  trigger,
  className,
  children,
}: {
  /** What is explained, for screen readers, e.g. "Conservation zones". */
  label: string;
  /** Replaces the "?" icon. */
  trigger?: ReactNode;
  className?: string;
  /** Text or spans only, so a tip can sit in any heading or label row. */
  children: ReactNode;
}) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);

  const place = (event: ToggleEvent<HTMLSpanElement>) => {
    const panel = event.currentTarget;
    if (event.newState !== "open" || !button.current) {
      panel.style.visibility = "hidden";
      return;
    }
    const at = button.current.getBoundingClientRect();
    const left = at.left + at.width / 2 - panel.offsetWidth / 2;
    const below = at.bottom + 8;
    panel.style.left = `${Math.max(8, Math.min(window.innerWidth - panel.offsetWidth - 8, left))}px`;
    panel.style.top = `${below + panel.offsetHeight > window.innerHeight - 8 ? Math.max(8, at.top - 8 - panel.offsetHeight) : below}px`;
    panel.style.visibility = "visible";
    // the panel is fixed, so it would stay behind when its trigger scrolls away
    window.addEventListener("scroll", () => panel.hidePopover(), { capture: true, once: true });
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        popoverTarget={id}
        aria-label={`${label}: what it means`}
        className={cn(
          // the invisible edge makes the small mark a 44px target
          "relative inline-flex shrink-0 items-center rounded-sm after:absolute after:-inset-x-2 after:-inset-y-2.5",
          !trigger && "no-print text-ink-3 hover:text-blue-700",
          className,
        )}
      >
        {trigger ?? <CircleHelp size={18} aria-hidden />}
      </button>
      <span
        id={id}
        popover="auto"
        onToggle={place}
        style={{ visibility: "hidden" }}
        className="fixed inset-auto m-0 w-max max-w-[min(320px,calc(100vw-16px))] rounded-lg border border-line bg-surface px-3.5 py-3 text-left font-sans text-[14px] font-normal normal-case leading-5 text-ink-2 shadow-pop"
      >
        {children}
      </span>
    </>
  );
}

/** The words of one control or legend, for inside a Tip. */
export function Terms({ items }: { items: readonly (readonly [term: string, meaning: string])[] }) {
  return items.map(([term, meaning]) => (
    <span key={term} className="block [&+&]:mt-2">
      <span className="block font-semibold text-ink">{term}</span>
      {meaning}
    </span>
  ));
}

/** Notes, sources and method details, closed until asked for. */
export function Fold({ title, className, children }: { title: string; className?: string; children: ReactNode }) {
  return (
    <details data-tour="fold" className={cn("group/fold border-t border-line", className)}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 py-2 text-[15px] font-semibold leading-5 text-ink hover:text-blue-700 [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDown size={18} aria-hidden className="shrink-0 text-ink-3 transition-transform group-open/fold:rotate-180" />
      </summary>
      <div className="space-y-2 pb-4 text-[14px] leading-5 text-ink-2">{children}</div>
    </details>
  );
}

type Evidence = ProvenanceLabel | "UNVALIDATED";

const EVIDENCE: Record<Evidence, { tone: BadgeTone; text: string; meaning: string }> = {
  OFFICIAL: { tone: "green", text: "Official", meaning: "A government regulation, statistic or open data set, shown as published." },
  MEASURED: { tone: "blue", text: "Measured", meaning: "A satellite or field measurement." },
  TESTED: { tone: "blue", text: "Validated", meaning: "Our method, and it passed a test whose pass mark was fixed before the run." },
  CALCULATED: { tone: "gray", text: "Calculated", meaning: "Worked out from other figures, and as uncertain as they are." },
  UNVALIDATED: { tone: "amber", text: "Not validated", meaning: "Our estimate, with no independent check yet." },
  WEAK: { tone: "amber", text: "Weak source", meaning: "Only one secondary source. Confirm it before relying on it." },
  SCENARIO: { tone: "purple", text: "Scenario", meaning: "Changes with the settings you choose." },
  MISSING: { tone: "red", text: "Missing", meaning: "We do not have this yet, so it is left empty." },
};

/** How far a figure can be trusted. Tapping the tag explains it; `plain` is for long lists of tags. */
export function LabelBadge({ label, plain, className }: { label: Evidence; plain?: boolean; className?: string }) {
  const { tone, text, meaning } = EVIDENCE[label];
  if (plain)
    return (
      <Badge tone={tone} className={className}>
        {text}
      </Badge>
    );
  return (
    <Tip
      label={text}
      className={className}
      trigger={
        <Badge tone={tone} className="underline decoration-dotted decoration-from-font underline-offset-[3px] hover:decoration-solid">
          {text}
        </Badge>
      }
    >
      {meaning}
    </Tip>
  );
}
