"use client";

import Link from "next/link";
import { useMemo } from "react";
import { ArrowRight, ChevronDown, ExternalLink } from "lucide-react";
import type { Source, ValidationCheck } from "@/lib/api";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { useRole } from "@/components/neraca/role-context";
import {
  Badge,
  ErrorBlock,
  LabelBadge,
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
    copy: "Checked against an independent truth with a pass mark set in advance.",
    foot: "16 km demand split · Sentinel-1 rate maps tied to GNSS",
  },
  {
    tone: "amber",
    name: "Lead",
    copy: "Useful for planning or a visit, not yet checked. Always shown as a range.",
    foot: "4 km demand · tax gap · inspection leads · pipe ranking",
  },
  {
    tone: "green",
    name: "Data",
    copy: "Official records shown as published, with year and source.",
    foot: "ESDM declared volumes · NPA price table · conservation zones",
  },
];

const STEPS = [
  {
    title: "Sinking",
    body: "Sentinel-1 radar, two directions (LiCSAR 076D / 127A). Rates 2018–22 and 2023–26, tied to GNSS.",
  },
  {
    title: "Why it sinks",
    body: "About 80% of the pattern follows soft-clay thickness; the rest is a regional fall in deep-aquifer pressure. So sinking does not point at single wells.",
  },
  {
    title: "How much is used",
    body: "Semarang City: validated 16 km split, 27.9 / 43.8 / 54.7 Mm³ (P10/P50/P90). The other 34 regencies and cities: a regency model from BPS population, household water sources and OSM industrial land, not validated.",
  },
  {
    title: "Who and where",
    body: "Declared volumes, NPA prices, conservation zones, new buildings, PDAM coverage and SPAM service areas.",
  },
];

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

const MODULES = [
  { href: "/accounts", name: "Accounts:", copy: "declared vs estimated, priced" },
  { href: "/leads", name: "Leads:", copy: "new users in no-permit zones" },
  { href: "/pipes", name: "Pipes:", copy: "where piped water replaces pumps" },
];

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
      <LabelBadge label={source.label} className="mt-2.5" />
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
        How every layer is made
      </h1>
      <p className="mt-2 max-w-[560px] text-[16px] leading-6 text-ink-2">
        Every layer either stands on a result this project validated or carries the
        Lead label. Tests are written down before they run.
      </p>
      <div className="mt-1 flex flex-wrap gap-x-6">
        <Link href="/leads/validation" className={TEXT_LINK}>
          Validation <ArrowRight size={17} />
        </Link>
        <Link href="/accounts" className={TEXT_LINK}>
          Account book <ArrowRight size={17} />
        </Link>
      </div>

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

      <div className="mt-8 grid items-start gap-x-12 gap-y-10 lg:grid-cols-2">
        <section>
          <SectionTitle>From radar and records to the three modules</SectionTitle>
          <ol className="mt-4 max-w-[560px] space-y-5">
            {STEPS.map((step, index) => (
              <li key={step.title}>
                <h3 className="text-[17px] font-semibold leading-6 text-ink">
                  {index + 1} · {step.title}
                </h3>
                <p className="mt-1 text-[16px] leading-6 text-ink-2">{step.body}</p>
              </li>
            ))}
          </ol>
          <ul className="mt-5 border-t border-line-strong">
            {MODULES.map((item) => (
              <li key={item.href} className="border-b border-line">
                <Link href={item.href} className="group flex min-h-12 items-center gap-3 py-2.5 text-[16px] leading-[22px] text-ink-2">
                  <span className="flex-1 group-hover:underline">
                    <span className="font-semibold text-ink">{item.name}</span> {item.copy}
                  </span>
                  <ArrowRight size={18} className="shrink-0 text-blue-700" />
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section id="tests" className="scroll-mt-[calc(var(--bar-h)+16px)]">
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
            <ol className="mt-2 border-t border-line-strong">
              {checks.map((check, index) => (
                <li key={check.code} className="border-b border-line">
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
      </div>

      <section className="mt-10">
        <SectionTitle right={sourcesState.data && <span className="text-[14px] text-ink-3">{sources.length} entries</span>}>
          Data sources
        </SectionTitle>
        <p className="mt-2 max-w-[560px] text-[16px] leading-6 text-ink-2">
          Official records, measured layers and research experiments linked to the app.
          Missing entries stay missing; they are never filled with a guess.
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

        <p className="mt-6 max-w-[560px] text-[14px] leading-5 text-ink-3">
          Missing sources carry the Missing label. Layer labels follow the same three tiers shown above.
        </p>
      </section>
    </div>
  );
}
