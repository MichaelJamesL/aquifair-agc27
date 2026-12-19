"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, ChevronDown, Download } from "lucide-react";
import type { Account, RegionFeatureCollection, TariffTable } from "@/lib/api";
import { api } from "@/lib/api";
import { billionRupiah, mm3, num, percent, rangeMm3 } from "@/lib/format";
import { useApi } from "@/lib/use-api";
import { useRole } from "@/components/neraca/role-context";
import { MapWorkspace } from "@/components/neraca/map-workspace";
import { RegionMap } from "@/components/neraca/region-map";
import { RouteLine } from "@/components/neraca/route-line";
import { Fold, LabelBadge, Terms, Tip } from "@/components/neraca/help";
import { Button, CodeTag, ErrorBlock, LoadingBlock, RangeBar, cn } from "@/components/neraca/ui";

type Metric = "tax_gap" | "declared" | "estimated" | "share";
type UseGroup = 2 | 3 | 4;

const YEARS = [2020, 2021, 2022, 2023];
const METRICS: { key: Metric; label: string; meaning: string }[] = [
  { key: "tax_gap", label: "Tax gap", meaning: "Tax on the water nobody declared, rupiah per year." },
  { key: "declared", label: "Declared volume", meaning: "What companies reported to the province." },
  { key: "estimated", label: "Estimated use", meaning: "What business and households probably pump." },
  { key: "share", label: "Declared ÷ estimated", meaning: "The share of use that is reported." },
];
const GROUPS: { key: UseGroup; label: string }[] = [
  { key: 4, label: "Low risk" },
  { key: 3, label: "Medium" },
  { key: 2, label: "High risk" },
];

// Undeclared tax is orange, declared volume navy, anything estimated blue.
const ORANGE_RAMP = ["#fdebd9", "#fbcb9b", "#f5a055", "#e0761c", "#a94e08"];
const NAVY_RAMP = ["#f1f4fa", "#b7c4e0", "#7f92c0", "#475f9b", "#17326e"];
const BLUE_RAMP = ["#f3f8fe", "#b3cff0", "#78a9e0", "#3c7dcb", "#1450a0"];
const NO_DATA = "#d6d6d6";

const rampFor = (metric: Metric) =>
  metric === "tax_gap" ? ORANGE_RAMP : metric === "declared" ? NAVY_RAMP : BLUE_RAMP;

function taxFor(account: Account, group: UseGroup, tariffs: TariffTable[]) {
  const table = tariffs.find((item) => item.wilayah === account.region.wilayah);
  const row = table?.rows.find((item) => item.group === group && item.tier_key === "over_2500");
  if (row?.tax_idr.value != null) return row.tax_idr.value;
  const low = account.tax_per_m3.low ?? 0;
  const high = account.tax_per_m3.high ?? low;
  if (group === 4) return low;
  if (group === 2) return high;
  return (low + high) / 2;
}

function metricValue(account: Account, metric: Metric, group: UseGroup, tariffs: TariffTable[]) {
  if (metric === "declared") return account.declared.value;
  if (metric === "estimated") return account.estimate.central;
  if (metric === "share") {
    const declared = account.declared.value;
    const estimated = account.estimate.central;
    if (declared == null || estimated == null || estimated <= 0) return null;
    return (declared / estimated) * 100;
  }
  const gap = account.gap;
  if (gap.central == null) return null;
  return gap.central * taxFor(account, group, tariffs);
}

function metricRange(account: Account, metric: Metric, group: UseGroup, tariffs: TariffTable[]) {
  if (metric === "tax_gap") {
    const gapMid = account.gap.central;
    const tax = account.tax_per_m3;
    if (gapMid == null || tax.low == null || tax.high == null) return null;
    return {
      low: Math.max(0, gapMid * tax.low),
      high: Math.max(0, gapMid * tax.high),
    };
  }
  if (metric === "declared") {
    if (account.declared.value == null) return null;
    return { low: account.declared.value, high: account.declared.value };
  }
  if (metric === "estimated") {
    if (account.estimate.low == null || account.estimate.high == null) {
      return null;
    }
    return {
      low: account.estimate.low,
      high: account.estimate.high,
    };
  }
  return null;
}

