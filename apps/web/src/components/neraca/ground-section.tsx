"use client";

import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import type { GroundGrid } from "@/lib/api";
import { num } from "@/lib/format";
import { MISSING, type Point } from "@/lib/ground";

/** Newest period darkest and thickest; the dash tells the lines apart without colour. */
export const PERIOD_LINES = [
  { colour: "#c777a8", width: 2, dash: "2 4" },
  { colour: "#93407a", width: 2, dash: "8 4" },
  { colour: "#4d1440", width: 3, dash: undefined },
];
const LEFT = 48;
const RIGHT = 14;
const NEAR_KM = 2;
const TEXT = "fill-ink-3 text-[13px]";

type Cell = { cell: number; t: number };

/** Boreholes close to the line, with their place along it. */
export function holesNear(grid: GroundGrid, a: Point, b: Point) {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  return grid.boreholes
    .map((hole) => {
      const t = Math.max(0, Math.min(1, ((hole.x - a[0]) * dx + (hole.y - a[1]) * dy) / (dx * dx + dy * dy)));
      const km = (Math.hypot(hole.x - a[0] - dx * t, hole.y - a[1] - dy * t) * grid.cell_m) / 1000;
      return { ...hole, t, km };
    })
    .filter((hole) => hole.km <= NEAR_KM)
    .sort((p, q) => p.t - q.t);
}

