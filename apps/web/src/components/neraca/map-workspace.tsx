"use client";

import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import { Button, cn } from "@/components/neraca/ui";

/**
 * Page frame of the map screens.
 * Phone: title, map, notice, legend and list in one scrolling column; the controls open as a bottom sheet.
 * Tablet (md): map and list side by side; the controls open as a drawer from the left.
 * Desktop (xl): controls, map and list in three columns that scroll on their own.
 */
export function MapWorkspace({
  title,
  intro,
  nav,
  controls,
  controlsLabel,
  map,
  notice,
  legend,
  children,
}: {
  title: string;
  intro: ReactNode;
  /** Links to sibling screens, under the intro. */
  nav?: ReactNode;
  controls: ReactNode;
  /** Names the button that opens the controls below xl, e.g. "Filters and layers". */
  controlsLabel: string;
  map: ReactNode;
  /** Over the map's top-left corner from md up, under the map on phones. */
  notice?: ReactNode;
  /** Over the map's bottom-left corner from md up, under the map on phones. */
  legend?: ReactNode;
  /** The list or table beside the map. */
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const openerRef = useRef<HTMLElement | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const openControls = (event: MouseEvent<HTMLButtonElement>) => {
    openerRef.current = event.currentTarget;
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const opener = openerRef.current;
    const desktop = window.matchMedia("(width >= 80rem)");
    const close = () => setOpen(false);
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && close();
    closeRef.current?.focus();
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    desktop.addEventListener("change", close);
    return () => {
      document.body.style.overflow = "";
      document.removeEventListener("keydown", onKey);
      desktop.removeEventListener("change", close);
      // after React has lifted `inert`, or the button cannot take focus
      requestAnimationFrame(() => opener?.focus());
    };
  }, [open]);

  return (
    <div className="md:grid md:h-[calc(100dvh-var(--bar-h))] md:grid-cols-[minmax(0,1fr)_340px] md:grid-rows-[auto_minmax(0,1fr)] xl:grid-cols-[320px_minmax(0,1fr)_400px]">
      <div
        inert={open}
        className="flex items-start gap-4 border-b border-line bg-surface px-4 py-4 md:col-span-2 md:items-center md:px-5 md:py-3 xl:col-span-1 xl:col-start-1 xl:block xl:border-b-0 xl:border-r xl:pb-4 xl:pt-5"
      >
        <div className="min-w-0 flex-1">
          <h1 className="text-[24px] font-semibold leading-7 text-ink">{title}</h1>
          <p className="mt-1 text-[15px] leading-[21px] text-ink-2">{intro}</p>
          {nav}
        </div>
        <Button
          size="md"
          data-tour="open-controls"
          className="shrink-0 max-md:hidden xl:hidden"
          icon={<SlidersHorizontal size={18} />}
          onClick={openControls}
        >
          {controlsLabel}
        </Button>
      </div>

      {open && <div className="fixed inset-0 z-40 bg-navy-900/50 xl:hidden" onClick={() => setOpen(false)} />}
      <aside
        data-tour="controls"
        aria-label={controlsLabel}
        role={open ? "dialog" : undefined}
        aria-modal={open || undefined}
        className={cn(
          "flex flex-col overflow-y-auto overscroll-contain bg-surface",
          "max-xl:fixed max-xl:z-50 max-xl:shadow-pop max-xl:transition-[translate,visibility] max-xl:duration-200 max-xl:ease-out",
          "max-md:inset-x-0 max-md:bottom-0 max-md:max-h-[85dvh] max-md:rounded-t-xl max-md:pb-[env(safe-area-inset-bottom)]",
          "md:max-xl:inset-y-0 md:max-xl:left-0 md:max-xl:w-[360px]",
          !open && "max-xl:invisible max-md:translate-y-full md:max-xl:-translate-x-full",
          "xl:col-start-1 xl:row-start-2 xl:border-r xl:border-line",
        )}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-surface py-2 pl-4 pr-2 xl:hidden">
          <p className="text-[17px] font-semibold text-ink">{controlsLabel}</p>
          <button
            ref={closeRef}
            type="button"
            aria-label="Close"
            onClick={() => setOpen(false)}
            className="flex size-11 items-center justify-center rounded-md text-ink-2 hover:bg-bg"
          >
            <X size={22} />
          </button>
        </div>
        <div className="flex flex-1 flex-col gap-5 px-4 pb-5 pt-4 xl:px-5 xl:pt-0">{controls}</div>
      </aside>

      <section
        inert={open}
        aria-label="Map"
        className="relative md:col-start-1 md:row-start-2 md:min-h-0 md:overflow-hidden xl:col-start-2 xl:row-span-2 xl:row-start-1"
      >
        <div data-tour="map" className="relative h-[52svh] min-h-[300px] bg-sea md:h-full">
          {map}
          <Button
            size="md"
            data-tour="open-controls"
            className="absolute left-3 top-3 z-10 shadow-pop md:hidden"
            icon={<SlidersHorizontal size={18} />}
            onClick={openControls}
          >
            {controlsLabel}
          </Button>
        </div>
        {(notice || legend) && (
          <div className="pointer-events-none flex flex-col gap-3 max-md:border-b max-md:border-line max-md:bg-surface max-md:p-4 md:absolute md:bottom-12 md:left-4 md:top-4 md:z-10 md:w-[min(360px,calc(100%-88px))] md:justify-between [&>*]:pointer-events-auto">
            <div data-tour="notice" className="empty:hidden">{notice}</div>
            <div className="mt-auto empty:hidden">{legend}</div>
          </div>
        )}
      </section>

      <section
        data-tour="list"
        inert={open}
        className="flex min-h-0 flex-col bg-surface md:col-start-2 md:row-start-2 md:overflow-hidden md:border-l md:border-line xl:col-start-3 xl:row-span-2 xl:row-start-1"
      >
        {children}
      </section>
    </div>
  );
}