/** Tax gap from the cheapest to the dearest price, in billion rupiah. */
function taxGapText(low: number, high: number) {
  return `Rp ${num(low / 1e9, 0)}–${num(high / 1e9, 0)} bn`;
}

function metricLabel(metric: Metric) {
  if (metric === "tax_gap") return "Tax gap";
  if (metric === "declared") return "Declared volume";
  if (metric === "estimated") return "Estimated use";
  return "Reported share";
}

function metricUnit(metric: Metric) {
  if (metric === "tax_gap") return "bn Rp/yr";
  if (metric === "share") return "%";
  return "Mm³";
}

function valueText(account: Account, metric: Metric, group: UseGroup, tariffs: TariffTable[]) {
  const value = metricValue(account, metric, group, tariffs);
  if (value == null) return "—";
  if (metric === "tax_gap") return billionRupiah(value);
  if (metric === "declared" || metric === "estimated") return mm3(value, 1);
  return percent(value);
}

/** Declared and estimated use of one region as a sentence, for the route line. */
function routeLabel(account: Account) {
  return (
    `${account.region.name}: declared ${mm3(account.declared.value, 2)} Mm³, ` +
    `estimated use ${rangeMm3(account.estimate, 1)} Mm³${account.estimate_method === "regency_model" ? " (model)" : ""}`
  );
}

