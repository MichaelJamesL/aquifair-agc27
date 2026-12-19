"use client";

import type { ReactNode } from "react";
import type { PipePriority } from "@/lib/api";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";

/*
 * The method of each module as one drawing, 1136 units wide (the width of the page column, so 1 unit = 1 px there).
 * Navy bar = a step we run, white box = data, tinted box = a result in the colour of its evidence tag.
 * The pictures are cut from the real layers by apps/backend/scripts/build_method_thumbs.py.
 */

const WIDTH = 1136;
const LINE = 17;

type Lines = string | string[];
type Tone = "plain" | "blue" | "amber" | "orange" | "purple" | "navy";

const BOX: Record<Tone, string> = {
  plain: "fill-surface stroke-line-strong",
  blue: "fill-blue-100 stroke-blue-700",
  amber: "fill-amber-100 stroke-amber-600",
  orange: "fill-gap-tint stroke-gap",
  purple: "fill-purple-100 stroke-purple-700",
  navy: "fill-navy-900 stroke-navy-900",
};
const BOX_TEXT: Record<Tone, string> = {
  plain: "fill-ink",
  blue: "fill-blue-700",
  amber: "fill-amber-800",
  orange: "fill-gap-ink",
  purple: "fill-purple-700",
  navy: "fill-white",
};

function Text({ x, y, t, anchor = "start", strong, size = 13, className = "fill-ink-2" }: {
  x: number;
  y: number;
  t: Lines;
  anchor?: "start" | "middle" | "end";
  strong?: boolean;
  size?: number;
  className?: string;
}) {
  return (
    <text textAnchor={anchor} fontSize={size} fontWeight={strong ? 600 : 400} className={className}>
      {[t].flat().map((line, index) => (
        <tspan key={index} x={x} y={y + index * LINE}>
          {line}
        </tspan>
      ))}
    </text>
  );
}

/** Centred text; the first line is strong. */
function Box({ x, y, w, h, t, tone = "plain", dashed }: {
  x: number;
  y: number;
  w: number;
  h: number;
  t: Lines;
  tone?: Tone;
  dashed?: boolean;
}) {
  const [first, ...rest] = [t].flat();
  const top = y + h / 2 + 4.5 - (rest.length * LINE) / 2;
  return (
    <>
      <rect x={x} y={y} width={w} height={h} rx={4} strokeDasharray={dashed ? "5 4" : undefined} className={BOX[tone]} />
      <Text x={x + w / 2} y={top} t={first} anchor="middle" strong className={BOX_TEXT[tone]} />
      <Text x={x + w / 2} y={top + LINE} t={rest} anchor="middle" className={BOX_TEXT[tone]} />
    </>
  );
}

function Step({ x, y, h, t }: { x: number; y: number; h: number; t: string }) {
  return (
    <>
      <rect x={x} y={y} width={28} height={h} rx={4} className="fill-navy-900" />
      <text
        transform={`translate(${x + 18.5} ${y + h / 2}) rotate(-90)`}
        textAnchor="middle"
        fontSize={14}
        fontWeight={600}
        className="fill-white"
      >
        {t}
      </text>
    </>
  );
}

function Picture({ name, x, y, w, h }: { name: string; x: number; y: number; w: number; h: number }) {
  return (
    <>
      <image href={`/methods/${name}.webp`} x={x} y={y} width={w} height={h} preserveAspectRatio="xMidYMid slice" />
      <rect x={x} y={y} width={w} height={h} className="fill-none stroke-line-strong" />
    </>
  );
}

function Wire({ d, plain }: { d: string; plain?: boolean }) {
  return (
    <path
      d={d}
      strokeWidth={1.5}
      strokeLinejoin="round"
      markerEnd={plain ? undefined : "url(#method-arrow)"}
      className="fill-none stroke-ink-3"
    />
  );
}

