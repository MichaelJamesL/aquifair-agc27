"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useState, type KeyboardEvent, type ReactNode } from "react";
import { ArrowRight, MapPin, Pause, Play, Rotate3d } from "lucide-react";
import { api } from "@/lib/api";
import { num, percent } from "@/lib/format";
import {
  CLAY_COLOURS,
  CLAY_STOPS,
  CLAY_STRETCH,
  DROP_STOPS,
  HILL_STRETCH,
  MISSING,
  SINK_COLOURS,
  ZONES,
  districtAt,
  districtSpots,
  dropAt,
  hasWebGL,
  monthOf,
  span,
  toLngLat,
  type ColourBy,
  type Point,
} from "@/lib/ground";
import { useApi } from "@/lib/use-api";
import type { View } from "@/components/neraca/ground-block";
import { GroundFlat } from "@/components/neraca/ground-flat";
import { Fold, LabelBadge, Terms, Tip } from "@/components/neraca/help";
import { MapWorkspace } from "@/components/neraca/map-workspace";
import { PipesNav } from "@/components/neraca/pipes-nav";
import { Button, ErrorBlock, InfoNote, LoadingBlock } from "@/components/neraca/ui";

// three.js is large and only this screen needs it
const GroundBlock = dynamic(() => import("@/components/neraca/ground-block").then((m) => m.GroundBlock), {
  ssr: false,
  loading: () => <p className="p-4 pt-16 text-[15px] text-ink-2">Loading the 3D block…</p>,
});

const VIEW_LABELS: [View, string][] = [
  ["sea", "Sea"],
  ["hills", "Hills"],
  ["above", "Above"],
];
const COLOURS: [ColourBy, string, string][] = [
  ["sinking", "Sinking", "How many metres lower the ground is than in November 2014."],
  ["clay", "Soft clay", "Estimated thickness of the layer that shrinks when water is pumped out."],
  ["zone", "Conservation zone", "The official 2022 map of where new wells are limited or banned."],
];
const MONTHS = 143;
const SECONDS = 8;
const START: Point = [88, 44];
const ARROWS: Record<string, Point> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };

const metres = (value: number) => `${num(Math.abs(value), 2)} m ${value < 0 ? "higher" : "lower"}`;
const ranges = (stops: number[], unit: string, below: string) => [
  below,
  ...stops.map((stop, k) => (k < stops.length - 1 ? `${stop}–${stops[k + 1]} ${unit}` : `Over ${stop} ${unit}`)),
];

function Slider({
  id,
  label,
  value,
  text,
  onChange,
  ...range
}: {
  id: string;
  label: string;
  value: number;
  text: string;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-[15px] leading-5">
        <label htmlFor={id} className="text-ink-2">
          {label}
        </label>
        <span className="font-semibold text-ink">{text}</span>
      </div>
      <input
        id={id}
        type="range"
        value={value}
        aria-valuetext={text}
        onChange={(event) => onChange(Number(event.target.value))}
        className="slider block h-11 w-full -outline-offset-2 xl:h-8"
        {...range}
      />
    </div>
  );
}

function Row({ term, children }: { term: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-line py-2.5 text-[15px] leading-5 last:border-b-0">
      <dt className="text-ink-2">{term}</dt>
      <dd className="text-right font-semibold text-ink">{children}</dd>
    </div>
  );
}

