"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Check, ClipboardCheck, MapPinned, ShieldAlert, X } from "lucide-react";
import {
  api,
  failedFilters,
  hintClassLabel,
  leadImageUrl,
  postFeedback,
  type Feedback,
  type Lead,
  type ProvenanceLabel,
} from "@/lib/api";
import { num } from "@/lib/format";
import { OverlayMap, type OverlayLayer } from "@/components/neraca/overlay-map";
import { useApi } from "@/lib/use-api";
import { useRole } from "@/components/neraca/role-context";
import {
  Badge,
  Button,
  CodeTag,
  EmptyState,
  ErrorBlock,
  LabelBadge,
  LoadingBlock,
  SectionTitle,
  cn,
} from "@/components/neraca/ui";

const ZONE_LABEL: Record<string, string> = {
  safe: "Safe",
  vulnerable: "Vulnerable",
  critical: "Critical",
  damaged: "Damaged",
};

function zoneLabel(zone: string | null) {
  if (!zone) return "not critical or damaged";
  return ZONE_LABEL[zone.toLowerCase()] ?? zone;
}

function coordinateText(lat: number, lon: number) {
  const latText = `${Math.abs(lat).toFixed(3)}° ${lat >= 0 ? "N" : "S"}`;
  const lonText = `${Math.abs(lon).toFixed(3)}° ${lon >= 0 ? "E" : "W"}`;
  return `${latText}, ${lonText}`;
}

const PANEL = "-mx-4 border-y border-line bg-surface md:mx-0 md:overflow-hidden md:rounded-xl md:border";
const LINK_BUTTON =
  "inline-flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border px-4 font-semibold transition-colors";
const SECONDARY = "border-line-strong bg-surface text-ink hover:bg-bg";
const PRIMARY = "border-blue-700 bg-blue-700 text-white hover:bg-primary-hover";
const INPUT =
  "mt-1.5 block w-full min-w-0 rounded-md border border-line-strong bg-surface px-3 text-[16px] font-normal leading-6 text-ink";

function LeadShell({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 py-6 max-md:pt-2 md:px-8 md:py-8">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-x-2 text-[14px] text-ink-3">
        <Link href="/leads" className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-blue-700 hover:underline md:min-h-0">
          <ArrowLeft size={17} /> All leads
        </Link>
        <span aria-hidden>/</span>
        <span>Semarang–Demak</span>
        <span aria-hidden>/</span>
        <span aria-current="page">Lead</span>
      </nav>
      {children}
    </div>
  );
}

