import type { GeoFeatureCollection, GroundGrid } from "@/lib/api";

export const MISSING = "#d6d6d6";
export const SEA = "#cfe0f0";
/** Sinking is plum: orange, yellow, blue and green already mean something else in the app. */
export const SINK_COLOURS = ["#f3e4ec", "#d48db8", "#b35a93", "#8a3570", "#561747"];
export const RATE_STOPS = [5, 30, 60, 90];
export const DROP_STOPS = [0.05, 0.4, 0.8, 1.2];
export const CLAY_COLOURS = ["#efe9e3", "#c3b2a1", "#9d8873", "#75604e", "#4b3a2e"];
export const CLAY_STOPS = [5, 30, 60, 90];
export const ZONES: Record<string, { label: string; colour: string }> = {
  safe: { label: "Safe", colour: "#8cbef0" },
  vulnerable: { label: "Vulnerable", colour: "#faf3ba" },
  critical: { label: "Critical", colour: "#f8c8c8" },
  damaged: { label: "Damaged", colour: "#ec888b" },
  recharge: { label: "Recharge", colour: "#c3eeaf" },
};
/** How many times taller than life the 3D block draws the hills and the clay. */
export const HILL_STRETCH = 10;
export const CLAY_STRETCH = 30;
export type ColourBy = "sinking" | "clay" | "zone";

export const step = (value: number, stops: number[], colours: string[]) =>
  colours[stops.filter((stop) => value >= stop).length];

const years = (iso: string) => 1970 + Date.parse(iso) / (365.25 * 86_400_000);

/** First radar date, last radar date, in decimal years. */
export const span = (grid: GroundGrid): [number, number] => [years(grid.periods[0].start), years(grid.periods.at(-1)!.end)];

export const monthOf = (t: number) =>
  new Date((t - 1970) * 365.25 * 86_400_000).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });

/** Years of each period that have passed at `t`. A period runs on to the start of the next one (12 days at most). */
export function elapsed(grid: GroundGrid, t: number): number[] {
  return grid.periods.map((period, k) => {
    const start = years(period.start);
    const next = grid.periods[k + 1];
    return Math.max(0, Math.min(t, years(next ? next.start : period.end)) - start);
  });
}

/** Metres lower than at the first radar date; negative = higher. Null when a period it needs has no reading. */
export function dropAt(grid: GroundGrid, cell: number, t: number): number | null {
  let mm = 0;
  for (const [k, time] of elapsed(grid, t).entries()) {
    const rate = grid.periods[k].mm_yr[cell];
    if (k > 0 && time === 0) break;
    if (rate === null) return null;
    mm += rate * time;
  }
  return mm / 1000;
}

/**
 * Sinking rates for the shape of the 3D surface only: cells without a reading take the mean of their neighbours, so the
 * sheet stays closed. They are painted grey and never read out.
 */
export function bridged(grid: GroundGrid): Float32Array[] {
  const { nx, ny } = grid;
  return grid.periods.map(({ mm_yr }) => {
    const out = Float32Array.from(mm_yr, (rate) => rate ?? NaN);
    let todo = mm_yr.flatMap((rate, i) => (rate === null && grid.height_m[i] !== null ? [i] : []));
    while (todo.length) {
      const found: [number, number][] = [];
      for (const i of todo) {
        const x = i % nx;
        const near = [x > 0 ? i - 1 : -1, x < nx - 1 ? i + 1 : -1, i - nx, i + nx].filter(
          (j) => j >= 0 && j < nx * ny && !Number.isNaN(out[j]),
        );
        if (near.length) found.push([i, near.reduce((sum, j) => sum + out[j], 0) / near.length]);
      }
      if (!found.length) break;
      for (const [i, rate] of found) out[i] = rate;
      todo = todo.filter((i) => Number.isNaN(out[i]));
    }
    return out.map((rate) => (Number.isNaN(rate) ? 0 : rate));
  });
}

export function cellColour(grid: GroundGrid, by: ColourBy, cell: number, t: number): string {
  if (grid.height_m[cell] === null) return SEA;
  if (by === "zone") return ZONES[grid.zone[cell] ?? ""]?.colour ?? MISSING;
  const value = by === "clay" ? grid.clay_m[cell] : dropAt(grid, cell, t);
  if (value === null) return MISSING;
  return by === "clay" ? step(value, CLAY_STOPS, CLAY_COLOURS) : step(value, DROP_STOPS, SINK_COLOURS);
}

