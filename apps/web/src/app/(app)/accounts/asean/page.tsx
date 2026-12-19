import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Badge, Card, RangeBar, cn, type BadgeTone } from "@/components/neraca/ui";

type CityRow = {
  name: string;
  sub: string;
  sinking: string;
  declared: string;
  piped: string;
  policy: string;
  status: string;
  tone: BadgeTone;
  note: string;
  link?: boolean;
};

const CITIES: CityRow[] = [
  {
    name: "Central Java",
    sub: "35 regencies and cities",
    sinking: "LiCSAR frames 076D and 127A, processed for Semarang",
    declared: "Open government data 2020–23, every regency and city",
    piped: "Piped coverage per district (Statistics Indonesia 2024, Demak 2025); 4 km priority grid for Semarang–Demak",
    policy: "Governor Regulation 7/2025 price table; 2022 conservation-zone map",
    status: "Full",
    tone: "green",
    note: "Accounts for all 35 regencies and cities · Leads and Pipes for Semarang–Demak",
    link: true,
  },
  {
    name: "Jakarta",
    sub: "Indonesia",
    sinking: "LiCSAR (free)",
    declared: "Source pending",
    piped: "City water utility coverage 66–82%, 100% target by 2030",
    policy:
      "Governor Regulation 93/2021: no groundwater for large buildings in 9 zones and 12 road segments from 1 Aug 2023",
    status: "Waiting for data",
    tone: "gray",
    note: "Account opens when totals are found",
  },
  {
    name: "Ho Chi Minh City",
    sub: "Vietnam",
    sinking: "LiCSAR (free)",
    declared:
      "City totals in the news: 716,581 → 252,528 m³/day by end 2024, target 100,000",
    piped: "The city water utility seals wells as piped supply arrives",
    policy: "Reduction target: 100,000 m³/day",
    status: "Accounts only",
    tone: "blue",
    note: "Totals only, no regency or city split",
  },
  {
    name: "Bangkok",
    sub: "Thailand",
    sinking: "LiCSAR (free)",
    declared: "Groundwater department records, to add",
    piped: "Piped-water expansion where mains reach",
    policy: "Groundwater charge; pumping ban where pipes exist",
    status: "Reference case",
    tone: "green",
    note: "Shown as the success story",
  },
  {
    name: "Manila",
    sub: "Philippines",
    sinking: "LiCSAR (free)",
    declared: "Source pending",
    piped: "Source pending",
    policy: "Source pending",
    status: "Planned",
    tone: "gray",
    note: "Radar ready, totals pending",
  },
];

const HCMC_BARS = [
  { label: "Before", value: 716581 },
  { label: "End 2024", value: 252528 },
  { label: "Target", value: 100000, target: true },
];

const BANGKOK_POINTS = [
  "A groundwater charge makes wells cost more than pipes.",
  "Piped water reaches the users first, then pumping is banned there.",
  "Sinking fell to about 0–1 cm/yr in most areas.",
  "The gaps were enforcement and household wells, where groundwater stayed cheaper.",
];

const COLUMNS = [
  { key: "sinking", label: "Sinking data" },
  { key: "declared", label: "Declared abstraction" },
  { key: "piped", label: "Piped water" },
  { key: "policy", label: "Policy" },
] as const;

/** Below lg a table row becomes a block and each cell prints its column name above its text. */
const CELL =
  "lg:px-3 lg:py-5 max-lg:block max-lg:before:block max-lg:before:text-[14px] max-lg:before:font-semibold max-lg:before:text-ink max-lg:before:content-[attr(data-label)]";

