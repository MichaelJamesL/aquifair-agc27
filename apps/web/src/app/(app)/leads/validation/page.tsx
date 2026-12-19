"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft, ArrowRight, Lock } from "lucide-react";
import type { HitRate, ValidationCheck } from "@/lib/api";
import { api } from "@/lib/api";
import { num, percent } from "@/lib/format";
import { useApi } from "@/lib/use-api";
import { useRole } from "@/components/neraca/role-context";
import { Fold, Terms, Tip } from "@/components/neraca/help";
import { Badge, Button, ErrorBlock, LoadingBlock, SectionTitle, checkText, checkTone, cn } from "@/components/neraca/ui";

const CLASS_ROWS = [
  { key: "factory", label: "Factory" },
  { key: "hotel", label: "Hotel" },
  { key: "mall", label: "Mall" },
  { key: "hospital", label: "Hospital" },
] as const;

const VISIT_LEGEND = [
  { label: "Unregistered well", colour: "bg-gap" },
  { label: "Registered or on piped water", colour: "bg-navy-800" },
  { label: "No well", colour: "bg-line-strong" },
  { label: "Not visited", colour: "bg-subtle" },
];

const HIT_COLUMNS = ["Leads", "Visited", "Unregistered", "Reg. / piped", "No well", "90% interval", "Hit rate"];

const ARIZONA_ROWS = [
  { label: "Truth", value: "ADWR Wells 55: install (else approval) date and location" },
  { label: "Signal", value: "IO land cover turns to built in year t (2018–2021), 1,000 m² to 25 ha" },
  { label: "Null", value: "Existing built sites, matched on built share within 1 km" },
  { label: "Pass", value: "At least 1.5× the null share, p < 0.05" },
];

const PANEL = "-mx-4 border-y border-line bg-surface md:mx-0 md:rounded-xl md:border";

function classRow(label: string, key: string, hits: HitRate[], leads: number) {
  const hit = hits.find((item) => item.lead_class.toLowerCase() === key);
  const visits = hit?.visits ?? 0;
  const unregistered = hit?.unregistered ?? 0;
  const confirmed = hit?.confirmed_water_user ?? 0;
  return {
    label,
    leads,
    visits,
    unregistered,
    confirmed,
    noWell: visits - unregistered - confirmed,
    rate: hit?.unregistered_rate == null ? null : hit.unregistered_rate * 100,
    interval:
      hit?.interval_90_low == null || hit.interval_90_high == null
        ? "—"
        : `${Math.round(hit.interval_90_low * 100)}–${Math.round(hit.interval_90_high * 100)}%`,
  };
}

function HitRow({ name, cells, total = false }: { name: string; cells: string[]; total?: boolean }) {
  return (
    <tr className={cn("border-t border-line max-md:relative max-md:grid max-md:grid-cols-3 max-md:gap-x-3 max-md:gap-y-2 max-md:px-4 max-md:py-3", total && "bg-bg")}>
      <th scope="row" className="text-left font-semibold text-ink max-md:col-span-3 max-md:text-[16px] md:py-3 md:pl-5">
        {name}
      </th>
      {cells.map((cell, index) => {
        const rate = index === cells.length - 1;
        return (
          <td
            key={HIT_COLUMNS[index]}
            className={cn(
              "md:py-3 md:pl-3 md:text-right md:last:pr-5",
              total && "font-semibold",
              rate && "font-semibold max-md:absolute max-md:right-4 max-md:top-3",
              rate && cell !== "—" ? "text-blue-700" : "text-ink",
            )}
          >
            <span className={cn("text-[13px] font-normal leading-[18px] text-ink-3 md:hidden", rate ? "mr-2" : "block")}>
              {HIT_COLUMNS[index]}
            </span>
            {cell}
          </td>
        );
      })}
    </tr>
  );
}

/** One question, the test's verdict, the figure behind it, and the method for those who open it. */
function Verdict({ check, question, finding, children }: { check?: ValidationCheck; question: string; finding: ReactNode; children?: ReactNode }) {
  return (
    <section className="border-line px-4 pt-5 max-lg:[&+&]:border-t md:px-5 lg:[&+&]:border-l">
      <h3 className="text-[17px] font-semibold leading-6 text-ink">{question}</h3>
      {check && (
        <>
          <div className="mt-2 space-y-1.5 text-[15px] leading-[22px] text-ink-2">
            <Badge tone={checkTone(check.result)}>{checkText(check.result)}</Badge>
            {check.status === "done" && <p>{finding}</p>}
          </div>
          <Fold title="Test details" className="mt-4">
            <p>
              <span className="font-semibold text-ink">Pass mark ({check.code}). </span>
              {check.pass_mark}
            </p>
            {check.detail && <p>{check.detail}</p>}
            {children}
          </Fold>
        </>
      )}
    </section>
  );
}

