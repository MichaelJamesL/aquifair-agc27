// Idea 7: every new roof is a dot that falls through the four filters.
import { D, el, num, fit, loop, still, tip, label } from "./lib.js";

const R = D.roofs; // [filter it stops at (5 = lead), class, m2, year built, inside a critical or damaged zone]
const STEPS = ["Is it a factory, hotel, mall or hospital?", "Is it in a critical or damaged groundwater zone?", "Factory, or a place with little piped water?"];
const LEFT = [507, 79, 22, 20];
const STAY = ["428 stay here. For 422 of them no map says what the building is.", "57 stay here. They stand in safer zones.", "2 stay here. Their districts already have piped water.", "20 leads to visit. All of them are factories."];

export default function mount(root) {
  const where = D.names.filter((n) => n.leads).sort((a, b) => b.leads - a.leads), most = where[0].leads;
  const unknown = D.names.filter((n) => n.unknown).sort((a, b) => b.unknown - a.unknown);
  const seen = unknown.reduce((s, n) => s + n.unknown, 0);
  const ui = el(`<div class="split three">
    <aside class="panel">
      <div><h2>507 new roofs, 20 doors to knock on</h2></div>
      <p>Each dot is one large roof that satellites saw appear since 2022. It falls until a question stops it. There is no score, only these questions.</p>
      <div>${label("Measured")} <small>Sentinel-2 and Sentinel-1, 2021 to 2026</small></div>
      <button class="btn main" id="go"></button>
      <div style="display:flex;gap:10px"><button class="btn" id="all" style="flex:1">Run all</button><button class="btn" id="re" style="flex:1">Start over</button></div>
      <label style="display:flex;gap:8px;align-items:start;color:var(--ink2)"><input type="checkbox" id="unk" style="margin-top:3px"> <span>Mark the 65 roofs of unknown use in critical or damaged zones</span></label>
      <p class="small">Unknown use does not mean no. Those 65 could be factories that no map has tagged yet, so they go on a separate list for a site check.</p>
    </aside>
    <div class="stage"><canvas></canvas></div>
    <aside class="panel right"><div><h2>Where the 20 leads are</h2><p style="margin-top:6px">Counts per district. Addresses are for inspectors only.</p></div>
      <div style="display:grid;grid-template-columns:auto 1fr auto;gap:10px 12px;align-items:center">${where.map((n) => `<span>${n.name}</span><span style="height:12px;width:${(n.leads / most) * 100}%;background:#d9741f;border-radius:0 4px 4px 0"></span><span class="mono">${n.leads}</span>`).join("")}</div>
      <div class="fig"><b>${num(R.filter((r) => r[0] === 5).reduce((s, r) => s + r[2], 0) / 1e4, 1)} ha</b><small>of roof on the 20 leads together</small></div>
      <div><h3>Unknown use, critical or damaged zone</h3><p style="margin-top:4px">${unknown.slice(0, 5).map((n) => `${n.name} ${n.unknown}`).join(", ")}${seen < 65 || unknown.length > 5 ? `, other districts ${65 - unknown.slice(0, 5).reduce((s, n) => s + n.unknown, 0)}` : ""}.</p></div></aside></div>`);
  root.append(ui);
  const $ = (s) => ui.querySelector(s), cv = $("canvas");
  let stage = 0, auto = 0, mouse = null, unk = false, geo = null;
  const dots = R.map((r) => ({ r, x: 0, y: -20, vy: 0, delay: 0, level: 0 }));
  const order = dots.map((_, i) => i).sort((a, b) => Math.sin(a * 77.7) - Math.sin(b * 77.7)); // fixed shuffle

  const layout = (w, h) => {
    const L = 40, width = Math.min(560, w - 130), ys = [0.19, 0.42, 0.65, 0.86].map((f) => f * h), pitch = 11, per = Math.floor(width / pitch);
    geo = { L, width, ys, w, h };
    for (let lv = 0; lv < 4; lv++) {
      const row = lv ? Math.min(per, 30) : per;
      order.filter((i) => dots[i].level === lv).forEach((i, k) => { dots[i].tx = L + 6 + (k % row) * pitch; dots[i].ty = ys[lv] - 8 - Math.floor(k / row) * pitch; });
    }
  };
  const pour = () => dots.forEach((d) => { d.level = 0; d.x = geo.L + Math.random() * geo.width; d.y = -20 - Math.random() * 200; d.delay = Math.random() * 0.5; d.vy = 0; });
  const sync = () => {
    $("#go").disabled = $("#all").disabled = stage >= 3;
    $("#go").textContent = stage >= 3 ? "All questions asked" : stage ? "Next question" : "Ask the first question";
  };
  const next = () => {
    if (stage >= 3) return;
    stage++;
    dots.forEach((d) => { if (d.r[0] > stage + 1) { d.level = stage; d.delay = Math.random() * 0.7; d.vy = 0; } });
    layout(geo.w, geo.h);
    sync();
  };
  $("#go").onclick = () => { auto = 0; next(); };
  $("#all").onclick = () => { auto = 0.01; next(); };
  $("#re").onclick = () => { stage = auto = 0; pour(); layout(geo.w, geo.h); sync(); };
  $("#unk").onchange = (e) => (unk = e.target.checked);
  cv.onpointermove = (e) => { const r = cv.getBoundingClientRect(); mouse = [e.clientX - r.left, e.clientY - r.top, e]; };
  cv.onpointerleave = () => { mouse = null; tip(); };
  sync();

  return loop((dt) => {
    const [c, w, h] = fit(cv), first = !geo;
    if (first || geo.w !== w || geo.h !== h) { layout(w, h); if (first) { pour(); layout(w, h); } }
    if (auto && stage < 3 && (auto += dt) > 2.1) { auto = 0.01; next(); }
    const { L, width, ys } = geo, write = (s, x, y, font, color, align = "left") => { c.font = `${font} "Plus Jakarta Sans"`; c.fillStyle = color; c.textAlign = align; c.fillText(s, x, y); };
    c.clearRect(0, 0, w, h);
    ys.forEach((y, i) => {
      const tray = i === 3;
      c.strokeStyle = tray ? "#14202b" : "#8d97a1";
      c.lineWidth = tray ? 3 : 2;
      c.setLineDash(tray ? [] : [9, 5]);
      c.beginPath(); c.moveTo(L, y); c.lineTo(L + width, y); c.stroke();
      c.setLineDash([]);
      if (!tray) write(STEPS[i], L, y + 20, "600 13px", "#14202b");
      if (stage > i || (tray && stage === 3)) write(STAY[i], L, y + (tray ? 20 : 37), "12px", "#4a5664");
      if (stage >= i) write(LEFT[i], L + width + 66, y + 3, "600 24px", "#14202b", "right");
    });
    let hit = null;
    for (const d of dots) {
      if (still) { d.x = d.tx; d.y = d.ty; }
      else if ((d.delay -= dt) <= 0) {
        d.x += (d.tx - d.x) * (1 - Math.exp(-5 * dt));
        if (d.y < d.ty) { d.vy += 1100 * dt; d.y = Math.min(d.ty, d.y + d.vy * dt); } else d.y += (d.ty - d.y) * (1 - Math.exp(-8 * dt));
      }
      const mark = unk && d.r[1] === "unknown" && d.r[4];
      c.fillStyle = mark ? "#5e4593" : d.r[0] > stage + 1 || stage === 0 ? "#d9741f" : "#bdb9ae";
      c.beginPath(); c.arc(d.x, d.y, 4.4, 0, 7); c.fill();
      if (mouse && Math.hypot(d.x - mouse[0], d.y - mouse[1]) < 7) hit = d;
    }
    if (!mouse) return;
    if (!hit) return tip();
    c.strokeStyle = "#14202b"; c.lineWidth = 2;
    c.beginPath(); c.arc(hit.x, hit.y, 6.5, 0, 7); c.stroke();
    const [, use, m2, built, zone] = hit.r;
    tip(mouse[2], `<b>${use === "unknown" ? "Use unknown" : use[0].toUpperCase() + use.slice(1)}</b>${num(m2)} m² of roof, first seen ${built}<br>${zone ? "Inside" : "Outside"} a critical or damaged zone`);
  });
}
