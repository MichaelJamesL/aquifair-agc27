"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { Check, CircleHelp, Hand, X } from "lucide-react";
import { Button, cn } from "@/components/neraca/ui";

type Step = {
  /** `data-tour` names; the first one on screen is used, and a step with none is left out. */
  at: string[];
  title: string;
  text: string;
  /** Something to try on the real control. The step ticks itself off when it is touched. */
  todo?: string;
};

const TOURS: { key: string; path: RegExp; steps: Step[] }[] = [
  {
    key: "accounts",
    path: /^\/accounts$/,
    steps: [
      { at: ["map"], title: "Every area has an account", text: "Darker means more.", todo: "Tap an area on the map" },
      { at: ["notice"], title: "Read the line", text: "Dark dot: water declared. Blue: water probably used. Orange dashes: nobody declared it." },
      { at: ["controls", "open-controls"], title: "Change what the map shows", text: "Try “Tax gap” to see the money.", todo: "Pick another map" },
      { at: ["list"], title: "Open a full account", text: "Start with Semarang City, the one with a validated estimate." },
    ],
  },
  {
    key: "account",
    path: /^\/accounts\/\d+$/,
    steps: [
      { at: ["line"], title: "Declared and estimated on one line", text: "The orange dashes are the water nobody declared. The estimate is shown as a range." },
      { at: ["evidence"], title: "Tags say how far to trust it", text: "Each dotted tag opens a short explanation.", todo: "Tap the tag" },
      { at: ["fold"], title: "More detail is folded away", text: "Open a row for evidence, limits and sources.", todo: "Open this one" },
    ],
  },
  {
    key: "leads",
    path: /^\/leads$/,
    steps: [
      { at: ["map"], title: "Pink and red: new wells are limited or banned", text: "Small dots are wells on the official 2022 map." },
      { at: ["funnel"], title: "Four filters make a lead", text: "New roofs are narrowed down to sites worth a visit. There is no score." },
      { at: ["notice"], title: "Sites are for inspectors", text: "Switch the role to see each building.", todo: "Switch to inspector" },
      { at: ["list"], title: "Each lead still needs a visit", text: "Inspectors can open each site for photos, facts and the visit form." },
    ],
  },
  {
    key: "pipes",
    path: /^\/pipes$/,
    steps: [
      { at: ["controls", "open-controls"], title: "Choose what matters most", text: "The map and ranking follow your weights.", todo: "Move a slider" },
      { at: ["map"], title: "Look inside a block", text: "Dashed blocks already get new piped water.", todo: "Tap a block" },
      { at: ["views"], title: "See under the ground", text: "See the ground sink in 3D, or cut a slice through the city." },
    ],
  },
  {
    key: "block",
    path: /^\/pipes\/block$/,
    steps: [
      { at: ["map"], title: "This is the ground under the city", text: "Drag to turn it. Tap to move the blue pin.", todo: "Turn the block" },
      { at: ["time"], title: "Watch it sink", text: "Built up from the radar readings since 2014.", todo: "Press play" },
      { at: ["controls", "open-controls"], title: "Open it up", text: "Cut the block or lift the surface to see the soft clay.", todo: "Move a slider" },
    ],
  },
  {
    key: "section",
    path: /^\/pipes\/section$/,
    steps: [
      { at: ["map"], title: "Slice the city", text: "The charts show what lies under your line.", todo: "Drag A or B" },
      { at: ["charts"], title: "Walk along the line", text: "The position slider and the charts move together.", todo: "Move the slider" },
    ],
  },
];

const SEEN = "aquifair.tour.";
const GAP = 12;

/** The element of a step, if it is on the page and not inside a closed drawer. */
function find(step: Step) {
  for (const name of step.at)
    for (const element of document.querySelectorAll<HTMLElement>(`[data-tour~="${name}"]`))
      if (element.checkVisibility({ visibilityProperty: true }) && element.offsetHeight > 0) return element;
  return null;
}

