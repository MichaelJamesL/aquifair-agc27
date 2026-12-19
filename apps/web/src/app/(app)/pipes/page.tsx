"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type ComponentProps } from "react";
import { AlertTriangle, ArrowRight, RotateCcw, X } from "lucide-react";
import type { PipePriority } from "@/lib/api";
import { api } from "@/lib/api";
import { mm3, num } from "@/lib/format";
import { useApi } from "@/lib/use-api";
import { useRole } from "@/components/neraca/role-context";
import { Fold, LabelBadge, Terms, Tip } from "@/components/neraca/help";
import { MapWorkspace } from "@/components/neraca/map-workspace";
import { PipesNav } from "@/components/neraca/pipes-nav";
import { OverlayMap, type OverlayLayer } from "@/components/neraca/overlay-map";
import {
  EmptyState,
  ErrorBlock,
  InfoNote,
  LoadingBlock,
  RangeBar,
  cn,
} from "@/components/neraca/ui";

type LayerKey = "priority" | "demand4" | "clay" | "supply";

const LAYERS: { key: LayerKey; label: string; evidence: ComponentProps<typeof LabelBadge>["label"] }[] = [
  { key: "priority", label: "Priority score", evidence: "SCENARIO" },
  { key: "demand4", label: "Groundwater demand", evidence: "UNVALIDATED" },
  { key: "clay", label: "Soft-clay thickness", evidence: "CALCULATED" },
  { key: "supply", label: "New piped supply", evidence: "CALCULATED" },
];

const WEIGHT_KEYS = ["demand", "damage", "supply"] as const;
type WeightKey = (typeof WEIGHT_KEYS)[number];

const WEIGHT_LABELS: Record<WeightKey, string> = {
  demand: "Groundwater demand",
  damage: "Soft clay",
  supply: "No new pipes yet",
};

const DEFAULT_WEIGHTS: Record<WeightKey, number> = {
  demand: 50,
  damage: 35,
  supply: 15,
};

const BLUE_RAMP = ["#eef5fb", "#cfe2f3", "#9cc4e4", "#5d9bcc", "#155a96"];
const BOUNDS: [[number, number], [number, number]] = [
  [110.33, -7.08],
  [110.6, -6.9],
];

const LAYER_VALUE: Record<LayerKey, { get: (item: PipePriority) => number; unit: string; digits: number }> = {
  priority: { get: (item) => item.score, unit: "score", digits: 2 },
  demand4: { get: (item) => item.cell.demand_m3_yr / 1e6, unit: "Mm³/yr", digits: 1 },
  clay: { get: (item) => item.cell.clay_m, unit: "m clay", digits: 0 },
  supply: { get: (item) => item.cell.supply_m3_yr / 1e6, unit: "Mm³/yr new supply", digits: 1 },
};

/** What one 4 km block holds; shared by the hover tooltip and the pinned card. */
function BlockDetail({ item, rank, of, pinned }: { item: PipePriority; rank: number; of: number; pinned?: boolean }) {
  const cell = item.cell;
  const range =
    cell.demand_low_m3_yr != null && cell.demand_high_m3_yr != null
      ? ` (${mm3(cell.demand_low_m3_yr, 1)}–${mm3(cell.demand_high_m3_yr, 1)})`
      : "";
  const rows = [
    ["Priority score", num(item.score, 2)],
    ["Groundwater demand", `${mm3(cell.demand_m3_yr, 1)}${range} Mm³/yr`],
    ["Soft clay", `${num(cell.clay_m)} m thick`],
    ["Sinking", cell.sinking_mm_yr == null ? "no radar reading" : `${num(cell.sinking_mm_yr)} mm/yr`],
    ["New piped supply", cell.supply_m3_yr > 0 ? `${mm3(cell.supply_m3_yr, 1)} Mm³/yr` : "none"],
  ];
  return (
    <div>
      <p className="text-[16px] font-semibold leading-[21px] text-ink">{cell.districts.join(", ") || cell.id}</p>
      <p className="mt-0.5 text-[13px] leading-[18px] text-ink-3">
        Rank {rank} of {of}
      </p>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[14px] leading-5">
        {rows.map(([term, value]) => (
          <div key={term} className="contents">
            <dt className="text-ink-3">{term}</dt>
            <dd className="font-medium text-ink">{value}</dd>
          </div>
        ))}
      </dl>
      {pinned && (
        <Fold title="How it scores" className="-mb-3 mt-2">
          <p>
            Each factor runs from 0 to 1 across the blocks: demand {num(item.demand_share, 2)}, clay{" "}
            {num(item.damage_share, 2)}, no new pipes {num(item.supply_share, 2)}. Your weights add them up.
          </p>
        </Fold>
      )}
    </div>
  );
}

