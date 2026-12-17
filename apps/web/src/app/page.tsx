import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { RouteLine } from "@/components/neraca/route-line";
import { Badge, cn } from "@/components/neraca/ui";

const WRAP = "mx-auto max-w-[1600px] px-4 md:px-8";
const ON_NAVY_ACTION =
  "inline-flex h-[52px] items-center justify-center gap-2 rounded-md bg-surface px-6 text-[17px] font-semibold text-navy-900 transition-colors hover:bg-blue-100 active:translate-y-px";
const H2 = "text-balance text-[30px] font-semibold leading-[1.1] tracking-[-0.01em] text-ink md:text-[40px]";

const NAV = [
  ["Accounts", "/accounts"],
  ["Leads", "/leads"],
  ["Pipes", "/pipes"],
  ["Methods", "/methods"],
] as const;

/** Semarang City 2023, million m³ a year. */
const DECLARED = 10.07;
const LOW = 27.9;
const HIGH = 54.7;
const SCALE_END = 60;
const TICKS = [0, 15, 30, 45, 60];
const at = (value: number) => `${(value / SCALE_END) * 100}%`;
const ROUTE_LABEL = `Semarang City, 2023: ${DECLARED} million m³ declared, against a validated estimate of ${LOW} to ${HIGH} million m³ a year.`;

function StopText({ title, tag, tone, children }: { title: string; tag: string; tone: string; children: string }) {
  return (
    <>
      <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[17px] font-semibold leading-6 text-white md:text-[18px]">
        {title} <Badge tone={tone}>{tag}</Badge>
      </p>
      <p className="mt-1 text-[14px] leading-5 text-blue-200 md:text-[15px]">{children}</p>
    </>
  );
}

const DECLARED_STOP = (
  <StopText title="Declared 2023" tag="Data" tone="green">
    ESDM office record, 35 regencies and cities
  </StopText>
);
const ESTIMATE_STOP = (
  <StopText title="Validated estimate" tag="Validated" tone="blue">
    P10–P90, 16 km demand split
  </StopText>
);

/**
 * The line travels once on load: a shade over the two stretches after the declared stop is wiped away towards the
 * high estimate. At rest the shade is clipped to nothing, so without the transition the line is simply complete.
 */
const TRAVEL = "pointer-events-none absolute motion-safe:transition-[clip-path] motion-safe:delay-300 motion-safe:duration-[1200ms] motion-safe:ease-[cubic-bezier(0.16,1,0.3,1)] motion-safe:starting:[clip-path:inset(0)]";
const LOW_ALONG = `${((LOW - DECLARED) / (HIGH - DECLARED)) * 100}%`;

/**
 * The same three stops twice: across the panel from md up, top to bottom on phones. The unused one is invisible
 * instead of display: none, because a display change would replay the travel each time the breakpoint is crossed.
 */
