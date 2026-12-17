// Idea 4: drag a line across the map and see the ground and clay underneath it.
import { D, NX, NY, idx, sinkRamp, SINK_STOPS, gradient, el, num, label } from "./lib.js";

const PERIODS = [["r1", "2015 to 2017", "#ee9b2f"], ["r2", "2018 to 2022", "#b85c17"], ["r3", "2023 to 2026", "#6b2f06"]];
const PRESETS = [["Hills to the coast", [40, 4], [92, 66]], ["West to east", [4, 44], [116, 50]], ["South-east plain", [58, 4], [112, 34]]];
const N = 220;

export default function mount(root) {
  const ui = el(`<div class="cut">
    <div class="mapside">
      <div><h2>Cut the city open</h2><p style="margin-top:6px">Drag either end of the line. The section shows the ground, the soft clay below it and how fast each point sinks.</p></div>
      <div class="seg" id="pre">${PRESETS.map((p, i) => `<button data-i="${i}" aria-pressed="${!i}">${p[0]}</button>`).join("")}</div>
      <div class="mapwrap"><canvas width="${NX}" height="${NY}"></canvas><svg viewBox="0 0 ${NX} ${NY}"></svg></div>
      <div><div class="scale" style="background:${gradient(SINK_STOPS)}"></div><div class="ends"><span>0</span><span>mm a year, 2023 to 2026</span><span>120</span></div></div>
      <div id="read" aria-live="polite"></div>
    </div>
    <div class="secside"><div class="field"><h2 style="color:var(--ink)">Under the line</h2><span>${label("Measured")}</span></div>
      <div class="keys" style="margin:10px 0 14px">${PERIODS.map(([, n, c]) => `<span><i style="background:${c};height:3px;width:16px"></i>${n}</span>`).join("")}<span><i style="background:#a3a054"></i>Soft clay</span><span><i style="background:#14202b;height:3px;width:16px"></i>Ground</span></div>
      <svg role="img" aria-label="Cross section"></svg></div></div>`);
  root.append(ui);
  const $ = (s) => ui.querySelector(s), cv = $("canvas"), map = $(".mapwrap svg"), sec = $(".secside svg");
  const img = new ImageData(NX, NY);
  for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
    const i = idx(x, y);
    img.data.set([...(D.sea[i] ? [200, 220, 234] : sinkRamp(D.r3[i] / 120)), 255], ((NY - 1 - y) * NX + x) * 4);
  }
  cv.getContext("2d").putImageData(img, 0, 0);
  let a = [...PRESETS[0][1]], b = [...PRESETS[0][2]], at = 0.75, drag = null;

  const sample = (k, x, y) => {
    const x0 = Math.min(NX - 2, Math.floor(x)), y0 = Math.min(NY - 2, Math.floor(y)), u = x - x0, v = y - y0, A = D[k];
    return (A[idx(x0, y0)] * (1 - u) + A[idx(x0 + 1, y0)] * u) * (1 - v) + (A[idx(x0, y0 + 1)] * (1 - u) + A[idx(x0 + 1, y0 + 1)] * u) * v;
  };
  const point = (t) => {
    const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, i = idx(Math.round(x), Math.round(y));
    return { x, y, sea: D.sea[i], ok: D.ok[i], d: D.names[D.dist[i]], h: sample("h", x, y) / 10, clay: sample("clay", x, y), r1: sample("r1", x, y), r2: sample("r2", x, y), r3: sample("r3", x, y) };
  };
  const NAMES = ["Sayung", "Genuk", "Pedurungan", "Semarang Utara", "Semarang Barat", "Mranggen", "Tembalang"].map((n) => D.names.find((q) => q.name === n));

  function drawMap() {
    const p = point(at), line = (c, w) => `<line x1="${a[0]}" y1="${NY - a[1]}" x2="${b[0]}" y2="${NY - b[1]}" stroke="${c}" stroke-width="${w}"/>`;
    const names = NAMES.map((d) => `<text x="${d.x}" y="${NY - d.y}" text-anchor="middle" style="font:600 2.7px var(--sans);fill:#14202b;paint-order:stroke;stroke:#fff;stroke-width:.7">${d.name}</text>`).join("");
    map.innerHTML = line("#fff", 1.7) + line("#0d1a33", 0.8) + `<circle cx="${p.x}" cy="${NY - p.y}" r="1.5" fill="#fff" stroke="#0d1a33" stroke-width=".7"/>` + names
      + [["A", a], ["B", b]].map(([n, q]) => `<g class="handle"><circle cx="${q[0]}" cy="${NY - q[1]}" r="5" fill="transparent"/><circle cx="${q[0]}" cy="${NY - q[1]}" r="2.5" fill="#0d1a33"/><text x="${q[0]}" y="${NY - q[1] + 0.95}" text-anchor="middle" style="font:600 2.7px var(--sans);fill:#fff">${n}</text></g>`).join("");
  }

  function drawSec() {
    const W = sec.clientWidth, H = sec.clientHeight, L = 46, R = 12, km = (Math.hypot(b[0] - a[0], b[1] - a[1]) * D.pix) / 1000;
    const P = Array.from({ length: N + 1 }, (_, i) => point(i / N)), X = (t) => L + t * (W - L - R);
    const t0 = 30, t1 = H * 0.4, g0 = H * 0.4 + 56, g1 = H - 30;
    const hi = Math.max(60, ...P.map((p) => p.h)) * 1.08, lo = -125;
    const Yr = (v) => t0 + (Math.max(0, v) / 150) * (t1 - t0), Yg = (v) => g0 + ((hi - v) / (hi - lo)) * (g1 - g0);
    const path = (f, skipSea) => {
      let pen = false;
      return P.map((p, i) => {
        if (skipSea && p.sea) { pen = false; return ""; }
        const s = `${pen ? "L" : "M"}${X(i / N).toFixed(1)} ${f(p).toFixed(1)}`;
        pen = true;
        return s;
      }).join("");
    };
    const g = (p) => (p.sea ? 0 : p.h), p = point(at), hstep = hi > 150 ? 100 : 50, step = km > 14 ? 4 : km > 6 ? 2 : 1;
    const ticks = [];
    for (let v = Math.ceil(lo / hstep) * hstep; v < hi; v += hstep) ticks.push(v);
    sec.innerHTML = `<text class="b" x="0" y="14">Sinking, mm a year. Lower on the chart is faster.</text>
      ${[0, 50, 100, 150].map((v) => `<line x1="${L}" x2="${W - R}" y1="${Yr(v)}" y2="${Yr(v)}" stroke="#e2dfd7"/><text x="${L - 8}" y="${Yr(v) + 4}" text-anchor="end">${v}</text>`).join("")}
      ${PERIODS.map(([k, , c]) => `<path d="${path((q) => Yr(q[k]), true)}" fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round"/>`).join("")}
      <text class="b" x="0" y="${g0 - 22}">Ground and soft clay, metres above sea level</text>
      ${ticks.map((v) => `<line x1="${L}" x2="${W - R}" y1="${Yg(v)}" y2="${Yg(v)}" stroke="#e2dfd7"/><text x="${L - 8}" y="${Yg(v) + 4}" text-anchor="end">${v}</text>`).join("")}
      <path d="${path((q) => Yg(g(q)))}L${X(1)} ${g1}L${X(0)} ${g1}Z" fill="#ead9b4"/>
      <path d="${path((q) => Yg(g(q)))}${P.map((_, i) => { const q = P[N - i]; return `L${X(1 - i / N).toFixed(1)} ${Yg(g(q) - q.clay).toFixed(1)}`; }).join("")}Z" fill="#a3a054"/>
      <path d="${path((q) => Yg(g(q)), true)}" fill="none" stroke="#14202b" stroke-width="2.5" stroke-linejoin="round"/>
      ${P.map((q, i) => (q.sea ? `<rect x="${X(i / N) - 2}" y="${Yg(0) - 3}" width="4.5" height="5" fill="#5d9bcc"/>` : "")).join("")}
      ${Array.from({ length: Math.floor(km / step) + 1 }, (_, i) => `<text x="${X((i * step) / km)}" y="${H - 8}" text-anchor="middle">${i * step}${i ? "" : " km"}</text>`).join("")}
      <line x1="${X(at)}" x2="${X(at)}" y1="${t0}" y2="${g1}" stroke="#14202b"/>
      ${p.sea ? "" : PERIODS.map(([k, , c]) => `<circle cx="${X(at)}" cy="${Yr(p[k])}" r="5" fill="${c}" stroke="#f5f4f0" stroke-width="2"/>`).join("") + `<circle cx="${X(at)}" cy="${Yg(p.h)}" r="5" fill="#14202b" stroke="#f5f4f0" stroke-width="2"/>`}
      <text class="b" x="${X(0)}" y="${g0 - 4}">A</text><text class="b" x="${X(1)}" y="${g0 - 4}" text-anchor="end">B</text>`;
    const slow = p.r1 > 15 ? Math.round((1 - p.r3 / p.r1) * 100) : null;
    $("#read").innerHTML = p.sea ? "<h3>Java Sea</h3><p>No ground readings here.</p>" : `<h3>${p.d?.name ?? "Outside the district map"}, ${num(at * km, 1)} km from A</h3>
      <div class="two" style="margin-top:8px"><div class="fig"><b>${num(Math.max(0, p.r3))} mm</b><small>sinking a year now${slow === null ? "" : slow >= 0 ? `, ${slow}% slower than in 2015 to 2017` : `, ${-slow}% faster than in 2015 to 2017`}</small></div>
      <div class="fig"><b>${num(p.clay)} m</b><small>of soft clay${p.d?.cov != null ? `. About ${num(p.d.cov * 100)}% of the district has piped water` : ""}</small></div></div>${p.ok ? "" : "<small>No radar reading here, filled from neighbours.</small>"}`;
  }

  const draw = () => { drawMap(); drawSec(); };
  const wrap = $(".mapwrap"), press = (b) => $("#pre").querySelectorAll("button").forEach((q) => q.setAttribute("aria-pressed", q === b));
  const toCell = (e) => {
    const r = wrap.getBoundingClientRect(), lim = (v, m) => Math.min(m - 1.01, Math.max(0, v));
    return [lim(((e.clientX - r.left) / r.width) * NX, NX), lim(NY - ((e.clientY - r.top) / r.height) * NY, NY)];
  };
  wrap.onpointerdown = (e) => {
    const c = toCell(e), far = (q) => Math.hypot(q[0] - c[0], q[1] - c[1]);
    drag = far(a) < far(b) ? a : b;
    wrap.setPointerCapture(e.pointerId);
    press(null);
    wrap.onpointermove(e);
  };
  wrap.onpointermove = (e) => {
    if (!drag) return;
    const c = toCell(e), o = drag === a ? b : a;
    if (Math.hypot(c[0] - o[0], c[1] - o[1]) < 8) return;
    [drag[0], drag[1]] = c;
    draw();
  };
  wrap.onpointerup = wrap.onpointercancel = () => (drag = null);
  sec.onpointermove = (e) => {
    const r = sec.getBoundingClientRect();
    at = Math.min(1, Math.max(0, (e.clientX - r.left - 46) / (r.width - 58)));
    draw();
  };
  $("#pre").onclick = (e) => {
    const p = PRESETS[e.target.dataset.i];
    if (!p) return;
    a = [...p[1]]; b = [...p[2]];
    press(e.target);
    draw();
  };
  const ro = new ResizeObserver(drawSec);
  ro.observe(sec);
  draw();
  return () => ro.disconnect();
}
