"use client";

import Link from "next/link";
import { useMemo } from "react";
import { ArrowRight, ChevronDown, ExternalLink } from "lucide-react";
import type { Source, ValidationCheck } from "@/lib/api";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { useRole } from "@/components/neraca/role-context";
import { LabelBadge } from "@/components/neraca/help";
import { AccountsDiagram, LeadsDiagram, PipesDiagram } from "@/components/neraca/method-diagrams";
import {
  Badge,
  ErrorBlock,
  LoadingBlock,
  SectionTitle,
  cn,
  checkTone,
} from "@/components/neraca/ui";

type GroupKey = "radar" | "records" | "water";

const LABELS: {
  tone: "blue" | "amber" | "green";
  name: string;
  copy: string;
  foot: string;
}[] = [
  {
    tone: "blue",
    name: "Validated",
    copy: "Checked against independent data, with the pass mark set in advance.",
    foot: "16 km demand split · Sentinel-1 rate maps tied to GNSS",
  },
  {
    tone: "amber",
    name: "Not validated",
    copy: "Useful for planning or choosing where to visit, but not checked yet. Always shown as a range.",
    foot: "4 km demand · tax gap · inspection leads · pipe ranking",
  },
  {
    tone: "green",
    name: "Official",
    copy: "Official records shown as published, with year and source.",
    foot: "Declared volumes · official price table · conservation zones",
  },
];

/** One section per module: the drawing, then how it was done in words. */
const MODULES = [
  {
    id: "accounts",
    name: "Groundwater accounts",
    href: "/accounts",
    action: "Open the accounts",
    question: "How much is pumped, and what is the undeclared part worth?",
    copy: "Semarang’s total use is known only as a range. We share it between areas by where water demand and sinking occur together, subtract what is declared or exempt, and price the rest with the official table.",
    Diagram: AccountsDiagram,
    facts: [
      ["Data", "Declared volumes for 35 regencies and cities, 2020–23. Built-up and cropped land. Sentinel-1 subsidence volume. A city total of 38–61 Mm³ a year from studies made in 2000–2010."],
      ["Method", "Each 16 km cell gets a share of the total in proportion to √(demand × subsidence volume). 4,000 draws vary the total and add the cell errors measured in the test."],
      ["Test", "We fixed the method and a 2× limit first, then ran it on two regions it had never seen. The volume-weighted median error was 1.46× in Arizona and 1.38× in Texas."],
      ["Limits", "The largest Arizona cell came out about ten times too low. Splits finer than 16 km are not validated, and neither are the estimates for the other 34 regencies and cities."],
    ],
  },
  {
    id: "leads",
    name: "Inspection leads",
    href: "/leads",
    action: "Open the leads",
    question: "Which new buildings probably pump where wells are restricted?",
    copy: "A classifier finds roofs built since 2022 in satellite images, and radar confirms them. Four yes-or-no filters then keep the large water users in restricted zones.",
    Diagram: LeadsDiagram,
    facts: [
      ["Data", "Sentinel-2 dry-season images and Sentinel-1 radar, 2021–26. Microsoft building footprints. Building types from OpenStreetMap and Overture. The official 2022 zone map."],
      ["Method", "Gradient boosting gives every 10 m pixel a roof probability for each year. A roof is new when p is under 0.35 in 2021–22 and at least 0.5 in every dry season after it was built."],
      ["Test", "Trained on the west half and tested on the east: 94.5% correct, with 98.9% of known roofs found. The AlphaEarth hint was tested on 4 km blocks left out of training."],
      ["Limits", "Two checks against well permits missed their pass marks, in Arizona and in Semarang, and no lead has been visited yet. Factories and dry warehouses look alike at 10 m."],
    ],
  },
  {
    id: "pipes",
    name: "Pipe planning",
    href: "/pipes",
    action: "Open the pipes",
    question: "Where should piped water come first, and did it slow the sinking?",
    copy: "Three layers are weighted into a ranking that planners can adjust. A separate test compares sinking before and after West Semarang got new piped water.",
    Diagram: PipesDiagram,
    facts: [
      ["Data", "Sentinel-1 sinking rates for three periods, tied to GNSS stations. Modelled groundwater demand. Soft clay read from six boreholes. The area and volume of the new supply."],
      ["Method", "The ranking adds three scaled layers. The test is a difference in differences: cells with new pipes against cells with similar clay and built-up share, set against 1,000 shifted copies."],
      ["Test", "Cells with new pipes did not slow more than the others. Both placebo runs were clean, but the same test missed a metered pumping cut in Arizona, so the result is inconclusive."],
      ["Limits", "About 80% of the sinking pattern follows clay thickness and the rest is a regional fall in deep-aquifer pressure, so sinking cannot be traced to a single well."],
    ],
  },
] as const;