function HeroRoute() {
  const figure = "text-[44px] font-bold leading-none tracking-[-0.02em] text-white md:text-[clamp(56px,7vw,112px)] md:leading-[0.9]";
  return (
    <div className={cn(WRAP, "pb-8 pt-5 md:pb-14 md:pt-14")}>
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-1 text-[15px] leading-5 text-blue-100">
        <p>Semarang City, 2023 · million m³ a year</p>
        <p className="flex items-center gap-2.5">
          <span aria-hidden className="w-9 shrink-0 border-t-4 border-dashed border-gap" />
          Distance from declared to the low estimate
        </p>
      </div>

      {/* zoom makes the shared line sign-sized; the labels are inset by its scaled 12 px end padding */}
      <div className="mt-8 [--z:1.5] max-md:invisible max-md:absolute max-md:size-0 max-md:overflow-hidden xl:[--z:2]">
        <div className="relative mx-[calc(12px*var(--z))] h-[clamp(56px,7vw,112px)]">
          <p className={cn(figure, "absolute bottom-0 -ml-3")} style={{ left: at(DECLARED) }}>{DECLARED}</p>
          <p className={cn(figure, "absolute bottom-0 -ml-3")} style={{ left: at(LOW) }}>{LOW}</p>
          <p className={cn(figure, "absolute bottom-0 -mr-5")} style={{ right: at(SCALE_END - HIGH) }}>{HIGH}</p>
        </div>
        <div className="relative mt-4">
          <RouteLine size="lg" onDark declared={DECLARED} low={LOW} high={HIGH} max={SCALE_END} label={ROUTE_LABEL} className="[zoom:var(--z)]" />
          <div aria-hidden className="pointer-events-none absolute inset-y-0 inset-x-[calc(12px*var(--z))] [--r:calc(12px*var(--z))]">
            <div className={cn(TRAVEL, "inset-y-0 [clip-path:inset(0_0_0_100%)]")} style={{ left: at(DECLARED), width: at(HIGH - DECLARED) }}>
              <span className="absolute inset-y-0 left-[var(--r)] bg-navy-900/65" style={{ width: `calc(${LOW_ALONG} - 2 * var(--r))` }} />
              <span className="absolute inset-y-0 right-[var(--r)] bg-navy-900/65" style={{ left: `calc(${LOW_ALONG} + var(--r))` }} />
            </div>
          </div>
        </div>
        <div aria-hidden className="relative mx-[calc(12px*var(--z))] mt-2 h-5 text-[14px] leading-5 text-blue-200">
          {TICKS.map((tick) => (
            <span key={tick} className="absolute -translate-x-1/2" style={{ left: at(tick) }}>{tick}</span>
          ))}
        </div>
        <div className="relative mx-[calc(12px*var(--z))] mt-4 min-h-[72px]">
          <div className="relative -left-3 pr-4" style={{ marginLeft: at(DECLARED), width: at(LOW - DECLARED) }}>{DECLARED_STOP}</div>
          <div className="absolute top-0 -ml-3" style={{ left: at(LOW) }}>{ESTIMATE_STOP}</div>
        </div>
      </div>

      <div className="relative mt-5 h-[460px] min-[375px]:h-[400px] md:invisible md:absolute md:size-0 md:overflow-hidden">
        <div role="img" aria-label={ROUTE_LABEL} className="absolute inset-y-0 left-7 w-7">
          <span className="absolute inset-y-0 left-1/2 w-2 -translate-x-1/2 bg-white/20" />
          <span className="absolute left-1/2 -translate-x-1/2 border-l-8 border-dashed border-gap" style={{ top: at(DECLARED), height: at(LOW - DECLARED) }} />
          <span className="absolute left-1/2 w-3.5 -translate-x-1/2 bg-blue-200" style={{ top: at(LOW), height: at(HIGH - LOW) }} />
          <span className="absolute size-7 -translate-y-1/2 rounded-full bg-white" style={{ top: at(DECLARED) }} />
          {[LOW, HIGH].map((value) => (
            <span key={value} className="absolute size-7 -translate-y-1/2 rounded-full border-[6px] border-blue-200 bg-navy-900" style={{ top: at(value) }} />
          ))}
          <div className={cn(TRAVEL, "inset-x-0 [clip-path:inset(100%_0_0_0)]")} style={{ top: at(DECLARED), height: at(HIGH - DECLARED) }}>
            <span className="absolute inset-x-0 top-3.5 bg-navy-900/65" style={{ height: `calc(${LOW_ALONG} - 28px)` }} />
            <span className="absolute inset-x-0 bottom-3.5 bg-navy-900/65" style={{ top: `calc(${LOW_ALONG} + 14px)` }} />
          </div>
        </div>
        <div aria-hidden className="absolute inset-y-0 left-0 w-5 text-right text-[13px] leading-4 text-blue-200">
          {TICKS.map((tick) => (
            <span key={tick} className="absolute right-0 -translate-y-1/2" style={{ top: at(tick) }}>{tick}</span>
          ))}
        </div>
        {[
          { value: DECLARED, text: DECLARED_STOP },
          { value: LOW, text: ESTIMATE_STOP },
          { value: HIGH, text: null },
        ].map(({ value, text }) => (
          <div key={value} className="absolute left-[72px] right-0 -mt-[22px]" style={{ top: at(value) }}>
            <p className={figure}>{value}</p>
            {text && <div className="mt-1.5">{text}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * A capture of the app. Phones get their own picture with its own alt text; the browser skips a lazy image that is
 * not displayed, so each viewport loads one file.
 */
function Screen({ name, alt, phoneAlt }: { name: string; alt: string; phoneAlt: string }) {
  const frame = "h-auto w-full rounded-lg border border-line-strong";
  return (
    <>
      <Image src={`/preview/${name}-phone.png`} alt={phoneAlt} width={390} height={620} sizes="390px" className={cn(frame, "max-w-[390px] md:hidden")} />
      <Image src={`/preview/${name}.png`} alt={alt} width={1440} height={900} sizes="(width < 64rem) 85vw, 60vw" className={cn(frame, "max-md:hidden")} />
    </>
  );
}

const RAIL = "absolute left-[18px] w-2 md:left-[29px] md:w-3.5";

/** One stop on the tools line: a name sign the line runs through, then what the tool does and its screen. */
function ToolStop({
  name,
  href,
  link,
  body,
  who,
  meta,
  note,
  first,
  children,
}: {
  name: string;
  href: string;
  link: string;
  body: string;
  who: string;
  meta: string;
  note?: ReactNode;
  first?: boolean;
  children: ReactNode;
}) {
  return (
    <article className="relative pb-14 md:pb-20">
      <span aria-hidden className={cn(RAIL, "inset-y-0 bg-blue-700")} />
      <div className="relative flex flex-wrap items-center justify-between gap-x-8 rounded-md bg-navy-900 py-3 pl-[52px] pr-4 text-white md:py-4 md:pl-[88px] md:pr-8">
        <span aria-hidden className={cn(RAIL, "bottom-0 bg-blue-200", first ? "top-8 md:top-10" : "top-0")} />
        <span aria-hidden className="absolute left-2 top-[14px] size-7 rounded-full border-[6px] border-blue-200 bg-navy-900 md:left-4 md:top-5 md:size-10 md:border-8" />
        <h3 className="text-[25px] font-bold leading-8 tracking-[-0.01em] md:text-[32px] md:leading-[48px]">{name}</h3>
        <Link href={href} className="inline-flex min-h-11 items-center gap-2 text-[16px] font-semibold underline-offset-4 hover:underline md:text-[17px]">
          {link} <ArrowRight size={18} className="shrink-0" />
        </Link>
      </div>
      <div className="grid gap-x-12 gap-y-5 pl-[52px] pt-5 md:pl-[88px] md:pt-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div className="gap-x-12 md:max-lg:grid md:max-lg:grid-cols-2">
          <p className="text-[16px] leading-[25px] text-ink-2">{body}</p>
          <div className="max-md:mt-4 lg:mt-5">
            <p className="text-[15px] font-semibold leading-[22px] text-ink">Used by {who}</p>
            <p className="text-[14px] leading-5 text-ink-3">{meta}</p>
            {note && <p className="mt-3 text-[14px] leading-5 text-ink-3">{note}</p>}
          </div>
        </div>
        <div>{children}</div>
      </div>
    </article>
  );
}

const LABEL_ROWS = [
  {
    tag: "Validated",
    tone: "blue",
    title: "Checked against a true value",
    body: "The 16 km demand split matches the city total; radar rates are tied to GNSS stations.",
  },
  {
    tag: "Lead",
    tone: "amber",
    title: "A reason to look, not a verdict",
    body: "The 4 km demand map, inspection leads and the pipe ranking. Always shown as a range.",
  },
  {
    tag: "Data",
    tone: "green",
    title: "As published, with the arithmetic shown",
    body: "Declared volumes, the NPA price table and the 2022 conservation zones, plus the tax gap and tax per m³ computed from them.",
  },
  {
    tag: "Missing",
    tone: "red",
    title: "Not estimated is not zero",
    body: "When a number is not in the record it stays grey and says so. It is never filled with a guess.",
  },
];

const REGULATOR_POINTS = [
  {
    title: "About 80% of Semarang’s sinking follows soft-clay thickness.",
    body: "The rest is a regional fall in deep-aquifer pressure. A sinking bowl does not point at one well, so leads come from buildings and zoning instead.",
  },
  {
    title: "Names stay with the ESDM office.",
    body: "The public view shows areas, ranges and land-use classes. Permit holders, well locations and field photos stay behind sign-in.",
  },
  {
    title: "Tests are written down before they run.",
    body: "The Arizona check for leads and the West Semarang SPAM check for pipes each have a pass mark set in advance.",
  },
];

const CREDITS = [
  "Central Java ESDM office open data, 2020–23 · CC-BY",
  "Central Java Governor Regulation 7/2025 groundwater price",
  "Semarang City Bylaw 10/2023",
  "Sentinel-1 LiCSAR · COMET",
  "geoBoundaries · regency and city boundaries",
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-bg">
      <div className="bg-navy-900 text-white">
        <header className="flex flex-wrap items-stretch border-b border-white/15">
          <Link href="/" className="flex h-[var(--bar-h)] shrink-0 items-center bg-surface px-4 md:px-8">
            <Image src="/AquiFair_logo_for_light_bg.png" alt="AquiFair home" width={108} height={28} preload />
          </Link>
          <nav aria-label="Main" className="order-last grid w-full grid-cols-4 border-t border-white/15 md:order-none md:ml-auto md:flex md:w-auto md:border-t-0">
            {NAV.map(([label, href]) => (
              <Link
                key={href}
                href={href}
                className="flex h-11 items-center justify-center text-[16px] font-semibold text-blue-100 transition-colors hover:bg-navy-800 hover:text-white md:h-auto md:px-4"
              >
                {label}
              </Link>
            ))}
          </nav>
          <Link
            href="/sign-in"
            className="flex items-center px-4 text-[16px] font-semibold text-white underline underline-offset-4 hover:bg-navy-800 max-md:ml-auto md:px-8"
          >
            Sign in
          </Link>
        </header>

        <div className={cn(WRAP, "flex flex-col pt-6 md:pt-14")}>
          <h1 className="max-w-[19em] text-balance text-[34px] font-bold leading-[1.05] tracking-[-0.02em] md:text-[clamp(44px,4.5vw,72px)]">
            Semarang City declared 10 million&nbsp;m³ of groundwater in 2023. It used somewhere between 25 and 48.
          </h1>
          <p className="mt-1 max-w-[68ch] text-[16px] leading-6 text-blue-100 max-md:order-last md:mt-5 md:text-[18px] md:leading-[27px]">
            AquiFair puts that gap on a map for every regency and city in Central Java, shows inspectors the new large
            buildings most likely to have drilled, and shows where piped water should replace pumps.
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-x-7 gap-y-1 md:mt-7">
            <Link href="/accounts" className={cn(ON_NAVY_ACTION, "max-sm:w-full")}>
              Open the account book
            </Link>
            <Link href="/methods" className="inline-flex min-h-11 items-center gap-2 text-[17px] font-semibold text-white underline-offset-4 hover:underline">
              How the estimate works <ArrowRight size={18} />
            </Link>
          </div>
        </div>

        <HeroRoute />
      </div>

      <main>
        <section aria-label="What the gap is worth" className="bg-surface">
          <div className={cn(WRAP, "grid gap-x-12 gap-y-7 py-8 md:grid-cols-2 md:py-10 xl:grid-cols-[auto_auto_minmax(0,1fr)] xl:gap-x-20")}>
            <dl className="contents">
              <div>
                <dt className="flex items-center gap-2.5 text-[16px] font-semibold text-ink">
                  Taxable gap <Badge>Calculated</Badge>
                </dt>
                <dd className="mt-2 text-[34px] font-semibold leading-10 text-gap-ink md:text-[40px] md:leading-[46px]">
                  −17.2 to 44.6 <span className="text-[16px] font-medium leading-none text-ink-3">Mm³/yr</span>
                </dd>
                <dd className="mt-1 text-[15px] text-ink-3">After exempt household wells</dd>
              </div>
              <div>
                <dt className="flex items-center gap-2.5 text-[16px] font-semibold text-ink">
                  Tax per 1 Mm³ <Badge>Calculated</Badge>
                </dt>
                <dd className="mt-2 text-[34px] font-semibold leading-10 text-gap-ink md:text-[40px] md:leading-[46px]">Rp 8.85–13.43 bn</dd>
                <dd className="mt-1 text-[15px] text-ink-3">Undeclared business use</dd>
              </div>
            </dl>
            <p className="max-w-[62ch] text-[15px] leading-[23px] text-ink-2 md:max-xl:col-span-2 xl:self-center">
              The tax figure prices the undeclared business part only, at 0.20 × NPA. The estimate is checked at 16 km
              against the city total. Sources: Central Java ESDM office 2023; Central Java Governor Regulation 7/2025.
            </p>
          </div>
        </section>

        <section className={cn(WRAP, "pt-14 md:pt-24")}>
          <h2 className={cn(H2, "mb-7 md:mb-10")}>Three tools, one set of numbers</h2>

          <ToolStop
            first
            name="Groundwater accounts"
            href="/accounts"
            link="Open groundwater accounts"
            body="Declared use against estimated use for every regency and city, priced with the official NPA table. The gap is split into real decline, under-reporting and unregistered wells, so the tax figure is never one number."
            who="Revenue agency · ESDM office · city council"
            meta="35 regencies and cities · 2020–2023 · NPA K1–K5"
          >
            <Screen
              name="accounts"
              alt="The accounts screen: controls on the left, a map of Central Java’s regencies and cities in the middle, and the list of regencies and cities on the right."
              phoneAlt="The accounts screen on a phone: the title, a map of Central Java’s regencies and cities, and the start of the Semarang City summary below it."
            />
            <p className="mt-3 max-w-[75ch] text-[14px] leading-5 text-ink-3">
              The account is a view, not a verdict. Values outside Semarang City stay at “not estimated” until there is a
              validated 16 km split.
            </p>
          </ToolStop>

          <ToolStop
            name="Inspection leads"
            href="/leads"
            link="Open inspection leads"
            body="New large buildings inside no-new-permit zones and outside the PDAM network, ranked for a visit. Inspectors record what they find, and the hit rate per class decides next month’s list."
            who="ESDM office inspectors"
            meta="Semarang–Demak · official 2022 zones · Sentinel-2 2021–26 · OSM classes"
            note={
              <>
                <Badge tone="amber" className="mr-2">Proxy for filter 4</Badge>
                Filter 4 uses a district coverage proxy until PDAM shares village data.
              </>
            }
          >
            <Screen
              name="leads"
              alt="The inspection leads screen: filters on the left, a map of Semarang and Demak coloured by conservation zone with lead points in the middle, and the lead list on the right."
              phoneAlt="The inspection leads screen on a phone: the title, a map of Semarang and Demak coloured by conservation zone with lead points, and the start of the zone legend below it."
            />
          </ToolStop>

          <ToolStop
            name="Pipes instead of pumps"
            href="/pipes"
            link="Open pipes instead of pumps"
            body="Where piped surface water should replace the most groundwater, weighted by soft-clay thickness. The West Semarang SPAM test checks whether sinking slowed where pipes arrived."
            who="Water utility · planning agency · public works"
            meta="22 blocks of 4 km · West Semarang SPAM test run, inconclusive"
            note="Semarang–Demak only."
          >
            <Screen
              name="pipes"
              alt="The pipes screen: controls on the left, a map of Semarang and Demak divided into 4 km blocks in the middle, and the block list on the right."
              phoneAlt="The pipes screen on a phone: the title, a map of Semarang and Demak divided into 4 km blocks, and the start of the priority score legend below it."
            />
          </ToolStop>
        </section>

        <section className="bg-surface">
          <div className={cn(WRAP, "py-14 md:py-20")}>
            <div className="grid gap-x-12 gap-y-4 lg:grid-cols-2 lg:items-end">
              <h2 className={H2}>Every number carries its label</h2>
              <p className="max-w-[66ch] text-[16px] leading-[25px] text-ink-2">
                Radar shows where the ground sinks, not which well caused it. So AquiFair follows water and money, and
                says how sure each figure is.
              </p>
            </div>
            <dl className="mt-8 border-t border-line-strong md:mt-10">
              {LABEL_ROWS.map((row) => (
                <div key={row.tag} className="grid gap-x-8 gap-y-1.5 border-b border-line py-5 md:grid-cols-[110px_minmax(0,1fr)_minmax(0,1.4fr)] lg:grid-cols-[160px_minmax(0,1fr)_minmax(0,1.4fr)]">
                  <dt className="contents">
                    <span><Badge tone={row.tone}>{row.tag}</Badge></span>
                    <span className="text-[18px] font-semibold leading-6 text-ink">{row.title}</span>
                  </dt>
                  <dd className="max-w-[66ch] text-[16px] leading-6 text-ink-2">{row.body}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className={cn(WRAP, "grid gap-x-16 gap-y-10 py-14 md:py-24 lg:grid-cols-2")}>
          <div>
            <h2 className={H2}>Built to be used by a regulator</h2>
            <p className="mt-5 max-w-[24em] text-balance text-[21px] leading-[1.35] text-ink-2 md:text-[26px]">
              <strong className="font-semibold text-ink">The rule:</strong> No figure leaves the app without its year, its
              source and its range.
            </p>
          </div>
          <ul className="space-y-7 lg:pt-2">
            {REGULATOR_POINTS.map((point) => (
              <li key={point.title}>
                <h3 className="text-[18px] font-semibold leading-6 text-ink">{point.title}</h3>
                <p className="mt-1.5 max-w-[66ch] text-[16px] leading-[25px] text-ink-2">{point.body}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="bg-navy-900 text-white">
          <div className={cn(WRAP, "flex flex-col items-start justify-between gap-x-12 gap-y-6 py-12 md:flex-row md:items-center md:py-16")}>
            <div>
              <h2 className="text-balance text-[30px] font-bold leading-[1.1] tracking-[-0.01em] md:text-[40px]">
                Open the account for your regency or city
              </h2>
              <p className="mt-3 text-[16px] leading-6 text-blue-100">
                Public view, no sign-in. Figures are ranges with their source and year.
              </p>
            </div>
            <Link href="/accounts" className={cn(ON_NAVY_ACTION, "shrink-0 max-sm:w-full")}>
              Open the accounts
            </Link>
          </div>
        </section>
      </main>

      <footer className="bg-surface">
        <div className={cn(WRAP, "py-10")}>
          <div className="grid gap-x-12 gap-y-9 md:grid-cols-2 lg:grid-cols-[1fr_1fr_1.4fr]">
            <div className="text-[14px] leading-5">
              <Image src="/AquiFair_logo_for_light_bg.png" alt="AquiFair" width={108} height={28} />
              <p className="mt-4 text-ink-2">
                ASEAN Geospatial Challenge 2027
                <br />
                National Level Indonesia
              </p>
              <p className="mt-2 max-w-[300px] text-ink-3">Aligned with SDG 6.1, 6.4, 6.5, 11.5, 13.1, 16.6 and 17.1.</p>
            </div>

            <nav aria-labelledby="footer-explore">
              <h2 id="footer-explore" className="text-[16px] font-semibold text-ink">Explore</h2>
              <ul className="mt-1 grid grid-cols-2 gap-x-6 md:mt-2">
                {[...NAV, ["ASEAN comparison", "/accounts/asean"] as const].map(([label, href]) => (
                  <li key={href}>
                    <Link href={href} className="flex min-h-11 items-center text-[15px] text-ink-2 hover:text-ink hover:underline md:min-h-8">
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>

            <div className="md:col-span-2 lg:col-span-1">
              <h2 className="text-[16px] font-semibold text-ink">Data</h2>
              <ul className="mt-2 space-y-1.5 text-[14px] leading-5 text-ink-3">
                {CREDITS.map((credit) => (
                  <li key={credit}>{credit}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="mt-9 flex flex-wrap justify-between gap-x-8 gap-y-1 border-t border-line pt-5 text-[14px] leading-5 text-ink-3">
            <span>AquiFair · public view, no sign-in</span>
            <span>Ranges, sources and years travel with every figure.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
