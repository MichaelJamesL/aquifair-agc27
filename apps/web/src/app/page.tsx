import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { CityScene } from "@/components/landing/city-scene";
import { GroundCompare } from "@/components/landing/ground-compare";
import { Badge, cn } from "@/components/neraca/ui";
import { SINK_COLOURS } from "@/lib/ground";

const WRAP = "mx-auto max-w-[1600px] px-4 md:px-8";
const ON_NAVY_ACTION =
  "inline-flex h-[52px] items-center justify-center gap-2 rounded-md bg-surface px-6 text-[17px] font-semibold text-navy-900 transition-colors hover:bg-blue-100 active:translate-y-px";
const ACTION =
  "inline-flex h-[52px] items-center justify-center gap-2 rounded-md bg-blue-700 px-6 text-[17px] font-semibold text-white transition-colors hover:bg-primary-hover active:translate-y-px";
const H2 = "text-balance text-[30px] font-bold leading-[1.08] tracking-[-0.015em] md:text-[clamp(36px,3.4vw,52px)] lying:text-[24px]";

const NAV = [
  ["Accounts", "/accounts"],
  ["Leads", "/leads"],
  ["Pipes", "/pipes"],
  ["Methods", "/methods"],
] as const;

/**
 * One chapter of the story. The text stays put while the city behind it changes: on the left from lg up, at the bottom
 * on narrow screens. Without the 3D scene a day chapter stands on the light ground.
 */
function Chapter({ day, long, children }: { day?: boolean; long?: boolean; children: ReactNode }) {
  return (
    <section
      data-chapter
      className={cn(
        "relative",
        long ? "h-[260svh]" : "h-[170svh]",
        day ? "text-ink group-data-[scene=off]/scene:bg-bg" : "text-white",
        "group-data-[scene=off]/scene:h-auto",
      )}
    >
      <div className="sticky top-0 flex min-h-svh items-end lg:items-center group-data-[scene=off]/scene:static group-data-[scene=off]/scene:min-h-0 group-data-[scene=off]/scene:py-16">
        <div className={cn(WRAP, "w-full pb-7 md:pb-12 lg:pb-0")}>
          <div className="max-w-[560px] lg:w-[min(40%,540px)] lying:max-w-[46%]">{children}</div>
        </div>
      </div>
    </section>
  );
}

const Body = ({ children, night }: { children: ReactNode; night?: boolean }) => (
  <p className={cn("mt-3 text-[16px] leading-6 md:mt-5 md:text-[19px] md:leading-[29px] lying:mt-3 lying:text-[16px] lying:leading-6", night ? "text-blue-100" : "text-ink-2")}>{children}</p>
);
const Note = ({ children, night }: { children: ReactNode; night?: boolean }) => (
  <p className={cn("mt-3 text-[14px] leading-5 md:mt-5", night ? "text-blue-200" : "text-ink-3")}>{children}</p>
);

const COLUMN_KEY = [
  ["bg-white", "10.07 declared in 2023", "Official", "green"],
  ["bg-gap", "17.8 not declared, at the low estimate", "Calculated", "gray"],
  ["bg-blue-200", "27.9 to 54.7 in the tested estimate", "Validated", "blue"],
] as const;

const FUNNEL = [
  [507, "new large roofs since 2022"],
  [79, "are a factory, hotel, mall or hospital"],
  [22, "stand in a critical or damaged zone"],
  [20, "are left after the piped-water check"],
] as const;

const SCREENS = [
  ["accounts", "Accounts", "Who declared, and what the gap is worth", "The accounts screen: a map of Central Java’s regencies and cities with their figures beside it."],
  ["leads", "Leads", "Where to send an inspector next", "The inspection leads screen: a map of Semarang and Demak coloured by conservation zone."],
  ["pipes", "Pipes", "Where piped water should come first", "The pipes screen: a map of Semarang and Demak divided into 4 km blocks."],
] as const;

const LABEL_ROWS = [
  ["Validated", "blue", "Our method passed a test with its pass mark set in advance."],
  ["Official", "green", "Shown as published, with the source and year."],
  ["Not validated", "amber", "Our estimate, with no independent check yet."],
  ["Missing", "red", "Not in the record, so we leave it empty."],
] as const;