const RADAR_IDS = new Set([
  "LICSAR",
  "X08",
  "X05",
  "EXP04",
  "EXP08",
  "EXP09",
  "EXP13",
  "EXP14",
  "ADWR",
  "EXP05",
  "S2-L2A",
  "IO-LULC",
]);

const RECORD_IDS = new Set([
  "PERGUB-7-2025",
  "ESDM-NPA-2020",
  "ESDM-NPA-2021",
  "ESDM-NPA-2022",
  "ESDM-NPA-2023",
  "BPS-JATENG",
  "BPS-POP-JT",
  "BPS-WATER-JT",
  "PERDA-SMG-2024",
  "PERDA-10-2023",
  "TERC-2024",
  "DDTC-SMG",
  "LO-2022",
  "ZONE-2022",
  "APBD-SMG",
  "PERDA-SMG-2-2024",
  "KEPGUB-211-2025",
  "PERGUB-19-2017",
  "PERGUB-54-2018",
  "BPS-SMG-DA-2024",
  "DEMAK-DINPUTARU-2025",
  "DEMAK-KK-2025",
  "GADM",
]);

const GROUPS: { key: GroupKey; title: string }[] = [
  { key: "radar", title: "Radar and ground" },
  { key: "records", title: "Records and law" },
  { key: "water", title: "Buildings and water" },
];

const MODULE_LABEL = { A: "Accounts", B: "Leads", C: "Pipes" } as const;

const TEXT_LINK = "inline-flex min-h-11 items-center gap-1.5 font-semibold text-blue-700 hover:underline";

function groupOf(id: string): GroupKey {
  if (RADAR_IDS.has(id)) return "radar";
  if (RECORD_IDS.has(id)) return "records";
  return "water";
}

function CheckBadge({ check }: { check: ValidationCheck }) {
  if (check.status === "done") {
    return <Badge tone={checkTone(check.result)}>done · {check.result}</Badge>;
  }
  if (check.status === "planned") return <Badge tone={checkTone(check.status)}>planned · waiting</Badge>;
  return <Badge tone={checkTone(check.status)}>waiting</Badge>;
}

function SourceRow({ source }: { source: Source }) {
  const lastWord = source.name.lastIndexOf(" ") + 1; // kept on one line with the link icon
  const text = (
    <span className="min-w-0 flex-1">
      <span className="block text-[15px] font-medium leading-5 text-ink group-hover:text-blue-700 group-hover:underline">
        {source.name.slice(0, lastWord)}
        <span className="whitespace-nowrap">
          {source.name.slice(lastWord)}
          {source.url && <ExternalLink size={14} aria-label="opens in a new tab" className="mb-0.5 ml-1.5 inline text-ink-3" />}
        </span>
      </span>
      <span className="mt-0.5 block text-[13px] leading-[18px] text-ink-3">
        {source.publisher}
        {source.accessed && <span className="whitespace-nowrap"> · {source.accessed}</span>}
      </span>
    </span>
  );
  return (
    <li className="flex items-start gap-3 border-b border-line last:border-b-0">
      {source.url ? (
        <a href={source.url} target="_blank" rel="noreferrer" className="group min-w-0 flex-1 py-2.5">
          {text}
        </a>
      ) : (
        <span className="min-w-0 flex-1 py-2.5">{text}</span>
      )}
      <LabelBadge plain label={source.label} className="mt-2.5" />
    </li>
  );
}

