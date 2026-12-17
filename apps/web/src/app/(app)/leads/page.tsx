"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Building,
  Download,
  Factory,
  HelpCircle,
  Hospital,
  Hotel,
  ShieldAlert,
  Warehouse,
} from "lucide-react";
import type { Lead } from "@/lib/api";
import { api, failedFilters, hintClassLabel } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { num } from "@/lib/format";
import { useRole } from "@/components/neraca/role-context";
import { MapWorkspace } from "@/components/neraca/map-workspace";
import { OverlayMap, type OverlayLayer } from "@/components/neraca/overlay-map";
import {
  Badge,
  Button,
  EmptyState,
  ErrorBlock,
  InfoNote,
  LoadingBlock,
  cn,
} from "@/components/neraca/ui";

const BOUNDS: [[number, number], [number, number]] = [
  [110.3, -7.08],
  [110.66, -6.88],
];

const USE_CLASSES = [
  { key: "factory", label: "Factory", icon: Factory, colour: "#7c3aed" },
  { key: "hotel", label: "Hotel", icon: Hotel, colour: "#0e7490" },
  { key: "mall", label: "Mall", icon: Building, colour: "#be185d" },
  { key: "hospital", label: "Hospital", icon: Hospital, colour: "#15803d" },
  { key: "warehouse", label: "Warehouse", icon: Warehouse, colour: "#a16207" },
  { key: "unknown", label: "Unknown", icon: HelpCircle, colour: "#9ca3af" },
] as const;

/** Why a candidate is not a lead, or a class that is not from an OSM tag on the building itself. */
function classBadge(lead: Lead): string | null {
  if (lead.use_class === "unknown" && lead.filters["3"]) return "site check";
  const failed = failedFilters(lead);
  if (failed.length) return `fails ${failed.join(", ")}`;
  if (lead.labels.use_class !== "WEAK") return null;
  return lead.use_class_basis?.startsWith("Overture") ? "POI only" : "estate only";
}

// `at` is where the zone name sits on the map, placed by hand inside the zone
const ZONE_LEGEND = [
  { key: "safe", label: "Safe", colour: "#3f93e6", at: [110.6085, -7.065] },
  { key: "vulnerable", label: "Vulnerable", colour: "#f6eb8c", at: [110.539, -7.012] },
  { key: "critical", label: "Critical", colour: "#f4a3a3", at: [110.531, -6.871] },
  { key: "damaged", label: "Damaged", colour: "#e0393e", at: [110.4206, -6.972] },
  { key: "recharge", label: "Recharge", colour: "#9be27a", at: [110.32, -7.057] },
];
const ZONE_OPACITY = 0.42;
// the key shows the colour as it looks on the map: the zone colour over the basemap's land
const ZONE_KEY = ZONE_LEGEND.map((zone) => ({
  ...zone,
  colour: `color-mix(in srgb, ${zone.colour} ${ZONE_OPACITY * 100}%, #f3f5f8)`,
}));
const WELL_COLOUR = "#7f1d1d";

const FILTERS = [
  { key: "1", label: "New roof since 2022, at least 1,000 m²" },
  { key: "2", label: "Water-using class (factory, hotel, mall, hospital)" },
  { key: "3", label: "Inside a critical or damaged zone" },
  { key: "4", label: "Piped coverage below 50 % (proxy; hotels, malls, hospitals only)" },
];

// Piped coverage per district, classed so the 50 % cut-off of filter 4 is a class edge (one hue, light to dark).
const COVERAGE_CLASSES = [
  { label: "< 25 %", colour: "#cfe2f3" },
  { label: "25–50 %", colour: "#9cc4e4" },
  { label: "50–75 %", colour: "#5d9bcc" },
  { label: "≥ 75 %", colour: "#155a96" },
];
const COVERAGE_NO_DATA = "#9ca3af";
const COVERAGE_BASIS: Record<string, string> = {
  "Semarang City": "PDAM customers per resident, scaled to the city's 65 % service level (BPS 2024)",
  "Demak Regency": "households with piped water per family card (Demak open-data portal)",
};