const CREDITS = [
  "Central Java ESDM office open data, 2020–23 · CC-BY",
  "Central Java Governor Regulation 7/2025 groundwater price",
  "Semarang City Bylaw 10/2023",
  "Sentinel-1 LiCSAR · COMET",
  "ESA WorldCover 2021 · CC-BY",
  "geoBoundaries · regency and city boundaries",
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-bg">
      <main>
        <CityScene>
          <section data-chapter className="relative flex min-h-svh flex-col text-white lg:h-[135svh]">
            <header className="flex flex-wrap items-stretch border-b border-white/15 max-md:bg-navy-900">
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

            <div className="flex flex-1 items-end lg:min-h-[calc(100svh-var(--bar-h))] lg:flex-none lg:items-center">
              <div className={cn(WRAP, "w-full pb-7 md:pb-12 lg:pb-16")}>
                <h1 className="max-w-[11em] text-balance text-[38px] font-bold leading-[1.02] tracking-[-0.025em] md:text-[clamp(48px,5.4vw,88px)] lying:max-w-[46%] max-lg:[@media(max-height:740px)]:text-[32px]">
                  Semarang declared 10&nbsp;million&nbsp;m³ of groundwater. It likely used 28 to 55.
                </h1>
                <p className="mt-4 max-w-[30em] text-[17px] leading-[25px] text-blue-100 md:mt-6 md:text-[20px] md:leading-[30px] lying:mt-3 lying:max-w-[46%] lying:text-[16px] lying:leading-6">
                  The city is sinking while most of its pumping goes undeclared. AquiFair shows how big the gap is,
                  where to inspect, and where pipes should replace wells.
                </p>
                <div className="mt-5 flex flex-wrap items-center gap-x-7 gap-y-1 md:mt-8 lying:mt-4">
                  <Link href="/accounts" className={cn(ON_NAVY_ACTION, "max-sm:w-full")}>
                    Open the accounts
                  </Link>
                  <Link href="/methods" className="inline-flex min-h-11 items-center gap-2 text-[17px] font-semibold text-white underline-offset-4 hover:underline">
                    How the estimate works <ArrowRight size={18} />
                  </Link>
                </div>
                <p className="mt-3 text-[14px] leading-5 text-blue-200 md:mt-8 max-lg:[@media(max-height:740px)]:hidden">
                  Real terrain of Semarang and Demak. Each light is one built-up hectare.
                </p>
              </div>
            </div>
          </section>

          <Chapter>
            <h2 className={H2}>Even the low estimate leaves 17.8&nbsp;million&nbsp;m³ undeclared</h2>
            <Body night>
              Household wells are exempt, so not all of it is owed. The taxable part could be anything from nothing to
              44.6
              million m³ a year. Each million is worth Rp 8.85–13.43 billion in tax.
            </Body>
            <ul className="mt-4 space-y-2 md:mt-7 md:space-y-3">
              {COLUMN_KEY.map(([colour, text, tag, tone]) => (
                <li key={text} className="flex items-center gap-3 text-[15px] leading-5 md:text-[16px]">
                  <span aria-hidden className={cn("size-4 shrink-0 rounded-sm", colour)} />
                  {text}
                  <Badge tone={tone}>{tag}</Badge>
                </li>
              ))}
            </ul>
            <Note night>
              Figures are in million m³ a year. The column only shows volume; it does not stand on a real site. The
              estimate is not tied to one year.
            </Note>
          </Chapter>

          <Chapter long>
            <p className="text-[44px] font-bold leading-none tracking-[-0.02em] md:text-[clamp(64px,6vw,96px)] lying:text-[40px]" data-year>
              Oct 2026
            </p>
            <h2 className={cn(H2, "mt-3 md:mt-5")}>88 km² of ground is now at least a metre lower</h2>
            <Body night>
              Radar satellites have measured Semarang and Demak since November 2014. The deepest spot has dropped 1.68
              m.
            </Body>
            <div className="mt-4 max-w-[400px] md:mt-7">
              <div aria-hidden className="flex h-3 overflow-hidden rounded-sm">
                {["#1b2f63", ...SINK_COLOURS.slice(0, 4).reverse()].map((colour) => (
                  <span key={colour} className="flex-1" style={{ background: colour }} />
                ))}
              </div>
              <div className="mt-1.5 flex justify-between text-[14px] leading-5 text-blue-100">
                <span>0 m</span>
                <span>0.4</span>
                <span>0.8</span>
                <span>1.2</span>
                <span>1.6 m lower</span>
              </div>
            </div>
            <Note night>
              <span aria-hidden className="mr-2 inline-block size-3 rounded-sm bg-[#5d6880] align-[-1px]" />
              Grey areas have no radar reading and are not counted. The sinking is drawn 800 times larger than life.
              This is not a flood map.
            </Note>
          </Chapter>

          <section data-cover className="relative min-h-svh bg-bg text-ink">
            <div className={cn(WRAP, "grid items-center gap-x-14 gap-y-8 py-16 md:py-24 lg:min-h-svh lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)]")}>
              <div>
                <h2 className={H2}>When wells drain the sand, the clay above it shrinks</h2>
                <Body>
                  Deep wells draw on water held in sand. When the pressure drops, the soft clay above is squeezed and
                  the
                  ground comes down with it. Putting the water back does not lift it again.
                </Body>
                <Body>
                  Radar cannot tell which well caused it, because about 80% of the pattern follows how thick the clay
                  is. So AquiFair compares declared water with estimated use and works out the tax on the difference.
                </Body>
              </div>
              <GroundCompare />
            </div>
          </section>

          <Chapter day>
            <h2 className={H2}>See what each region declared, and what is missing</h2>
            <Body>
              All 35 regencies and cities of Central Java in one account book, priced with the official tariff. Semarang
              City also has a tested estimate to compare its record with.
            </Body>
            <Note>Taller means more water declared in 2023. Made for the revenue agency, the ESDM office and the city council.</Note>
            <Link href="/accounts" className={cn(ACTION, "mt-4 max-sm:w-full md:mt-7")}>
              Open accounts <ArrowRight size={18} />
            </Link>
          </Chapter>

          <Chapter day>
            <h2 className={H2}>Send inspectors to 20 buildings, not 507</h2>
            <ol className="mt-4 space-y-2.5 md:mt-7 md:space-y-4 lying:mt-3 lying:space-y-2">
              {FUNNEL.map(([count, text], k) => (
                <li key={text} className="grid grid-cols-[64px_minmax(0,1fr)] items-baseline gap-x-3 md:grid-cols-[92px_minmax(0,1fr)] lying:grid-cols-[52px_minmax(0,1fr)]">
                  <b className={cn("text-right text-[28px] font-bold leading-none tracking-[-0.02em] md:text-[44px] lying:text-[28px]", k === 3 ? "text-blue-700" : "text-ink")}>
                    {count}
                  </b>
                  <span className="text-[16px] leading-5 text-ink-2 md:text-[18px] md:leading-6 lying:text-[15px] lying:leading-5">{text}</span>
                </li>
              ))}
            </ol>
            <Note>
              A lead still needs a visit to confirm it. Pins count leads per district; only inspectors see the
              addresses.
            </Note>
            <Link href="/leads" className={cn(ACTION, "mt-4 max-sm:w-full md:mt-7")}>
              Open leads <ArrowRight size={18} />
            </Link>
          </Chapter>

          <Chapter day>
            <h2 className={H2}>Bring pipes first to where wells pump the most</h2>
            <Body>
              AquiFair compares 22 blocks of 4 km by how much pumping piped water could replace and how much soft clay lies below.
            </Body>
            <Body>
              We also tested whether sinking slowed after the West Semarang supply opened. The result was inconclusive.
            </Body>
            <Note>
              <Badge tone="amber" className="mr-2">Not validated</Badge>
              Taller means more estimated demand per year.
            </Note>
            <Link href="/pipes" className={cn(ACTION, "mt-4 max-sm:w-full md:mt-7")}>
              Open pipes <ArrowRight size={18} />
            </Link>
          </Chapter>
        </CityScene>

        <section className="bg-surface">
          <div className={cn(WRAP, "py-16 md:py-24")}>
            <h2 className={cn(H2, "max-w-[18em]")}>Three tools on one set of numbers</h2>
            <ul className="mt-8 grid gap-x-8 gap-y-10 md:mt-12 md:grid-cols-3">
              {SCREENS.map(([name, title, text, alt]) => (
                <li key={name}>
                  <Link href={`/${name}`} className="group block">
                    <Image
                      src={`/preview/${name}.png`}
                      alt={alt}
                      width={1440}
                      height={900}
                      sizes="(width < 48rem) 100vw, 33vw"
                      className="h-auto w-full rounded-lg border border-line-strong transition-transform duration-300 ease-out motion-safe:group-hover:-translate-y-1"
                    />
                    <span className="mt-4 flex items-center gap-2 text-[22px] font-semibold leading-7 text-ink group-hover:underline">
                      {title} <ArrowRight size={20} className="text-blue-700" />
                    </span>
                    <span className="mt-1 block text-[16px] leading-6 text-ink-2">{text}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className={cn(WRAP, "grid gap-x-16 gap-y-8 py-16 md:py-24 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]")}>
          <div>
            <h2 className={H2}>Every number shows how far to trust it</h2>
            <p className="mt-4 max-w-[34em] text-[17px] leading-[26px] text-ink-2">
              Each figure comes with its year and source, and estimates are shown as a range. We wrote down the pass
              marks of the Arizona and West Semarang tests before running them.
            </p>
            <Link href="/methods" className="mt-4 inline-flex min-h-11 items-center gap-2 text-[17px] font-semibold text-blue-700 underline-offset-4 hover:underline">
              See the methods and tests <ArrowRight size={18} />
            </Link>
          </div>
          <dl className="border-t border-line-strong">
            {LABEL_ROWS.map(([tag, tone, text]) => (
              <div key={tag} className="grid grid-cols-[104px_minmax(0,1fr)] items-center gap-x-4 border-b border-line py-4">
                <dt><Badge tone={tone}>{tag}</Badge></dt>
                <dd className="text-[17px] leading-6 text-ink">{text}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="bg-navy-900 text-white">
          <div className={cn(WRAP, "flex flex-col items-start justify-between gap-x-12 gap-y-6 py-14 md:flex-row md:items-center md:py-20")}>
            <div>
              <h2 className={H2}>Open the account for your region</h2>
              <p className="mt-3 text-[17px] leading-[26px] text-blue-100">No sign-in needed.</p>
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
          </div>
        </div>
      </footer>
    </div>
  );
}
