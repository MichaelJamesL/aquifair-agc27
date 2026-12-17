"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, Download, FileSearch, Info } from "lucide-react";
import type { HitRate } from "@/lib/api";
import { api } from "@/lib/api";
import { num, percent } from "@/lib/format";
import { useApi } from "@/lib/use-api";
import { useRole } from "@/components/neraca/role-context";
import { Badge, Button, CodeTag, ErrorBlock, InfoNote, LoadingBlock, SectionTitle, cn, checkTone } from "@/components/neraca/ui";

const CLASS_ROWS = [
  { key: "factory", label: "Factory" },
  { key: "hotel", label: "Hotel" },
  { key: "mall", label: "Mall" },
  { key: "hospital", label: "Hospital" },
] as const;

const VISIT_LEGEND = [
  { label: "Unregistered well", colour: "bg-gap" },
  { label: "Registered or on PDAM", colour: "bg-navy-800" },
  { label: "No well", colour: "bg-line-strong" },
  { label: "Not visited", colour: "bg-subtle" },
];

const HIT_COLUMNS = ["Leads", "Visited", "Unregistered", "Reg. / PDAM", "No well", "90% interval", "Hit rate"];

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

function Count({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div>
      <dt className="text-[15px] font-medium leading-5 text-ink-2">{label}</dt>
      <dd>
        <span className="mt-1 block text-[28px] font-semibold leading-8 text-ink">{value}</span>
        <span className="block text-[14px] leading-5 text-ink-3">{sub}</span>
      </dd>
    </div>
  );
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

function ResultNote({ title, badges, children }: { title: string; badges: ReactNode; children: ReactNode }) {
  return (
    <section className="border-line px-4 py-5 text-[15px] leading-[22px] text-ink-2 max-lg:[&+&]:border-t md:px-5 lg:[&+&]:border-l">
      <h2 className="text-[20px] font-semibold leading-6 text-ink">{title}</h2>
      <div className="mt-2.5 flex flex-wrap gap-1.5 empty:hidden">{badges}</div>
      <div className="mt-3 space-y-3">{children}</div>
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
      <div className="flex flex-col gap-x-8 gap-y-4 md:flex-row md:items-start md:justify-between">
        <div>
          <h1 className="text-[28px] font-semibold leading-8 text-ink md:text-[32px] md:leading-10">
            How good are the leads?
          </h1>
          <p className="mt-2 max-w-[70ch] text-[16px] leading-6 text-ink-2">
            Every visit is recorded. Site by site this builds the registry no open source has, and
            the hit rate shows which lead classes deserve a visit first.
          </p>
        </div>
        <div className="shrink-0 md:w-[240px] md:text-right">
          <Button size="md" icon={<Download size={18} />} disabled aria-describedby="export-reason">
            Export registry
          </Button>
          {hitsLoaded && totalVisits === 0 && (
            <p id="export-reason" className="mt-1.5 text-[14px] leading-5 text-ink-3">
              No visit has been recorded, so there is no registry to export.
            </p>
          )}
        </div>
      </div>

      {!isInspector && (
        <InfoNote tone="amber" className="mt-5 max-w-[820px]" icon={<Info size={18} />}>
          Field visits and hit rates are inspector-only, so this page shows the public counts and
          stays empty.
          <span className="block">
            <button type="button" className="font-semibold underline max-md:min-h-11" onClick={() => setRole("inspector")}>
              Switch to inspector
            </button>{" "}
            to load them.
          </span>
        </InfoNote>
      )}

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

      <dl className="mt-6 grid grid-cols-2 gap-x-4 gap-y-5 border-t border-line-strong pt-4 md:grid-cols-4">
        <Count label="Leads issued" value={leadFigure(totalLeads)} sub="Passed all four filters" />
        <Count label="Visited" value={visitFigure(totalVisits)} sub={isInspector ? "Field visits recorded" : "Inspector only"} />
        <Count label="Unregistered wells" value={visitFigure(totalUnregistered)} sub="Found on a visit" />
        <Count label="Hit rate" value={percent(totalRate)} sub="Unregistered ÷ visited" />
      </dl>

      <section className={cn(PANEL, "mt-6")}>
        <div className="px-4 pb-4 pt-5 md:px-5">
          <SectionTitle>Hit rate per lead class</SectionTitle>
          <p className="mt-1.5 max-w-[75ch] text-[15px] leading-[22px] text-ink-2">
            A hit is an unregistered well found on a visit. Rates stay as a dash until a class
            has at least one visit; they are never filled with a guess.
          </p>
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

        <div className="grid gap-x-10 gap-y-6 border-t border-line px-4 py-5 md:px-5 lg:grid-cols-2">
          <div>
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
            <p className="mt-3 text-[14px] leading-5 text-ink-3">
              Visits start with the first field feedback. Until then every segment is “not
              visited” and the hit rate stays a dash.
            </p>
          </div>

          <div>
            <h3 className="text-[16px] font-semibold leading-6 text-ink">How to read a hit rate</h3>
            <dl className="mt-1 text-[15px] leading-[22px] text-ink-2">
              <div className="border-b border-line py-2.5">
                <dt className="font-semibold text-ink">Hit rate: unregistered ÷ visited</dt>
                <dd>A class with no visit has no rate. It stays a dash, never 0%.</dd>
              </div>
              <div className="py-2.5">
                <dt className="font-semibold text-ink">Interval: 90% Wilson</dt>
                <dd>Reported per lead class; wide while the sample is small.</dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      <div className={cn(PANEL, "mt-5 grid lg:grid-cols-2")}>
        <ResultNote
          title="Validation in Semarang"
          badges={
            byCode.V5 && (
              <Badge tone={checkTone(byCode.V5.result)} className="capitalize">
                V5 {byCode.V5.result}
              </Badge>
            )
          }
        >
          <p>
            V5 asks whether leads sit on the official map&apos;s permitted wells (and Lo et al. 2022) more
            often than size-matched new buildings. V6 is the field hit rate per class.
          </p>
          {byCode.V5?.detail && <p>{byCode.V5.detail}</p>}
          <div className="flex items-center gap-3">
            <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-subtle">
              <div
                className="h-full bg-blue-700"
                style={{ width: `${totalLeads ? Math.min(100, (100 * totalVisits) / totalLeads) : 0}%` }}
              />
            </div>
            <span className="text-[14px] leading-5">
              {isInspector
                ? `${visitFigure(totalVisits)} visits for ${leadFigure(totalLeads)} leads`
                : `${leadFigure(totalLeads)} leads`}
            </span>
          </div>
          <div>
            <Button size="md" icon={<FileSearch size={18} />} disabled aria-describedby="ppid-reason">
              Request registry via PPID
            </Button>
            <p id="ppid-reason" className="mt-1.5 text-[14px] leading-5 text-ink-3">
              Registry requests go through PPID outside this app; this build does not send them.
            </p>
          </div>
        </ResultNote>

        <ResultNote
          title="Retro test where truth exists: Arizona"
          badges={
            <>
              <Badge tone="blue">Pre-registered</Badge>
              {byCode.V4 && (
                <Badge tone={checkTone(byCode.V4.result)} className="capitalize">
                  V4 {byCode.V4.status === "done" ? byCode.V4.result : byCode.V4.status}
                </Badge>
              )}
            </>
          }
        >
          <p>
            Do new large buildings outside water-provider service areas get a new registered well
            within 500 m in the same or next two years, more often than built-matched buildings?
          </p>
          {byCode.V4?.detail && <p>{byCode.V4.detail}</p>}
          <dl>
            {ARIZONA_ROWS.map((row) => (
              <div key={row.label} className="grid grid-cols-[60px_minmax(0,1fr)] gap-3 border-t border-line py-2">
                <dt className="font-semibold text-ink">{row.label}</dt>
                <dd>{row.value}</dd>
              </div>
            ))}
          </dl>
        </ResultNote>
      </div>

      <section className="mt-8">
        <h2 className="text-[20px] font-semibold leading-6 text-ink">What is not a lead</h2>
        <div className="mt-2 grid gap-x-10 gap-y-3 text-[15px] leading-[22px] text-ink-2 md:grid-cols-2">
          <p>
            Sites already self-supplied before 2022 are not new. Groundwater accounts
            already cover them as declared volume.
          </p>
          <p>
            The PDAM network map is not public. Until PDAM shares coverage per village,
            filter 4 uses piped coverage per district (BPS 2024, Demak open-data portal 2025).
          </p>
        </div>
      </section>

      <section className={cn(PANEL, "mt-8")}>
        <div className="px-4 pb-4 pt-5 md:px-5">
          <SectionTitle
            right={
              <Link href="/methods" className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-blue-700 hover:underline md:min-h-0">
                Full methods <ArrowRight size={17} />
              </Link>
            }
          >
            Validation checks V1–V8
          </SectionTitle>
          <p className="mt-1.5 max-w-[75ch] text-[15px] leading-[22px] text-ink-2">
            The pre-registered checks that decide whether the method holds. Pass marks are fixed
            before the test runs.
          </p>
        </div>

        {validationState.loading && !checks.length && (
          <div className="px-4 pb-5 md:px-5">
            <LoadingBlock label="Loading validation checks…" />
          </div>
        )}

        {validationState.error && (
          <div className="px-4 pb-5 md:px-5">
            <ErrorBlock message={validationState.error} retry={validationState.reload} />
          </div>
        )}

        {checks.length > 0 && (
          <table className="w-full text-[15px] leading-[22px] max-md:block">
            <thead className="max-md:sr-only">
              <tr className="border-t border-line text-left text-[14px] leading-5 text-ink-3 [&>th]:py-2.5 [&>th]:pr-4 [&>th]:font-semibold">
                <th scope="col" className="pl-5">Code</th>
                <th scope="col">Check</th>
                <th scope="col">Module</th>
                <th scope="col">Pass mark</th>
                <th scope="col">Status</th>
                <th scope="col">Result</th>
              </tr>
            </thead>
            <tbody className="max-md:block">
              {checks.map((check) => (
                <tr
                  key={check.code}
                  className="border-t border-line align-top max-md:grid max-md:grid-cols-[auto_minmax(0,1fr)_auto] max-md:items-center max-md:gap-x-3 max-md:gap-y-2 max-md:px-4 max-md:py-4 md:[&>*]:py-3 md:[&>*]:pr-4 md:[&>:last-child]:pr-5"
                >
                  <td className="md:pl-5">
                    <CodeTag>{check.code}</CodeTag>
                  </td>
                  <th scope="row" className="text-left font-semibold text-ink max-md:text-[16px] md:w-[170px]">
                    {check.name}
                  </th>
                  <td>
                    <CodeTag>
                      <span className="mr-1 md:hidden">Module</span>
                      {check.module}
                    </CodeTag>
                  </td>
                  <td className="text-ink-2 max-md:order-last max-md:col-span-3">
                    <span className="md:hidden">Pass mark: </span>
                    {check.pass_mark}
                    {check.detail && <span className="mt-1.5 block text-ink">{check.detail}</span>}
                  </td>
                  {[check.status, check.result].map((value, index) => (
                    <td key={index} className="max-md:flex max-md:items-center max-md:gap-1.5 max-md:nth-last-2:col-span-2">
                      <span className="text-[14px] text-ink-3 md:hidden">{index ? "Result" : "Status"}</span>
                      <Badge tone={checkTone(value)} className="capitalize">
                        {value}
                      </Badge>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {!validationState.loading && !validationState.error && checks.length === 0 && (
          <p className="border-t border-line px-4 py-8 text-[15px] text-ink-3 md:px-5">
            The backend returned no validation checks.
          </p>
        )}
      </section>
    </div>
  );
}