function Diagram({ label, height, stages, children }: {
  label: string;
  height: number;
  /** x where each stage starts, and its title */
  stages: [number, string][];
  children: ReactNode;
}) {
  return (
    <div
      tabIndex={0}
      role="region"
      aria-label="Method diagram, scrolls sideways on narrow screens"
      className="-mx-4 mt-5 overflow-x-auto px-4 md:mx-0 md:px-0"
    >
      <svg viewBox={`0 0 ${WIDTH} ${height}`} role="img" aria-label={label} className="block w-full min-w-[1136px] font-sans">
        <defs>
          <marker
            id="method-arrow"
            viewBox="0 0 8 8"
            refX="7"
            refY="4"
            markerWidth="9"
            markerHeight="9"
            markerUnits="userSpaceOnUse"
            orient="auto"
          >
            <path d="M0 0 L8 4 L0 8 Z" className="fill-ink-3" />
          </marker>
        </defs>
        <rect x={0.5} y={0.5} width={WIDTH - 1} height={height - 1} rx={6} className="fill-bg stroke-line" />
        <path d={`M0 36 V6 Q0 0 6 0 H${WIDTH - 6} Q${WIDTH} 0 ${WIDTH} 6 V36 Z`} className="fill-navy-900" />
        {stages.map(([x, title], index) => (
          <g key={title}>
            {index > 0 && <line x1={x} x2={x} y1={0} y2={36} className="stroke-blue-400" />}
            <Text x={x + 16} y={24} t={title} strong size={16} className="fill-white" />
          </g>
        ))}
        {children}
      </svg>
    </div>
  );
}

/** Border between two stages, as long as the drawing needs it. */
function Divider({ x, to }: { x: number; to: number }) {
  return <line x1={x} x2={x} y1={36} y2={to} strokeDasharray="3 4" className="stroke-line-strong" />;
}

// ---------------------------------------------------------------- A

/** Governor Regulation 7/2025: base price in area C, the supply weight S and the use weights P per group and tier. */
const BASE_PRICE = 2824;
const SUPPLY_WEIGHT = 16;
const USE_WEIGHTS = [
  [9, 13.5, 20.25, 30.38, 45.56],
  [7, 10.5, 15.75, 23.63, 35.44],
  [5, 7.5, 11.25, 16.88, 25.31],
  [3, 4.5, 6.75, 10.13, 15.19],
  [1, 1.5, 2.25, 3.38, 5.06],
];
const BLUES = ["#e9f1fb", "#d3e3f6", "#aecbec", "#5f97d8", "#1450a0"];

const LEDGER = [
  ["Estimated use", "27.9", "43.8", "54.7"],
  ["− household wells", "25.0", "12.5", "0"],
  ["− public wells", "10.0", "5.0", "0"],
  ["− declared", "10.07", "10.07", "10.07"],
  ["= Taxable gap", "−17.2", "16.2", "44.6"],
];

