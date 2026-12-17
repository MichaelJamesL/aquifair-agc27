"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { AlertTriangle, ArrowLeft, Download, Landmark } from "lucide-react";
import type { Account, AccountYear, TariffTable } from "@/lib/api";
import { api } from "@/lib/api";
import { billionRupiah, mm3, num, rangeMm3, rangeText } from "@/lib/format";
import { useApi } from "@/lib/use-api";
import { useRole } from "@/components/neraca/role-context";
import { RouteLine } from "@/components/neraca/route-line";
import {
  Badge,
  Button,
  Card,
  CodeTag,
  ErrorBlock,
  InfoNote,
  LabelBadge,
  LoadingBlock,
  RangeBar,
  SectionTitle,
  cn,
  checkTone,
} from "@/components/neraca/ui";

const PERDA_SERIES = [
  { label: "2003–06", value: 20, range: "15–25" },
  { label: "2016", value: 13.1, range: null },
  { label: "2017", value: 15.5, range: null },
  { label: "2018", value: 27.7, range: null },
  { label: "2019", value: 13.8, range: null },
];

// Base water price (HAB) per price area, Central Java Governor Regulation 7/2025; the tariff API returns NPA rows, not HAB.
const HAB: Record<string, number> = { A: 2561, B: 2795, C: 2824 };

const PDAM_DISTRIBUTED = 51.66;
const PDAM_SALES = [
  { label: "Households", value: 41.63 },
  { label: "Niaga (business)", value: 4.35 },
  { label: "Industry", value: 0.22 },
];

const GAP_PARTS = [
  {
    taxable: false,
    title: "Real decline in pumping",
    body: "Registered volume was 15–25 Mm³ in 2003–06 and about 10 Mm³ in 2022–23. Part of the drop is real: PDAM supply grew and some factories closed.",
  },
  {
    taxable: true,
    title: "Under-reporting by permit holders",
    body: "Registered volume jumped from 15.5 to 27.7 Mm³ (2017→2018) and fell to 13.8 Mm³ a year later. Meters and self-reports are noisy.",
  },
  {
    taxable: true,
    title: "Unregistered wells",
    body: "In West Java, about 200 of at least 6,000 well points have a permit. Inspection leads point to new large users without one.",
  },
];

const GROUP_USE: Record<number, string> = {
  1: "water as product",
  2: "high-risk business",
  3: "medium-risk business",
  4: "low-risk business",
  5: "social / govt / BUMD",
};


// Labels of the route line: a short leader ties each one to its stop.
const LEADER = "absolute h-4 w-0.5 -translate-x-1/2 md:h-3";
const STOP_NAME = "flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[15px] font-medium leading-6 text-white";
const STOP_FIGURE = "whitespace-nowrap text-[26px] font-semibold leading-8 max-[359px]:text-[20px] md:text-[44px] md:leading-[48px]";
const STOP_UNIT = "text-[14px] font-medium text-blue-100 max-[359px]:text-[13px] md:text-[18px]";

/** Below md a table row becomes a block and each cell prints its column name. */
const STACKED_CELL =
  "md:py-3 md:pr-4 md:last:pr-0 max-md:flex max-md:justify-between max-md:gap-4 max-md:py-1 max-md:text-right max-md:before:max-w-[45%] max-md:before:shrink-0 max-md:before:text-left max-md:before:text-ink-3 max-md:before:content-[attr(data-label)]";

function gapTaxRange(account: Account) {
  const gapMid = account.gap.central;
  const tax = account.tax_per_m3;
  if (gapMid == null || tax.low == null || tax.high == null) {
    return null;
  }
  return {
    low: Math.max(0, gapMid * tax.low),
    high: Math.max(0, gapMid * tax.high),
  };
}

function historyBars(history: AccountYear[] | null, withPerda: boolean) {
  const fromApi = (history ?? [])
    .filter((point) => point.declared.value != null)
    .map((point) => ({
      label: String(point.year),
      value: (point.declared.value ?? 0) / 1_000_000,
      range: null as string | null,
    }));
  return withPerda ? [...PERDA_SERIES, ...fromApi] : fromApi;
}