function CoverageTip({ properties }: { properties: Record<string, unknown> }) {
  const coverage = properties.coverage as number | null;
  const regency = String(properties.regency ?? "");
  return (
    <div className="space-y-0.5">
      <p className="text-[15px] font-semibold leading-5 text-ink">{String(properties.kecamatan ?? "")}</p>
      <p className="text-[13px] text-ink-3">{regency}</p>
      {coverage == null ? (
        <p className="pt-1 text-[14px] leading-5">
          No piped-coverage figure per district is published here, so a hotel, mall or hospital cannot pass filter 4.
        </p>
      ) : (
        <>
          <p className="pt-1 text-[14px] leading-5">
            <span className="font-semibold text-ink">{Math.round(coverage * 100)} %</span> piped coverage,{" "}
            {String(properties.year ?? "")}
          </p>
          <p className="text-[14px] leading-5">
            {coverage < 0.5
              ? "Below 50 %: hotels, malls and hospitals here pass filter 4."
              : "50 % or more: hotels, malls and hospitals here fail filter 4."}
          </p>
          {COVERAGE_BASIS[regency] && <p className="text-[13px] leading-[18px] text-ink-3">{COVERAGE_BASIS[regency]}</p>}
        </>
      )}
    </div>
  );
}

function Swatches({ items }: { items: readonly { label: string; colour: string }[] }) {
  return (
    <ul className="mt-2 flex flex-wrap gap-x-3.5 gap-y-1">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-1.5 whitespace-nowrap text-[14px] leading-5 text-ink-2">
          <span className="size-3.5 shrink-0 rounded-sm border border-line-strong" style={{ backgroundColor: item.colour }} />
          {item.label}
        </li>
      ))}
    </ul>
  );
}

type LayerKey = "zones" | "coverage" | "wells" | "leads";

const LAYERS: { key: LayerKey; label: string }[] = [
  { key: "zones", label: "Conservation zones, ESDM 2022" },
  { key: "coverage", label: "Piped coverage per district (proxy)" },
  { key: "wells", label: "Drilled wells on the 2022 zone map" },
  { key: "leads", label: "Leads (inspector only)" },
];

function Count({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="text-[13px] leading-[18px] text-ink-3">{label}</dt>
      <dd className="text-[24px] font-semibold leading-7 text-ink">{value}</dd>
    </div>
  );
}

