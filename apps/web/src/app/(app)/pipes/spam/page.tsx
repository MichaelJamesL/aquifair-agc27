"use client";

import Link from "next/link";
import { useMemo, type ReactNode } from "react";
import { AlertTriangle, ArrowRight } from "lucide-react";
import { api } from "@/lib/api";
import { mm3, num } from "@/lib/format";
import { useApi } from "@/lib/use-api";
import { useRole } from "@/components/neraca/role-context";
import { OverlayMap, type OverlayLayer } from "@/components/neraca/overlay-map";
import {
  Badge,
  Card,
  ErrorBlock,
  InfoNote,
  LoadingBlock,
  checkTone,
} from "@/components/neraca/ui";

const SERVED = ["West Semarang", "Tugu", "Ngaliyan"];
const PLACEBO = ["Genuk", "Pedurungan", "Gayamsari"];
const SERVED_COLOUR = "#2b70c4";
const PLACEBO_COLOUR = "#93a3b8";
const BOUNDS: [[number, number], [number, number]] = [
  [110.27, -7.15],
  [110.52, -6.92],
];

const CITIES = [
  {
    city: "Bangkok",
    fact: "Charge + pipes + ban where pipes exist. Sinking down to about 0–1 cm/yr.",
  },
  {
    city: "Ho Chi Minh City",
    fact: "716,581 → 252,528 m³/day by end 2024 as SAWACO sealed wells.",
  },
  {
    city: "Jakarta",
    fact: "Governor Regulation 93/2021 bans groundwater for large buildings in nine zones and 12 road segments from Aug 2023.",
  },
];

const CAVEATS = [
  "Clay in the west is thinner (about 20 m), so there is less room to slow.",
  "Connections ramped up from 2022 to 2024, not on one date.",
  "We do not know if new customers used groundwater before.",
];

function signed(value: number | null | undefined, digits = 1) {
  if (value == null) return "—";
  return `${value > 0 ? "+" : ""}${num(value, digits)}`;
}

function Fact({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-6 py-2.5 text-[15px] leading-[21px]">
      <dt className="shrink-0 text-ink-3">{label}</dt>
      <dd className="text-right font-medium text-ink">{value}</dd>
    </div>
  );
}