export default function SinkingBlockPage() {
  const groundState = useApi("ground", api.ground);
  const districtState = useApi("map-pdam-coverage", api.pdamCoverage);
  const grid = groundState.data;
  const districts = districtState.data?.geojson ?? null;

  const [webgl, setWebgl] = useState(true);
  const [still, setStill] = useState(true);
  useEffect(() => {
    setWebgl(hasWebGL());
    setStill(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);

  const [by, setBy] = useState<ColourBy>("sinking");
  const [month, setMonth] = useState(MONTHS);
  const [playing, setPlaying] = useState(false);
  const [stretch, setStretch] = useState(600);
  const [cut, setCut] = useState(0);
  const [lift, setLift] = useState(0);
  const [view, setView] = useState<{ name: View }>({ name: "sea" });
  const [pin, setPin] = useState<Point>(START);
  const [touched, setTouched] = useState(false);

  const spots = useMemo(() => (grid && districts ? districtSpots(grid, districts) : []), [grid, districts]);

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => setMonth((value) => Math.min(MONTHS, value + 1)), (SECONDS * 1000) / MONTHS);
    return () => clearInterval(timer);
  }, [playing]);
  useEffect(() => {
    if (month === MONTHS) setPlaying(false);
  }, [month]);

  const [first, last] = grid ? span(grid) : [0, 0];
  const t = first + ((last - first) * month) / MONTHS;
  const cell = grid ? pin[1] * grid.nx + pin[0] : 0;
  const height = grid?.height_m[cell] ?? null;
  const drop = grid ? dropAt(grid, cell, t) : null;
  const name = useMemo(
    () => (grid && districts ? districtAt(districts, toLngLat(grid, ...pin)) : null),
    [grid, districts, pin],
  );

  const movePin = (event: KeyboardEvent) => {
    const step = ARROWS[event.key];
    if (!step || !grid) return;
    event.preventDefault();
    setPin(([x, y]) => [
      Math.max(0, Math.min(grid.nx - 1, x + step[0])),
      Math.max(0, Math.min(grid.ny - 1, y + step[1])),
    ]);
  };

  const controls = (
    <>
      <fieldset>
        <legend className="flex items-center gap-2 text-[15px] font-semibold text-ink">
          Colour by
          <Tip label="Surface colours">
            <Terms items={COLOURS.map(([, label, meaning]) => [label, meaning])} />
          </Tip>
        </legend>
        <div className="mt-1">
          {COLOURS.map(([key, label]) => (
            <label key={key} className="flex min-h-11 cursor-pointer items-center gap-2.5 text-[15px] font-medium leading-5 text-ink xl:min-h-9">
              <input
                type="radio"
                name="ground-colour"
                checked={by === key}
                onChange={() => setBy(key)}
                className="size-[18px] shrink-0 accent-blue-700"
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      {webgl && (
        <>
          <div role="group" aria-label="Look from">
            <p className="text-[15px] font-semibold text-ink">Look from</p>
            <div className="mt-2 grid grid-cols-3 gap-1.5">
              {VIEW_LABELS.map(([key, label]) => (
                <Button key={key} className="xl:px-2.5" onClick={() => setView({ name: key })}>
                  {label}
                </Button>
              ))}
            </div>
          </div>
          <div role="group" aria-label="Open the block">
            <p className="mb-2 text-[15px] font-semibold text-ink">Open the block</p>
            <Slider
              id="cut"
              label="Cut from the sea side"
              min={0}
              max={60}
              value={cut}
              text={`${num(((grid?.cell_m ?? 200) * cut) / 1000, 1)} km`}
              onChange={setCut}
            />
            <Slider
              id="lift"
              label="Lift the surface"
              min={0}
              max={100}
              value={lift}
              text={percent(lift)}
              onChange={setLift}
            />
            <Slider
              id="stretch"
              label="Exaggerate the sinking"
              min={100}
              max={1000}
              step={50}
              value={stretch}
              text={`${num(stretch)}×`}
              onChange={setStretch}
            />
          </div>
        </>
      )}
      <div className="flex items-center gap-2 text-[14px] leading-5 text-ink-2">
        {webgl ? "Not to scale, and not a flood map" : "Not a flood map"}
        {webgl && (
          <Tip label="Scale">
            The drop is about a metre over 24 km, too small to see at true scale. Hills are drawn {HILL_STRETCH}× and clay{" "}
            {CLAY_STRETCH}× taller than life.
          </Tip>
        )}
      </div>
    </>
  );

  const timeline = (
    <div data-tour="time" className="flex h-14 shrink-0 items-center gap-3 border-t border-line bg-surface px-3 md:h-12">
      {!still && (
        <button
          type="button"
          onClick={() => {
            if (!playing && month === MONTHS) setMonth(0);
            setPlaying(!playing);
          }}
          className="flex h-11 w-[92px] shrink-0 items-center justify-center gap-1.5 rounded-md bg-blue-700 text-[15px] font-semibold text-white hover:bg-primary-hover md:h-9"
        >
          {playing ? <Pause size={17} /> : <Play size={17} />}
          {playing ? "Pause" : "Play"}
        </button>
      )}
      <input
        type="range"
        aria-label="Month"
        aria-valuetext={monthOf(t)}
        min={0}
        max={MONTHS}
        value={month}
        onChange={(event) => {
          setPlaying(false);
          setMonth(Number(event.target.value));
        }}
        className="slider block h-11 min-w-0 flex-1 -outline-offset-2"
      />
      <span className="w-[72px] shrink-0 text-right text-[15px] font-semibold text-ink">{grid && monthOf(t)}</span>
    </div>
  );

  const key =
    by === "zone"
      ? Object.values(ZONES).map(({ label, colour }) => [colour, label])
      : (by === "sinking"
          ? ranges(DROP_STOPS, "m", "Under 0.05 m, or rising")
          : ranges(CLAY_STOPS, "m", "Under 5 m")
        ).map((label, k) => [(by === "sinking" ? SINK_COLOURS : CLAY_COLOURS)[k], label]);
  const legend = grid && (
    <div className="md:mb-3 md:w-[236px] md:rounded-lg md:bg-surface md:p-3.5 md:shadow-pop">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-[15px] font-semibold leading-5 text-ink">{COLOURS.find(([k]) => k === by)?.[1]}</p>
        <LabelBadge label={by === "sinking" ? "CALCULATED" : grid.layers[by].label} />
      </div>
      <ul className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[14px] leading-5 text-ink-2 md:grid-cols-1">
        {[...key, ...(by === "clay" ? [] : [[MISSING, by === "sinking" ? "No radar reading" : "Outside the zone map"]])].map(
          ([colour, label]) => (
            <li key={label} className="flex items-center gap-2">
              <span className="size-3.5 shrink-0 border border-line-strong" style={{ backgroundColor: colour }} />
              {label}
            </li>
          ),
        )}
      </ul>
    </div>
  );

  const error = groundState.error;
  return (
    <MapWorkspace
      title="Sinking block"
      intro="How far Semarang and Demak have dropped since 2014."
      nav={<PipesNav />}
      controlsLabel="Colours and cuts"
      controls={controls}
      map={
        <div className="flex h-full flex-col bg-bg">
          <div
            tabIndex={0}
            role="application"
            aria-label="Block of ground. Arrow keys move the pin by 200 metres; the reading is in the Pinned spot panel."
            onKeyDown={(event) => {
              setTouched(true);
              movePin(event);
            }}
            onPointerDown={() => setTouched(true)}
            className="relative min-h-0 flex-1 -outline-offset-4"
          >
            {grid && !districtState.loading ? (
              webgl ? (
                <>
                  <GroundBlock {...{ grid, by, t, stretch, cut, view, pin, spots }} lift={lift / 100} onPin={setPin} />
                  {!touched && (
                    <p className="pointer-events-none absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-4 whitespace-nowrap rounded-lg bg-navy-900 px-3.5 py-2 text-[14px] font-semibold leading-5 text-white shadow-pop md:bottom-auto md:top-4">
                      <span className="flex items-center gap-1.5">
                        <Rotate3d size={18} /> Drag to turn
                      </span>
                      <span className="flex items-center gap-1.5">
                        <MapPin size={18} /> Tap to pin
                      </span>
                    </p>
                  )}
                </>
              ) : (
                <GroundFlat grid={grid} by={by} t={t} onPick={setPin}>
                  {grid.boreholes.map((hole) => (
                    <circle key={hole.id} cx={hole.x} cy={-hole.y} r={1} fill="#4b3a2e" stroke="#fff" strokeWidth={0.4} />
                  ))}
                  <circle cx={pin[0]} cy={-pin[1]} r={1.6} fill="#1450a0" stroke="#fff" strokeWidth={0.6} />
                </GroundFlat>
              )
            ) : (
              <div className="p-4 pt-16 md:max-w-[420px]">
                {error ? <ErrorBlock message={error} retry={groundState.reload} /> : <LoadingBlock label="Loading the ground…" />}
              </div>
            )}
          </div>
          {timeline}
        </div>
      }
      notice={
        !webgl && (
          <InfoNote tone="gray" className="md:shadow-pop">
            This browser cannot draw in 3D, so the same data is shown as a flat map.
          </InfoNote>
        )
      }
      legend={legend}
    >
      <div className="min-h-0 flex-1 px-4 py-5 md:overflow-y-auto md:px-5">
        {grid && (
          <>
            <div aria-live="polite" aria-atomic="true">
              <h2 className="text-[15px] font-semibold leading-5 text-ink-2">
                Pinned spot{name ? `, ${name}` : ""}
              </h2>
              {height === null ? (
                <p className="mt-2 text-[17px] font-semibold text-ink">Water. There are no ground readings here.</p>
              ) : month === 0 ? (
                <p className="mt-2 text-[17px] font-semibold leading-6 text-ink">
                  {monthOf(first)} is the starting point. Move the month to see the drop.
                </p>
              ) : drop === null ? (
                <p className="mt-2 text-[17px] font-semibold leading-6 text-ink">
                  No total by {monthOf(t)}: a period has no radar reading here.
                </p>
              ) : (
                <>
                  <p className="mt-1 text-[30px] font-semibold leading-9 text-ink">{metres(drop)}</p>
                  <p className="text-[15px] leading-5 text-ink-2">
                    in {monthOf(t)} than in {monthOf(first)}
                  </p>
                </>
              )}
            </div>
            {spots.length > 0 && (
              <label className="mt-4 block text-[14px] leading-5 text-ink-2">
                Jump to a district
                <select
                  value=""
                  onChange={(event) => {
                    const spot = spots.find((item) => item.name === event.target.value);
                    if (spot) setPin([spot.x, spot.y]);
                  }}
                  className="mt-1 block h-11 w-full rounded-md border border-line-strong bg-surface px-3 text-[16px] text-ink md:h-9 md:text-[15px]"
                >
                  <option value="">Choose a district</option>
                  {spots.map((spot) => spot.name).sort().map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
              </label>
            )}
            {height !== null && (
              <>
                <div className="mt-5 flex items-center justify-between gap-3">
                  <h3 className="text-[15px] font-semibold text-ink">Sinking, mm a year</h3>
                  <LabelBadge label={grid.layers.sinking.label} />
                </div>
                <dl>
                  {grid.periods.map((period) => (
                    <Row key={period.key} term={period.label}>
                      {period.mm_yr[cell] === null ? (
                        <span className="font-normal text-ink-3">no radar reading</span>
                      ) : (
                        num(period.mm_yr[cell], 1)
                      )}
                    </Row>
                  ))}
                </dl>
                {grid.periods.some((period) => (period.mm_yr[cell] ?? 0) < 0) && (
                  <p className="mt-1 text-[14px] leading-5 text-ink-3">Below zero means the ground rose; readings scatter by about 2 mm.</p>
                )}
                <h3 className="mt-5 text-[15px] font-semibold text-ink">Under and around it</h3>
                <dl>
                  <Row
                    term={
                      <span className="flex flex-wrap items-center gap-2">
                        Soft clay, estimate <LabelBadge label={grid.layers.clay.label} />
                      </span>
                    }
                  >
                    about {num(grid.clay_m[cell])} m
                  </Row>
                  <Row term="Ground height">{num(height, 1)} m</Row>
                  <Row term="Conservation zone">{ZONES[grid.zone[cell] ?? ""]?.label ?? "outside the map"}</Row>
                </dl>
              </>
            )}

            <Fold title="About this data" className="mt-5">
            <ul className="list-disc space-y-2 pl-5 marker:text-line-strong">
              <li>
                Sinking comes from Sentinel-1 radar between {monthOf(first)} and {monthOf(last)}. The satellite looks from
                one direction, and we assume the ground only moves up or down.
              </li>
              <li>
                The radar gives one average rate per period. The months in between are added up from those rates; they
                were
                not observed one by one.
              </li>
              <li>
                Grey ground has no radar reading:{" "}
                {grid.periods.map((p) => `${percent(p.missing_share * 100)} of land in ${p.label}`).join(", ")}. Its shape
                only joins the neighbours.
              </li>
              <li>
                On the hills, which should not move, the rates scatter by about{" "}
                {num(Math.min(...grid.periods.map((p) => p.hill_spread_mm_yr)), 1)} to{" "}
                {num(Math.max(...grid.periods.map((p) => p.hill_spread_mm_yr)), 1)} mm a year.
              </li>
              <li>
                Clay thickness is known at the six brown posts only (read off a published section, position good to about
                1 km). Everywhere else it is interpolated. It is drawn as one layer; in reality it is split into several.
              </li>
              <li>No data here shows how deep the wells pump, so nothing is drawn below the clay.</li>
            </ul>
            <p>
              Sources: COMET LiCSAR (sinking, height), Sarah et al. 2020 (boreholes), Central Java energy and minerals office 2022 (zones), ESA WorldCover
              (coast). 200 m cells.
            </p>
            </Fold>
          </>
        )}
      </div>
      <div className="border-t border-line px-4 py-2 md:px-5">
        <Link
          href="/pipes/section"
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 font-semibold text-blue-700 hover:underline"
        >
          Cut the city <ArrowRight size={17} />
        </Link>
      </div>
    </MapWorkspace>
  );
}