function exportCsv(leads: Lead[]) {
  const header = [
    "id",
    "use_class",
    "hint_class",
    "hint_water_using_prob",
    "district",
    "regency",
    "lat",
    "lon",
    "footprint_m2",
    "built_year",
    "zone",
    "pdam_coverage",
    "sinking_mm_yr",
    "fails_filters",
  ];
  const rows = leads.map((lead) =>
    [
      lead.id,
      lead.use_class,
      lead.class_hint?.predicted_class ?? "",
      lead.class_hint?.water_using_probability ?? "",
      lead.district,
      lead.regency ?? "",
      lead.lat,
      lead.lon,
      lead.footprint_m2,
      lead.built_year,
      lead.zone ?? "",
      lead.pdam_coverage ?? "",
      lead.sinking_mm_yr ?? "",
      failedFilters(lead).join(" "),
    ]
      .map((value) => `"${String(value).replaceAll('"', '""')}"`)
      .join(","),
  );
  const blob = new Blob([[header.join(","), ...rows].join("\n")], { type: "text/csv" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "aquifair-leads.csv";
  link.click();
  URL.revokeObjectURL(link.href);
}

export default function LeadsPage() {
  const router = useRouter();
  const { role, setRole } = useRole();
  const isInspector = role === "inspector";
  const [activeClasses, setActiveClasses] = useState<string[]>([]);
  const [checked, setChecked] = useState<string[]>(["2", "3", "4"]);
  const [layers, setLayers] = useState<Record<LayerKey, boolean>>({
    zones: true,
    coverage: false,
    wells: true,
    leads: true,
  });

  const zonesState = useApi("map-zones", (signal) => api.zones(signal));
  const wellsState = useApi("map-zone-wells", (signal) => api.zoneWells(signal));
  const coverageState = useApi("map-pdam-coverage", (signal) => api.pdamCoverage(signal));
  // every candidate (stage 1); the filter checkboxes pick the subset in the browser
  const leadsState = useApi(`leads-${role}`, (signal) =>
    isInspector ? api.leads(role, signal, "1") : Promise.resolve(null),
  );
  const summaryState = useApi("leads-public-summary", (signal) => api.leadSummary(signal));
  const hitState = useApi(`lead-hits-${role}`, (signal) =>
    isInspector ? api.hitRate(role, signal) : Promise.resolve(null),
  );

  const candidates = useMemo(() => leadsState.data?.items ?? [], [leadsState.data]);
  // a filter not applied to a class (null) counts as passed
  const allLeads = useMemo(
    () => candidates.filter((lead) => checked.every((key) => lead.filters[key] !== false)),
    [candidates, checked],
  );
  const viewingUnknownOnly = activeClasses.length === 1 && activeClasses[0] === "unknown";
  const leads = useMemo(() => {
    const filtered = activeClasses.length ? allLeads.filter((lead) => activeClasses.includes(lead.use_class)) : allLeads;
    if (!viewingUnknownOnly) return filtered;
    // Unknown roofs are not leads: sort by the WEAK AlphaEarth water-using hint so inspectors check factory-like roofs first.
    return [...filtered].sort(
      (a, b) =>
        (b.class_hint?.water_using_probability ?? -1) - (a.class_hint?.water_using_probability ?? -1) ||
        b.footprint_m2 - a.footprint_m2 ||
        a.id.localeCompare(b.id),
    );
  }, [allLeads, activeClasses, viewingUnknownOnly]);
  const funnel = summaryState.data?.funnel ?? [];
  const detector = leadsState.data?.method.detector;
  const dropped = leadsState.data?.method.dropped;
  const classHintMeta = leadsState.data?.method.class_hint;
  const unknownCheckCount = funnel.find((step) => step.step === "unknown")?.count ?? 0;
  const isUnknownPreset = viewingUnknownOnly && checked.length === 1 && checked[0] === "3";
  const reason = summaryState.data?.status === "unavailable" ? summaryState.data.reason : null;

  const classCounts = useMemo(() => {
    const result: Record<string, number> = {};
    if (isInspector) {
      for (const lead of allLeads) result[lead.use_class] = (result[lead.use_class] ?? 0) + 1;
    } else {
      for (const row of summaryState.data?.items ?? []) {
        for (const [key, value] of Object.entries(row.by_use_class)) result[key] = (result[key] ?? 0) + value;
      }
    }
    return result;
  }, [allLeads, isInspector, summaryState.data]);

  const visits = (hitState.data ?? []).reduce((sum, row) => sum + row.visits, 0);
  const unregistered = (hitState.data ?? []).reduce((sum, row) => sum + row.unregistered, 0);
  const totalLeads = (summaryState.data?.items ?? []).reduce((sum, row) => sum + row.leads, 0);
  const inspectorLeads = funnel.find((step) => step.step === "1-4")?.count ?? 0;

  const overlays = useMemo<OverlayLayer[]>(() => {
    const zoneColour = ["match", ["get", "zone"], ...ZONE_LEGEND.flatMap((z) => [z.key, z.colour]), "#cccccc"];
    const wells = wellsState.data
      ? {
          type: "FeatureCollection" as const,
          features: wellsState.data.items.map((w) => ({
            type: "Feature" as const,
            properties: {},
            geometry: { type: "Point" as const, coordinates: [w.lon, w.lat] },
          })),
        }
      : null;
    const leadPoints = {
      type: "FeatureCollection" as const,
      features: leads.map((lead) => ({
        type: "Feature" as const,
        properties: { id: lead.id, use_class: lead.use_class },
        geometry: { type: "Point" as const, coordinates: [lead.lon, lead.lat] },
      })),
    };
    const leadShapes = {
      type: "FeatureCollection" as const,
      features: leads.map((lead) => ({
        type: "Feature" as const,
        properties: { id: lead.id },
        geometry: { type: "Polygon" as const, coordinates: [lead.polygon] },
      })),
    };
    return [
      {
        id: "zones",
        data: (zonesState.data as GeoJSON.FeatureCollection | null) ?? null,
        visible: layers.zones,
        layers: [
          { id: "zones-fill", type: "fill", paint: { "fill-color": zoneColour as never, "fill-opacity": ZONE_OPACITY } },
          { id: "zones-line", type: "line", paint: { "line-color": "#64748b", "line-width": 0.4 } },
        ],
      },
      {
        id: "coverage",
        data: (coverageState.data?.geojson as GeoJSON.FeatureCollection | undefined) ?? null,
        visible: layers.coverage,
        layers: [
          {
            id: "coverage-fill",
            type: "fill",
            paint: {
              "fill-color": [
                "case",
                ["==", ["get", "coverage"], null],
                COVERAGE_NO_DATA,
                ["step", ["get", "coverage"], ...COVERAGE_CLASSES.flatMap((c, i) => (i ? [i / 4, c.colour] : [c.colour]))],
              ] as never,
              "fill-opacity": [
                "case",
                ["boolean", ["feature-state", "hover"], false],
                0.8,
                ["==", ["get", "coverage"], null],
                0.18,
                0.6,
              ] as never,
            },
          },
          {
            id: "coverage-line",
            type: "line",
            paint: {
              "line-color": "#1e3a5f",
              "line-width": ["case", ["boolean", ["feature-state", "hover"], false], 2.5, 0.6] as never,
            },
          },
        ],
      },
      {
        // its own source: if the label font cannot load, only the names are lost
        id: "zone-names",
        data: {
          type: "FeatureCollection",
          features: ZONE_LEGEND.map((zone) => ({
            type: "Feature",
            properties: { name: zone.label },
            geometry: { type: "Point", coordinates: zone.at },
          })),
        },
        visible: layers.zones,
        layers: [
          {
            id: "zone-name",
            type: "symbol",
            layout: {
              "text-field": ["get", "name"],
              "text-font": ["Noto Sans Bold"],
              "text-size": 13,
            },
            paint: { "text-color": "#0f1c33", "text-halo-color": "#ffffff", "text-halo-width": 1.6 },
          },
        ],
      },
      {
        id: "wells",
        data: wells,
        visible: layers.wells,
        layers: [
          {
            id: "wells-dot",
            type: "circle",
            paint: { "circle-radius": 2.2, "circle-color": WELL_COLOUR, "circle-opacity": 0.8 },
          },
        ],
      },
      {
        id: "lead-shapes",
        data: leadShapes,
        visible: layers.leads && isInspector,
        layers: [
          { id: "lead-shape-line", type: "line", minzoom: 13, paint: { "line-color": "#111827", "line-width": 1.5 } },
        ],
      },
      {
        id: "leads",
        data: leadPoints,
        visible: layers.leads && isInspector,
        layers: [
          {
            id: "leads-dot",
            type: "circle",
            paint: {
              "circle-radius": 6,
              "circle-color": [
                "match",
                ["get", "use_class"],
                ...USE_CLASSES.flatMap((c) => [c.key, c.colour]),
                "#111827",
              ] as never,
              "circle-stroke-color": "#ffffff",
              "circle-stroke-width": 1.5,
            },
          },
        ],
      },
    ] as OverlayLayer[];
  }, [zonesState.data, coverageState.data, wellsState.data, leads, layers, isInspector]);

  const toggleClass = (key: string) =>
    setActiveClasses((current) => (current.includes(key) ? current.filter((item) => item !== key) : [...current, key]));

  const controls = (
    <>
      {isInspector && (
        <fieldset>
          <legend className="text-[15px] font-semibold text-ink">Show roofs that pass</legend>
          <div className="mt-1">
            {FILTERS.map((filter) => {
              const locked = filter.key === "1"; // every candidate is a new roof
              return (
                <label key={filter.key} className="flex min-h-11 cursor-pointer items-start gap-2.5 py-2 text-[15px] leading-5 text-ink xl:min-h-0 xl:py-1.5">
                  <input
                    type="checkbox"
                    checked={locked || checked.includes(filter.key)}
                    disabled={locked}
                    onChange={() =>
                      setChecked((current) =>
                        current.includes(filter.key) ? current.filter((key) => key !== filter.key) : [...current, filter.key],
                      )
                    }
                    className="mt-px size-[18px] shrink-0 accent-blue-700"
                  />
                  <span className="flex-1">
                    {filter.key}. {filter.label}
                  </span>
                  <span className="text-ink-3">
                    {num(candidates.filter((lead) => lead.filters[filter.key] !== false).length)}
                  </span>
                </label>
              );
            })}
          </div>
          <p className="mt-1 text-[14px] leading-5 text-ink-3">
            {num(allLeads.length)} roofs pass the ticked filters; leads pass all four.
          </p>
          {unknownCheckCount > 0 && (
            <button
              type="button"
              onClick={() => {
                if (isUnknownPreset) {
                  setChecked(["2", "3", "4"]);
                  setActiveClasses([]);
                } else {
                  setChecked(["3"]);
                  setActiveClasses(["unknown"]);
                }
              }}
              className={cn(
                "mt-2 flex w-full items-center justify-between rounded-md border px-3 py-2 text-left text-[14px] font-medium leading-5 transition-colors",
                isUnknownPreset
                  ? "border-amber-600 bg-amber-50 text-ink"
                  : "border-line-strong bg-surface text-ink hover:bg-bg",
              )}
            >
              <span>
                {isUnknownPreset
                  ? `Back to ${num(inspectorLeads)} official leads`
                  : `Inspect ${num(unknownCheckCount)} unknown roofs (hint-sorted)`}
              </span>
              <span className="ml-2 shrink-0 text-[13px] font-semibold text-amber-800">
                {isUnknownPreset ? "Active" : "WEAK hint"}
              </span>
            </button>
          )}
        </fieldset>
      )}

      <fieldset>
        <legend className="text-[15px] font-semibold text-ink">Water-use class</legend>
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          {USE_CLASSES.map((item) => {
            const Icon = item.icon;
            const active = activeClasses.includes(item.key);
            return (
              <button
                key={item.key}
                type="button"
                aria-pressed={active}
                onClick={() => toggleClass(item.key)}
                className={cn(
                  "flex h-11 items-center gap-2 rounded-md border px-2.5 text-[15px] font-medium text-ink transition-colors xl:h-9",
                  active ? "border-blue-700 bg-blue-100" : "border-line-strong bg-surface hover:bg-bg",
                )}
              >
                <Icon size={17} className="shrink-0" style={{ color: item.colour }} />
                <span className="truncate">{item.label}</span>
                <span className="ml-auto text-ink-3">{classCounts[item.key] ?? 0}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset>
        <legend className="text-[15px] font-semibold text-ink">Layers</legend>
        <div className="mt-1">
          {LAYERS.map((item) => (
            <label key={item.key} className="flex min-h-11 cursor-pointer items-center gap-2.5 text-[15px] leading-5 text-ink xl:min-h-8">
              <input
                type="checkbox"
                checked={layers[item.key]}
                disabled={item.key === "leads" && !isInspector}
                onChange={() => setLayers((current) => ({ ...current, [item.key]: !current[item.key] }))}
                className="size-[18px] shrink-0 accent-blue-700"
              />
              {item.label}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="border-t border-line pt-4">
        <h2 className="text-[15px] font-semibold text-ink">Which sites become leads</h2>
        {funnel.length > 0 ? (
          <ol className="mt-2 space-y-2">
            {funnel.map((step) => (
              <li key={step.step} className="flex items-baseline gap-2 text-[14px] leading-5 text-ink-2">
                <span className="w-7 shrink-0 text-ink-3">{step.step === "unknown" ? "?" : step.step}</span>
                <span className="flex-1">{step.label}</span>
                <span className="text-[15px] font-semibold text-ink">{num(step.count)}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-2 text-[14px] leading-5 text-ink-3">{reason ?? "Loading the filter counts…"}</p>
        )}
        <details className="group mt-2 text-[14px] leading-5 text-ink-3">
          <summary className="flex min-h-11 cursor-pointer list-none items-center font-semibold text-blue-700 xl:min-h-8">
            <span className="group-open:hidden">How the filters work</span>
            <span className="hidden group-open:inline">Hide details</span>
          </summary>
          {detector && (
            <p>
              Step 1 roof detector, tested on the half of the map it did not learn from:{" "}
              {Math.round(detector.accuracy * 100)} % correct, {Math.round(detector.roof_recall * 100)} % of known
              roofs found.
              {dropped &&
                ` Removed before step 1: ${num(dropped.road_or_runway_shape ?? 0)} road or runway shapes, ` +
                  `${num(dropped.larger_than_25_ha ?? 0)} patches over 25 ha, ` +
                  `${num(dropped.already_in_microsoft_footprints ?? 0)} already in Microsoft footprints, ` +
                  `${num(dropped.radar_not_a_building_now ?? 0)} that radar does not see as a building now ` +
                  `(bare fill, fields), ${num(dropped.radar_building_already_in_2022 ?? 0)} that radar saw ` +
                  `as a building in 2022.`}
            </p>
          )}
          <p className="mt-2">
            Four filters, no weighted score. Filter 4 is a proxy until PDAM releases coverage per village, and is not
            applied to factories: PDAM sold industry 0.22 Mm³ in 2022 (Semarang City Bylaw 4/2024), so household piped
            coverage says little about a factory.
          </p>
          {classHintMeta && (
            <p className="mt-2">
              Unknown-roof hint (WEAK, not proof): an AlphaEarth V1 (2025) satellite embedding model trained on{" "}
              {num(classHintMeta.training_buildings)} labeled Semarang buildings (4 km spatial-block CV: factory F1{" "}
              {classHintMeta.factory_f1.toFixed(2)}, large water-using PR-AUC{" "}
              {classHintMeta.large_water_using_pr_auc.toFixed(2)}) scores the {num(classHintMeta.unknown_f3_scored)}{" "}
              untagged roofs inside closed zones ({num(classHintMeta.unknown_f3_high_priority_ge_70)} score ≥ 70 %).
              Factories and dry warehouses look similar at 10 m, so hints only order site checks and never count as
              leads.
            </p>
          )}
        </details>
      </div>

      <p className="mt-auto text-[13px] leading-[18px] text-ink-3">
        Zones and wells: Central Java ESDM office 2022 map under ESDM Ministerial Regulation 31/2018, digitised from the
        vector PDF. New roofs: Sentinel-2 2021–2026. Class: OpenStreetMap, then Overture places. Coverage: BPS Semarang
        City 2024, Demak open-data portal 2025.
      </p>
    </>
  );

  const legend = (
    <div className="space-y-3 md:rounded-lg md:bg-surface md:p-3.5 md:shadow-pop">
      {layers.coverage && (
        <div>
          <p className="text-[15px] font-semibold leading-5 text-ink">Piped water coverage per district · filter 4 proxy</p>
          <Swatches items={[...COVERAGE_CLASSES, { label: "no data", colour: COVERAGE_NO_DATA }]} />
          <details className="mt-1 text-[14px] leading-5 text-ink-3">
            <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-blue-700 md:min-h-7">What it shows</summary>
            Share of a district on PDAM pipes: Semarang City 2023, Demak Regency 2025. Below 50 % counts as outside the
            network for hotels, malls and hospitals; factories are not checked. Hover or tap a district for its value.
          </details>
        </div>
      )}
      <div>
        <p className="text-[15px] font-semibold leading-5 text-ink">Groundwater conservation zone · ESDM 2022</p>
        <Swatches items={ZONE_KEY} />
        <details className="mt-1 text-[14px] leading-5 text-ink-3">
          <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-blue-700 md:min-h-7">What the zones mean</summary>
          Critical: new wells only for non-industrial use, with volume caps. Damaged: no new abstraction, PDAM only.
          The 2022 map marks {num(wellsState.data?.items.length ?? 0)} &ldquo;drilled wells&rdquo;. Coast
          fitted to OpenStreetMap: reclaimed land the 2022 map leaves out takes the nearest zone.
        </details>
      </div>
      {(layers.wells || (layers.leads && isInspector)) && (
        <ul className="flex flex-wrap gap-x-3.5 gap-y-1 border-t border-line pt-2.5 text-[14px] leading-5 text-ink-2">
          {layers.leads && isInspector && (
            <li className="flex items-center gap-1.5">
              <span className="flex gap-0.5">
                {USE_CLASSES.filter((item) => classCounts[item.key]).map((item) => (
                  <span key={item.key} className="size-3 rounded-full" style={{ backgroundColor: item.colour }} />
                ))}
              </span>
              Lead, coloured by water-use class
            </li>
          )}
          {layers.wells && (
            <li className="flex items-center gap-1.5">
              <span className="size-1.5 rounded-full" style={{ backgroundColor: WELL_COLOUR }} />
              Drilled well, 2022 map
            </li>
          )}
        </ul>
      )}
    </div>
  );

  return (
    <MapWorkspace
      title="Inspection leads"
      intro="New large water users inside zones where no new well permit can be issued. Each lead is a reason to visit, not a finding."
      controlsLabel={isInspector ? "Filters and layers" : "Classes and layers"}
      controls={controls}
      map={
        <OverlayMap
          overlays={overlays}
          bounds={BOUNDS}
          clickableLayers={["leads-dot"]}
          onFeatureClick={(_, feature) => router.push(`/leads/${feature.properties?.id}`)}
          hoverLayers={["coverage-fill"]}
          tooltip={(_, feature) => <CoverageTip properties={feature.properties ?? {}} />}
        />
      }
      legend={legend}
      notice={
        isInspector ? null : (
          <div className="md:rounded-lg md:bg-surface md:p-4 md:shadow-pop">
            <div className="flex items-center gap-2">
              <Badge tone="amber">Inspector only</Badge>
              <span className="text-[14px] text-ink-3">Risk R7</span>
            </div>
            <p className="mt-2 text-[15px] leading-[21px] text-ink-2">
              Lead points and addresses are withheld. The public view gets counts per district.
            </p>
            <Button variant="primary" size="md" className="mt-3" icon={<ShieldAlert size={18} />} onClick={() => setRole("inspector")}>
              Switch to inspector
            </Button>
          </div>
        )
      }
    >
      <div className="border-b border-line px-4 pb-4 pt-5 md:px-5">
        <h2 className="text-[20px] font-semibold leading-6 text-ink">{isInspector ? "Lead list" : "Leads per district"}</h2>
        <p className="mt-1 text-[15px] leading-5 text-ink-3">
          {isInspector
            ? viewingUnknownOnly
              ? "Sorted by AlphaEarth satellite hint (WEAK, not proof). Factories and warehouses can look alike at 10 m; verify on site."
              : checked.length === 3
                ? "Sorted by district. Nothing is ranked: every lead passed the same four filters."
                : `Roofs passing filter ${["1", ...[...checked].sort()].join(", ")}: candidates, not all leads. The badge says which filter each one fails.`
            : "Counts only; no addresses or coordinates."}
        </p>
        <dl className="mt-3 grid grid-cols-4 gap-2">
          <Count value={num(isInspector ? inspectorLeads : totalLeads)} label="leads" />
          <Count value={hitState.data ? num(visits) : "—"} label="visited" />
          <Count value={hitState.data ? num(unregistered) : "—"} label="unregistered" />
          <Count value={visits ? `${Math.round((100 * unregistered) / visits)}%` : "—"} label="hit rate" />
        </dl>
        {hitState.error && <p className="mt-2 text-[14px] leading-5 text-red-700">Field visits could not be loaded: {hitState.error}</p>}
      </div>

      <div className="min-h-0 flex-1 px-4 pb-4 md:overflow-y-auto md:px-5">
        {isInspector && leadsState.loading && !leadsState.data && <LoadingBlock label="Loading the lead list" />}
        {isInspector && leadsState.error && <ErrorBlock message={leadsState.error} retry={leadsState.reload} />}

        {!isInspector &&
          (summaryState.data?.items.length ? (
            <table className="w-full text-[15px] leading-5">
              <thead>
                <tr className="border-b border-line-strong text-left text-[14px] text-ink-3">
                  <th className="py-2.5 font-semibold">District</th>
                  <th className="py-2.5 font-semibold">By class</th>
                  <th className="py-2.5 text-right font-semibold">Leads</th>
                </tr>
              </thead>
              <tbody>
                {summaryState.data.items.map((row) => (
                  <tr key={row.district} className="border-b border-line last:border-b-0">
                    <td className="py-2.5 font-medium text-ink">{row.district}</td>
                    <td className="py-2.5 capitalize text-ink-3">
                      {Object.entries(row.by_use_class)
                        .map(([key, value]) => `${key} ${value}`)
                        .join(" · ")}
                    </td>
                    <td className="py-2.5 text-right font-semibold text-ink">{row.leads}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="pt-4">
              <EmptyState title="No district counts" icon={<ShieldAlert size={24} />}>
                {reason ?? "Loading district counts…"}
              </EmptyState>
            </div>
          ))}

        {isInspector && leadsState.data && leads.length === 0 && (
          <div className="pt-4">
            <EmptyState title="No lead matches the class filter" icon={<Building size={24} />}>
              Clear the class filter to see every lead.
            </EmptyState>
          </div>
        )}

        {isInspector && leads.length > 0 && (
          <ul>
            {leads.map((lead) => {
              const use = USE_CLASSES.find((item) => item.key === lead.use_class) ?? USE_CLASSES[5];
              const Icon = use.icon;
              const badge = classBadge(lead);
              return (
                <li key={lead.id} className="border-b border-line last:border-b-0">
                  <Link href={`/leads/${lead.id}`} className="-mx-2 flex items-start gap-3 rounded-md px-2 py-3 hover:bg-bg">
                    <Icon size={20} className="mt-0.5 shrink-0" style={{ color: use.colour }} />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[16px] font-semibold capitalize leading-6 text-ink">
                        {lead.use_class} · {lead.district}
                        {badge && (
                          <Badge tone={lead.labels.use_class === "WEAK" && !failedFilters(lead).length ? "amber" : "gray"} className="normal-case">
                            {badge}
                          </Badge>
                        )}
                        {lead.class_hint && (
                          <Badge
                            tone={lead.class_hint.water_using_probability >= 0.7 ? "amber" : "gray"}
                            className="normal-case"
                          >
                            hint: {hintClassLabel(lead.class_hint.predicted_class)} ·{" "}
                            {Math.round(lead.class_hint.water_using_probability * 100)}%
                          </Badge>
                        )}
                      </span>
                      <span className="mt-0.5 block text-[14px] leading-5 text-ink-3">
                        {num(lead.footprint_m2)} m² new roof · since {lead.built_year} · {lead.zone ? `${lead.zone} zone` : "not in a closed zone"} ·{" "}
                        {lead.pdam_coverage == null ? "coverage unknown" : `${Math.round(lead.pdam_coverage * 100)}% piped`}
                      </span>
                    </span>
                    <ArrowRight size={18} className="mt-1 shrink-0 text-ink-3" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}

        {isInspector && (
          <InfoNote tone="amber" className="mt-4" icon={<AlertTriangle size={18} />}>
            A visit is not a verdict. Record what you find on the lead card so the hit rate (V6) can be measured.
          </InfoNote>
        )}

        <Link href="/leads/validation" className="mt-2 inline-flex min-h-11 items-center gap-1.5 font-semibold text-blue-700 hover:underline">
          How leads are checked <ArrowRight size={17} />
        </Link>
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 md:px-5">
        <p className="text-[14px] text-ink-3">
          {isInspector ? `Showing ${leads.length} of ${allLeads.length}` : `${summaryState.data?.items.length ?? 0} districts`}
        </p>
        <Button icon={<Download size={17} />} disabled={!isInspector || leads.length === 0} onClick={() => exportCsv(leads)}>
          Export list
        </Button>
      </div>
    </MapWorkspace>
  );
}
