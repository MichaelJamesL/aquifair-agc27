"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import { hasWebGL, monthOf } from "@/lib/ground";
import type { Stage } from "./scene";

const clamp = (v: number) => Math.min(1, Math.max(0, v));

/**
 * The 3D city behind the landing story. Children are the story: each `[data-chapter]` section moves the scene on as it
 * scrolls in, and `[data-cover]` is an opaque section behind which the scene changes unseen. Without WebGL, and until
 * the scene is ready, `data-scene` is "off" and the sections stand on their own ground.
 */
export function CityScene({ children }: { children: ReactNode }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(false);

  useEffect(() => {
    const root = rootRef.current;
    const host = hostRef.current;
    if (!root || !host || !hasWebGL()) return;
    const chapters = [...root.querySelectorAll<HTMLElement>("[data-chapter]")];
    const cover = root.querySelector<HTMLElement>("[data-cover]");
    const year = root.querySelector<HTMLElement>("[data-year]");
    let stage: Stage | null = null;
    let gone = false;

    const read = () => {
      if (!stage) return;
      const h = window.innerHeight;
      const hidden = cover?.getBoundingClientRect();
      let position = 0;
      let within = 0;
      chapters.forEach((chapter, k) => {
        const box = chapter.getBoundingClientRect();
        const behind = hidden && chapter.previousElementSibling === cover;
        if (k) position += behind ? Number(hidden.top <= 0) : clamp(1 - box.top / h);
        // on narrow screens the text leaves across the scene, so it fades before it gets there
        const text = chapter.lastElementChild as HTMLElement;
        text.style.opacity = window.innerWidth < 1024 && !window.matchMedia("(max-height: 500px)").matches ? String(clamp(1 - (h - box.bottom) / (h * 0.3))) : "";
        if (box.top <= 0 && box.bottom > 0) within = clamp(-box.top / Math.max(1, box.height - h));
      });
      const covered = hidden ? hidden.top <= 0 && hidden.bottom >= h : false;
      stage.setRunning(!covered && !document.hidden && root.getBoundingClientRect().bottom > 0);
      stage.go(position, within);
    };

    void import("./scene")
      .then(({ createStage }) =>
        createStage(host, {
          still: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
          onReady: () => setOn(true),
          onSky: (colour) => root.style.setProperty("--sky", colour),
          onYear: (t) => {
            const text = monthOf(t);
            if (year && year.textContent !== text) year.textContent = text;
          },
        }),
      )
      .then((made) => {
        if (gone) return made.dispose();
        stage = made;
        read();
      })
      .catch((error: unknown) => console.error("The 3D city could not start; the story is shown without it.", error));

    window.addEventListener("scroll", read, { passive: true });
    window.addEventListener("resize", read);
    document.addEventListener("visibilitychange", read);
    return () => {
      gone = true;
      window.removeEventListener("scroll", read);
      window.removeEventListener("resize", read);
      document.removeEventListener("visibilitychange", read);
      stage?.dispose();
      setOn(false);
    };
  }, []);

  return (
    <div ref={rootRef} data-scene={on ? "on" : "off"} className="group/scene relative bg-navy-900 [--sky:var(--color-navy-900)]">
      <div aria-hidden className="sticky top-0 h-svh overflow-hidden">
        <div className="absolute inset-0">
          <Image src="/landing/poster.jpg" alt="" fill preload sizes="100vw" className="object-cover" />
        </div>
        <div ref={hostRef} className="absolute inset-0 overflow-hidden opacity-0 transition-opacity duration-700 group-data-[scene=on]/scene:opacity-100" />
        {/* quiet ground for the text, in the colour of the sky */}
        <div className="absolute inset-0 bg-linear-to-t from-[var(--sky)] from-42% to-transparent to-56% lg:bg-linear-to-r lg:from-12% lg:to-50% lying:bg-linear-to-r lying:from-30% lying:to-60%" />
      </div>
      <div className="relative -mt-[100svh]">{children}</div>
    </div>
  );
}