export function AccountsDiagram() {
  const at = (mm3: number) => 494 + mm3 * 4.3;
  const rate = (rp: number) => 772 + ((rp - 2100) / 380) * 300;
  return (
    <Diagram
      height={560}
      stages={[[0, "1 Estimate the use"], [470, "2 Find the gap"], [766, "3 Price the gap"]]}
      label="Accounts method. Built-up and crop demand is multiplied with subsidence volume to share a city total between 16 km cells. 4,000 random draws give 27.9 to 54.7 million cubic metres a year for Semarang City. Declared, household and public wells are subtracted, and the rest is priced with the official table."
    >
      <Divider x={470} to={376} />
      <Divider x={766} to={376} />

      {/* 1 */}
      <Picture name="built" x={16} y={54} w={110} h={66} />
      <Text x={16} y={137} t={["Demand", "221.5 × built km² +", "0.823 × crop km² × ET"]} />
      <Picture name="sink-2018-22" x={16} y={194} w={110} h={73} />
      <Text x={16} y={284} t={["Subsidence volume", "Sentinel-1 radar"]} />
      <Wire d="M126 87 H172" />
      <Wire d="M126 230 H172" />
      <Step x={174} y={54} h={213} t="Share = √(demand × volume)" />
      <Wire d="M202 160 H222" />
      <Box x={224} y={54} w={94} h={56} t={["City total", "38–61 Mm³"]} />
      <Box x={224} y={132} w={94} h={56} t={["Share per", "16 km cell"]} />
      <Box x={224} y={210} w={94} h={56} t={["Cell errors", "from the test"]} />
      <Wire d="M318 82 H342" />
      <Wire d="M318 160 H342" />
      <Wire d="M318 238 H342" />
      <Step x={344} y={54} h={213} t="Monte Carlo, 4,000 draws" />
      <Wire d="M372 160 H392" />
      <Text x={396} y={128} t="P90" className="fill-ink-3" />
      <Text x={426} y={128} t="54.7" strong size={15} className="fill-blue-700" />
      <Text x={396} y={165} t="P50" className="fill-ink-3" />
      <Text x={424} y={165} t="43.8" strong size={17} className="fill-blue-700" />
      <Text x={396} y={200} t="P10" className="fill-ink-3" />
      <Text x={426} y={200} t="27.9" strong size={15} className="fill-blue-700" />
      <Text x={396} y={222} t="Mm³/yr" className="fill-ink-3" />
      <Wire d="M460 160 H484" />

      <Text x={174} y={291} t="Test on two regions never used before" strong className="fill-ink" />
      {([["Arizona", 1.46], ["Texas", 1.38]] as const).map(([name, error], index) => (
        <g key={name}>
          <Text x={174} y={314 + index * 22} t={name} />
          <rect x={228} y={303 + index * 22} width={150} height={14} rx={2} className="fill-subtle" />
          <rect x={228} y={303 + index * 22} width={(error - 1) * 150} height={14} rx={2} className="fill-blue-500" />
          <Text x={388} y={314 + index * 22} t={`${error}× off`} strong className="fill-ink" />
        </g>
      ))}
      <line x1={378} x2={378} y1={299} y2={343} strokeWidth={2} className="stroke-ink" />
      <Text x={378} y={359} t="limit 2×, set before the test" anchor="end" className="fill-ink-3" />

      {/* 2 */}
      <Text x={486} y={66} t="Semarang City, 2023, Mm³/yr" strong className="fill-ink" />
      <line x1={at(0)} x2={at(60)} y1={112} y2={112} strokeWidth={3} className="stroke-line" />
      <line x1={at(10.07)} x2={at(27.9)} y1={112} y2={112} strokeWidth={5} strokeDasharray="7 4" className="stroke-gap" />
      <line x1={at(27.9)} x2={at(54.7)} y1={112} y2={112} strokeWidth={8} className="stroke-blue-700" />
      <circle cx={at(10.07)} cy={112} r={7} className="fill-navy-900" />
      {[27.9, 54.7].map((value) => (
        <circle key={value} cx={at(value)} cy={112} r={6.5} strokeWidth={4} className="fill-surface stroke-blue-700" />
      ))}
      <Text x={at(10.07)} y={96} t="declared" anchor="middle" />
      <Text x={at(41.3)} y={96} t="estimated" anchor="middle" className="fill-blue-700" />
      <Text x={at(10.07)} y={139} t="10.07" anchor="middle" strong size={15} className="fill-ink" />
      <Text x={at(27.9)} y={139} t="27.9" anchor="middle" strong size={15} className="fill-blue-700" />
      <Text x={at(54.7)} y={139} t="54.7" anchor="middle" strong size={15} className="fill-blue-700" />

      <rect x={486} y={160} width={264} height={152} rx={4} className={BOX.plain} />
      {["low", "mid", "high"].map((head, column) => (
        <Text key={head} x={636 + column * 52} y={180} t={head} anchor="end" className="fill-ink-3" />
      ))}
      <line x1={496} x2={740} y1={283} y2={283} className="stroke-line-strong" />
      {LEDGER.map((row, index) => {
        const total = index === LEDGER.length - 1;
        return row.map((cell, column) => (
          <Text
            key={`${index}-${column}`}
            x={column ? 584 + column * 52 : 496}
            y={202 + index * 23 + (total ? 8 : 0)}
            t={cell}
            anchor={column ? "end" : "start"}
            strong={total}
            className={total ? "fill-gap-ink" : "fill-ink-2"}
          />
        ));
      })}
      <Text x={486} y={333} t={["Household and public wells pay no tax.", "Below zero means there may be no gap."]} className="fill-ink-3" />
      <Wire d="M750 298 H774 V341 H838" />

      {/* 3 */}
      <Text x={782} y={66} t="Value per m³ = base price × (0.6 S + 0.4 P)" strong className="fill-ink" />
      <Text x={782} y={85} t="Price area C: base price Rp 2,824, aquifer weight S = 16" className="fill-ink-3" />
      {["to 50", "to 500", "to 1,000", "to 2,500", "above"].map((tier, column) => (
        <Text key={tier} x={866 + column * 52} y={107} t={tier} anchor="middle" className="fill-ink-3" />
      ))}
      {USE_WEIGHTS.map((row, group) => (
        <g key={group}>
          <Text x={782} y={129 + group * 25} t={`Group ${group + 1}`} />
          {row.map((weight, tier) => {
            const value = (BASE_PRICE * (0.6 * SUPPLY_WEIGHT + 0.4 * weight)) / 1000;
            const shade = Math.min(4, Math.floor((value - 28) / 10));
            return (
              <g key={tier}>
                <rect x={841 + tier * 52} y={113 + group * 25} width={50} height={23} fill={BLUES[shade]} />
                <Text
                  x={866 + tier * 52}
                  y={129 + group * 25}
                  t={value.toFixed(1)}
                  anchor="middle"
                  className={shade > 3 ? "fill-white" : "fill-ink"}
                />
              </g>
            );
          })}
        </g>
      ))}
      <rect x={1048} y={137} width={52} height={75} strokeWidth={2.5} className="fill-none stroke-gap" />
      <Text
        x={782}
        y={258}
        t={["Thousand Rp per m³, by use group and m³ a month.", "Tax is 20% of it: Rp 8,854 to 13,429 in the outline."]}
      />
      <Wire d="M1100 174 H1116 V341 H1082" />
      <Box x={840} y={317} w={240} h={48} t={["Rp 144–218 bn a year", "mid gap × low to high tax"]} tone="orange" />

      {/* checks */}
      <line x1={16} x2={1120} y1={386} y2={386} className="stroke-line-strong" />
      <Text x={16} y={412} t="The other 34 regencies and cities" strong size={15} className="fill-ink" />
      {[
        ["Population", "2020–23"],
        ["80–150 L", "a person a day"],
        ["Share on wells", "from surveys"],
        ["Industrial land", "× registered rate"],
      ].map((t, index) => (
        <g key={t[0]}>
          {index > 0 && <Text x={3 + index * 136} y={461} t={index === 3 ? "+" : "×"} anchor="middle" strong size={16} />}
          <Box x={16 + index * 136} y={428} w={112} h={56} t={t} />
        </g>
      ))}
      <Wire d="M536 456 H570" />
      <Box x={572} y={428} w={120} h={56} t={["Estimated use", "not validated"]} tone="amber" />
      <Text
        x={16}
        y={510}
        t={[
          "These places have no known total to split. Without one, moving a pumping model between",
          "sites was off by 5 to 27 times, so these figures stay marked Not validated.",
        ]}
        className="fill-ink-3"
      />

      <line x1={718} x2={718} y1={400} y2={544} className="stroke-line-strong" />
      <Text x={742} y={412} t="Billing check: tax collected ÷ volume declared" strong size={15} className="fill-ink" />
      <rect x={772} y={447} width={300} height={16} rx={2} className="fill-green-100 stroke-green-700" />
      {([[2188, "2022"], [2245, "2023"]] as const).map(([value, year]) => (
        <g key={year}>
          <circle cx={rate(value)} cy={455} r={6} className="fill-navy-900" />
          <Text x={rate(value)} y={439} t={year} anchor="middle" strong className="fill-ink" />
        </g>
      ))}
      <Text x={772} y={482} t="2,100" anchor="middle" className="fill-ink-3" />
      <Text x={1072} y={482} t="2,480 Rp/m³" anchor="middle" className="fill-ink-3" />
      <Text
        x={742}
        y={510}
        t={["Rp 2,188 and Rp 2,245 per m³ are inside the official range,", "so declared water is billed at the right price."]}
        className="fill-ink-3"
      />
    </Diagram>
  );
}