/** The "Page tour" button of the top bar, and the guided steps it starts. They also start by themselves on a first visit. */
export function Tour() {
  const pathname = usePathname();
  const tour = TOURS.find((item) => item.path.test(pathname));
  const [steps, setSteps] = useState<Step[]>([]);
  const [index, setIndex] = useState(0);

  const start = () => {
    const ready = tour?.steps.filter(find) ?? [];
    setIndex(0);
    setSteps(ready);
    return ready.length > 0;
  };

  useEffect(() => {
    setSteps([]);
    if (!tour || localStorage.getItem(SEEN + tour.key) || localStorage.getItem(`${SEEN}off`)) return;
    // wait until the data has drawn the things the steps point at
    let tries = 0;
    const timer = setInterval(() => {
      const ready = tour.steps.every(find);
      if ((ready || ++tries > 10) && start()) clearInterval(timer);
      else if (tries > 40) clearInterval(timer);
    }, 300);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tour]);

  if (!tour) return null;
  // on phones a step may have opened the controls sheet, which would cover the next one
  const closeSheet = () => document.querySelector<HTMLElement>('aside[role="dialog"] [aria-label="Close"]')?.click();
  const go = (next: number) => {
    closeSheet();
    setIndex(next);
  };
  const end = (skipped: boolean) => {
    closeSheet();
    localStorage.setItem(SEEN + tour.key, "1");
    if (skipped) localStorage.setItem(`${SEEN}off`, "1"); // one "no" is enough for every page
    setSteps([]);
  };
  return (
    <>
      <button
        type="button"
        aria-label="Page tour"
        title="Replay the tour of this page"
        onClick={start}
        className="flex h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-md px-2.5 text-[15px] font-medium text-blue-100 hover:bg-navy-800 hover:text-white"
      >
        <CircleHelp size={20} />
        <span className="max-xl:hidden">Page tour</span>
      </button>
      {steps.length > 0 &&
        createPortal(<StepCard key={index} steps={steps} index={index} go={go} end={end} />, document.body)}
    </>
  );
}