export default function SpamTestPage() {
  const { role } = useRole();
  const spamState = useApi(`spam-test-${role}`, (signal) => api.spamTest(role, signal));
  const periodsState = useApi(`pipe-periods-${role}`, (signal) =>
    api.pipePeriods(role, signal),
  );
  const coverageState = useApi("map-pdam-coverage", (signal) => api.pdamCoverage(signal));
  const overlays = useMemo<OverlayLayer[]>(() => {
    const features = (coverageState.data?.geojson.features ?? [])
      .filter((feature) => feature.properties.regency === "Semarang City")
      .map((feature) => ({
        ...feature,
        properties: {
          ...feature.properties,
          group: SERVED.includes(feature.properties.kecamatan)
            ? "served"
            : PLACEBO.includes(feature.properties.kecamatan)
              ? "placebo"
              : "other",
        },
      }));
    return [
      {
        id: "kecamatan",
        data: { type: "FeatureCollection", features } as GeoJSON.FeatureCollection,
        layers: [
          {
            id: "kecamatan-fill",
            type: "fill",
            paint: {
              "fill-color": ["match", ["get", "group"], "served", SERVED_COLOUR, "placebo", PLACEBO_COLOUR, "#ffffff"] as never,
              "fill-opacity": 0.6,
            },
          },
          { id: "kecamatan-line", type: "line", paint: { "line-color": "#0b1f4b", "line-width": 0.7 } },
        ],
      },
    ];
  }, [coverageState.data]);

  const spam = spamState.data;
  const periods = periodsState.data ?? [];
  const fast2018 = periods.find((period) => period.key === "2018_22")?.fast_mm_yr;
  const fast2023 = periods.find((period) => period.key === "2023_26")?.fast_mm_yr;
  const designMm3 =
    spam?.design_capacity_lps == null
      ? null
      : (spam.design_capacity_lps * 31_536) / 1_000_000;
  const absorbedText =
    spam?.uptake_lps_2024_01 == null && spam?.uptake_m3_yr_2024 == null
      ? "—"
      : `${spam?.uptake_lps_2024_01 == null ? "—" : `${num(spam.uptake_lps_2024_01)} L/s`} · ${
          spam?.uptake_m3_yr_2024 == null
            ? "—"
            : `about ${mm3(spam.uptake_m3_yr_2024, 0)} Mm³/yr`
        }`;
  const connectionsText =
    spam?.connections_actual_2024_09 == null && spam?.connections_target == null
      ? "—"
      : `${spam?.connections_actual_2024_09 == null ? "—" : `${num(spam.connections_actual_2024_09)} now`} · ${
          spam?.connections_target == null
            ? "—"
            : `${num(spam.connections_target)} target`
        }`;
  const statusLabel = spam ? spam.status.replaceAll("_", " ") : "—";
  const rates = [
    { area: "Service area", cells: spam?.served_cells, mean: spam?.served_mean_mm_yr },
    { area: "All other cells (raw)", cells: null, mean: spam?.control_mean_mm_yr },
  ].map((row) => ({ ...row, before: row.mean?.["2018_22"] ?? null, after: row.mean?.["2023_26"] ?? null }));

  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 py-6 md:px-8 md:py-8">
      <h1 className="text-[28px] font-semibold leading-9 text-ink md:text-[32px] md:leading-10">
        Did sinking slow where pipe water arrived?
      </h1>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Badge tone="blue">Pre-registered</Badge>
        <Badge tone={checkTone(spam?.status)}>
          {spam?.status === "not_run" ? "Result pending" : `Result: ${spam?.status ?? (spamState.error ? "—" : "…")}`}
        </Badge>
      </div>
      <p className="mt-3 max-w-[560px] text-[16px] leading-6 text-ink-2">
        West Semarang SPAM brought reservoir water to the west of the city from
        January 2024. If pipes replace pumps, sinking there should slow more than in
        similar places without new supply.
      </p>
      <p className="mt-2 text-[14px] leading-5 text-ink-3 [overflow-wrap:anywhere]">
        Test status: {statusLabel}
        {spam?.run_date ? ` · run ${spam.run_date} under the pre-registration` : ""}
        {spam?.preregistration ? ` (${spam.preregistration})` : ""}
      </p>
      <Link
        href="/methods#tests"
        className="mt-1 inline-flex min-h-11 items-center gap-1.5 font-semibold text-blue-700 hover:underline"
      >
        Read the protocol <ArrowRight size={17} />
      </Link>

      <div className="mt-4 grid gap-x-8 gap-y-8 lg:grid-cols-2">
        <Card>
          <h2 className="text-[20px] font-semibold leading-6 text-ink">The test: difference in differences</h2>
          <p className="mt-1 text-[15px] leading-5 text-ink-3">
            Change in sinking rate, 2023–26 minus 2018–22, mm/yr
          </p>

          {spamState.error ? (
            <div className="mt-4">
              <ErrorBlock message={spamState.error} retry={spamState.reload} />
            </div>
          ) : !spam ? (
            <div className="mt-4">
              <LoadingBlock />
            </div>
          ) : (
            <>
              <table className="mt-3 w-full text-[15px] leading-5">
                <thead>
                  <tr className="border-b border-line-strong text-right text-[14px] text-ink-3">
                    <th scope="col" className="py-2 text-left font-semibold">Area</th>
                    <th scope="col" className="py-2 pl-2 font-semibold">2018–22</th>
                    <th scope="col" className="py-2 pl-2 font-semibold">2023–26</th>
                    <th scope="col" className="py-2 pl-2 font-semibold">Change Δ</th>
                  </tr>
                </thead>
                <tbody>
                  {rates.map((row) => (
                    <tr key={row.area} className="border-b border-line text-right text-ink">
                      <th scope="row" className="py-2.5 text-left font-medium">
                        {row.area}
                        {row.cells != null && (
                          <span className="block text-[14px] font-normal text-ink-3">{num(row.cells)} cells</span>
                        )}
                      </th>
                      <td className="py-2.5 pl-2">{num(row.before, 1)}</td>
                      <td className="py-2.5 pl-2">{num(row.after, 1)}</td>
                      <td className="py-2.5 pl-2 text-[20px] font-semibold">
                        {signed(row.before == null || row.after == null ? null : row.after - row.before)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="mt-5 flex items-baseline justify-between gap-4">
                <p className="text-[16px] font-semibold leading-[22px] text-ink">
                  Effect of pipes, matched on clay × built-up
                </p>
                <p className="shrink-0 text-[24px] font-semibold leading-7 text-ink">
                  {signed(spam.delta_mm_yr)} <span className="text-[15px] font-normal text-ink-2">mm/yr</span>
                </p>
              </div>
              <dl className="mt-2 divide-y divide-line border-y border-line">
                <Fact
                  label="shift null 5–95 %"
                  value={`${signed(spam.shift_null_p05)} to ${signed(spam.shift_null_p95)}`}
                />
                <Fact label="p (slowdown)" value={num(spam.p_lower, 2)} />
                <Fact
                  label="Placebo years"
                  value={`${signed(spam.placebo_years_delta_mm_yr)} · ${spam.placebo_year_clean ? "clean" : "not clean"}`}
                />
                <Fact
                  label="Placebo area"
                  value={`${signed(spam.placebo_area_delta_mm_yr)} · ${spam.placebo_area_clean ? "clean" : "not clean"}`}
                />
              </dl>
              <p className="mt-3 text-[15px] leading-[22px] text-ink-2">
                Positive control (V8): {spam.positive_control_passed ? "passed" : "failed"} ·{" "}
                {signed(spam.positive_control_delta_mm_yr, 2)} mm/yr vs null 5th percentile{" "}
                {signed(spam.positive_control_null_p05, 2)}. {spam.positive_control_note}
              </p>
              <InfoNote tone="amber" icon={<AlertTriangle size={18} />} className="mt-4">
                <p className="text-[15px] font-semibold">What the app concludes</p>
                <p className="mt-0.5 text-[15px] leading-[22px]">
                  {spam.outcome_wording ??
                    "The West Semarang SPAM before/after test has not been run. The app shows the design and the data on disk, but makes no claim."}
                </p>
              </InfoNote>
            </>
          )}
          <p className="mt-4 text-[15px] leading-[22px] text-ink-2">
            Already seen city-wide: the fastest-sinking areas slowed from{" "}
            {fast2018 == null ? "103" : num(fast2018, 0)} to{" "}
            {fast2023 == null ? "89" : num(fast2023, 0)} mm/yr. The cause is open.
          </p>
        </Card>

        <Card padded={false} className="flex flex-col overflow-hidden">
          <div className="p-4 md:px-5">
            <h2 className="text-[20px] font-semibold leading-6 text-ink">Semarang City districts</h2>
            <p className="mt-1 text-[15px] leading-5 text-ink-3">Served in the west, placebo area in the east</p>
          </div>
          <div className="h-[340px] border-y border-line bg-sea md:h-[420px] lg:h-auto lg:min-h-[420px] lg:flex-1">
            <OverlayMap overlays={overlays} bounds={BOUNDS} />
          </div>
          <div className="p-4 text-[14px] leading-5 text-ink-2 md:px-5">
            {coverageState.error && (
              <div className="mb-3">
                <ErrorBlock message={coverageState.error} retry={coverageState.reload} />
              </div>
            )}
            <ul className="space-y-1.5">
              {[
                { colour: SERVED_COLOUR, text: "Service area: Tugu, West Semarang, Ngaliyan" },
                { colour: PLACEBO_COLOUR, text: "Placebo area: Genuk, Pedurungan, Gayamsari" },
              ].map((item) => (
                <li key={item.text} className="flex items-center gap-2">
                  <span className="size-3.5 shrink-0 rounded-sm border border-navy-900" style={{ backgroundColor: item.colour }} />
                  {item.text}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-ink-3">
              The SPAM service map is not public, so the three districts named by the government
              stand in for it (risk R4). Controls are all other 200 m cells with similar clay and
              built-up share.
            </p>
          </div>
        </Card>

        <div className="space-y-6">
          <section>
            <h2 className="text-[20px] font-semibold leading-6 text-ink">If the west slowed more</h2>
            <p className="mt-1.5 text-[16px] leading-6 text-ink-2">
              Pipes help locally. Put new pipes where the priority map ranks highest.
            </p>
          </section>
          <section>
            <h2 className="text-[20px] font-semibold leading-6 text-ink">If there is no difference</h2>
            <p className="mt-1.5 text-[16px] leading-6 text-ink-2">
              Pressure loss is regional, so the benefit spreads across the aquifer.
              Rank pipes by volume replaced, not by place.
            </p>
          </section>
          <section>
            <h2 className="text-[20px] font-semibold leading-6 text-ink">Caveats written down before the run</h2>
            <ul className="mt-1.5 list-disc space-y-1.5 pl-5 text-[16px] leading-6 text-ink-2 marker:text-ink-3">
              {CAVEATS.map((caveat) => (
                <li key={caveat}>{caveat}</li>
              ))}
            </ul>
          </section>
        </div>

        <div className="space-y-8">
          <section>
            <h2 className="text-[20px] font-semibold leading-6 text-ink">{spam?.name ?? "West Semarang SPAM"}</h2>
            <dl className="mt-2 divide-y divide-line border-t border-line-strong">
              <Fact label="Source" value="Jatibarang reservoir, surface water" />
              <Fact
                label="Design capacity"
                value={
                  designMm3 == null
                    ? "—"
                    : `${num(spam?.design_capacity_lps)} L/s · ${num(designMm3, 1)} Mm³/yr`
                }
              />
              <Fact label="Absorbed, Jan 2024" value={absorbedText} />
              <Fact label="Connections" value={connectionsText} />
              <Fact label="Scale" value="About 2× the city’s declared groundwater" />
            </dl>
          </section>
          <section>
            <h2 className="text-[20px] font-semibold leading-6 text-ink">Cities that swapped pumps for pipes</h2>
            <dl className="mt-2 divide-y divide-line border-t border-line-strong">
              {CITIES.map((item) => (
                <div key={item.city} className="gap-4 py-2.5 text-[15px] leading-[22px] sm:grid sm:grid-cols-[132px_minmax(0,1fr)]">
                  <dt className="font-medium text-ink">{item.city}</dt>
                  <dd className="text-ink-2">{item.fact}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-2 text-[14px] leading-5 text-ink-3">
              Comparators only. None is used as evidence for Semarang.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