// ---------------------------------------------------------------- B

const FEATURES = ["B02", "B03", "B04", "B08", "B11", "B12", "NDVI", "NDBI", "MNDWI"];
const YEARS = [2021, 2022, 2023, 2024, 2025, 2026];

export function LeadsDiagram() {
  return (
    <Diagram
      height={640}
      stages={[[0, "1 Images and labels"], [356, "2 Find new roofs"], [720, "3 Filter to leads"]]}
      label="Leads method. Six years of Sentinel-2 images train a roof classifier, tested on the half of the map it did not see. New roofs pass size, shape and radar checks, leaving 507. Building type, conservation zone and piped water filters leave 20 leads. 65 roofs without a type are sorted by a weak AlphaEarth hint."
    >
      <Divider x={356} to={640} />
      <Divider x={720} to={640} />

      {/* 1 */}
      {[2021, 2023, 2026].map((year, index) => (
        <Picture key={year} name={`s2-${year}`} x={16 + index * 11} y={52 + index * 14} w={84} h={84} />
      ))}
      <Text x={16} y={182} t={["Sentinel-2, dry", "seasons 2021–26"]} />
      <Wire d="M122 112 H136" />
      <Step x={138} y={46} h={132} t="Cloud mask, median" />
      <Wire d="M166 112 H182" />
      {FEATURES.map((name, index) => {
        const x = 184 + (index % 3) * 53;
        const y = 50 + Math.floor(index / 3) * 42;
        return (
          <g key={name}>
            <Picture name={name.toLowerCase()} x={x} y={y} w={51} h={40} />
            <rect x={x} y={y + 25} width={name.length * 7.4 + 5} height={15} className="fill-surface" />
            <Text x={x + 3} y={y + 37} t={name} size={12} strong className="fill-ink" />
          </g>
        );
      })}
      <Text x={262} y={194} t="9 features per 10 m pixel" anchor="middle" />
      <Wire d="M342 112 H376" />
      <Wire d="M262 201 V239" />

      <Picture name="roof-labels" x={16} y={226} w={70} h={70} />
      <Text x={16} y={313} t={["80,000 roof", "Microsoft footprints"]} />
      <Picture name="not-roof-labels" x={16} y={350} w={70} h={70} />
      <Text x={16} y={437} t={["120,000 not roof", "land unchanged", "2017 to 2023"]} />
      <Wire d="M86 261 H210" />
      <Wire d="M86 385 H150 V261" plain />
      <circle cx={150} cy={261} r={3} className="fill-ink-3" />
      <Box x={212} y={241} w={102} h={40} t="200,000 samples" />
      <Wire d="M314 261 H392 V182" />
      <Wire d="M262 281 V336" />
      <Picture name="area" x={166} y={340} w={176} h={106} />
      <rect x={254} y={340} width={88} height={106} fillOpacity={0.35} className="fill-blue-400" />
      <line x1={254} x2={254} y1={340} y2={446} strokeWidth={2} className="stroke-white" />
      {([[210, "train"], [298, "test"]] as const).map(([x, name]) => (
        <g key={name}>
          <rect x={x - 22} y={346} width={44} height={19} rx={2} className="fill-surface" />
          <Text x={x} y={360} t={name} anchor="middle" strong className="fill-ink" />
        </g>
      ))}
      <Wire d="M254 446 V468" />
      <Box x={166} y={472} w={176} h={76} t={["94.5% correct in the east", "98.9% of roofs found", "92.6% of other land right"]} tone="blue" />
      <Text x={166} y={570} t={["Split at 440,000 m east, so", "the test half is ground the", "model has never seen."]} className="fill-ink-3" />

      {/* 2 */}
      <Step x={378} y={46} h={132} t="Gradient boosting" />
      <Wire d="M406 112 H420" />
      <rect x={422} y={50} width={284} height={138} rx={4} className={BOX.plain} />
      <Text x={431} y={69} t="Roof probability p, year by year" strong className="fill-ink" />
      {YEARS.map((year, index) => (
        <g key={year}>
          <Picture name={`p-${year}`} x={431 + index * 45} y={79} w={42} h={42} />
          <Text x={452 + index * 45} y={137} t={String(year)} anchor="middle" strong className="fill-ink" />
        </g>
      ))}
      <rect x={431} y={143} width={87} height={18} className="fill-subtle" />
      <Text x={474.5} y={156.5} t="p < 0.35" anchor="middle" className="fill-ink" />
      <rect x={521} y={143} width={177} height={18} className="fill-blue-100" />
      <Text x={609.5} y={156.5} t="p ≥ 0.5 every year once built" anchor="middle" className="fill-ink" />
      <Text x={431} y={179} t="A new roof must last two dry seasons or more." className="fill-ink-3" />
      <Wire d="M464 188 V222" />
      <Picture name="candidates" x={422} y={226} w={84} h={84} />
      <Text x={422} y={327} t={["Candidate", "roofs"]} />
      <Wire d="M506 268 H534" />
      <Step x={536} y={212} h={112} t="Patch filter" />
      <Wire d="M564 268 H656" />
      <Step x={658} y={212} h={112} t="Radar check" />
      <Text x={550} y={345} anchor="middle" t={["1,000 m² to 25 ha", "length ≤ 6 × width", "≤ 30% on roads", "no older footprint"]} />
      <Picture name="vv-2022" x={422} y={448} w={110} h={84} />
      <Picture name="vv-2026" x={546} y={448} w={110} h={84} />
      <Text x={422} y={549} t="Sentinel-1, 2022" />
      <Text x={546} y={549} t="Sentinel-1, 2026" />
      <Wire d="M477 448 V430 H672 V328" />
      <Wire d="M601 448 V430" plain />
      <circle cx={601} cy={430} r={3} className="fill-ink-3" />
      <Text
        x={422}
        y={578}
        t={["Keeps a strong echo (≥ −4.6 dB) in 2026 but not in", "2022. Radar dropped 558 that are not buildings now", "and 716 that already stood in 2022."]}
        className="fill-ink-3"
      />
      <Wire d="M686 268 H736" />

      {/* 3 */}
      <Box x={738} y={244} w={82} h={48} t={["507", "new roofs"]} tone="navy" />
      <Wire d="M820 268 H844" />
      <Step x={846} y={206} h={124} t="Building type" />
      <Text x={738} y={66} t="Type from, in this order" strong className="fill-ink" />
      {["1 OpenStreetMap tag", "2 Overture place", "3 OSM land use"].map((name, index) => (
        <g key={name}>
          <rect x={738} y={76 + index * 30} width={144} height={25} rx={4} className={BOX.plain} />
          <Text x={748} y={93 + index * 30} t={name} className="fill-ink" />
        </g>
      ))}
      <Wire d="M860 161 V202" />
      <Text x={850} y={186} t="within 30 m" anchor="end" className="fill-ink-3" />
      <Wire d="M874 240 H914 V70 H942" />
      <Box x={944} y={52} w={176} h={36} t="79 use a lot of water" />
      <Picture name="zones" x={944} y={100} w={134} h={57} />
      <Text x={944} y={173} t="critical or damaged zone" />
      <Wire d="M1102 88 V180" />
      <Box x={944} y={184} w={176} h={36} t="22 in a restricted zone" />
      <Text x={944} y={240} t={["hotel, mall, hospital:", "< 50% of homes piped"]} />
      <Wire d="M1102 220 V266" />
      <Box x={944} y={270} w={176} h={48} t={["20 leads", "each needs a visit"]} tone="amber" />

      <Wire d="M860 330 V352" />
      <Box x={738} y={356} w={206} h={34} t="65 in a zone, type not on the map" dashed />
      <Wire d="M867 390 V420" />
      <Picture name="alphaearth" x={738} y={424} w={74} h={74} />
      <Text x={738} y={515} t={["AlphaEarth 2025", "64 values a pixel"]} />
      <Wire d="M812 461 H826" />
      <Picture name="s2-2026" x={830} y={424} w={74} h={74} />
      <circle cx={867} cy={461} r={28} strokeWidth={2} strokeDasharray="4 3" className="fill-none stroke-white" />
      <rect x={855} y={450} width={24} height={21} strokeWidth={2} className="fill-none stroke-white" />
      <Text x={850} y={515} t={["roof, 30 m ring", "and roof size"]} />
      <Wire d="M904 461 H918" />
      {Array.from({ length: 12 }, (_, index) => (
        <rect key={index} x={921} y={424 + index * 6.2} width={16} height={5.2} fill={BLUES[(index * 3 + 2) % 5]} />
      ))}
      <Text x={929} y={416} t="129" anchor="middle" strong className="fill-ink" />
      <Wire d="M937 461 H952" />
      <Step x={954} y={404} h={114} t="Logistic model" />
      <Box x={1004} y={344} w={116} h={46} t={["1,567 labelled", "buildings"]} />
      <Wire d="M1004 367 H968 V400" />
      <Wire d="M982 461 H1002" />
      <Box x={1004} y={426} w={116} h={70} t={["65 site checks", "likeliest first", "27 at p ≥ 0.70"]} tone="amber" dashed />
      <rect x={738} y={548} width={382} height={76} rx={4} className={BOX.plain} />
      <Text x={750} y={569} t="Weak hint: it sorts visits and never makes a lead" strong className="fill-ink" />
      <Text x={750} y={589} t={["On 4 km blocks it had not seen: factory F1 0.80,", "PR-AUC 0.88, but macro-F1 0.65 against a 0.75 target."]} />
    </Diagram>
  );
}