export default function AseanComparisonPage() {
  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 py-6 md:px-8 md:py-8">
      <div className="flex flex-col items-start gap-4 lg:flex-row lg:justify-between lg:gap-8">
        <div>
          <h1 className="text-[28px] font-semibold leading-9 text-ink md:text-[32px] md:leading-10">
            The same account for other cities
          </h1>
          <p className="mt-1 max-w-[75ch] text-pretty text-[16px] leading-6 text-ink-2">
            Radar can measure sinking in all of these cities. An account also needs the city to publish what was
            declared.
          </p>
        </div>
        <Link
          href="/accounts"
          className="inline-flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-line-strong bg-surface px-4 text-[15px] font-semibold text-ink transition-colors hover:bg-bg"
        >
          Open Central Java accounts <ArrowRight size={17} />
        </Link>
      </div>

      <Card padded={false} className="mt-6">
        <table className="w-full text-[15px] leading-[22px] max-lg:block lg:table-fixed">
          <thead className="max-lg:hidden">
            <tr className="border-b border-line-strong text-left text-[14px] text-ink-3">
              <th className="w-[15%] py-3 pl-5 pr-3 font-semibold">City</th>
              {COLUMNS.map((column) => (
                <th key={column.key} className="px-3 py-3 font-semibold">
                  {column.label}
                </th>
              ))}
              <th className="w-[19%] py-3 pl-3 pr-5 font-semibold">In the app</th>
            </tr>
          </thead>
          <tbody className="max-lg:block">
            {CITIES.map((city) => (
              <tr
                key={city.name}
                className="border-b border-line align-top last:border-b-0 max-lg:grid max-lg:gap-x-8 max-lg:gap-y-3 max-lg:p-4 md:max-lg:grid-cols-2 md:max-lg:p-5"
              >
                <th scope="row" className="text-left font-normal md:max-lg:col-span-2 lg:py-5 lg:pl-5 lg:pr-3">
                  <span className="block text-[18px] font-semibold leading-6 text-ink">{city.name}</span>
                  <span className="block text-[14px] leading-5 text-ink-3">{city.sub}</span>
                </th>
                {COLUMNS.map((column) => (
                  <td
                    key={column.key}
                    data-label={column.label}
                    className={cn(CELL, city[column.key] === "Source pending" ? "text-ink-3" : "text-ink-2")}
                  >
                    {city[column.key]}
                  </td>
                ))}
                <td data-label="In the app" className={cn(CELL, "md:max-lg:col-span-2 lg:pr-5")}>
                  <Badge tone={city.tone} className="max-lg:mt-1">
                    {city.status}
                  </Badge>
                  <p className="mt-1.5 text-[14px] leading-5 text-ink-2">{city.note}</p>
                  {city.link && (
                    <Link
                      href="/accounts"
                      className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-blue-700 hover:underline max-lg:-mb-2"
                    >
                      Open accounts <ArrowRight size={17} />
                    </Link>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <div className="mt-8 grid gap-x-10 gap-y-8 lg:grid-cols-2">
        <section>
          <h2 className="text-[20px] font-semibold leading-6 text-ink">Ho Chi Minh City: extraction, m³ per day</h2>
          <dl className="mt-4 space-y-3">
            {HCMC_BARS.map((bar) => (
              <div key={bar.label} className="grid grid-cols-[68px_minmax(0,1fr)_64px] items-center gap-3">
                <dt className="text-ink-2">{bar.label}</dt>
                <dd className="contents">
                  <RangeBar
                    low={bar.value}
                    high={bar.value}
                    ceiling={HCMC_BARS[0].value}
                    className={cn("h-3", bar.target ? "[&>div]:bg-line-strong" : "[&>div]:bg-navy-900")}
                  />
                  <span className="text-right font-semibold text-ink">{bar.value.toLocaleString("en-US")}</span>
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-[14px] leading-5 text-ink-3">
            Source: Tuoi Tre. The city water utility sealed wells as piped supply reached them.
          </p>
        </section>

        <section>
          <h2 className="text-[20px] font-semibold leading-6 text-ink">What Bangkok shows</h2>
          <ul className="mt-4 max-w-[70ch] list-disc space-y-2 pl-5 text-ink-2 marker:text-ink-3">
            {BANGKOK_POINTS.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
          <p className="mt-4 text-[14px] leading-5 text-ink-3">
            Sources: Mekong–US Partnership 2020, IGES 2009, World Bank GW-MATE.
          </p>
        </section>
      </div>
    </div>
  );
}
