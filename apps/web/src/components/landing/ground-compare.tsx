"use client";

import { useState } from "react";
import Image from "next/image";
import { ChevronsLeftRight } from "lucide-react";

const TAG = "absolute rounded-md bg-navy-900 px-2 py-1 text-[13px] font-semibold leading-4 text-white md:px-3 md:py-1.5 md:text-[15px] md:leading-5";

/** The same block of ground before and after pumping. The handle is a native slider, so keys and touch work too. */
export function GroundCompare() {
  const [at, setAt] = useState(50);
  return (
    <figure>
      <div className="relative aspect-[3/2] select-none overflow-hidden [mask-composite:intersect] [mask-image:linear-gradient(to_right,transparent,#000_8%,#000_92%,transparent),linear-gradient(transparent,#000_8%,#000_90%,transparent)] max-md:-mx-4">
        <Image
          src="/landing/ground-after.jpg"
          alt="Illustration of the same ground after years of pumping: the sand is dry, the clay is thinner, the houses stand lower, the street is under water and the well pipe sticks out of the ground."
          fill
          sizes="(width < 75rem) 100vw, 1200px"
          className="object-cover"
        />
        <Image
          src="/landing/ground-before.jpg"
          alt="Illustration of a coastal neighbourhood on a block of ground cut open: a thick layer of soft clay lies on sand full of water, and a well pipe reaches down into the sand."
          fill
          sizes="(width < 75rem) 100vw, 1200px"
          className="object-cover"
          style={{ clipPath: `inset(0 ${100 - at}% 0 0)` }}
        />
        <span aria-hidden className={`${TAG} left-[8%] top-[7%]`} style={{ opacity: at > 24 ? 1 : 0 }}>Before pumping</span>
        <span aria-hidden className={`${TAG} right-[8%] top-[7%]`} style={{ opacity: at < 76 ? 1 : 0 }}>After</span>
        <input
          type="range"
          min={0}
          max={100}
          value={at}
          onChange={(event) => setAt(Number(event.target.value))}
          aria-label="Compare the ground before and after pumping"
          aria-valuetext={`${at}% of the picture shows the ground before pumping`}
          className="peer absolute inset-0 z-10 h-full w-full cursor-ew-resize touch-pan-y opacity-0"
        />
        <span aria-hidden className="pointer-events-none absolute inset-y-0 w-1 -translate-x-1/2 bg-blue-700" style={{ left: `${at}%` }} />
        <span
          aria-hidden
          className="pointer-events-none absolute top-[86%] grid size-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-[6px] border-blue-700 bg-surface text-blue-700 peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-blue-400"
          style={{ left: `${at}%` }}
        >
          <ChevronsLeftRight size={20} />
        </span>
      </div>
      <figcaption className="mt-2 text-center text-[14px] leading-5 text-ink-3">
        Drag to compare. Illustration made with AI, not to scale and not a real place.
      </figcaption>
    </figure>
  );
}