/** One chart frame that knows its own width and turns the pointer into a place along the line. */
function Plot({ height, label, onAt, children }: { height: number; label: string; onAt: (t: number) => void; children: (width: number) => ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  const move = (event: PointerEvent) => {
    const box = event.currentTarget.getBoundingClientRect();
    onAt(Math.max(0, Math.min(1, (event.clientX - box.left - LEFT) / (box.width - LEFT - RIGHT))));
  };
  return (
    <div ref={ref} style={{ height }}>
      {width > 0 && (
        <svg
          role="img"
          aria-label={label}
          width={width}
          height={height}
          className="block touch-pan-y cursor-crosshair"
          onPointerMove={move}
          onPointerDown={move}
        >
          {children(width)}
        </svg>
      )}
    </div>
  );
}

/** A path that stops where there is no value. A lone cell still gets a dot, through its round cap. */
const broken = (points: ([number, number] | null)[]) =>
  points
    .map((p, i) => (p ? `${points[i - 1] ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}${points[i - 1] ? "" : "h0.01"}` : ""))
    .join("");

/** Two stacked charts under the line A to B: sinking per period, then ground and estimated clay. */
export function GroundSection({ grid, a, b, cells, at, onAt }: { grid: GroundGrid; a: Point; b: Point; cells: Cell[]; at: number; onAt: (t: number) => void }) {
  const km = (Math.hypot(b[0] - a[0], b[1] - a[1]) * grid.cell_m) / 1000;
  const stepKm = km > 14 ? 4 : km > 6 ? 2 : 1;
  // the last mark makes room for B
  const marks = Array.from({ length: Math.floor(km / stepKm - 0.5) + 1 }, (_, i) => i * stepKm);
  const holes = holesNear(grid, a, b);
  const newest = grid.periods[grid.periods.length - 1];
  const here = cells.reduce((best, c) => (Math.abs(c.t - at) < Math.abs(best.t - at) ? c : best)).cell;

  const rates = cells.flatMap(({ cell }) => grid.periods.map((period) => period.mm_yr[cell] ?? 0));
  const rateLow = Math.min(0, Math.floor(Math.min(...rates) / 10) * 10);
  const rateHigh = Math.max(50, Math.ceil(Math.max(...rates) / 10) * 10);
  const rateTicks = [0, 50, 100, 150].filter((v) => v <= rateHigh);

  const heights = cells.map(({ cell }) => grid.height_m[cell] ?? 0);
  const high = Math.max(40, ...heights) * 1.12;
  const deepest = Math.min(-50, ...cells.map(({ cell }, i) => heights[i] - (grid.clay_m[cell] ?? 0)), ...holes.map((h) => -h.clay_m));
  // room under the clay for the "no depth data" line
  const low = deepest - 0.17 * (high - deepest);
  const tick = high - low > 220 ? 100 : 50;
  const heightTicks = Array.from({ length: 12 }, (_, i) => (i - 4) * tick).filter((v) => v > low && v < high);

  const H1 = 188;
  const H2 = 272;
  const yRate = (v: number) => 22 + ((v - rateLow) / (rateHigh - rateLow)) * (H1 - 34);
  const yHeight = (v: number) => 22 + ((high - v) / (high - low)) * (H2 - 54);

  return (
    <>
      <h3 className="text-[15px] font-semibold text-ink">How fast the ground sinks, mm a year</h3>
      <p className="text-[14px] leading-5 text-ink-3">Lower on the chart is faster. A line stops where the radar has no reading.</p>
      <Plot height={H1} onAt={onAt} label="Sinking rate along the line, one line per period">
        {(width) => {
          const x = (t: number) => LEFT + t * (width - LEFT - RIGHT);
          const cellWidth = (width - LEFT - RIGHT) / cells.length + 0.6;
          return (
            <>
              {rateTicks.map((v) => (
                <g key={v}>
                  <line x1={LEFT} x2={width - RIGHT} y1={yRate(v)} y2={yRate(v)} stroke={v ? "#d2dbe7" : "#93a3b8"} />
                  <text x={LEFT - 8} y={yRate(v) + 4} textAnchor="end" className={TEXT}>
                    {v}
                  </text>
                </g>
              ))}
              {cells.map(
                ({ cell, t }) =>
                  (grid.height_m[cell] === null || newest.mm_yr[cell] === null) && (
                    <rect
                      key={cell}
                      x={x(t) - cellWidth / 2}
                      y={6}
                      width={cellWidth}
                      height={8}
                      fill={grid.height_m[cell] === null ? "#aecbec" : MISSING}
                    />
                  ),
              )}
              {grid.periods.map((period, k) => (
                <path
                  key={period.key}
                  d={broken(cells.map(({ cell, t }) => (period.mm_yr[cell] === null ? null : [x(t), yRate(period.mm_yr[cell]!)])))}
                  fill="none"
                  stroke={PERIOD_LINES[k].colour}
                  strokeWidth={PERIOD_LINES[k].width}
                  strokeDasharray={PERIOD_LINES[k].dash}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ))}
              <line x1={x(at)} x2={x(at)} y1={4} y2={H1} stroke="#1450a0" strokeWidth={1.5} />
              {grid.periods.map(
                (period, k) =>
                  period.mm_yr[here] !== null && (
                    <circle key={period.key} cx={x(at)} cy={yRate(period.mm_yr[here]!)} r={5} fill={PERIOD_LINES[k].colour} stroke="#fff" strokeWidth={2} />
                  ),
              )}
            </>
          );
        }}
      </Plot>

      <h3 className="mt-5 text-[15px] font-semibold text-ink">Ground and soft clay, metres above sea level</h3>
      <p className="text-[14px] leading-5 text-ink-3">
        The clay is an estimate. Its shape is interpolated between boreholes; only the posts are borehole readings.
      </p>
      <Plot height={H2} onAt={onAt} label="Ground height and estimated soft clay along the line">
        {(width) => {
          const x = (t: number) => LEFT + t * (width - LEFT - RIGHT);
          const top = cells.map(({ t }, i): [number, number] => [x(t), yHeight(heights[i])]);
          const foot = cells.map(({ cell, t }, i): [number, number] | null =>
            grid.clay_m[cell] === null ? null : [x(t), yHeight(heights[i] - grid.clay_m[cell]!)],
          );
          // one closed shape per stretch of land
          const bodies: string[] = [];
          let from = 0;
          foot.forEach((p, i) => {
            if (p && !foot[i - 1]) from = i;
            if (p && !foot[i + 1])
              bodies.push(`M${[...top.slice(from, i + 1), ...foot.slice(from, i + 1).reverse()].map((q) => q!.join(" ")).join("L")}Z`);
          });
          // a label that would run into the one before it goes under its post
          const under = holes.reduce<boolean[]>(
            (done, hole, i) => [...done, i > 0 && !done[i - 1] && x(hole.t) - x(holes[i - 1].t) < 66],
            [],
          );
          const taller = (H2 - 54) / (high - low) / ((width - LEFT - RIGHT) / (km * 1000));
          return (
            <>
              <defs>
                <pattern id="clay-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <rect width="7" height="7" fill="#efe9e3" />
                  <line x1="0" x2="0" y1="0" y2="7" stroke="#b7a591" strokeWidth="2.5" />
                </pattern>
              </defs>
              {heightTicks.map((v) => (
                <g key={v}>
                  <line x1={LEFT} x2={width - RIGHT} y1={yHeight(v)} y2={yHeight(v)} stroke={v ? "#d2dbe7" : "#93a3b8"} />
                  <text x={LEFT - 8} y={yHeight(v) + 4} textAnchor="end" className={TEXT}>
                    {v}
                  </text>
                </g>
              ))}
              {bodies.map((d) => (
                <path key={d} d={d} fill="url(#clay-hatch)" />
              ))}
              <path d={broken(foot)} fill="none" stroke="#75604e" strokeWidth={1.5} strokeDasharray="5 4" />
              <path d={broken(cells.map(({ cell }, i) => (grid.height_m[cell] === null ? null : top[i])))} fill="none" stroke="#0f1c33" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
              <path d={broken(cells.map(({ cell }, i) => (grid.height_m[cell] === null ? top[i] : null)))} fill="none" stroke="#5f97d8" strokeWidth={5} />
              <text x={width - RIGHT} y={H2 - 38} textAnchor="end" className={TEXT}>
                Below the clay: no depth data
              </text>
              {holes.map((hole, i) => {
                const ground = heights[cells.findIndex((c) => c.t >= hole.t)] ?? 0;
                return (
                  <g key={hole.id}>
                    <line x1={x(hole.t)} x2={x(hole.t)} y1={yHeight(ground) - 6} y2={yHeight(ground - hole.clay_m)} stroke="#4b3a2e" strokeWidth={5} />
                    <text
                      x={Math.max(LEFT + 24, Math.min(width - RIGHT - 24, x(hole.t)))}
                      y={under[i] ? yHeight(ground - hole.clay_m) + 16 : yHeight(ground) - 12}
                      textAnchor="middle"
                      className="fill-ink text-[13px] font-semibold [paint-order:stroke] [stroke-width:4px] [stroke:#fff]"
                    >
                      {hole.id} {hole.clay_m} m
                    </text>
                  </g>
                );
              })}
              <line x1={x(at)} x2={x(at)} y1={4} y2={H2 - 30} stroke="#1450a0" strokeWidth={1.5} />
              {marks.map((v) => (
                <text key={v} x={x(v / km)} y={H2 - 12} textAnchor="middle" className={TEXT}>
                  {v ? num(v) : "A"}
                </text>
              ))}
              <text x={width - RIGHT} y={H2 - 12} textAnchor="end" className={TEXT}>
                B
              </text>
              <text x={LEFT + 6} y={16} className={TEXT}>
                Drawn about {num(taller)}× taller than life
              </text>
            </>
          );
        }}
      </Plot>
      <p className="text-center text-[13px] leading-[18px] text-ink-3">Kilometres from A to B</p>
    </>
  );
}
