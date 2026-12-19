"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Marker, type Map as MlMap } from "maplibre-gl";
import { ArrowRight } from "lucide-react";
import { api, type GroundGrid } from "@/lib/api";
import { num } from "@/lib/format";
import {
  MISSING,
  RATE_STOPS,
  SINK_COLOURS,
  cellsAlong,
  districtAt,
  hasWebGL,
  span,
  step,
  toCell,
  toLngLat,
  type Point,
} from "@/lib/ground";
import { useApi } from "@/lib/use-api";
import { GroundFlat } from "@/components/neraca/ground-flat";
import { GroundSection, PERIOD_LINES, holesNear } from "@/components/neraca/ground-section";
import { Fold, LabelBadge } from "@/components/neraca/help";
import { OverlayMap, type OverlayLayer } from "@/components/neraca/overlay-map";
import { PipesNav } from "@/components/neraca/pipes-nav";
import { ErrorBlock, InfoNote, LoadingBlock, cn } from "@/components/neraca/ui";

const PRESETS: { label: string; a: Point; b: Point }[] = [
  { label: "Along the boreholes", a: [8, 46], b: [114, 64] },
  { label: "Hills to the coast", a: [40, 4], b: [92, 66] },
  { label: "South-east plain", a: [58, 4], b: [112, 34] },
];
const SHORTEST = 8;
// degrees of open sea above the grid: on narrow phones the zoom buttons would cover the line
const SEA_MARGIN = 0.05;
const ARROWS: Record<string, Point> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
const NAME = { "text-font": ["Noto Sans Bold"], "text-size": 13 };
const HALO = { "text-color": "#0f1c33", "text-halo-color": "#ffffff", "text-halo-width": 1.6 };

type Ends = { a: Point; b: Point };

/** A moved end stays on the grid and away from the other end. */
function moved(grid: GroundGrid, ends: Ends, end: "a" | "b", [x, y]: Point): Ends {
  const to: Point = [Math.max(0, Math.min(grid.nx - 1, x)), Math.max(0, Math.min(grid.ny - 1, y))];
  const other = ends[end === "a" ? "b" : "a"];
  return Math.hypot(to[0] - other[0], to[1] - other[1]) < SHORTEST ? ends : { ...ends, [end]: to };
}