// ---------------------------------------------------------------- C

const TAUPES = ["#efe9e3", "#c3b2a1", "#9d8873", "#75604e", "#4b3a2e"];
/** Change in sinking in the treated area against matched cells, mm a year, with the 5-95% range of 1,000 shifts. */
const TESTS = [
  { name: "New pipes", delta: 5.88, low: 0.73, high: 5.9, note: "a slowdown is below +0.7", verdict: "no slowdown", ok: false },
  { name: "Placebo years", delta: 2.53, low: -4.38, high: 3.41, note: "should sit in the bar", verdict: "clean", ok: true },
  { name: "Placebo area", delta: -6.15, low: -10.51, high: 6.56, note: "should sit in the bar", verdict: "clean", ok: true },
  { name: "Arizona, known pumping cut", delta: -0.68, low: -1.48, high: 1.1, note: "a slowdown is below −1.5", verdict: "missed it", ok: false },
];

function Blocks({ items, value, colours, x, y, size, ranks }: {
  items: PipePriority[];
  value: (item: PipePriority) => number;
  colours: string[];
  x: number;
  y: number;
  size: number;
  ranks?: boolean;
}) {
  const values = items.map(value);
  const low = Math.min(...values);
  const span = Math.max(...values) - low || 1;
  return items.map((item, index) => {
    const [, east, north] = item.cell.id.match(/E(\d+)-N(\d+)/) ?? []; // km of the south-west corner
    const left = x + ((Number(east) - 428) / 4) * size;
    const top = y + ((9232 - Number(north)) / 4) * size;
    const shade = Math.min(colours.length - 1, Math.floor(((values[index] - low) / span) * colours.length));
    return (
      <g key={item.cell.id}>
        <rect x={left} y={top} width={size - 1} height={size - 1} fill={colours[shade]} className="stroke-line" />
        {ranks && (
          <Text
            x={left + size / 2}
            y={top + size / 2 + 4}
            t={String(index + 1)}
            anchor="middle"
            strong={index < 5}
            className={shade > 3 ? "fill-white" : "fill-ink"}
          />
        )}
      </g>
    );
  });
}

