import raw from "./data.json";

export const D = raw;
export const { nx: NX, ny: NY } = raw;
export const T0 = 2015, T1 = 2026.8; // Sentinel-1 scenes run from Nov 2014 to Oct 2026
export const idx = (x, y) => y * NX + x;

/** Metres dropped from 2015 to `year`, adding up the three measured rates (mm/yr). Uplift is drawn as zero. */
export const dropped = (r1, r2, r3, year) =>
  Math.max(0, r1 * (Math.min(year, 2018) - T0) + r2 * Math.max(0, Math.min(year, 2023) - 2018) + r3 * Math.max(0, year - 2023)) / 1000;
export const dropAt = (i, year) => dropped(D.r1[i], D.r2[i], D.r3[i], year);

/** Districts with a reading in all three periods, fastest first. */
export const DISTRICTS = D.names.filter((n) => n.r.every((v) => v !== null)).sort((a, b) => b.r[2] - a.r[2]);

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const ramp = (stops) => {
  const c = stops.map(hex);
  return (t) => {
    const u = Math.min(0.9999, Math.max(0, t)) * (c.length - 1), i = Math.floor(u), f = u - i;
    return c[i].map((v, k) => v + (c[i + 1][k] - v) * f);
  };
};
export const css = (c) => `rgb(${c.map(Math.round).join(",")})`;
export const SINK_STOPS = ["#f3efe3", "#f9d48f", "#f2ae52", "#d9741f", "#9c4411", "#571f05"];
export const CLAY_STOPS = ["#f0efe2", "#d3d0a4", "#a3a054", "#707018", "#42430c"];
export const sinkRamp = ramp(SINK_STOPS);
export const clayRamp = ramp(CLAY_STOPS);
export const gradient = (stops) => `linear-gradient(90deg, ${stops.join(", ")})`;
export const ZONES = [null, ["Safe", "#9ccff0"], ["Vulnerable", "#f6eb8c"], ["Critical", "#f4a3a3"], ["Damaged", "#e0393e"], ["Recharge", "#9be27a"]];

export const el = (html) => {
  const t = document.createElement("template");
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
};
export const num = (v, d = 0) => v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
export const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

const tipEl = () => document.getElementById("tip");
export const tip = (e, html) => {
  const t = tipEl();
  if (!html) return void (t.style.opacity = 0);
  t.innerHTML = html;
  const w = t.offsetWidth, h = t.offsetHeight;
  t.style.transform = `translate(${Math.min(innerWidth - w - 8, e.clientX + 14)}px, ${e.clientY + h + 24 > innerHeight ? e.clientY - h - 12 : e.clientY + 16}px)`;
  t.style.opacity = 1;
};

/** rAF loop with delta time in seconds; returns a stop function. */
export const loop = (fn) => {
  let id, last = performance.now();
  const f = (now) => { fn(Math.min(0.1, (now - last) / 1000), now / 1000); last = now; id = requestAnimationFrame(f); };
  id = requestAnimationFrame(f);
  return () => cancelAnimationFrame(id);
};

/** Canvas that matches its CSS box and device pixel ratio. */
export const fit = (cv) => {
  const r = devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
  if (cv.width !== Math.round(w * r) || cv.height !== Math.round(h * r)) { cv.width = Math.round(w * r); cv.height = Math.round(h * r); }
  const c = cv.getContext("2d");
  c.setTransform(r, 0, 0, r, 0, 0);
  return [c, w, h];
};
export const label = (kind) => `<span class="badge ${kind.toLowerCase()}"><i></i>${kind}</span>`;