/** The sinking map with the two ends of the line as markers that can be dragged or moved with the arrow keys. */
function LineMap({ grid, ends, at, setEnds }: { grid: GroundGrid; ends: Ends; at: Point; setEnds: (update: (ends: Ends) => Ends) => void }) {
  const markers = useRef<{ a: Marker; b: Marker } | null>(null);

  const cellLayer = useMemo<OverlayLayer>(() => {
    const newest = grid.periods[grid.periods.length - 1].mm_yr;
    const features = grid.height_m.flatMap((height, i): GeoJSON.Feature[] => {
      if (height === null) return [];
      const x = i % grid.nx;
      const y = Math.floor(i / grid.nx);
      const rate = newest[i];
      const ring = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5], [-0.5, -0.5]].map(([dx, dy]) => toLngLat(grid, x + dx, y + dy));
      return [
        {
          type: "Feature",
          properties: { rate, colour: rate === null ? MISSING : step(rate, RATE_STOPS, SINK_COLOURS) },
          geometry: { type: "Polygon", coordinates: [ring] },
        },
      ];
    });
    return {
      id: "ground",
      data: { type: "FeatureCollection", features },
      layers: [{ id: "ground-fill", type: "fill", paint: { "fill-color": ["get", "colour"], "fill-opacity": 0.72, "fill-antialias": false } }] as OverlayLayer["layers"],
    };
  }, [grid]);
  const holeLayer = useMemo<OverlayLayer>(
    () => ({
      id: "holes",
      data: {
        type: "FeatureCollection",
        features: grid.boreholes.map((hole) => ({
          type: "Feature",
          properties: { name: `${hole.id} ${hole.clay_m} m` },
          geometry: { type: "Point", coordinates: [hole.lon, hole.lat] },
        })),
      },
      layers: [
        { id: "holes-dot", type: "circle", paint: { "circle-radius": 6, "circle-color": "#4b3a2e", "circle-stroke-color": "#fff", "circle-stroke-width": 2 } },
        { id: "holes-name", type: "symbol", layout: { ...NAME, "text-field": ["get", "name"], "text-offset": [0, 1.2] }, paint: HALO },
      ] as OverlayLayer["layers"],
    }),
    [grid],
  );
  const overlays = useMemo<OverlayLayer[]>(
    () => [
      cellLayer,
      {
        id: "cut",
        data: {
          type: "FeatureCollection",
          features: [{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: [toLngLat(grid, ...ends.a), toLngLat(grid, ...ends.b)] } }],
        },
        layers: [
          { id: "cut-casing", type: "line", paint: { "line-color": "#ffffff", "line-width": 7 } },
          { id: "cut-line", type: "line", paint: { "line-color": "#1450a0", "line-width": 3.5 } },
        ] as OverlayLayer["layers"],
      },
      holeLayer,
      {
        id: "at",
        data: { type: "FeatureCollection", features: [{ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: toLngLat(grid, ...at) } }] },
        layers: [{ id: "at-dot", type: "circle", paint: { "circle-radius": 7, "circle-color": "#ffffff", "circle-stroke-color": "#1450a0", "circle-stroke-width": 3 } }] as OverlayLayer["layers"],
      },
    ],
    [cellLayer, holeLayer, grid, ends, at],
  );

  const addMarkers = (map: MlMap) => {
    const add = (end: "a" | "b") => {
      const node = document.createElement("div");
      // the pale ring around the letter is the grip
      node.className = "flex size-12 cursor-grab items-center justify-center rounded-full bg-blue-700/25 hover:bg-blue-700/40 active:cursor-grabbing";
      node.innerHTML = `<span class="flex size-8 items-center justify-center rounded-full border-2 border-white bg-blue-700 text-[15px] font-semibold text-white shadow-pop">${end.toUpperCase()}</span>`;
      const marker = new Marker({ element: node, draggable: true }).setLngLat(toLngLat(grid, ...ends[end])).addTo(map);
      node.tabIndex = 0;
      node.setAttribute("role", "button");
      node.setAttribute("aria-label", `End ${end.toUpperCase()} of the line. Drag it, or move it with the arrow keys.`);
      node.addEventListener("keydown", (event) => {
        const by = ARROWS[event.key];
        if (!by) return;
        event.preventDefault();
        event.stopPropagation();
        setEnds((now) => moved(grid, now, end, [now[end][0] + by[0], now[end][1] + by[1]]));
      });
      marker.on("drag", () => {
        const { lng, lat } = marker.getLngLat();
        setEnds((now) => moved(grid, now, end, toCell(grid, lng, lat)));
      });
      // a marker dropped off the grid goes back to where the line ends
      marker.on("dragend", () => setEnds((now) => ({ ...now })));
      return marker;
    };
    markers.current = { a: add("a"), b: add("b") };
  };
  useEffect(() => {
    markers.current?.a.setLngLat(toLngLat(grid, ...ends.a));
    markers.current?.b.setLngLat(toLngLat(grid, ...ends.b));
  }, [grid, ends]);

  return <OverlayMap overlays={overlays} bounds={[grid.corners[0], [grid.corners[3][0], grid.corners[3][1] + SEA_MARGIN]]} onMap={addMarkers} />;
}

