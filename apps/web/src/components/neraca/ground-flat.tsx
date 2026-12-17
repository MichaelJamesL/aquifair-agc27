"use client";

import { useEffect, useRef, type ReactNode } from "react";
import type { GroundGrid } from "@/lib/api";
import { paint, type ColourBy, type Point } from "@/lib/ground";

/** The ground grid as a flat map, for browsers without WebGL. Children are SVG in cell units, north up. */
export function GroundFlat({
  grid,
  by,
  t,
  onPick,
  children,
}: {
  grid: GroundGrid;
  by: ColourBy;
  t: number;
  onPick?: (cell: Point) => void;
  children?: ReactNode;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (canvasRef.current) paint(canvasRef.current, grid, by, t);
  }, [grid, by, t]);
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-sea">
      <div className="relative max-h-full w-full" style={{ aspectRatio: `${grid.nx} / ${grid.ny}` }}>
        <canvas
          ref={canvasRef}
          className="absolute inset-0 h-full w-full [image-rendering:pixelated]"
          onClick={(event) => {
            const box = event.currentTarget.getBoundingClientRect();
            onPick?.([
              Math.floor(((event.clientX - box.left) / box.width) * grid.nx),
              grid.ny - 1 - Math.floor(((event.clientY - box.top) / box.height) * grid.ny),
            ]);
          }}
        />
        <svg viewBox={`-0.5 ${0.5 - grid.ny} ${grid.nx} ${grid.ny}`} className="pointer-events-none absolute inset-0 h-full w-full">
          {children}
        </svg>
      </div>
    </div>
  );
}