export function PipesDiagram() {
  const { data } = useApi("methods-priority", (signal) =>
    api.pipePriority({ demand: 0.5, damage: 0.35, supply: 0.15 }, "public", signal),
  );
  const items = data?.items ?? [];
  const at = (mm: number) => 858 + mm * 10.5;
  return (
    <Diagram
      height={560}
      stages={[[0, "1 Rank the blocks"], [544, "2 Test whether new pipes slowed the sinking"]]}
      label="Pipes method. Groundwater demand, soft-clay thickness and missing pipe supply are scaled 0 to 1 and weighted to rank 22 blocks of 4 km. A before and after test compares sinking in 791 cells with new pipes against matched cells. The result is inconclusive."
    >
      <Divider x={544} to={560} />

      {/* 1 */}
      <Blocks items={items} value={(item) => item.cell.demand_m3_yr} colours={BLUES} x={16} y={54} size={21} />
      <Text x={16} y={155} t={["Groundwater demand", "4 km model"]} />
      <Blocks items={items} value={(item) => item.cell.clay_m} colours={TAUPES} x={16} y={196} size={21} />
      <Text x={16} y={297} t={["Soft-clay thickness", "from six boreholes"]} />
      <Blocks items={items} value={(item) => item.cell.supply_m3_yr} colours={BLUES} x={16} y={338} size={21} />
      <Text x={16} y={439} t={["New piped supply", "by area served"]} />
      <Wire d="M146 96 H164" />
      <Wire d="M146 238 H164" />
      <Wire d="M146 380 H164" />
      <Step x={166} y={54} h={368} t="Scale each layer from 0 to 1" />
      <Wire d="M194 96 H276 V210" />
      <Wire d="M194 238 H244" />
      <Wire d="M194 380 H276 V264" />
      <Text x={202} y={88} t="× 0.50" strong className="fill-ink" />
      <Text x={202} y={230} t="× 0.35" strong className="fill-ink" />
      <Text x={202} y={372} t="× 0.15" strong className="fill-ink" />
      <Text x={202} y={397} t="less supply" className="fill-ink-3" />
      <Text x={202} y={412} t="scores higher" className="fill-ink-3" />
      <Box x={248} y={214} w={56} h={48} t="Score" tone="purple" />
      <Wire d="M304 238 H320" />
      <Text x={324} y={66} t="22 blocks, ranked" strong size={15} className="fill-ink" />
      <Text x={324} y={87} t={["The weights are yours to set.", "These are the ones the app", "starts with."]} />
      <Blocks items={items} value={(item) => item.score} colours={BLUES} x={324} y={168} size={34} ranks />
      {items.slice(0, 5).map((item, index) => (
        <g key={item.cell.id}>
          <Text x={324} y={336 + index * 34} t={String(index + 1)} strong className="fill-ink-3" />
          <Text x={342} y={336 + index * 34} t={item.cell.districts.slice(0, 2).join(", ").length > 22 ? item.cell.districts[0] : item.cell.districts.slice(0, 2).join(", ")} className="fill-ink" />
          <rect x={342} y={343 + index * 34} width={184} height={4} rx={2} className="fill-subtle" />
          <rect x={342} y={343 + index * 34} width={item.score * 184} height={4} rx={2} className="fill-blue-500" />
          <Text x={526} y={336 + index * 34} t={item.score.toFixed(2)} anchor="end" strong className="fill-ink" />
        </g>
      ))}
      <Box x={16} y={506} w={512} h={38} t="A planning scenario. Ranking at 4 km is not validated." tone="purple" />

      {/* 2 */}
      {["2014-17", "2018-22", "2023-26"].map((years, index) => (
        <g key={years}>
          <Picture name={`sink-${years}`} x={560 + index * 128} y={54} w={120} h={80} />
          <Text x={560 + index * 128} y={151} t={years.replace("-", "–")} strong className="fill-ink" />
        </g>
      ))}
      <Text x={560} y={170} t="Sinking rate from Sentinel-1, 200 m cells. Grey: no reading." className="fill-ink-3" />
      <Wire d="M936 94 H956" />
      <Box x={958} y={54} w={162} h={80} t={["Change per cell", "rate 2023–26", "minus rate 2018–22"]} />
      <Wire d="M1039 134 V184" />
      <Box x={560} y={188} w={152} h={62} t={["791 cells", "where pipes went"]} tone="blue" />
      <Text x={726} y={223} t="vs" anchor="middle" />
      <Box x={740} y={188} w={152} h={62} t={["Matched cells", "with no new pipes"]} />
      <Wire d="M892 219 H926" />
      <Box x={930} y={188} w={190} h={62} t={["Compare like with like", "25 groups of similar clay", "and built-up share"]} />

      <Text x={560} y={291} t="Difference in change, mm a year" strong size={15} className="fill-ink" />
      <rect x={934} y={280} width={22} height={12} rx={2} className="fill-blue-200" />
      <Text x={1120} y={291} t="what chance gives, 5–95%" anchor="end" className="fill-ink-3" />
      <line x1={at(0)} x2={at(0)} y1={304} y2={478} strokeDasharray="3 3" className="stroke-line-strong" />
      {TESTS.map((test, index) => {
        const y = 324 + index * 43;
        return (
          <g key={test.name}>
            <Text x={560} y={y} t={test.name} strong className="fill-ink" />
            <Text x={560} y={y + 16} t={test.note} className="fill-ink-3" />
            <rect x={at(test.low)} y={y - 5} width={at(test.high) - at(test.low)} height={12} rx={2} className="fill-blue-200" />
            <circle cx={at(test.delta)} cy={y + 1} r={6} className={index === 0 ? "fill-blue-700" : "fill-navy-900"} />
            <Text x={982} y={y + 5} t={(test.delta > 0 ? "+" : "−") + Math.abs(test.delta).toFixed(1)} anchor="end" strong size={15} className="fill-ink" />
            <Text x={1120} y={y + 5} t={test.verdict} anchor="end" strong className={test.ok ? "fill-green-700" : "fill-red-700"} />
          </g>
        );
      })}
      {["−10", "−5", "0", "+5"].map((tick, index) => (
        <Text key={tick} x={at(index * 5 - 10)} y={493} t={tick} anchor="middle" className="fill-ink-3" />
      ))}
      <Box x={560} y={506} w={560} h={38} t="Inconclusive: the test also missed a pumping cut we know happened." tone="amber" />
    </Diagram>
  );
}