export default function CutTheCityPage() {
  const groundState = useApi("ground", api.ground);
  const districtState = useApi("map-pdam-coverage", api.pdamCoverage);
  const grid = groundState.data;
  const districts = districtState.data?.geojson ?? null;
  const [webgl, setWebgl] = useState(true);
  useEffect(() => setWebgl(hasWebGL()), []);
  const [ends, setEnds] = useState<Ends>(PRESETS[0]);
  const [at, setAt] = useState(0.7);
  const { a, b } = ends;

  const cells = useMemo(() => (grid ? cellsAlong(grid, a, b) : []), [grid, a, b]);
  const km = grid ? (Math.hypot(b[0] - a[0], b[1] - a[1]) * grid.cell_m) / 1000 : 0;
  const spot = useMemo<Point>(() => [a[0] + (b[0] - a[0]) * at, a[1] + (b[1] - a[1]) * at], [a, b, at]);
  const here = cells.length ? cells.reduce((best, c) => (Math.abs(c.t - at) < Math.abs(best.t - at) ? c : best)).cell : 0;
  const name = useMemo(() => (grid && districts ? districtAt(districts, toLngLat(grid, ...spot)) : null), [grid, districts, spot]);
  const holes = grid ? holesNear(grid, a, b) : [];

  const onLand = grid?.height_m[here] != null;
  const [oldest, newest] = grid ? [grid.periods[0], grid.periods[grid.periods.length - 1]] : [];
  const before = oldest?.mm_yr[here] ?? null;
  const now = newest?.mm_yr[here] ?? null;
  // a ratio of two small rates is noise
  const change = before !== null && now !== null && before > 15 ? Math.round((1 - now / before) * 100) : null;
  const where = `${num(at * km, 1)} km from A${name ? `, ${name}` : ""}`;

  return (
    <div className="lg:grid lg:h-[calc(100dvh-var(--bar-h))] lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div className="flex flex-col bg-surface lg:min-h-0 lg:border-r lg:border-line">
        <div className="px-4 py-4 md:px-5">
          <h1 className="text-[24px] font-semibold leading-7 text-ink">Cut the city</h1>
          <p className="mt-1 text-[15px] leading-[21px] text-ink-2">
            Drag A or B to see what lies under the line.
          </p>
          <PipesNav />
          <div role="group" aria-label="Ready-made lines" className="mt-3 flex flex-wrap gap-2">
            {PRESETS.map((preset) => {
              const on = preset.a === a && preset.b === b;
              return (
                <button
                  key={preset.label}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setEnds({ a: preset.a, b: preset.b })}
                  className={cn(
                    "h-11 rounded-md border px-3 text-[15px] font-medium md:h-9",
                    on ? "border-blue-700 bg-blue-100 text-blue-700" : "border-line-strong text-ink-2 hover:bg-bg",
                  )}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>
        <section data-tour="map" aria-label="Map" className="relative h-[46svh] min-h-[300px] bg-sea lg:h-auto lg:min-h-0 lg:flex-1">
          {grid &&
            (webgl ? (
              <LineMap grid={grid} ends={ends} at={spot} setEnds={setEnds} />
            ) : (
              <GroundFlat grid={grid} by="sinking" t={span(grid)[1]}>
                <line x1={a[0]} y1={-a[1]} x2={b[0]} y2={-b[1]} stroke="#fff" strokeWidth={1.6} />
                <line x1={a[0]} y1={-a[1]} x2={b[0]} y2={-b[1]} stroke="#1450a0" strokeWidth={0.8} />
                {grid.boreholes.map((hole) => (
                  <circle key={hole.id} cx={hole.x} cy={-hole.y} r={1} fill="#4b3a2e" stroke="#fff" strokeWidth={0.4} />
                ))}
                <circle cx={spot[0]} cy={-spot[1]} r={1.4} fill="#fff" stroke="#1450a0" strokeWidth={0.7} />
              </GroundFlat>
            ))}
        </section>
        <div className="border-t border-line px-4 py-3 md:px-5">
          {!webgl && (
            <InfoNote tone="gray" className="mb-3">
              This browser cannot draw the street map, so the ends cannot be dragged. Use the ready-made lines. The flat
              map
              shows the total drop since 2014.
            </InfoNote>
          )}
          {webgl && (
            <>
              <p className="text-[14px] font-semibold leading-5 text-ink">Sinking, {newest?.label ?? ""}, mm a year</p>
              <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[14px] leading-5 text-ink-2">
                {[
                  ...SINK_COLOURS.map((colour, k) => [
                    colour,
                    k === 0 ? "under 5, or rising" : k < 4 ? `${RATE_STOPS[k - 1]}–${RATE_STOPS[k]}` : `over ${RATE_STOPS[3]}`,
                  ]),
                  [MISSING, "no reading"],
                ].map(([colour, label]) => (
                  <li key={label} className="flex items-center gap-1.5">
                    <span className="size-3.5 border border-line-strong" style={{ backgroundColor: colour }} />
                    {label}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>

      <section data-tour="charts" aria-label="Under the line" className="border-t border-line bg-surface px-4 py-5 md:px-6 lg:overflow-y-auto lg:border-t-0">
        {!grid ? (
          groundState.error ? (
            <ErrorBlock message={groundState.error} retry={groundState.reload} />
          ) : (
            <LoadingBlock label="Loading the ground…" />
          )
        ) : (
          <>
            <h2 className="text-[20px] font-semibold leading-6 text-ink">Under the line</h2>
            <label htmlFor="along" className="mt-3 block text-[15px] leading-5 text-ink-2">
              Position: <span className="font-semibold text-ink">{where}</span>
            </label>
            <input
              id="along"
              type="range"
              min={0}
              max={1}
              step={0.005}
              value={at}
              aria-valuetext={where}
              onChange={(event) => setAt(Number(event.target.value))}
              className="slider block h-11 w-full -outline-offset-2 md:h-9"
            />
            {onLand ? (
              <dl className="mt-2 grid gap-4 sm:grid-cols-2">
                <div>
                  <dt className="flex flex-wrap items-center gap-2 text-[15px] text-ink-2">
                    Sinking, {newest?.label} <LabelBadge label={grid.layers.sinking.label} />
                  </dt>
                  <dd>
                    <span className="block text-[24px] font-semibold leading-8 text-ink">
                      {now === null ? "No radar reading" : `${num(now, 1)} mm a year`}
                    </span>
                    <span className="block text-[14px] leading-5 text-ink-3">
                      {now !== null && now < 0
                        ? `Below zero means the ground rose. Readings scatter by about ${num(newest?.hill_spread_mm_yr, 1)} mm.`
                        : change === null
                          ? `${oldest?.label}: ${before === null ? "no radar reading" : `${num(before, 1)} mm a year`}`
                          : `${Math.abs(change)}% ${change >= 0 ? "slower" : "faster"} than in ${oldest?.label} (${num(before, 1)})`}
                    </span>
                  </dd>
                </div>
                <div>
                  <dt className="flex flex-wrap items-center gap-2 text-[15px] text-ink-2">
                    Soft clay, estimate <LabelBadge label={grid.layers.clay.label} />
                  </dt>
                  <dd>
                    <span className="block text-[24px] font-semibold leading-8 text-ink">about {num(grid.clay_m[here])} m</span>
                    <span className="block text-[14px] leading-5 text-ink-3">
                      Ground at {num(grid.height_m[here], 1)} m above sea level
                    </span>
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="mt-2 text-[17px] font-semibold leading-6 text-ink">Water. There are no ground readings here.</p>
            )}

            <ul className="mb-4 mt-5 flex flex-wrap gap-x-4 gap-y-1 border-t border-line pt-4 text-[14px] leading-5 text-ink-2">
              {grid.periods.map((period, k) => (
                <li key={period.key} className="flex items-center gap-2">
                  <svg width="26" height="8" aria-hidden>
                    <line x1="2" x2="24" y1="4" y2="4" stroke={PERIOD_LINES[k].colour} strokeWidth={PERIOD_LINES[k].width} strokeDasharray={PERIOD_LINES[k].dash} strokeLinecap="round" />
                  </svg>
                  {period.label}
                </li>
              ))}
              <li className="flex items-center gap-2">
                <span className="h-2 w-4" style={{ backgroundColor: MISSING }} /> No reading, {newest?.label}
              </li>
              <li className="flex items-center gap-2">
                <span className="h-2 w-4 bg-blue-200" /> Water
              </li>
              <li className="flex items-center gap-2">
                <span className="h-4 w-[5px] bg-[#4b3a2e]" /> Borehole
              </li>
            </ul>

            <GroundSection {...{ grid, a, b, cells, at }} onAt={setAt} />

            <Fold title="About this data" className="mt-5">
            <ul className="list-disc space-y-2 pl-5 marker:text-line-strong">
              <li>
                {holes.length
                  ? `Boreholes within 2 km of this line: ${holes.map((hole) => `${hole.id} (${hole.clay_m} m of clay, ${num(hole.km, 1)} km away)`).join(", ")}.`
                  : "No borehole lies within 2 km of this line, so all of its clay is interpolated."}{" "}
                Their positions are read off a published figure and are good to about 1 km.
              </li>
              <li>
                Away from the six boreholes the clay is interpolated, then thinned out where the ground rises from 5 to 25 m.
                A post can therefore be longer or shorter than the clay drawn around it.
              </li>
              <li>
                Sinking is measured by Sentinel-1 radar, one average rate per period and 200 m cell. The satellite looks
                from
                one direction, and we assume the ground only moves up or down.
              </li>
              <li>
                Ground height comes from the elevation model delivered with the radar data. Its survey year is not on
                record
                here, so low ground near the coast may be lower today.
              </li>
            </ul>
            <p>Sources: COMET LiCSAR (sinking, height), Sarah et al. 2020 (boreholes), ESA WorldCover (coast).</p>
            </Fold>
            <Link href="/pipes/block" className="mt-2 inline-flex min-h-11 items-center gap-1.5 font-semibold text-blue-700 hover:underline">
              See it in 3D <ArrowRight size={17} />
            </Link>
          </>
        )}
      </section>
    </div>
  );
}