export default function MethodsPage() {
  const { role } = useRole();
  const validationState = useApi(`methods-validation-${role}`, (signal) =>
    api.validation(role, signal),
  );
  const sourcesState = useApi(`methods-sources-${role}`, (signal) =>
    api.sources(role, signal),
  );

  const checks = useMemo(
    () =>
      [...(validationState.data ?? [])].sort((a, b) => a.code.localeCompare(b.code)),
    [validationState.data],
  );

  const sources = sourcesState.data ?? [];
  const grouped = useMemo(() => {
    const result: Record<GroupKey, Source[]> = { radar: [], records: [], water: [] };
    for (const source of sources) result[groupOf(source.id)].push(source);
    return result;
  }, [sources]);

  return (
    <div className="bg-surface px-4 py-6 md:px-[max(32px,calc(50%-568px))] md:py-8">
      <h1 className="text-[28px] font-semibold leading-9 text-ink md:text-[32px] md:leading-10">
        How the figures are made
      </h1>
      <p className="mt-2 max-w-[560px] text-[16px] leading-6 text-ink-2">
        Every figure has a tag that shows how far to trust it. We write each test down before running it.
      </p>
      <nav aria-label="On this page" className="mt-1 flex flex-wrap gap-x-6">
        {[...MODULES, { id: "tests", name: "Tests" }, { id: "sources", name: "Data sources" }].map((item) => (
          <a key={item.id} href={`#${item.id}`} className={TEXT_LINK}>
            {item.name}
          </a>
        ))}
      </nav>

      <dl className="mt-5 grid border-t border-line-strong md:grid-cols-3 md:gap-x-8">
        {LABELS.map((item) => (
          <div key={item.name} className="py-4 max-md:border-b max-md:border-line">
            <dt>
              <Badge tone={item.tone}>{item.name}</Badge>
            </dt>
            <dd className="mt-2">
              <p className="text-[16px] font-medium leading-6 text-ink">{item.copy}</p>
              <p className="mt-1.5 text-[14px] leading-5 text-ink-3">{item.foot}</p>
            </dd>
          </div>
        ))}
      </dl>

      {MODULES.map(({ id, name, href, action, question, copy, Diagram, facts }) => (
        <section key={id} id={id} className="mt-12 scroll-mt-[calc(var(--bar-h)+16px)]">
          <SectionTitle
            right={
              <Link href={href} className={cn(TEXT_LINK, "md:min-h-6")}>
                {action} <ArrowRight size={17} />
              </Link>
            }
          >
            {name}
          </SectionTitle>
          <p className="mt-2 text-[17px] font-semibold leading-6 text-ink">{question}</p>
          <p className="mt-1 max-w-[720px] text-[16px] leading-6 text-ink-2">{copy}</p>
          <Diagram />
          <dl className="mt-5 grid gap-x-8 gap-y-4 md:grid-cols-2 lg:grid-cols-4">
            {facts.map(([term, text]) => (
              <div key={term} className="border-t border-line-strong pt-2.5">
                <dt className="text-[16px] font-semibold leading-6 text-ink">{term}</dt>
                <dd className="mt-1 text-[15px] leading-[22px] text-ink-2">{text}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}

      <section id="tests" className="mt-12 scroll-mt-[calc(var(--bar-h)+16px)]">
        <SectionTitle
          right={
            <Link href="/leads/validation" className={cn(TEXT_LINK, "md:min-h-6")}>
              Validation page <ArrowRight size={17} />
            </Link>
          }
        >
          Tests, in the order they run
        </SectionTitle>

        {validationState.loading && !validationState.data ? (
          <div className="mt-4">
            <LoadingBlock label="Loading checks…" />
          </div>
        ) : validationState.error ? (
          <div className="mt-4">
            <ErrorBlock message={validationState.error} retry={validationState.reload} />
          </div>
        ) : (
          <ol className="mt-2 items-start gap-x-12 border-t border-line-strong lg:columns-2">
            {checks.map((check, index) => (
              <li key={check.code} className="break-inside-avoid border-b border-line">
                <details className="group">
                  <summary className="flex min-h-11 cursor-pointer list-none items-start gap-3 py-3 hover:bg-bg [&::-webkit-details-marker]:hidden">
                    <span className="w-4 shrink-0 text-[16px] leading-[22px] text-ink-3">{index + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[16px] font-semibold leading-[22px] text-ink">{check.name}</span>
                      <span className="block text-[14px] leading-5 text-ink-3">
                        {check.code} · {MODULE_LABEL[check.module]}
                      </span>
                    </span>
                    <CheckBadge check={check} />
                    <ChevronDown
                      size={18}
                      className="mt-[3px] shrink-0 text-ink-3 transition-transform group-open:rotate-180"
                    />
                  </summary>
                  <div className="space-y-2 pb-4 pl-7 text-[15px] leading-[22px] text-ink-2">
                    <p>
                      <span className="font-semibold text-ink">Pass mark. </span>
                      {check.pass_mark}
                    </p>
                    <p>Recorded result: {check.result}</p>
                    {check.detail && <p className="text-ink">{check.detail}</p>}
                  </div>
                </details>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section id="sources" className="mt-12 scroll-mt-[calc(var(--bar-h)+16px)]">
        <SectionTitle right={sourcesState.data && <span className="text-[14px] text-ink-3">{sources.length} entries</span>}>
          Data sources
        </SectionTitle>
        <p className="mt-2 max-w-[560px] text-[16px] leading-6 text-ink-2">
          If we could not get a source, it is marked Missing.
        </p>

        {sourcesState.loading && !sourcesState.data ? (
          <div className="mt-4">
            <LoadingBlock label="Loading sources…" />
          </div>
        ) : sourcesState.error ? (
          <div className="mt-4">
            <ErrorBlock message={sourcesState.error} retry={sourcesState.reload} />
          </div>
        ) : (
          <div className="mt-6 grid items-start gap-8 md:grid-cols-2 lg:grid-cols-3">
            {GROUPS.map((group) => (
              <div key={group.key}>
                <h3 className="text-[17px] font-semibold leading-6 text-ink">
                  {group.title} <span className="font-normal text-ink-3">{grouped[group.key].length}</span>
                </h3>
                <ul className="mt-2 border-t border-line-strong">
                  {grouped[group.key].map((source) => (
                    <SourceRow key={source.id} source={source} />
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}

      </section>
    </div>
  );
}