/** One pixel per cell, north up. */
export function paint(canvas: HTMLCanvasElement, grid: GroundGrid, by: ColourBy, t: number) {
  canvas.width = grid.nx;
  canvas.height = grid.ny;
  const context = canvas.getContext("2d");
  if (!context) return;
  for (let i = 0; i < grid.nx * grid.ny; i++) {
    context.fillStyle = cellColour(grid, by, i, t);
    context.fillRect(i % grid.nx, grid.ny - 1 - Math.floor(i / grid.nx), 1, 1);
  }
}

/** Grid position (cell centres are whole numbers) to lon, lat. Between the four corners this is good to 2 m. */
export function toLngLat(grid: GroundGrid, x: number, y: number): [number, number] {
  const u = (x + 0.5) / grid.nx;
  const v = (y + 0.5) / grid.ny;
  const [sw, se, nw, ne] = grid.corners;
  const at = (k: 0 | 1) => (sw[k] * (1 - u) + se[k] * u) * (1 - v) + (nw[k] * (1 - u) + ne[k] * u) * v;
  return [at(0), at(1)];
}

export function toCell(grid: GroundGrid, lng: number, lat: number): [number, number] {
  const [sw, se, nw] = grid.corners;
  let u = 0.5;
  let v = 0.5;
  for (let n = 0; n < 4; n++) {
    const [lon0, lat0] = toLngLat(grid, u * grid.nx - 0.5, v * grid.ny - 0.5);
    u += (lng - lon0) / (se[0] - sw[0]);
    v += (lat - lat0) / (nw[1] - sw[1]);
  }
  return [u * grid.nx - 0.5, v * grid.ny - 0.5];
}

const inRing = (ring: number[][], x: number, y: number) =>
  ring.reduce((inside, [x1, y1], i) => {
    const [x2, y2] = ring[(i || ring.length) - 1];
    return y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1 ? !inside : inside;
  }, false);

export function districtAt(districts: GeoFeatureCollection, [lng, lat]: [number, number]): string | null {
  const hit = districts.features.find(({ geometry }) =>
    (geometry.type === "MultiPolygon" ? geometry.coordinates : [geometry.coordinates]).some((rings: number[][][]) =>
      rings.reduce((inside, ring) => (inRing(ring, lng, lat) ? !inside : inside), false),
    ),
  );
  return hit?.properties.kecamatan ?? null;
}

/** District names with the land cell nearest to the middle of the part on the grid, largest first. */
export function districtSpots(grid: GroundGrid, districts: GeoFeatureCollection) {
  const found = new Map<string, [number, number][]>();
  // every fourth cell is enough to place a name
  for (let y = 2; y < grid.ny; y += 4)
    for (let x = 2; x < grid.nx; x += 4) {
      if (grid.height_m[y * grid.nx + x] === null) continue;
      const name = districtAt(districts, toLngLat(grid, x, y));
      if (name) found.set(name, [...(found.get(name) ?? []), [x, y]]);
    }
  return [...found]
    .sort((a, b) => b[1].length - a[1].length)
    .map(([name, cells]) => {
      const mx = cells.reduce((sum, c) => sum + c[0], 0) / cells.length;
      const my = cells.reduce((sum, c) => sum + c[1], 0) / cells.length;
      const far = (c: [number, number]) => Math.hypot(c[0] - mx, c[1] - my);
      const [x, y] = cells.reduce((best, c) => (far(c) < far(best) ? c : best));
      return { name, x, y };
    });
}

export type Point = [number, number];

/** Every cell the line from a to b crosses, once, with its place along the line (0 to 1). */
export function cellsAlong(grid: GroundGrid, a: Point, b: Point): { cell: number; t: number }[] {
  const n = Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) * 4) || 1;
  const hits: { cell: number; from: number; to: number }[] = [];
  for (let k = 0; k <= n; k++) {
    const cell = Math.round(a[1] + ((b[1] - a[1]) * k) / n) * grid.nx + Math.round(a[0] + ((b[0] - a[0]) * k) / n);
    const last = hits.at(-1);
    if (last?.cell === cell) last.to = k / n;
    else hits.push({ cell, from: k / n, to: k / n });
  }
  return hits.map(({ cell, from, to }) => ({ cell, t: (from + to) / 2 }));
}

export function hasWebGL(): boolean {
  try {
    const context = document.createElement("canvas").getContext("webgl2");
    context?.getExtension("WEBGL_lose_context")?.loseContext();
    return context !== null;
  } catch {
    return false;
  }
}
