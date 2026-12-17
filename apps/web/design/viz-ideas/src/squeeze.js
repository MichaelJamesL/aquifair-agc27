// Idea 8: pull water out of the aquifer and watch the clay close up for good.
import { el, num, loop, still, label, tip } from "./lib.js";

// Head fall 1990-2010 (m), soft sediment (m), sinking 2018-22 (mm/yr): experiments/14-subsidence-causes.md, table L4
const WELLS = [["Prawiro Jaya Baru", -1.8, 0, -2], ["Hotel Santika", 2.4, 42, 9], ["Wot Gandul", 9.5, 67, 46], ["PRPP", 12, 34, 52], ["SMKN 10", 12.5, 44, 55], ["LIK Kaligawe", 30, 83, 99]];
const BASE = 500, G = 230; // clay base and starting ground, in drawing units

export default function mount(root) {
  const ui = el(`<div class="squeeze">
    <svg class="scene" viewBox="0 0 900 720" preserveAspectRatio="xMidYMid slice" role="img" aria-label="House on soft clay above an aquifer"></svg>
    <aside class="sqside">
      <div><h2>Why pumping makes the ground drop</h2><p style="margin-top:6px">Wells lower the water pressure deep down. Water leaves the clay, the clay closes up, and the house goes down with it.</p></div>
      <div><label class="field" for="hd"><span>Fall in aquifer water level</span><output id="hdv"></output></label><input type="range" id="hd" min="0" max="30" step="0.5" value="0"></div>
      <div style="display:flex;gap:10px"><button class="btn main" id="back">Let the water come back</button><button class="btn" id="reset">Start over</button></div>
      <div class="two"><div class="fig"><b id="m"></b><small>lower than at the start</small></div><div class="fig"><b id="r"></b><small>a year, spread over 20 years</small></div></div>
      <p id="note" aria-live="polite" style="min-height:40px"></p>
      <div><h3>Six real wells in Semarang</h3><small>Water level fall 1990 to 2010 against sinking 2018 to 2022. Click a well to try its value.</small><svg id="ch" viewBox="0 -8 366 230" style="width:100%;margin-top:8px;overflow:visible"></svg></div>
      <p class="small">${label("Illustration")}&ensp;Movement in the drawing is exaggerated. The numbers use a published rule for this city, 0.1 m of sinking per 1 m of water level fall (Lo et al. 2022). Six wells read from a figure are a hint, not proof.</p>
    </aside></div>`);
  root.append(ui);
  const $ = (s) => ui.querySelector(s), svg = $(".scene"), ch = $("#ch");
  let goal = still ? 12 : 0, now = goal, max = now, last = "";
  const intro = still ? 0 : setTimeout(() => set(12), 500);
  const set = (v) => { clearTimeout(intro); goal = v; $("#hd").value = v; };
  const rnd = (n) => ((Math.sin(n * 91.7) * 43758.5) % 1 + 1) % 1;
  const halo = (c) => `style="paint-order:stroke;stroke:${c};stroke-width:5"`;

  function draw(time) {
    const sink = (max / 30) * 92, y0 = G + sink, rows = 13, dry = max / 30, wl = 262 + (now / 30) * 225, deep = BASE + 90;
    let clay = "", sand = "";
    for (let r = 0; r < rows; r++) for (let c = -16; c < 46; c++) {
      const y = y0 + 16 + ((r + 0.5) / rows) * (BASE - y0 - 20), x = c * 34 + (r % 2) * 17, n = r * 100 + c;
      clay += `<rect x="${x - 13}" y="${y - 3.4}" width="27" height="6.8" rx="3.4" fill="${r % 3 ? "#6f6f2b" : "#7d7c38"}" transform="rotate(${(rnd(n) - 0.5) * 22 * (1 - dry * 0.75)} ${x} ${y})"/>`;
      if (rnd(n + 7) > dry * 0.92) clay += `<circle cx="${x + 17}" cy="${y + (rnd(n + 3) - 0.5) * 7}" r="${3.6 - dry * 1.6}" fill="#9fd0ee"/>`;
    }
    for (let i = 0; i < 560; i++) sand += `<circle cx="${-560 + rnd(i) * 2000}" cy="${BASE + 8 + rnd(i + 900) * 134}" r="${2.2 + rnd(i + 50) * 3}" fill="${i % 2 ? "#c8ad73" : "#b89a5c"}"/>`;
    svg.innerHTML = `<rect x="-600" y="${y0}" width="2100" height="${BASE - y0}" fill="#b9b676"/>${clay}
      <rect x="-600" y="${BASE}" width="2100" height="150" fill="#e6d2a0"/>${sand}<rect x="-600" y="${BASE}" width="2100" height="150" fill="#5d9bcc" opacity="${0.36 - (now / 30) * 0.28}"/>
      <rect x="-600" y="${BASE + 150}" width="2100" height="500" fill="#7c7468"/>
      <path d="M-600 ${y0}H1500" stroke="#4f6b35" stroke-width="7"/>
      ${sink > 5 ? `<path d="M-600 ${G}H1500" stroke="#14202b" stroke-width="1.5" stroke-dasharray="6 4"/>` : ""}${sink > 14 ? `<text class="b" x="40" y="${G - 9}">Ground at the start</text>` : ""}
      <g transform="translate(230 ${y0 - 3})"><path d="M-12-92 70-140 152-92Z" fill="#9c5b3c"/><rect width="140" height="93" y="-93" fill="#fffdf7"/><rect x="20" y="-60" width="30" height="60" fill="#155a96"/><rect x="76" y="-66" width="42" height="32" fill="#b9d2e4"/></g>
      <rect x="574" y="${y0 - 50}" width="22" height="${deep - 30 - y0 + 50}" fill="#fff" stroke="#4a5664" stroke-width="2"/><rect x="575" y="${Math.max(wl, y0 - 48)}" width="20" height="${deep - 31 - Math.max(wl, y0 - 48)}" fill="#2e7cc0"/>
      <text class="b" x="606" y="${wl + 4}" ${halo("#e9ecd4")}>Water level, ${num(now, 1)} m down</text>
      <rect x="480" y="${y0 - 36}" width="66" height="34" rx="4" fill="#0d1a33"/><text x="513" y="${y0 - 14}" text-anchor="middle" style="fill:#fff">pump</text><rect x="507" y="${y0}" width="12" height="${deep - y0}" fill="#4a5664"/>
      ${goal > now + 0.05 ? [0, 1, 2, 3, 4].map((k) => `<circle cx="513" cy="${deep - ((time * 200 + k * 70) % (deep - y0))}" r="4" fill="#9fd0ee"/>`).join("") : ""}
      <text class="b" x="40" y="${BASE - 14}" ${halo("#d8d6ab")}>Soft clay</text><text class="b" x="40" y="${BASE + 130}" ${halo("#e6d2a0")}>Aquifer, sand full of water</text>`;
    $("#hdv").textContent = num(now, 1) + " m";
    $("#m").textContent = num(max * 0.1, 2) + " m";
    $("#r").textContent = num(max * 5) + " mm";
    $("#note").textContent = max - now > 1 ? "The water is back, but the ground is not. Clay that has closed up stays closed, so most of the lost height is permanent."
      : max < 1 ? "Drag the slider to start pumping." : "Each green plate is clay. The blue drops between the plates hold the ground up.";
    chart();
  }
  const X = (v) => 34 + ((v + 3) / 34) * 326, Y = (v) => 190 - (Math.max(0, v) / 160) * 178;
  function chart() {
    ch.innerHTML = [0, 50, 100, 150].map((v) => `<line x1="34" x2="360" y1="${Y(v)}" y2="${Y(v)}" stroke="#e2dfd7"/><text x="28" y="${Y(v) + 4}" text-anchor="end">${v}</text>`).join("")
      + [0, 10, 20, 30].map((v) => `<text x="${X(v)}" y="206" text-anchor="middle">${v}</text>`).join("") + `<text x="360" y="221" text-anchor="end">m of water level fall</text><text x="34" y="4">mm a year</text>
      <line x1="${X(0)}" y1="${Y(0)}" x2="${X(30)}" y2="${Y(150)}" stroke="#4a5664" stroke-width="1.5" stroke-dasharray="6 4"/><text class="t" x="${X(20.5)}" y="${Y(112)}" text-anchor="end">0.1 m per metre</text>
      <circle cx="${X(now)}" cy="${Y(now * 5)}" r="8" fill="none" stroke="#14202b" stroke-width="2"/>`
      + WELLS.map(([, h, , s], i) => `<g data-i="${i}" style="cursor:pointer"><circle cx="${X(h)}" cy="${Y(s)}" r="12" fill="transparent"/><circle cx="${X(h)}" cy="${Y(s)}" r="5" fill="#d9741f" stroke="#fff" stroke-width="2"/></g>`).join("")
      + `<text class="t" x="${X(30)}" y="${Y(99) + 22}" text-anchor="end">LIK Kaligawe</text><text class="t" x="${X(2.4) + 12}" y="${Y(9) + 3}">Hotel Santika</text>`;
  }
  const well = (e) => WELLS[e.target.closest("g")?.dataset.i];
  ch.onclick = (e) => { const w = well(e); if (w) { now = max = 0; set(Math.max(0, w[1])); } };
  ch.onpointermove = (e) => {
    const w = well(e);
    tip(e, w && `<b>${w[0]}</b>Water level ${w[1] < 0 ? "rose" : "fell"} ${Math.abs(w[1])} m<br>${w[2]} m of soft sediment<br>${w[3] < 0 ? "Not sinking" : `Sinking ${w[3]} mm a year`}`);
  };
  ch.onpointerleave = () => tip();
  $("#hd").oninput = (e) => set(+e.target.value);
  $("#back").onclick = () => set(0);
  $("#reset").onclick = () => { set(0); now = max = 0; };
  const stop = loop((dt, time) => {
    const d = goal - now;
    now = still ? goal : now + Math.sign(d) * Math.min(Math.abs(d), dt * 9);
    max = Math.max(max, now);
    const k = now.toFixed(2) + "/" + max.toFixed(2);
    if (k !== last) { last = k; draw(time); }
  });
  return () => { clearTimeout(intro); stop(); };
}