function PriceTable({ table }: { table: TariffTable }) {
  return (
    <table className="mt-4 w-full text-[15px] leading-5">
      <thead>
        <tr className="border-b border-line-strong align-bottom text-[14px] text-ink-3">
          <th className="py-2 pr-2 text-left font-semibold">Group</th>
          <th className="py-2 pl-2 text-right font-semibold">0–50 m³</th>
          <th className="py-2 pl-2 text-right font-semibold">&gt;2,500 m³</th>
          <th className="py-2 pl-2 text-right font-semibold">Tax 20%</th>
        </tr>
      </thead>
      <tbody>
        {[1, 2, 3, 4, 5].map((group) => {
          const first = table.rows.find((row) => row.group === group && row.tier_key === "0_50");
          const last = table.rows.find((row) => row.group === group && row.tier_key === "over_2500");
          if (!first || !last) return null;
          return (
            <tr key={group} className="border-b border-line align-top last:border-b-0">
              <th scope="row" className="py-2.5 pr-2 text-left font-medium text-ink">
                {first.group_name} <span className="block font-normal text-ink-3">{GROUP_USE[group]}</span>
              </th>
              <td className="py-2.5 pl-2 text-right text-ink-2">{num(first.npa_idr.value, 0)}</td>
              <td className="py-2.5 pl-2 text-right text-ink-2">{num(last.npa_idr.value, 0)}</td>
              <td className="py-2.5 pl-2 text-right font-semibold text-ink">{num(last.tax_idr.value, 0)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Opens the folded notes first, so the printed account carries them. */
function printAccount() {
  document.querySelectorAll("details").forEach((item) => (item.open = true));
  window.print();
}

export default function AccountDetailPage() {
  const params = useParams<{ id: string }>();
  const regionId = params.id;
  const { role } = useRole();
  const accountState = useApi(`account-${regionId}-${role}`, (signal) =>
    api.account(regionId, role, signal),
  );
  const historyState = useApi(`history-${regionId}-${role}`, (signal) =>
    api.accountHistory(regionId, role, signal),
  );
  const billingState = useApi(`billing-${regionId}-${role}`, (signal) =>
    api.billingCheck(regionId, role, signal),
  );
  const tariffsState = useApi(`tariffs-${role}`, (signal) =>
    Promise.all(["A", "B", "C"].map((wilayah) => api.tariffs(wilayah, role, signal))),
  );

  const account = accountState.data;
  if (accountState.loading && !account) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 py-6 md:px-8 md:py-8">
        <LoadingBlock label="Loading account…" />
      </div>
    );
  }
  if (accountState.error || !account) {
    return (
      <div className="mx-auto max-w-[760px] px-4 py-10 md:px-8">
        <ErrorBlock
          message={accountState.error ?? "Account not found"}
          retry={accountState.reload}
        />
      </div>
    );
  }

  const table =
    tariffsState.data?.find((item) => item.wilayah === account.region.wilayah) ?? null;
  const gapTax = gapTaxRange(account);
  const gapTaxText = gapTax
    ? `Rp ${num(gapTax.low / 1_000_000_000, 0)}–${num(gapTax.high / 1_000_000_000, 0)} bn`
    : "—";
  const semarang = account.region.id === "3374"; // the Bylaw, PDAM and validated figures are Semarang City's
  const model = account.estimate_method === "regency_model";
  const history = historyBars(historyState.data, semarang);
  const maxHistory = Math.max(...history.map((point) => point.value), 1);
  const declared = account.declared.value;
  const { low, high } = account.estimate;
  const scaleEnd = Math.max(high ?? 0, declared ?? 0, 1);
  const at = (value: number) => (value / scaleEnd) * 100;
  const declaredLate = declared != null && at(declared) > 50; // its label then runs leftwards from the stop
  const billing = billingState.data;

  const checkParts = [
    {
      label: `Tax realised, ${billing?.year ?? account.year}`,
      value: billing?.realised_tax.value == null ? "—" : `Rp ${num(billing.realised_tax.value / 1e9, 2)} bn`,
      sub: billing?.realised_tax.source_ids.join(", ") || "APBD realisation not obtained",
    },
    {
      op: "÷",
      label: "Declared volume",
      value: `${mm3(billing?.declared_volume.value ?? account.declared.value, 2)} Mm³`,
      sub: `${billing?.year ?? account.year}, ESDM`,
    },
    {
      op: "=",
      label: "Implied tax",
      value: billing?.implied_tax_per_m3.value == null ? "—" : `Rp ${num(billing.implied_tax_per_m3.value)}/m³`,
      sub: `band ${billing ? rangeText(billing.expected_band, 0) : "—"} Rp/m³`,
    },
  ];
  const worth = [
    {
      label: "Tax per 1 Mm³ undeclared business use",
      // tax_per_m3 is Rp per m³; the row is per 1 Mm³
      value: `Rp ${billionRupiah(account.tax_per_m3.low === null ? null : account.tax_per_m3.low * 1_000_000)}–${billionRupiah(account.tax_per_m3.high === null ? null : account.tax_per_m3.high * 1_000_000)}`,
    },
    { label: "Taxable gap, range", value: `${rangeMm3(account.gap, 1)} Mm³` },
    { label: "Tax gap, range", value: gapTax ? `${gapTaxText}/yr` : "—", gap: true },
    {
      label: "Declared tax base",
      value: `Rp ${billionRupiah(account.declared_tax_base.low)}–${billionRupiah(account.declared_tax_base.high)}`,
    },
  ];

  const worthCard = (
    <Card>
      <SectionTitle>What the gap is worth</SectionTitle>
      <dl className="mt-2 divide-y divide-line">
        {worth.map((row) => (
          <div key={row.label} className="flex items-baseline justify-between gap-4 py-2.5">
            <dt className="text-ink-2">{row.label}</dt>
            <dd className={cn("shrink-0 text-right font-semibold", row.gap ? "text-gap-ink" : "text-ink")}>{row.value}</dd>
          </div>
        ))}
      </dl>
      <InfoNote tone="amber" icon={<AlertTriangle size={18} />} className="mt-2">
        Household exemption is from a secondary source. Check the UU 1/2022 article before leaving households out of
        the rupiah figure.
      </InfoNote>
    </Card>
  );

  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 py-6 md:px-8 md:py-8">
      <nav aria-label="Breadcrumb" className="no-print flex flex-wrap items-center gap-x-2 text-[14px] text-ink-3">
        <Link href="/accounts" className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-blue-700 hover:underline md:min-h-0">
          <ArrowLeft size={17} /> Accounts
        </Link>
        <span>/</span>
        <span>Central Java</span>
        <span>/</span>
        <span className="text-ink">{account.region.name}</span>
      </nav>

      <div className="mt-2 flex flex-col gap-4 md:mt-4 lg:flex-row lg:items-start lg:justify-between lg:gap-8">
        <div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="text-[28px] font-semibold leading-9 text-ink md:text-[32px] md:leading-10">{account.region.name}</h1>
            <CodeTag>Area {account.region.wilayah}</CodeTag>
          </div>
          <p className="mt-1 max-w-[70ch] text-pretty text-[16px] leading-6 text-ink-2">
            Groundwater account for {account.year}. Declared abstraction from the ESDM office, estimated use from{" "}
            {model ? "a regency model that is not validated" : "the validated 16 km split"}, priced with Central Java
            Governor Regulation 7/2025.
          </p>
        </div>
        <div className="no-print flex shrink-0 flex-wrap gap-2">
          <Link
            href="/accounts/asean"
            className="inline-flex h-11 items-center gap-1.5 whitespace-nowrap rounded-md border border-line-strong bg-surface px-4 text-[15px] font-semibold text-ink transition-colors hover:bg-bg"
          >
            <Landmark size={17} /> Compare cities
          </Link>
          <Button variant="primary" size="md" icon={<Download size={17} />} onClick={printAccount}>
            Export account
          </Button>
        </div>
      </div>

      {/* print-color-adjust keeps the navy ground, or the white figures vanish on paper */}
      <section className="mt-6 rounded-xl bg-navy-900 p-4 text-white [print-color-adjust:exact] md:p-7">
        <h2 className="text-[20px] font-semibold leading-6">Declared vs estimated</h2>
        <p className="mt-1 max-w-[75ch] text-[15px] leading-[22px] text-blue-100">
          The line puts the declared volume against the {model ? "modelled" : "validated"} estimate. The gap is the
          difference after exempt household wells and public supply wells are removed.
        </p>

        {/* Declared is labelled above the line and the estimate below it, so close stops cannot collide.
            mx-3 matches the line's end padding; the inner negative margins line the text up with the stop's edge. */}
        <div className="relative mx-3 mt-6 pb-4 md:mt-8">
          {declared != null && <span className={cn(LEADER, "-bottom-1 bg-white md:bottom-0")} style={{ left: `${at(declared)}%` }} />}
          <div
            className={cn(declaredLate && "text-right")}
            style={declaredLate ? { marginRight: `${100 - at(declared ?? 0)}%` } : { marginLeft: `${at(declared ?? 0)}%` }}
          >
            <div className="-mx-2 md:-mx-3">
              <p className={cn(STOP_NAME, declaredLate && "justify-end")}>
                Declared {account.year} <LabelBadge label={account.declared.label} />
              </p>
              <p className="text-[14px] leading-5 text-blue-100">ESDM records</p>
              <p className={cn(STOP_FIGURE, "mt-1")}>
                {declared == null ? "—" : mm3(declared, 2)} <span className={STOP_UNIT}>Mm³</span>
              </p>
            </div>
          </div>
        </div>
        <RouteLine
          size="lg"
          onDark
          declared={declared}
          low={low}
          high={high}
          max={scaleEnd}
          label={`${declared == null ? "No declared volume" : `Declared ${mm3(declared, 2)} Mm³`} in ${account.year}, estimated use ${rangeMm3(account.estimate, 1)} Mm³, ${model ? "regency model, not validated" : "validated"}`}
        />
        <div className="relative mx-3 pt-4">
          {/* right under a stop the 0 would read as that stop's value */}
          {at(Math.min(declared ?? scaleEnd, low ?? scaleEnd)) > 6 && (
            <span className="absolute left-0 top-0 -translate-x-1/2 text-[13px] leading-[18px] text-blue-200">0</span>
          )}
          {[low, high].map(
            (value, index) =>
              value != null && (
                <span key={index} className={cn(LEADER, "-top-1 bg-blue-200 md:top-0")} style={{ left: `${at(value)}%` }} />
              ),
          )}
          {/* as wide as its stretch; on a short one the minimum keeps low and high apart and grows leftwards */}
          <div
            className="ml-auto min-w-[128px] max-[359px]:min-w-[104px] md:min-w-[210px]"
            style={{ width: `${at(high ?? scaleEnd) - at(low ?? 0)}%`, marginRight: `${100 - at(high ?? scaleEnd)}%` }}
          >
            <div className="-mx-2 md:-mx-3">
              {low == null || high == null ? (
                <p className={STOP_FIGURE}>not estimated</p>
              ) : (
                <p className={cn(STOP_FIGURE, "flex justify-between gap-3")}>
                  {mm3(low, 1)}
                  <span className="sr-only"> to </span>
                  <span>
                    {mm3(high, 1)} <span className={STOP_UNIT}>Mm³</span>
                  </span>
                </p>
              )}
              <p className={cn(STOP_NAME, "mt-1")}>
                {model ? "Estimated use · model" : "Estimated use · validated"} <LabelBadge label={account.estimate.label} />
              </p>
              <p className="mt-0.5 text-[14px] leading-5 text-blue-100">
                {model ? "households + business, not validated" : "16 km split, P10–P90"}
              </p>
            </div>
          </div>
        </div>

        <dl className="mt-5 grid gap-5 border-t border-white/25 pt-5 sm:grid-cols-2">
          {[
            {
              label: "Taxable gap",
              value: rangeMm3(account.gap, 1),
              unit: "Mm³",
              sub:
                model && account.gap.high === 0
                  ? "none visible: declared is above the model"
                  : "estimated minus exempt and declared",
              tag: account.gap.label,
            },
            { label: "Tax gap", value: gapTaxText, unit: "per year", sub: "midpoint gap × tax band", tag: "CALCULATED" as const },
          ].map((item) => (
            <div key={item.label}>
              <dt className="flex items-center gap-2.5 text-[15px] font-medium leading-6 text-blue-100">
                {item.label} <LabelBadge label={item.tag} />
              </dt>
              <dd className="mt-1 text-[24px] font-semibold leading-8 text-ramp-amber-3 md:text-[28px]">
                {item.value} <span className="text-[15px] font-medium text-blue-100">{item.unit}</span>
              </dd>
              <dd className="text-[14px] leading-5 text-blue-100">{item.sub}</dd>
            </div>
          ))}
        </dl>
      </section>

      {model && (
        <details className="group mt-2 text-[14px] leading-[21px] text-ink-2">
          <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center text-[15px] font-semibold text-blue-700 hover:underline">
            <span className="group-open:hidden">How the model gets these figures</span>
            <span className="hidden group-open:inline">Hide the model notes</span>
          </summary>
          <div className="grid gap-x-8 gap-y-3 pb-2 lg:grid-cols-2">
            <p>{account.estimate.note}</p>
            <p>{account.gap.note}</p>
          </div>
        </details>
      )}

      <div className={cn("grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_400px]", model ? "mt-3" : "mt-5")}>
        <div className="min-w-0 space-y-5">
          {semarang && (
            <Card>
              <SectionTitle>Where the gap comes from</SectionTitle>
              <p className="mt-2 max-w-[70ch] text-ink-2">
                The app never prints one “lost revenue” number. The gap mixes three things, each with its own evidence.
              </p>
              <ul className="mt-3 divide-y divide-line">
                {GAP_PARTS.map((item) => (
                  <li key={item.title} className="py-3.5 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                      <h3 className="text-[16px] font-semibold leading-6 text-ink">{item.title}</h3>
                      <Badge tone={item.taxable ? "gap" : "gray"}>
                        {item.taxable ? "Taxable" : "Not tax"}
                      </Badge>
                    </div>
                    <p className="mt-1 max-w-[70ch] text-ink-2">{item.body}</p>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card>
            <SectionTitle>Registered abstraction, {account.region.name} (Mm³)</SectionTitle>
            <dl className="mt-4 space-y-2">
              {history.map((point) => (
                <div key={point.label} className={cn("grid items-center gap-x-3", semarang ? "grid-cols-[62px_minmax(0,1fr)_88px]" : "grid-cols-[40px_minmax(0,1fr)_44px]")}>
                  <dt className="text-ink-2">{point.label}</dt>
                  <dd className="contents">
                    <RangeBar low={point.value} high={point.value} ceiling={maxHistory} tone="navy" className="h-2.5" />
                    <span className="text-right font-semibold text-ink">
                      {point.range && <span className="mr-2 font-normal text-ink-3">{point.range}</span>}
                      {num(point.value, 2)}
                    </span>
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-[14px] leading-5 text-ink-3">
              {semarang
                ? "Year-to-year swings show the declared series is itself noisy. Semarang City Bylaw 2024 for 2003–19; ESDM open data 2020–23."
                : "ESDM open data 2020–23. Years with no declared volume are left out."}
            </p>
          </Card>

          <Card>
            <SectionTitle
              right={
                <Badge tone={checkTone(billing?.check.result)}>
                  {billing?.check.status === "done" ? `V1 ${billing.check.result}` : "Waiting for data"}
                </Badge>
              }
            >
              First check: is billing leaking?
            </SectionTitle>
            <p className="mt-2 max-w-[70ch] text-ink-2">
              Realised groundwater tax divided by declared volume gives the rupiah actually collected per m³. If it sits
              far below the price table, metering or billing leaks before any unregistered well is counted. No satellite
              data needed.
            </p>
            <div className="mt-5 flex flex-col gap-4 md:flex-row md:gap-5">
              {checkParts.map((part) => (
                <div key={part.label} className="flex gap-3 md:gap-5">
                  <span className={cn("w-4 shrink-0 pt-5 text-[22px] leading-7 text-ink-3", !part.op && "md:hidden")}>{part.op}</span>
                  <div>
                    <p className="text-[14px] leading-5 text-ink-2">{part.label}</p>
                    <p className="text-[22px] font-semibold leading-7 text-ink">{part.value}</p>
                    <p className="text-[13px] leading-[18px] text-ink-3">{part.sub}</p>
                  </div>
                </div>
              ))}
            </div>
            {billing && billing.history.length > 0 && (
              <table className="mt-5 w-full text-[14px] leading-5 max-md:block">
                <thead className="max-md:hidden">
                  <tr className="border-b border-line-strong text-left align-bottom text-ink-3">
                    <th className="py-2 pr-4 font-semibold">Year</th>
                    <th className="py-2 pr-4 font-semibold">Realised tax</th>
                    <th className="py-2 pr-4 font-semibold">Declared</th>
                    <th className="py-2 pr-4 font-semibold">Rp/m³</th>
                    <th className="py-2 pr-4 font-semibold">Band (20% of NPA, groups 2–4)</th>
                    <th className="py-2 font-semibold">Outcome</th>
                  </tr>
                </thead>
                <tbody className="max-md:block">
                  {billing.history.map((row) => (
                    <tr key={row.year} className="align-top max-md:block max-md:border-t max-md:border-line max-md:py-3 md:border-b md:border-line md:last:border-b-0">
                      <td className="text-ink max-md:block max-md:text-[16px] max-md:font-semibold max-md:leading-6 md:py-3 md:pr-4">{row.year}</td>
                      <td data-label="Realised tax" className={cn(STACKED_CELL, "text-ink md:whitespace-nowrap")}>
                        {row.realised_tax.value == null ? "—" : `Rp ${num(row.realised_tax.value / 1e9, 2)} bn`}
                      </td>
                      <td data-label="Declared" className={cn(STACKED_CELL, "text-ink md:whitespace-nowrap")}>
                        {row.declared_volume.value == null ? "—" : `${mm3(row.declared_volume.value, 2)} Mm³`}
                      </td>
                      <td data-label="Rp/m³" className={cn(STACKED_CELL, "font-semibold text-ink max-md:before:font-normal")}>
                        {num(row.implied_tax_per_m3.value)}
                      </td>
                      <td data-label="Band (20% of NPA, groups 2–4)" className={cn(STACKED_CELL, "text-ink-2")}>
                        <span>
                          {rangeText(row.expected_band, 0)}
                          <span className="block text-[13px] leading-[18px] text-ink-3">{row.regulation}</span>
                        </span>
                      </td>
                      <td data-label="Outcome" className={cn(STACKED_CELL, "text-ink-2")}>{row.outcome}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {billing?.note && <p className="mt-4 text-[14px] leading-5 text-ink-3">{billing.note}</p>}
          </Card>

          {/* the model page has fewer cards on the left, so this one balances the columns */}
          {model && worthCard}
        </div>

        <div className="min-w-0 space-y-5">
          <Card>
            <SectionTitle right={<CodeTag>Governor Regulation 7/2025</CodeTag>}>Groundwater price (NPA)</SectionTitle>
            <p className="mt-2 text-ink-2">
              Price area {account.region.wilayah}, good quality, alternative source exists (table 3a). NPA = HAB × BAT,
              HAB Rp {num(HAB[account.region.wilayah], 0)} per m³.
            </p>
            {table ? (
              <PriceTable table={table} />
            ) : tariffsState.error ? (
              <div className="mt-4">
                <ErrorBlock message={tariffsState.error} retry={tariffsState.reload} />
              </div>
            ) : (
              <p className="py-6 text-ink-3">Loading price table…</p>
            )}
            <p className="mt-3 text-[14px] leading-5 text-ink-3">
              Rp per m³. Five volume tiers; only the first and last are shown. The price area C annex prints its P column
              with an apparent typo, so the NPA column is used as printed.
            </p>
          </Card>

          {semarang && (
            <Card>
              <SectionTitle>Who pumps</SectionTitle>
              <p className="mt-2 text-ink-2">
                <span className="mr-1.5 text-[28px] font-semibold leading-9 text-ink">96%</span>
                of registered abstraction is industrial
              </p>
              <p className="mt-3 font-medium text-ink">
                PDAM sales by user group, 2022 (of {PDAM_DISTRIBUTED} Mm³ distributed)
              </p>
              <dl className="mt-2 space-y-2">
                {PDAM_SALES.map((item) => (
                  <div key={item.label} className="grid grid-cols-[112px_minmax(0,1fr)_44px] items-center gap-3">
                    <dt className="text-ink-2">{item.label}</dt>
                    <dd className="contents">
                      <RangeBar low={item.value} high={item.value} ceiling={PDAM_DISTRIBUTED} tone="navy" className="h-2.5" />
                      <span className="text-right font-semibold text-ink">{item.value}</span>
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="mt-4 text-[14px] leading-5 text-ink-3">
                Industry runs almost entirely on its own wells. PDAM covers 62% of domestic demand and itself takes about
                19% of its supply from deep groundwater.
              </p>
            </Card>
          )}

          {!model && worthCard}

          <section className="px-1">
            <h2 className="text-[17px] font-semibold leading-6 text-ink">What this page does not say</h2>
            <p className="mt-1 text-ink-2">
              The gap is a range, not a finding.{" "}
              {model
                ? "This regency or city has no validated estimate: the regency model scales Semarang City's industrial rate by mapped industrial land, and moving models between places has been off by 5–27× elsewhere."
                : "The estimate is validated only at 16 km; it does not identify individual wells."}{" "}
              The declared series is itself noisy.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