function exportCsv(accounts: Account[], metric: Metric, group: UseGroup, tariffs: TariffTable[]) {
  const rows = [
    ["region_id", "name", "wilayah", "metric", "value", "low", "high", "label", "estimate_method"],
    ...accounts.map((account) => {
      const value = metricValue(account, metric, group, tariffs);
      const range = metricRange(account, metric, group, tariffs);
      return [
        account.region.id,
        account.region.name,
        account.region.wilayah,
        metricLabel(metric),
        value ?? "",
        range?.low ?? "",
        range?.high ?? "",
        metric === "declared" ? account.declared.label : account.estimate.label,
        metric === "declared" ? "" : (account.estimate_method ?? ""),
      ];
    }),
  ];
  const csv = rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `aquifair-accounts-${metric}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export default function AccountsPage() {
  const { role } = useRole();
  const [year, setYear] = useState(2023);
  const [metric, setMetric] = useState<Metric>("declared");
  const [group, setGroup] = useState<UseGroup>(3);
  const [selectedId, setSelectedId] = useState("3374");
  const [showAll, setShowAll] = useState(false);

  const accountsState = useApi(`accounts-${year}-${role}`, (signal) => api.accounts(year, role, signal));
  const geoState = useApi(`geojson-${role}`, (signal) => api.regionGeoJson(role, signal));
  const tariffsState = useApi(`tariffs-${role}`, (signal) =>
    Promise.all(["A", "B", "C"].map((wilayah) => api.tariffs(wilayah, role, signal))),
  );

  const accounts = accountsState.data ?? [];
  const tariffs = tariffsState.data ?? [];
  const geo = geoState.data as RegionFeatureCollection | null;

  const values = useMemo(
    () =>
      accounts
        .map((account) => metricValue(account, metric, group, tariffs))
        .filter((value): value is number => value != null && Number.isFinite(value)),
    [accounts, metric, group, tariffs],
  );
  const maxValue = Math.max(...values, 1);
  // the bars and route lines of the list share one scale, so the widest range has to fit
  const maxHigh = Math.max(...accounts.map((account) => metricRange(account, metric, group, tariffs)?.high ?? 0), 1);
  // legend ticks in the metric's unit: bn Rp, %, or Mm³
  const legendScale = metric === "tax_gap" ? 1e9 : metric === "share" ? 1 : 1e6;

  const fills = useMemo(() => {
    const ramp = rampFor(metric);
    const result: Record<string, string> = {};
    for (const account of accounts) {
      const value = metricValue(account, metric, group, tariffs);
      if (value == null) {
        result[account.region.id] = NO_DATA;
        continue;
      }
      const ratio = maxValue > 0 ? value / maxValue : 0;
      const index = Math.min(ramp.length - 1, Math.max(0, Math.floor(ratio * ramp.length)));
      result[account.region.id] = ramp[index];
    }
    return result;
  }, [accounts, metric, group, tariffs, maxValue]);

  const ranked = useMemo(
    () =>
      [...accounts].sort((a, b) => {
        const av = metricValue(a, metric, group, tariffs);
        const bv = metricValue(b, metric, group, tariffs);
        if (av == null && bv == null) return a.region.name.localeCompare(b.region.name);
        if (av == null) return 1;
        if (bv == null) return -1;
        return bv - av;
      }),
    [accounts, metric, group, tariffs],
  );

  const withValue = ranked.filter((account) => metricValue(account, metric, group, tariffs) != null);
  const total = withValue.reduce(
    (sum, account) => sum + (metricValue(account, metric, group, tariffs) ?? 0),
    0,
  );
  const taxRanges = withValue.map((account) => metricRange(account, "tax_gap", group, tariffs));
  const taxTotal = (end: "low" | "high") => taxRanges.reduce((sum, range) => sum + (range?.[end] ?? 0), 0);
  const average = withValue.length ? total / withValue.length : null;
  const selected = accounts.find((account) => account.region.id === selectedId) ?? accounts[0];
  const selectedTax = selected ? metricRange(selected, "tax_gap", group, tariffs) : null;
  const visible = showAll ? ranked : ranked.slice(0, 10);

  const loading = accountsState.loading && !accounts.length;
  const error = accountsState.error;

  const choice = (active: boolean) =>
    cn(
      "flex h-11 items-center justify-center rounded-md border px-1 text-[15px] font-medium text-ink transition-colors xl:h-9",
      active ? "border-blue-700 bg-blue-100" : "border-line-strong bg-surface hover:bg-bg",
    );

  const ramp = (
    <div>
      <p className="text-[15px] font-semibold leading-5 text-ink">
        {metricLabel(metric)} · {metricUnit(metric)}
      </p>
      <div className="mt-2 flex overflow-hidden rounded-sm border border-line-strong">
        {rampFor(metric).map((colour) => (
          <div key={colour} className="h-3 flex-1" style={{ backgroundColor: colour }} />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[13px] leading-[18px] text-ink-3">
        <span>0</span>
        <span>{num((maxValue * 0.25) / legendScale, 1)}</span>
        <span>{num((maxValue * 0.5) / legendScale, 1)}</span>
        <span>{num((maxValue * 0.75) / legendScale, 1)}</span>
        <span>{num(maxValue / legendScale, 1)}+</span>
      </div>
    </div>
  );

  const controls = (
    <>
      <fieldset>
        <legend className="text-[15px] font-semibold text-ink">Year</legend>
        <div className="mt-2 grid grid-cols-4 gap-1.5">
          {YEARS.map((item) => (
            <button key={item} type="button" aria-pressed={item === year} onClick={() => setYear(item)} className={choice(item === year)}>
              {item}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="flex items-center gap-2 text-[15px] font-semibold text-ink">
          Map shows
          <Tip label="Map layers">
            <Terms items={METRICS.map((item) => [item.label, item.meaning])} />
          </Tip>
        </legend>
        <div className="mt-1">
          {METRICS.map((item) => (
            <label key={item.key} className="flex min-h-11 cursor-pointer items-center gap-2.5 text-[15px] font-medium leading-5 text-ink xl:min-h-9">
              <input
                type="radio"
                name="metric"
                checked={metric === item.key}
                onChange={() => setMetric(item.key)}
                className="size-[18px] shrink-0 accent-blue-700"
              />
              {item.label}
            </label>
          ))}
        </div>
      </fieldset>

      {metric === "tax_gap" && (
        <fieldset>
          <legend className="flex items-center gap-2 text-[15px] font-semibold text-ink">
            Priced as business type
            <Tip label="Business type">
              The official price rises with business risk (groups K4, K3 and K2 of Governor Regulation 7/2025). Tax is
              20% of
              that price, at the top volume tier. For Semarang City, medium risk pays Rp&nbsp;11,140 per m³.
            </Tip>
          </legend>
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {GROUPS.map((item) => (
              <button key={item.key} type="button" aria-pressed={item.key === group} onClick={() => setGroup(item.key)} className={choice(item.key === group)}>
                {item.label}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      <div className="border-t border-line pt-4 max-xl:hidden">{ramp}</div>

      <Fold title="About this data" className="mt-auto">
        <p>
          Only Semarang City has a validated estimate. The other 34 use a regency model (official population data, mapped industrial land) that is not validated, so check their gap before acting on it.
        </p>
        <p>
          Declared: Central Java energy and minerals office open data 2020–23 (CC-BY). Price: Central Java Governor Regulation 7/2025.
          Tax
          rate: Semarang City Bylaw 10/2023. Boundaries: geoBoundaries, coast OpenStreetMap.
        </p>
      </Fold>
    </>
  );

  const notice = geoState.error ? (
    <ErrorBlock message={geoState.error} retry={geoState.reload} />
  ) : selected ? (
    <div aria-live="polite" className="md:rounded-lg md:bg-surface md:p-4 md:shadow-pop">
      <div className="flex items-center gap-2">
        <h2 className="text-[17px] font-semibold leading-6 text-ink">{selected.region.name}</h2>
        <CodeTag>Area {selected.region.wilayah}</CodeTag>
      </div>
      {selected.estimate.high != null && (
        <RouteLine
          className="mt-3"
          declared={selected.declared.value}
          low={selected.estimate.low}
          high={selected.estimate.high}
          max={selected.estimate.high}
          label={routeLabel(selected)}
        />
      )}
      <dl className="mt-3 space-y-1 text-[15px] leading-5">
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-ink-2">Declared {selected.year}</dt>
          <dd className="font-semibold text-ink">
            {selected.declared.value == null ? "—" : `${mm3(selected.declared.value, 2)} Mm³`}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-ink-2">Estimated use{selected.estimate_method === "regency_model" ? " (model)" : ""}</dt>
          <dd className="font-semibold text-blue-700">{rangeMm3(selected.estimate, 1)} Mm³</dd>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-ink-2">Tax gap</dt>
          <dd className="font-semibold text-gap-ink">
            {selectedTax ? `${taxGapText(selectedTax.low, selectedTax.high)}/yr` : "not estimated"}
          </dd>
        </div>
      </dl>
      <Link
        href={`/accounts/${selected.region.id}`}
        className="mt-1 inline-flex min-h-11 items-center gap-1.5 font-semibold text-blue-700 hover:underline md:-mb-2"
      >
        Open account <ArrowRight size={17} />
      </Link>
    </div>
  ) : null;

  const legend = (
    <div className="space-y-3 md:rounded-lg md:bg-surface md:p-3.5 md:shadow-pop">
      <div className="xl:hidden">{ramp}</div>
      {metric === "declared" ? (
        <div className="flex items-center gap-2 text-[14px] leading-5 text-ink-2">
          <LabelBadge label="OFFICIAL" /> All 35 areas
        </div>
      ) : (
        <>
          <div className="flex items-center gap-2 text-[14px] leading-5 text-ink-2">
            <LabelBadge label="TESTED" /> Semarang City
          </div>
          <div className="flex items-center gap-2 text-[14px] leading-5 text-ink-2">
            <LabelBadge label="UNVALIDATED" /> The other 34
          </div>
        </>
      )}
    </div>
  );

  return (
    <MapWorkspace
      title="Groundwater accounts"
      intro="How much water was declared, and how much was probably used."
      controlsLabel="Year and map"
      controls={controls}
      map={
        <RegionMap data={geo} failed={geoState.error != null} fills={fills} selectedId={selected?.region.id} onSelect={setSelectedId} className="h-full" />
      }
      notice={notice}
      legend={legend}
    >
      <div className="border-b border-line px-4 pb-4 pt-5 md:px-5">
        <h2 className="text-[20px] font-semibold leading-6 text-ink">
          {metric === "tax_gap" ? "Tax at stake" : metricLabel(metric)}
        </h2>
        <p className="mt-1 text-[15px] leading-5 text-ink-3">
          {!accounts.length
            ? null
            : withValue.length === accounts.length
            ? `All 35 regencies and cities, ${year}`
            : `${withValue.length} of ${accounts.length} regencies and cities, ${year}`}
        </p>
        <p className="mt-3 flex flex-wrap items-baseline gap-x-2 text-[15px] text-ink-2">
          <span className={cn("text-[30px] font-semibold leading-9", metric === "tax_gap" ? "text-gap-ink" : "text-ink")}>
            {metric === "tax_gap"
              ? withValue.length
                ? taxGapText(taxTotal("low"), taxTotal("high"))
                : "—"
              : metric === "share"
                ? percent(average)
                : `${mm3(withValue.length ? total : null, 1)} Mm³`}
          </span>
          {metric === "tax_gap" ? "per year" : metric === "share" ? "reported on average" : "per year"}
        </p>
        {metric === "estimated" && (
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[14px] leading-5 text-ink-2">
            <li className="flex items-center gap-1.5">
              <span className="size-3 rounded-full bg-navy-900" /> Declared
            </li>
            <li className="flex items-center gap-1.5">
              <span className="w-5 border-t-[3px] border-dashed border-gap" /> Not declared
            </li>
            <li className="flex items-center gap-1.5">
              <span className="h-[5px] w-5 bg-blue-700" /> Estimated
            </li>
          </ul>
        )}
      </div>

      <div className="min-h-0 flex-1 px-4 md:overflow-y-auto md:px-5">
        {loading && (
          <div className="py-4">
            <LoadingBlock label="Loading accounts…" />
          </div>
        )}
        {error && (
          <div className="py-4">
            <ErrorBlock message={error} retry={accountsState.reload} />
          </div>
        )}
        {!loading && !error && (
          <>
            <p className="flex justify-between gap-3 border-b border-line-strong py-2.5 text-[14px] font-semibold leading-5 text-ink-3">
              <span>Regency / city</span>
              <span>
                {metric === "tax_gap"
                  ? `Rp/yr, ${GROUPS.find((item) => item.key === group)?.label.toLowerCase()} price`
                  : metricUnit(metric)}
              </span>
            </p>
            <ol>
              {visible.map((account, index) => {
                const value = metricValue(account, metric, group, tariffs);
                const range = metricRange(account, metric, group, tariffs);
                return (
                  <li key={account.region.id} className="border-b border-line last:border-b-0">
                    <Link
                      href={`/accounts/${account.region.id}`}
                      className={cn(
                        "-mx-2 flex items-start gap-2 rounded-md px-2 py-3",
                        account.region.id === selected?.region.id ? "bg-blue-50" : "hover:bg-bg",
                      )}
                    >
                      <span className="w-6 shrink-0 text-[14px] leading-6 text-ink-3">{index + 1}</span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline gap-2">
                          <span className="min-w-0 flex-1 text-[16px] font-semibold leading-6 text-ink">{account.region.name}</span>
                          <span className={cn("shrink-0 text-[16px] font-semibold leading-6", metric === "tax_gap" ? "text-gap-ink" : "text-ink")}>
                            {valueText(account, metric, group, tariffs)}
                          </span>
                        </span>
                        <span className="block text-[14px] leading-5 text-ink-3">
                          Area {account.region.wilayah}
                          {value == null && metric !== "declared" && " · not estimated"}
                          {value != null && metric !== "declared" && account.estimate_method === "regency_model" && (
                            <span className="font-medium text-amber-800"> · not validated</span>
                          )}
                        </span>
                        {metric === "estimated" && range && account.declared.value != null ? (
                          <RouteLine
                            className="mt-1.5"
                            declared={account.declared.value}
                            low={range.low}
                            high={range.high}
                            max={maxHigh}
                            label={routeLabel(account)}
                          />
                        ) : range && range.high > 0 ? (
                          <RangeBar
                            low={range.low}
                            high={range.high}
                            ceiling={maxHigh}
                            tone={metric === "tax_gap" ? "gap" : metric === "declared" ? "navy" : "blue"}
                            className="mt-2"
                          />
                        ) : null}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          </>
        )}
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 md:px-5">
        <button
          type="button"
          aria-expanded={showAll}
          onClick={() => setShowAll((value) => !value)}
          className="inline-flex min-h-11 items-center gap-1 font-semibold text-blue-700 hover:underline md:min-h-9"
        >
          {showAll ? "Show top 10" : "Show all 35"}
          <ChevronDown size={17} className={cn(showAll && "rotate-180")} />
        </button>
        <Button icon={<Download size={17} />} disabled={!accounts.length} onClick={() => exportCsv(accounts, metric, group, tariffs)}>
          Export table
        </Button>
      </div>
    </MapWorkspace>
  );
}