export default function LeadsValidationPage() {
  const { role, setRole } = useRole();
  const isInspector = role === "inspector";

  const validationState = useApi(`validation-${role}`, (signal) =>
    api.validation(role, signal),
  );
  const hitRateState = useApi(`hit-rate-${role}`, (signal) =>
    // null, not []: useApi keeps this value after a role switch, and [] would read as "no visits"
    isInspector ? api.hitRate(role, signal) : Promise.resolve(null),
  );
  const summaryState = useApi("leads-public-summary", (signal) => api.leadSummary(signal));

  const checks = validationState.data ?? [];
  const byCode = Object.fromEntries(checks.map((check) => [check.code, check]));
  const hits = isInspector ? (hitRateState.data ?? []) : [];
  const leadCounts: Record<string, number> = {};
  for (const row of summaryState.data?.items ?? []) {
    for (const [key, value] of Object.entries(row.by_use_class)) leadCounts[key] = (leadCounts[key] ?? 0) + value;
  }
  const totalLeads = Object.values(leadCounts).reduce((sum, value) => sum + value, 0);
  const rows = CLASS_ROWS.map((item) => classRow(item.label, item.key, hits, leadCounts[item.key] ?? 0));
  const totalVisits = rows.reduce((sum, row) => sum + row.visits, 0);
  const totalUnregistered = rows.reduce((sum, row) => sum + row.unregistered, 0);
  const totalConfirmed = rows.reduce((sum, row) => sum + row.confirmed, 0);
  const hitsLoaded = isInspector && hitRateState.data !== null;
  /** Visit figures stay a dash until they are loaded; a zero would read as a finding. */
  const visitFigure = (value: number) => (hitsLoaded ? num(value) : "—");
  const leadFigure = (value: number) => (summaryState.data ? num(value) : "—");
  const totalRate = totalVisits > 0 ? (100 * totalUnregistered) / totalVisits : null;

  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 py-6 md:px-8 md:py-8">
      <Link href="/leads" className="inline-flex min-h-11 items-center gap-1.5 text-[14px] font-semibold text-blue-700 hover:underline md:min-h-0">
        <ArrowLeft size={17} /> All leads
      </Link>
      <h1 className="mt-2 text-[28px] font-semibold leading-8 text-ink md:mt-4 md:text-[32px] md:leading-10">
        How good are the leads?
      </h1>
      <p className="mt-1 text-[16px] leading-6 text-ink-2">
        Not proven yet. {hitsLoaded && totalVisits > 0 ? "Field visits have started." : "Field visits will decide."}
      </p>

      {summaryState.error && (
        <div className="mt-5">
          <ErrorBlock message={summaryState.error} retry={summaryState.reload} />
        </div>
      )}
      {isInspector && hitRateState.error && (
        <div className="mt-5">
          <ErrorBlock message={hitRateState.error} retry={hitRateState.reload} />
        </div>
      )}

      <section className={cn(PANEL, "mt-6")}>
        <h2 className="px-4 pt-5 text-[20px] font-semibold leading-6 text-ink md:px-5">What the tests say</h2>
        {validationState.loading && !checks.length ? (
          <div className="p-4 md:p-5">
            <LoadingBlock label="Loading the tests…" />
          </div>
        ) : validationState.error ? (
          <div className="p-4 md:p-5">
            <ErrorBlock message={validationState.error} retry={validationState.reload} />
          </div>
        ) : (
          <div className="grid lg:grid-cols-2">
            {/* shortcut: both findings restate the API's `detail` text; reword them if V4 or V5 is run again */}
            <Verdict
              check={byCode.V5}
              question="Semarang: are leads near permitted wells?"
              finding="25% are, against 14% of similar new buildings. With 20 buildings that could be chance."
            />
            <Verdict
              check={byCode.V4}
              question="Arizona: do new buildings bring new wells?"
              finding="1.38× as often as near existing buildings. The pass mark was 1.5×."
            >
              <dl>
                {ARIZONA_ROWS.map((row) => (
                  <div key={row.label} className="grid grid-cols-[60px_minmax(0,1fr)] gap-3 border-t border-line py-2">
                    <dt className="font-semibold text-ink">{row.label}</dt>
                    <dd>{row.value}</dd>
                  </div>
                ))}
              </dl>
            </Verdict>
          </div>
        )}
        <div className="border-t border-line px-4 py-1 md:px-5">
          <Link href="/methods#tests" className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-blue-700 hover:underline">
            All tests <ArrowRight size={17} />
          </Link>
        </div>
      </section>

      {!isInspector ? (
        <section className={cn(PANEL, "mt-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-4 md:px-5")}>
          <div>
            <h2 className="text-[20px] font-semibold leading-6 text-ink">What the visits found</h2>
            <p className="mt-1 flex items-center gap-2 text-[15px] leading-5 text-ink-2">
              <Lock size={16} className="shrink-0 text-ink-3" /> Shown to inspectors only
            </p>
          </div>
          <Button variant="primary" size="md" onClick={() => setRole("inspector")}>
            Switch to inspector
          </Button>
        </section>
      ) : (
      <section className={cn(PANEL, "mt-5")}>
        <div className="px-4 pb-4 pt-5 md:px-5">
          <SectionTitle>
            <span className="inline-flex items-center gap-2">
              What the visits found
              <Tip label="Hit rate">
                <Terms
                  items={[
                    ["Hit rate", "Unregistered wells found, divided by sites visited. A class with no visits shows a dash."],
                    ["90% interval", "Where the true rate probably lies (Wilson). Wide while few sites are visited."],
                  ]}
                />
              </Tip>
            </span>
          </SectionTitle>
          {isInspector && hitRateState.loading && !hitRateState.data && (
            <p role="status" className="mt-2 text-[14px] leading-5 text-ink-3">
              Loading field visits…
            </p>
          )}
        </div>

        <table className="w-full text-[15px] leading-5 max-md:block">
          <thead className="max-md:sr-only">
            <tr className="border-t border-line text-right text-[14px] text-ink-3">
              <th scope="col" className="py-2.5 pl-5 text-left font-semibold">Class</th>
              {HIT_COLUMNS.map((column) => (
                <th key={column} scope="col" className="py-2.5 pl-3 font-semibold last:pr-5">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="max-md:block">
            {rows.map((row) => (
              <HitRow
                key={row.label}
                name={row.label}
                cells={[
                  leadFigure(row.leads),
                  visitFigure(row.visits),
                  visitFigure(row.unregistered),
                  visitFigure(row.confirmed),
                  visitFigure(row.noWell),
                  row.interval,
                  percent(row.rate),
                ]}
              />
            ))}
            <HitRow
              total
              name="All"
              cells={[
                leadFigure(totalLeads),
                visitFigure(totalVisits),
                visitFigure(totalUnregistered),
                visitFigure(totalConfirmed),
                visitFigure(totalVisits - totalUnregistered - totalConfirmed),
                "—",
                percent(totalRate),
              ]}
            />
          </tbody>
        </table>

        <div className="border-t border-line px-4 py-5 md:px-5">
            <h3 className="text-[16px] font-semibold leading-6 text-ink">Visits so far</h3>
            <div className="mt-2 space-y-2">
              {rows.map((row) => {
                const share = (count: number) => `${(100 * count) / Math.max(row.leads, row.visits, 1)}%`;
                return (
                  <div key={row.label} className="flex items-center gap-3 text-[14px] leading-5 text-ink-2">
                    <span className="w-16 shrink-0">{row.label}</span>
                    <div className="flex h-4 flex-1 overflow-hidden rounded-sm bg-subtle">
                      <div className="bg-gap" style={{ width: share(row.unregistered) }} />
                      <div className="bg-navy-800" style={{ width: share(row.confirmed) }} />
                      <div className="bg-line-strong" style={{ width: share(row.noWell) }} />
                    </div>
                  </div>
                );
              })}
            </div>
            <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[14px] leading-5 text-ink-2">
              {VISIT_LEGEND.map((item) => (
                <li key={item.label} className="flex items-center gap-1.5">
                  <span className={cn("size-3.5 shrink-0 rounded-sm", item.colour)} />
                  {item.label}
                </li>
              ))}
            </ul>
        </div>
      </section>
      )}

      <Fold title="What is not a lead" className="mt-6">
        <p>Sites that already had their own supply before 2022. The accounts cover them as declared volume.</p>
        <p>
          The water utility's network map is not public. Until it shares coverage per village, the piped-water filter uses
          coverage per
          district (Statistics Indonesia 2024, Demak open-data portal 2025).
        </p>
      </Fold>
    </div>
  );
}