export default function LeadDetailPage() {
  const params = useParams<{ id: string }>();
  const leadId = params.id;
  const { role, setRole } = useRole();
  const isInspector = role === "inspector";

  const leadsState = useApi(`lead-detail-${role}-${leadId}`, (signal) =>
    isInspector
      ? api.lead(leadId, role, signal).then(
          (item) => ({ items: [item], reason: null }),
          (error: unknown) => {
            if (error instanceof Error && error.message.includes("not found")) return { items: [], reason: null };
            throw error;
          },
        )
      : Promise.resolve(null), // null, not an empty list: useApi keeps it after a role switch, and empty means "not found"
  );
  const summaryState = useApi("lead-detail-public-summary", (signal) => api.leadSummary(signal));

  const reason = leadsState.data?.reason ?? summaryState.data?.reason ?? null;
  const lead = leadsState.data?.items.find((item) => item.id === leadId) ?? null;

  if (!isInspector) {
    return (
      <LeadShell>
        <div className="mt-2 max-w-[760px] md:mt-5">
          <h1 className="text-[28px] font-semibold leading-8 text-ink md:text-[32px] md:leading-10">Lead record</h1>
          <p className="mt-2 text-[16px] leading-6 text-ink-2">
            A lead carries coordinates, a building footprint and satellite images of the site. Those
            fields are withheld from public, regulator and planner views (risk R7).
          </p>
          <div className="mt-5">
            <EmptyState
              title="Lead addresses are inspector-only"
              icon={<ShieldAlert size={24} />}
              action={
                <Button variant="primary" size="md" icon={<ShieldAlert size={18} />} onClick={() => setRole("inspector")}>
                  Switch to inspector
                </Button>
              }
            >
              Switch to the inspector role to load this record. The public view only exposes
              counts per district.
              {reason && <span className="mt-2 block text-[14px] leading-5 text-ink-3">{reason}</span>}
            </EmptyState>
          </div>
        </div>
      </LeadShell>
    );
  }

  if (leadsState.loading && !leadsState.data) {
    return (
      <LeadShell>
        <div className="mt-4">
          <LoadingBlock label="Loading the lead record" />
        </div>
      </LeadShell>
    );
  }

  if (leadsState.error) {
    return (
      <LeadShell>
        <div className="mt-4">
          <ErrorBlock message={leadsState.error} retry={leadsState.reload} />
        </div>
      </LeadShell>
    );
  }

  if (!lead) {
    return (
      <LeadShell>
        <div className="mt-2 flex flex-wrap items-center gap-2 md:mt-5">
          <Badge tone="amber">Not issued</Badge>
          <CodeTag>{leadId}</CodeTag>
        </div>
        <h1 className="mt-3 text-[28px] font-semibold leading-8 text-ink md:text-[32px] md:leading-10">Lead not available</h1>
        <p className="mt-2 max-w-[70ch] text-[16px] leading-6 text-ink-2">
          No lead with this id exists in the current list. Lead ids come from the position of the new
          roof; when the satellite layers are rebuilt, a site can drop out of the list.
        </p>

        <div className="mt-6">
          <EmptyState
            title="No record to show"
            icon={<MapPinned size={24} />}
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Link href="/leads" className={cn(LINK_BUTTON, PRIMARY)}>
                  <ArrowLeft size={17} /> Back to the lead map
                </Link>
                <Link href="/leads/validation" className={cn(LINK_BUTTON, SECONDARY)}>
                  How leads are checked <ArrowRight size={17} />
                </Link>
              </div>
            }
          >
            {reason ??
              "The backend returned no lead list and no reason. This page will not invent an address, footprint or visit outcome to fill the gap."}
          </EmptyState>
        </div>

        <ol className="mt-8 grid gap-x-8 gap-y-5 md:grid-cols-3">
          {[
            {
              title: "A new large building",
              body: "A roof that appears after the 2022 zone map and holds for at least two dry seasons, at least 1,000 m², radar-bright now and not in 2022, in a factory, hotel, mall or hospital class. Source: Sentinel-2 2021–2026, Sentinel-1, OpenStreetMap, Overture places.",
            },
            {
              title: "Inside a closed zone",
              body: "The point must fall in a critical or damaged conservation zone, where no new well permit can be issued.",
            },
            {
              title: "Outside the PDAM proxy",
              body: "Hotels, malls and hospitals only: the district has piped coverage below 50 %. The network map is not public, so this is a proxy, not a boundary. Factories skip it: PDAM sells industry almost no water.",
            },
          ].map((item, index) => (
            <li key={item.title} className="border-t border-line-strong pt-3">
              <p className="text-[16px] font-semibold leading-6 text-ink">
                {index + 1}. {item.title}
              </p>
              <p className="mt-1 text-[15px] leading-[22px] text-ink-2">{item.body}</p>
            </li>
          ))}
        </ol>
      </LeadShell>
    );
  }

  return <LeadRecord lead={lead} />;
}

const OUTCOMES: { key: Feedback["outcome"]; label: string }[] = [
  { key: "unregistered_well", label: "Unregistered well" },
  { key: "registered_well", label: "Registered well" },
  { key: "pdam_customer", label: "PDAM customer" },
  { key: "no_well", label: "No well" },
];

function Fact({
  term,
  label,
  note,
  noteLabel,
  children,
}: {
  term: string;
  label?: ProvenanceLabel;
  note?: ReactNode;
  noteLabel?: ProvenanceLabel;
  children: ReactNode;
}) {
  return (
    <div className="grid grid-cols-[124px_minmax(0,1fr)] gap-x-3 border-b border-line py-3 last:border-b-0">
      <dt className="text-[14px] leading-6 text-ink-3">{term}</dt>
      <dd className="text-[15px] leading-[22px] text-ink">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-semibold">{children}</span>
          {label && <LabelBadge label={label} />}
        </div>
        {note && (
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] leading-5 text-ink-3">
            {note}
            {noteLabel && <LabelBadge label={noteLabel} />}
          </div>
        )}
      </dd>
    </div>
  );
}