export default function PipesPage() {
  const { role } = useRole();
  const [layer, setLayer] = useState<LayerKey>("priority");
  const [selected, setSelected] = useState<string | null>(null);
  const [weights, setWeights] = useState<Record<WeightKey, number>>({
    ...DEFAULT_WEIGHTS,
  });

  const weightKey = `${weights.demand}-${weights.damage}-${weights.supply}`;
  const priorityState = useApi(`pipe-priority-${weightKey}-${role}`, (signal) =>
    api.pipePriority(
      {
        demand: weights.demand / 100,
        damage: weights.damage / 100,
        supply: weights.supply / 100,
      },
      role,
      signal,
    ),
  );
  const spamState = useApi(`pipe-spam-${role}`, (signal) => api.spamTest(role, signal));
  const priority = priorityState.data;
  const unavailableReason =
    priority?.status === "unavailable" ? priority.reason : null;
  const items = useMemo(
    () => (priority?.status === "available" ? priority.items : []),
    [priority],
  );
  const rankOf = useMemo(() => new Map(items.map((item, index) => [item.cell.id, index])), [items]);
  const selectedIndex = selected == null ? undefined : rankOf.get(selected);
  useEffect(() => {
    // beside the map the list follows the selection; on phones that would scroll the map away
    if (selected && window.matchMedia("(width >= 48rem)").matches)
      document.getElementById(`block-${selected}`)?.scrollIntoView({ block: "nearest" });
  }, [selected]);
  const shown = LAYER_VALUE[layer];
  const values = items.map(shown.get);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const overlays = useMemo<OverlayLayer[]>(
    () => [
      {
        id: "blocks",
        data: {
          type: "FeatureCollection",
          features: items.map((item) => ({
            type: "Feature",
            properties: {
              id: item.cell.id,
              t: high > low ? (shown.get(item) - low) / (high - low) : 0,
              served: item.cell.supply_m3_yr > 0,
              selected: item.cell.id === selected,
            },
            geometry: { type: "Polygon", coordinates: [item.cell.polygon] },
          })),
        },
        layers: [
          {
            id: "blocks-fill",
            type: "fill",
            paint: {
              "fill-color": ["interpolate", ["linear"], ["get", "t"], ...BLUE_RAMP.flatMap((c, i) => [i / 4, c])] as never,
              "fill-opacity": 0.72,
            },
          },
          {
            id: "blocks-line",
            type: "line",
            paint: {
              "line-color": [
                "case",
                ["boolean", ["feature-state", "hover"], false],
                "#0f1c33",
                ["get", "served"],
                "#8c6b00",
                "#ffffff",
              ] as never,
              "line-width": [
                "case",
                ["boolean", ["feature-state", "hover"], false],
                2.5,
                ["get", "served"],
                2.5,
                1,
              ] as never,
              "line-dasharray": [2, 1],
            },
          },
          {
            id: "blocks-selected",
            type: "line",
            filter: ["get", "selected"],
            paint: { "line-color": "#0f1c33", "line-width": 3.5 },
          },
        ],
      },
    ] as OverlayLayer[],
    [items, shown, low, high, selected],
  );
  const spam = spamState.data;
  const untouched = WEIGHT_KEYS.every((key) => weights[key] === DEFAULT_WEIGHTS[key]);

  const setWeight = (key: WeightKey, raw: number) => {
    const value = Math.max(0, Math.min(100, Math.round(raw)));
    setWeights((previous) => {
      const others = WEIGHT_KEYS.filter((item) => item !== key);
      const remaining = 100 - value;
      const otherSum = others.reduce((sum, item) => sum + previous[item], 0);
      const firstRaw =
        otherSum > 0
          ? (previous[others[0]] / otherSum) * remaining
          : remaining / others.length;
      const first = Math.max(0, Math.min(remaining, Math.round(firstRaw)));
      return {
        ...previous,
        [key]: value,
        [others[0]]: first,
        [others[1]]: remaining - first,
      };
    });
  };

  const closeDetail = () => {
    document.getElementById(`block-${selected}`)?.focus({ preventScroll: true });
    setSelected(null);
  };
  // a tap also fires mousemove: without a pointer that hovers, the tooltip would cover the map next to the pinned card
  const canHover = typeof window !== "undefined" && window.matchMedia("(hover: hover)").matches;
  const shownLayer = LAYERS.find((item) => item.key === layer) ?? LAYERS[0];

  const controls = (
    <>
      <fieldset>
        <legend className="flex items-center gap-2 text-[15px] font-semibold text-ink">
          What matters most
          <Tip label="Weights">
            <Terms
              items={[
                ["Groundwater demand", "Water pumped by homes and businesses that piped water could replace."],
                ["Soft clay", "The thicker the clay, the more the ground can sink."],
                ["No new pipes yet", "Favours blocks the West Semarang water supply project does not reach."],
              ]}
            />
          </Tip>
        </legend>
        <div className="mt-2">
          {WEIGHT_KEYS.map((key) => (
            <div key={key} className="pb-1">
              <div className="flex items-baseline justify-between gap-3 text-[15px] leading-5">
                <label htmlFor={`weight-${key}`} className="text-ink-2">
                  {WEIGHT_LABELS[key]}
                </label>
                <span className="font-semibold text-ink">{weights[key]}%</span>
              </div>
              <input
                id={`weight-${key}`}
                type="range"
                min={0}
                max={100}
                step={1}
                value={weights[key]}
                aria-valuetext={`${weights[key]}%`}
                onChange={(event) => setWeight(key, Number(event.target.value))}
                className="slider block h-11 w-full -outline-offset-2 xl:h-8"
              />
            </div>
          ))}
        </div>
        <div className={cn("flex items-center justify-between gap-3", untouched && "hidden")}>
          <p className="text-[14px] leading-5 text-ink-3" role="status">
            {priorityState.loading && priority ? "Re-ranking…" : ""}
          </p>
          <button
            type="button"
            onClick={() => setWeights({ ...DEFAULT_WEIGHTS })}
            className="inline-flex min-h-11 items-center gap-1.5 text-[15px] font-semibold text-blue-700 hover:underline xl:min-h-8"
          >
            <RotateCcw size={16} /> Reset
          </button>
        </div>
        {priorityState.error && <ErrorBlock message={priorityState.error} retry={priorityState.reload} />}
      </fieldset>

      <fieldset>
        <legend className="text-[15px] font-semibold text-ink">Map shows</legend>
        <div className="mt-1">
          {LAYERS.map((item) => (
            <label key={item.key} className="flex min-h-11 cursor-pointer items-center gap-2.5 text-[15px] font-medium leading-5 text-ink xl:min-h-9">
              <input
                type="radio"
                name="map-layer"
                checked={layer === item.key}
                onChange={() => setLayer(item.key)}
                className="size-[18px] shrink-0 accent-blue-700"
              />
              {item.label}
            </label>
          ))}
        </div>
      </fieldset>

      <Fold title="About this data" className="mt-auto">
        <p>
          22 blocks of 4 km, the grid of our demand model. Demand is homes beyond the piped network plus business on its own
          wells. It is not validated per block. Only the total for west and central Semarang is: 27.9–54.7 Mm³, most likely
          43.8.
        </p>
        <p>
          New supply: {spam?.name ?? "West Semarang water supply"}, since January 2024,{" "}
          {spam?.uptake_lps_2024_01 == null ? "605" : num(spam.uptake_lps_2024_01)} L/s and{" "}
          {spam?.connections_actual_2024_09 == null ? "47,261" : num(spam.connections_actual_2024_09)} connections by
          September 2024. Its service map is not public, so the supply is spread by area over West Semarang, Tugu and
          Ngaliyan.
        </p>
      </Fold>
    </>
  );

  const notice = unavailableReason ? (
    <InfoNote tone="amber" icon={<AlertTriangle size={18} />} className="md:shadow-pop">
      <p className="font-semibold">Priority cells are not published</p>
      <p className="mt-0.5">{unavailableReason}</p>
    </InfoNote>
  ) : selectedIndex != null ? (
    // phones: pinned above the tab bar, so it is in view from the map and from the list
    <section
      aria-label="Selected block"
      className="relative bg-surface p-4 pr-14 shadow-pop max-md:fixed max-md:inset-x-0 max-md:bottom-[var(--tabs-h)] max-md:z-20 max-md:max-h-[50dvh] max-md:overflow-y-auto max-md:border-t max-md:border-line md:rounded-lg"
    >
      <button
        type="button"
        aria-label="Close block detail"
        onClick={closeDetail}
        className="absolute right-1.5 top-1.5 flex size-11 items-center justify-center rounded-md text-ink-2 hover:bg-bg"
      >
        <X size={20} />
      </button>
      <BlockDetail pinned item={items[selectedIndex]} rank={selectedIndex + 1} of={items.length} />
    </section>
  ) : null;

  const legend = (
    <div className="md:rounded-lg md:bg-surface md:p-3.5 md:shadow-pop">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-[15px] font-semibold leading-5 text-ink">{shownLayer.label}</p>
        <LabelBadge label={shownLayer.evidence} />
      </div>
      <div className="mt-2 flex border border-line-strong">
        {BLUE_RAMP.map((colour) => (
          <div key={colour} className="h-3 flex-1" style={{ backgroundColor: colour }} />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[14px] leading-5 text-ink-2">
        <span>{items.length ? num(low, shown.digits) : "—"}</span>
        <span className="text-ink-3">{shown.unit}</span>
        <span>{items.length ? num(high, shown.digits) : "—"}</span>
      </div>
      <p className="mt-2 flex items-center gap-2 text-[14px] leading-5 text-ink-2">
        <span className="size-3.5 shrink-0 border-2 border-dashed border-amber-600" />
        Gets new piped water
      </p>
      <p className="mt-1 text-[14px] leading-5 text-ink-3">
        Pick a block to see its numbers
      </p>
    </div>
  );

  return (
    <MapWorkspace
      title="Pipes instead of pumps"
      intro="Where piped water would spare the most groundwater on the softest ground."
      nav={<PipesNav />}
      controlsLabel="Weights and layers"
      controls={controls}
      map={
        <OverlayMap
          overlays={overlays}
          bounds={BOUNDS}
          clickableLayers={["blocks-fill"]}
          onFeatureClick={(_, feature) => setSelected(String(feature.properties?.id))}
          hoverLayers={canHover ? ["blocks-fill"] : []}
          tooltip={(_, feature) => {
            const index = rankOf.get(String(feature.properties?.id));
            return index == null || index === selectedIndex ? null : (
              <BlockDetail item={items[index]} rank={index + 1} of={items.length} />
            );
          }}
        />
      }
      notice={notice}
      legend={legend}
    >
      <div className="border-b border-line px-4 pb-2 pt-5 md:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-[20px] font-semibold leading-6 text-ink">Where pipes come first</h2>
          <LabelBadge label="SCENARIO" />
        </div>
        <p className="mt-1 text-[15px] leading-5 text-ink-2">
          Ranked by your weights. Do not read it as a prediction: ranking inside a city failed our validation.
        </p>
        <p aria-hidden className="mt-3 flex justify-between text-[14px] font-semibold leading-5 text-ink-3">
          <span>Block</span>
          <span>Score</span>
        </p>
      </div>

      <div className="relative min-h-0 flex-1 px-4 md:overflow-y-auto md:px-5">
        {priorityState.loading && !priority ? (
          <div className="py-4">
            <LoadingBlock label="Ranking cells…" />
          </div>
        ) : priorityState.error ? (
          <div className="py-4">
            <ErrorBlock message={priorityState.error} retry={priorityState.reload} />
          </div>
        ) : items.length > 0 ? (
          <ol>
            {items.map((item, index) => (
              <li key={item.cell.id} className="border-b border-line last:border-b-0">
                <button
                  type="button"
                  id={`block-${item.cell.id}`}
                  aria-pressed={item.cell.id === selected}
                  onClick={() => setSelected(item.cell.id === selected ? null : item.cell.id)}
                  className={cn(
                    "-mx-2 grid w-[calc(100%+16px)] grid-cols-[24px_minmax(0,1fr)_auto] gap-x-2 rounded-md px-2 py-3 text-left",
                    item.cell.id === selected ? "bg-blue-100" : "hover:bg-bg",
                  )}
                >
                  <span className="text-[15px] leading-[21px] text-ink-3">{index + 1}</span>
                  <span className="text-[16px] font-semibold leading-[21px] text-ink">
                    {item.cell.districts.join(", ") || item.cell.id}
                  </span>
                  <span className="text-[16px] font-semibold leading-[21px] text-ink">
                    <span className="sr-only">score </span>
                    {num(item.score, 2)}
                  </span>
                  <span className="col-span-2 col-start-2 mt-0.5 text-[14px] leading-5 text-ink-2">
                    {mm3(item.cell.demand_m3_yr, 1)} Mm³/yr demand · {num(item.cell.clay_m)} m clay
                  </span>
                  <RangeBar low={item.score} high={item.score} ceiling={1} tone="blue" className="col-span-2 col-start-2 mt-1.5" />
                </button>
              </li>
            ))}
          </ol>
        ) : (
          <div className="py-4">
            <EmptyState title="No pipe-priority ranking yet" icon={<AlertTriangle size={24} />}>
              {unavailableReason ?? "The server returned no blocks to rank."}
              <p className="mt-3 text-[14px] text-ink-3">
                requested: {weights.demand}% demand · {weights.damage}% clay · {weights.supply}% supply
              </p>
            </EmptyState>
          </div>
        )}
      </div>

      <div className="border-t border-line px-4 py-2 md:px-5">
        <Link href="/pipes/spam" className="inline-flex min-h-11 shrink-0 items-center gap-1.5 font-semibold text-blue-700 hover:underline">
          Did new pipes slow the sinking? <ArrowRight size={17} />
        </Link>
      </div>
    </MapWorkspace>
  );
}