function StepCard({ steps, index, go, end }: { steps: Step[]; index: number; go: (index: number) => void; end: (skipped: boolean) => void }) {
  const step = steps[index];
  const last = index === steps.length - 1;
  const ring = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const [done, setDone] = useState(false);

  useLayoutEffect(() => {
    // a controls sheet that just closed first gives back the page's scrolling and the focus
    const arrive = setTimeout(() => {
      const target = find(step);
      const box = target?.getBoundingClientRect();
      const bar = document.querySelector("header")?.offsetHeight ?? 0;
      if (target && box && (box.top < bar || box.bottom > window.innerHeight))
        target.scrollIntoView({ block: box.height > window.innerHeight * 0.6 || window.innerWidth < 768 ? "start" : "center" });
      card.current?.focus({ preventScroll: true });
    }, 80);

    let frame = 0;
    // follows the target through scrolling, resizing and panels that open
    const follow = () => {
      frame = requestAnimationFrame(follow);
      if (!ring.current || !card.current) return;
      const target = find(step);
      const at = target?.getBoundingClientRect();
      const { innerWidth: w, innerHeight: h } = window;
      const { offsetWidth: cw, offsetHeight: ch } = card.current;
      const tabs = document.querySelector<HTMLElement>(".app-tabs")?.offsetHeight ?? 0;
      const box = at && {
        left: Math.max(4, at.left - 4),
        top: Math.max(4, at.top - 4),
        right: Math.min(w - 4, at.right + 4),
        bottom: Math.min(h - tabs - 4, at.bottom + 4),
      };
      const onScreen = box && box.bottom > box.top && box.right > box.left;
      ring.current.style.cssText = onScreen
        ? `left:${box.left}px;top:${box.top}px;width:${box.right - box.left}px;height:${box.bottom - box.top}px`
        : "left:50%;top:50%;width:0;height:0;border:0";

      // the card keeps clear of an explanation opened inside the target
      const tip = target?.querySelector(":popover-open")?.getBoundingClientRect();
      if (box && tip) {
        box.right = Math.max(box.right, tip.right);
        box.bottom = Math.max(box.bottom, tip.bottom);
      }

      let [x, y] = [(w - cw) / 2, h - tabs - ch - GAP];
      if (onScreen && w < 768) {
        // phone: at the bottom, or above the target if that hides it and there is room
        if (box.bottom > y && box.top - ch - GAP >= GAP) y = box.top - ch - GAP;
      } else if (onScreen) {
        const middle = Math.min(Math.max(GAP, box.top + (box.bottom - box.top - ch) / 2), h - ch - GAP);
        if (box.right + GAP + cw < w) [x, y] = [box.right + GAP, Math.min(middle, box.top + 80)];
        else if (box.left - GAP - cw > 0) [x, y] = [box.left - GAP - cw, Math.min(middle, box.top + 80)];
        else if (box.bottom + GAP + ch < h) [x, y] = [box.left, box.bottom + GAP];
        else if (box.top - GAP - ch > 0) [x, y] = [box.left, box.top - ch - GAP];
        else [x, y] = [box.left + GAP, box.bottom - ch - GAP];
      }
      card.current.style.transform = `translate(${Math.max(GAP, Math.min(w - cw - GAP, x))}px, ${Math.max(GAP, y)}px)`;
    };
    follow();

    const touched = (event: Event) => {
      const part = event.target as Element;
      // opening or closing the sheet is only the way to the control
      if (find(step)?.contains(part) && !part.closest('[data-tour="open-controls"], [aria-label="Close"]')) setDone(true);
    };
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && !document.querySelector(':popover-open, aside[role="dialog"]') && end(true);
    if (step.todo) for (const type of ["click", "input"]) document.addEventListener(type, touched, true);
    document.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(arrive);
      cancelAnimationFrame(frame);
      for (const type of ["click", "input"]) document.removeEventListener(type, touched, true);
      document.removeEventListener("keydown", onKey);
    };
    // the card is remounted for every step
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="no-print">
      {/* the page stays usable: the ring and its shade let every tap through */}
      <div
        ref={ring}
        aria-hidden
        className="pointer-events-none fixed z-[60] rounded-lg border-[3px] border-blue-400 shadow-[0_0_0_200vmax_rgba(11,31,75,0.55)]"
      />
      <div
        ref={card}
        role="dialog"
        aria-label={`Tour, step ${index + 1} of ${steps.length}`}
        tabIndex={-1}
        className="fixed left-0 top-0 z-[61] w-[min(340px,calc(100vw-24px))] rounded-lg bg-surface p-4 text-ink shadow-pop outline-none"
      >
        <button
          type="button"
          aria-label="Skip the tour"
          onClick={() => end(true)}
          className="absolute right-1 top-1 flex size-11 items-center justify-center rounded-md text-ink-3 hover:bg-bg"
        >
          <X size={20} />
        </button>
        <h2 className="pr-9 text-[18px] font-semibold leading-6">{step.title}</h2>
        <p className="mt-1 text-[15px] leading-[21px] text-ink-2">{step.text}</p>
        {step.todo && (
          <p role="status" className={cn("mt-3 flex items-center gap-2 text-[15px] font-semibold leading-5", done ? "text-green-700" : "text-blue-700")}>
            {done ? <Check size={18} strokeWidth={2.5} /> : <Hand size={18} />}
            {done ? "You’ve got it" : step.todo}
          </p>
        )}
        <div className="mt-4 flex items-center justify-between gap-4">
          {/* the way through the tour, drawn as stops on a line */}
          <div aria-hidden className="relative flex flex-1 items-center justify-between before:absolute before:inset-x-0 before:h-[3px] before:bg-subtle">
            {steps.map((item, at) => (
              <span
                key={item.title}
                className={cn("relative size-3 rounded-full border-[3px]", at <= index ? "border-blue-700" : "border-line-strong", at < index ? "bg-blue-700" : "bg-surface")}
              />
            ))}
          </div>
          <div className="flex gap-2">
            {index > 0 && (
              <Button size="md" variant="ghost" onClick={() => go(index - 1)}>
                Back
              </Button>
            )}
            <Button size="md" variant="primary" onClick={() => (last ? end(false) : go(index + 1))}>
              {last ? "Done" : "Next"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