function FilterResult({ number, passed }: { number: string; passed: boolean | null }) {
  return (
    <li className="inline-flex items-center gap-1">
      {number}
      {passed == null ? (
        <span className="font-normal text-ink-3">n/a</span>
      ) : passed ? (
        <Check size={17} strokeWidth={2.5} className="text-green-700" role="img" aria-label="passed" />
      ) : (
        <X size={17} strokeWidth={2.5} className="text-red-700" role="img" aria-label="failed" />
      )}
    </li>
  );
}

function LeadRecord({ lead }: { lead: Lead }) {
  const feedbackState = useApi(`lead-feedback-${lead.id}`, (signal) => api.leadFeedback(lead.id, "inspector", signal));
  const [inspector, setInspector] = useState("");
  const [outcome, setOutcome] = useState<Feedback["outcome"]>("unregistered_well");
  const [note, setNote] = useState("");
  const [visitedAt, setVisitedAt] = useState(() => new Date().toLocaleDateString("en-CA")); // local date: before 07:00 in Semarang, UTC is still yesterday
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const visits = feedbackState.data ?? [];
  const overlays = useMemo<OverlayLayer[]>(
    () => [
      {
        id: "lead-shape",
        data: {
          type: "FeatureCollection",
          features: [{ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [lead.polygon] } }],
        },
        layers: [
          { id: "lead-shape-fill", type: "fill", paint: { "fill-color": "#2b70c4", "fill-opacity": 0.3 } },
          { id: "lead-shape-line", type: "line", paint: { "line-color": "#1450a0", "line-width": 2 } },
        ],
      },
    ],
    [lead.polygon],
  );
  const lons = lead.polygon.map((p) => p[0]);
  const lats = lead.polygon.map((p) => p[1]);
  const pad = 0.004;
  const bounds: [[number, number], [number, number]] = [
    [Math.min(...lons) - pad, Math.min(...lats) - pad],
    [Math.max(...lons) + pad, Math.max(...lats) + pad],
  ];

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setSaveError(null);
    try {
      await postFeedback(lead.id, { inspector, outcome, note: note.trim() || null, visited_at: visitedAt || null });
      setNote("");
      feedbackState.reload();
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Saving failed");
    } finally {
      setSaving(false);
    }
  };

  const failed = failedFilters(lead);

  return (
    <LeadShell>
      <header className="mt-2 md:mt-5">
        <div className="flex flex-wrap items-center gap-2">
          {lead.use_class === "unknown" ? (
            <Badge>Site check · class unknown, not a lead</Badge>
          ) : failed.length ? (
            <Badge>Candidate · fails filter {failed.join(", ")}, not a lead</Badge>
          ) : (
            <Badge tone="dark">
              Lead <span className="capitalize">{lead.use_class}</span>
            </Badge>
          )}
          <Badge tone={visits.length ? "blue" : "gray"}>
            {visits.length
              ? `${visits.length} visit${visits.length > 1 ? "s" : ""}`
              : feedbackState.data
                ? "Not visited"
                : feedbackState.error
                  ? "Visits not loaded"
                  : "Loading visits"}
          </Badge>
          <CodeTag>{lead.id}</CodeTag>
        </div>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <div className="min-w-0">
            <h1 className="text-[28px] font-semibold capitalize leading-8 text-ink md:text-[32px] md:leading-10">
              {lead.use_class === "unknown" ? "Unknown class" : lead.use_class} · {lead.district}
            </h1>
            <p className="mt-1 text-[16px] leading-6 text-ink-2">
              {lead.district}
              {lead.regency ? `, ${lead.regency}` : ""}
              <span className="max-sm:hidden"> · </span>
              <span className="whitespace-nowrap max-sm:block">{coordinateText(lead.lat, lead.lon)}</span>
            </p>
            <p className="text-[16px] leading-6 text-ink-2">
              Conservation zone <span className="font-semibold text-ink">{zoneLabel(lead.zone)}</span>
            </p>
          </div>
          <div className="flex flex-wrap gap-2 max-sm:w-full max-sm:*:flex-1">
            <a
              className={cn(LINK_BUTTON, SECONDARY)}
              href={`https://www.google.com/maps/search/?api=1&query=${lead.lat},${lead.lon}`}
              target="_blank"
              rel="noreferrer"
            >
              <MapPinned size={18} /> Open in maps
            </a>
            <a href="#field-result" className={cn(LINK_BUTTON, PRIMARY, "lg:hidden")}>
              <ClipboardCheck size={18} /> Record result
            </a>
          </div>
        </div>
      </header>

      <div className={cn(PANEL, "mt-5 grid lg:grid-cols-[minmax(0,1fr)_400px]")}>
        <section className="flex min-w-0 flex-col">
          <SectionTitle className="px-4 py-3.5 md:px-5" right={<CodeTag>Inspector only</CodeTag>}>
            New-roof footprint
          </SectionTitle>
          <div className="h-[280px] md:h-[340px] lg:h-auto lg:min-h-[340px] lg:flex-1 [&>*]:lg:h-full">
            <OverlayMap overlays={overlays} bounds={bounds} />
          </div>
          <p className="px-4 py-3 text-[14px] leading-5 text-ink-3 md:px-5">
            Footprint traced on 10 m pixels (about one pixel of error at the edges). A patch can hold more
            than one building.
          </p>
        </section>

        <section aria-label="Site facts" className="border-line px-4 py-1 max-lg:border-t md:px-5 lg:border-l">
          <dl>
            <Fact
              term="New roof"
              label={lead.labels.footprint_m2}
              note={`roofed from the ${lead.built_year} dry season`}
              noteLabel={lead.labels.built_year}
            >
              {num(lead.footprint_m2)} m²
            </Fact>
            <Fact term="Conservation zone" label={lead.labels.zone}>
              {zoneLabel(lead.zone)}
            </Fact>
            <Fact term="Water-use class" label={lead.labels.use_class} note={lead.use_class_basis}>
              <span className="capitalize">{lead.use_class}</span>
            </Fact>
            {lead.class_hint && (
              <Fact term="Satellite hint" label={lead.class_hint.label} note={lead.class_hint.basis}>
                <span className="capitalize">{hintClassLabel(lead.class_hint.predicted_class)}</span>
                <span className="font-normal text-ink-3">
                  {" "}
                  ({Math.round(lead.class_hint.water_using_probability * 100)}% water-using score)
                </span>
              </Fact>
            )}
            <Fact term="PDAM supply" label={lead.labels.pdam_status}>
              <span className="font-normal">{lead.pdam_status}</span>
            </Fact>
            <Fact term="Filters 1-4">
              <ul className="flex flex-wrap gap-x-4">
                {["1", "2", "3", "4"].map((key) => (
                  <FilterResult key={key} number={key} passed={lead.filters[key] ?? null} />
                ))}
              </ul>
            </Fact>
            <Fact
              term="Sinking here"
              label={lead.sinking_mm_yr == null ? undefined : lead.labels.sinking_mm_yr}
              note="2023–26, context"
            >
              {lead.sinking_mm_yr == null ? "—" : `${lead.sinking_mm_yr} mm/yr`}
            </Fact>
          </dl>
        </section>
      </div>

      <div className={cn(PANEL, "mt-5 grid items-start lg:grid-cols-[minmax(0,1fr)_400px]")}>
        <section className="min-w-0">
          <SectionTitle className="px-4 py-3.5 md:px-5" right={<CodeTag>Sentinel-2, dry season</CodeTag>}>
            Before and after
          </SectionTitle>
          <div className="grid grid-cols-2 gap-0.5">
            {([2022, 2026] as const).map((year) => (
              <figure key={year} className="min-w-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={leadImageUrl(lead.id, year)}
                  alt={`Sentinel-2 true colour ${year} around lead ${lead.id}`}
                  className="aspect-square w-full bg-subtle text-[14px] [image-rendering:pixelated]"
                />
                <figcaption className="px-4 py-3 text-[14px] leading-5 text-ink-3 md:px-5">
                  {year === 2022 ? "2022, when the zone map was made" : "2026, new roof outlined"} · 640 m across
                </figcaption>
              </figure>
            ))}
          </div>
        </section>

        <section
          id="field-result"
          aria-labelledby="field-result-title"
          className="scroll-mt-[var(--bar-h)] self-stretch border-line px-4 py-4 max-lg:border-t md:px-5 lg:border-l"
        >
          <h2 id="field-result-title" className="text-[20px] font-semibold leading-6 text-ink">
            Record field result
          </h2>
          <form onSubmit={submit} className="mt-3 space-y-4">
            <div role="radiogroup" aria-labelledby="field-result-title" className="grid gap-2 sm:grid-cols-2">
              {OUTCOMES.map((item) => (
                <label
                  key={item.key}
                  className={cn(
                    "flex min-h-12 cursor-pointer items-center gap-2.5 rounded-md border px-3 text-[16px] font-medium leading-5 text-ink transition-colors lg:min-h-11 lg:text-[15px]",
                    outcome === item.key ? "border-blue-700 bg-blue-100" : "border-line-strong hover:bg-bg",
                  )}
                >
                  <input
                    type="radio"
                    name="outcome"
                    className="size-5 shrink-0 accent-blue-700"
                    checked={outcome === item.key}
                    onChange={() => setOutcome(item.key)}
                  />
                  {item.label}
                </label>
              ))}
            </div>
            <div className="grid gap-x-3 gap-y-4 sm:grid-cols-2">
              <label className="text-[15px] font-semibold text-ink">
                Inspector name
                <input
                  required
                  autoComplete="name"
                  value={inspector}
                  onChange={(event) => setInspector(event.target.value)}
                  className={cn(INPUT, "h-12 lg:h-11")}
                />
              </label>
              <label className="text-[15px] font-semibold text-ink">
                Visit date
                <input
                  type="date"
                  value={visitedAt}
                  onChange={(event) => setVisitedAt(event.target.value)}
                  className={cn(INPUT, "h-12 lg:h-11")}
                />
              </label>
            </div>
            <label className="block text-[15px] font-semibold text-ink">
              What did you find? (optional)
              <textarea
                value={note}
                onChange={(event) => setNote(event.target.value)}
                rows={3}
                className={cn(INPUT, "py-2")}
              />
            </label>
            {saveError && (
              <p role="alert" className="text-[15px] leading-5 text-red-700">
                {saveError}
              </p>
            )}
            <Button
              type="submit"
              variant="primary"
              size="md"
              className="max-sm:h-12 max-sm:w-full"
              icon={<ClipboardCheck size={18} />}
              disabled={saving || !inspector.trim()}
            >
              {saving ? "Saving…" : "Save visit"}
            </Button>
          </form>
          {feedbackState.error && (
            <div className="mt-4">
              <ErrorBlock message={feedbackState.error} retry={feedbackState.reload} />
            </div>
          )}
          <ul aria-live="polite" className="mt-4 divide-y divide-line border-t border-line empty:hidden">
            {visits.map((visit) => (
              <li key={visit.id} className="py-3 text-[14px] leading-5 text-ink-2 wrap-anywhere">
                <span className="font-semibold text-ink">{OUTCOMES.find((o) => o.key === visit.outcome)?.label}</span> ·{" "}
                {visit.visited_at} · {visit.inspector}
                {visit.note && <span className="mt-0.5 block text-ink-3">{visit.note}</span>}
              </li>
            ))}
          </ul>
          <p className="mt-4 text-[14px] leading-5 text-ink-3">
            A lead is a reason to visit, not a verdict. Each saved visit feeds the hit rate per class (V6).
          </p>
        </section>
      </div>

      <section className="mt-6">
        <h2 className="text-[20px] font-semibold leading-6 text-ink">Provenance</h2>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {lead.source_ids.map((id) => (
            <CodeTag key={id}>{id}</CodeTag>
          ))}
        </div>
      </section>

      <Link href="/leads" className={cn(LINK_BUTTON, SECONDARY, "mt-6 max-sm:w-full")}>
        <ArrowLeft size={17} /> Back to all leads
      </Link>
    </LeadShell>
  );
}
