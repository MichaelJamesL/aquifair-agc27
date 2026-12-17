// Idea 3: one year of sinking drawn at true size on the screen, then the total next to a person.
import { DISTRICTS, T0, T1, dropped, el, num, still, loop, label } from "./lib.js";

export default function mount(root) {
  const ui = el(`<div class="actual"><svg class="scene" role="img" aria-label="Ground step showing how far the district dropped"></svg>
    <div class="copy">
      <h1></h1><p id="sub" style="font-size:15px"></p>
      <div class="ctl">
        <label><span class="small">District</span><select id="d">${DISTRICTS.map((d, i) => `<option value="${i}">${d.name}</option>`).join("")}</select></label>
        <div class="seg" id="mode"><button data-v="0" aria-pressed="true">One year, actual size</button><button data-v="1" aria-pressed="false">Since a year</button></div>
        <div id="cal"><label class="field" for="card"><span>Fit the card to your own bank card</span><output id="cardv">100%</output></label><input id="card" type="range" min="60" max="160" value="100"></div>
        <div id="since" hidden><label class="field" for="from"><span>Moved here in</span><output id="fromv">${T0}</output></label><input id="from" type="range" min="${T0}" max="2025" value="${T0}"></div>
      </div>
      <p class="small">${label("Measured")}&ensp;District median from Sentinel-1 radar. One year uses the 2023 to 2026 rate. Longer spans add up the yearly rates.</p>
    </div></div>`);
  root.append(ui);
  const $ = (s) => ui.querySelector(s), svg = $("svg");
  let d = DISTRICTS[0], mode = 0, cal = 1, from = T0, shown = 0, last = "";
  const year = () => Math.max(0, d.r[2]);
  const total = () => Math.max(0, dropped(...d.r, T1) - dropped(...d.r, from)) * 1000;
  const text = () => {
    const mm = year(), m = total() / 1000;
    $("h1").textContent = mode ? (m > 0.05 ? `Since ${from}, ${d.name} has dropped ${num(m, 2)} m.` : `Since ${from}, ${d.name} has barely moved.`)
      : mm >= 5 ? `This is how far ${d.name} sinks in one year.` : `${d.name} barely sinks.`;
    $("#sub").textContent = mode ? "The dashed line is where the ground was. Both people are 1.65 m tall."
      : `${num(mm)} mm${mm >= 20 ? `, or ${num(mm / 85.6, 1)} times the length of a bank card` : ""}. The step is drawn at actual size.`;
    $("#cal").hidden = !!mode;
    $("#since").hidden = !mode;
  };
  const person = (x, y, c) => `<g transform="translate(${x} ${y - 247}) scale(1.5)" fill="${c}"><circle cx="0" cy="12" r="11"/><path d="M-17 34q0-8 8-8H9q8 0 8 8v46q0 4-4 4t-4-4V44v117q0 4-4.500 4t-4.500-4V94v67q0 4-4.500 4t-4.500-4V44v36q0 4-4 4t-4-4z"/></g>`;
  const house = (x, y) => `<g transform="translate(${x} ${y})"><path d="M-14-372 L130-470 L274-372Z" fill="#9c5b3c"/><rect width="260" height="374" y="-374" fill="#fbf8f0"/><rect x="34" y="-300" width="80" height="300" fill="#155a96"/><rect x="142" y="-290" width="86" height="110" fill="#b9d2e4"/><path d="M185-290v110M142-235h86" stroke="#fbf8f0" stroke-width="5"/></g>`;
  function draw() {
    const w = svg.clientWidth, h = svg.clientHeight, wide = w > 900, left = wide ? 500 : 0, mmpx = (96 / 25.4) * cal;
    const step = shown * (mode ? 0.15 : mmpx); // life size, or 150 px per metre
    const g0 = h * (wide ? (mode ? 0.5 : 0.2) : 0.66), g1 = g0 + step, x1 = left + (w - left) * (mode ? 0.3 : 0.2);
    const line = `M${left} ${g0}H${x1 - 8}Q${x1} ${g0} ${x1 + 1} ${g0 + Math.min(8, step)}L${x1 + 5} ${g1 - Math.min(6, step / 2)}Q${x1 + 6} ${g1} ${x1 + 14} ${g1}H${w}`;
    const cw = 54 * mmpx, ch = 85.6 * mmpx, cx = x1 + 150;
    const card = `<g transform="translate(${cx} ${g1 - ch - 3})"><rect width="${cw}" height="${ch}" rx="${3.2 * mmpx}" fill="#155a96"/><rect x="${cw * 0.4}" y="${ch * 0.12}" width="${cw * 0.2}" height="${ch * 0.15}" rx="4" fill="#f2ae52"/><text x="${cw / 2}" y="${ch * 0.56}" text-anchor="middle" style="fill:#fff;font:600 13px var(--sans)">Bank card</text><text x="${cw / 2}" y="${ch * 0.56 + 18}" text-anchor="middle" style="fill:#fff">85.6 mm tall</text></g>`;
    svg.innerHTML = `<defs><linearGradient id="soil" gradientUnits="userSpaceOnUse" x1="0" y1="${g0}" x2="0" y2="${h}"><stop offset="0" stop-color="#97764c"/><stop offset=".4" stop-color="#77763a"/><stop offset="1" stop-color="#4c4c1c"/></linearGradient></defs>
      <path d="${line}V${h}H${left}Z" fill="url(#soil)"/><path d="${line}" fill="none" stroke="#4f6b35" stroke-width="7"/>
      ${mode ? house(x1 + 60, g1) + person(x1 + 390, g1, "#14202b") + person(x1 - 84, g0 - 2, "#66717d") : card}
      ${step > 8 ? `<path d="M${x1} ${g0}H${w}" stroke="#14202b" stroke-width="1.5" stroke-dasharray="6 4"/>` : ""}
      ${!mode && step > 24 ? `<path d="M${x1 + 80} ${g0 + 2}V${g1 - 5}M${x1 + 74} ${g0 + 2}h12M${x1 + 74} ${g1 - 5}h12" stroke="#14202b" stroke-width="1.5"/><text class="b" x="${x1 + 72}" y="${(g0 + g1) / 2 + 4}" text-anchor="end" style="font-size:15px">${num(year())} mm</text>` : ""}
      <text class="b" x="${mode ? w - 24 : x1 + 40}" y="${g0 - 12}" text-anchor="${mode ? "end" : "start"}">${mode ? `Ground in ${from}` : "Ground on 1 January"}</text>
      <text class="b" x="${mode ? w - 24 : x1 + 40}" y="${g1 + 28}" text-anchor="${mode ? "end" : "start"}" style="fill:#fff">${mode ? "Ground in 2026" : "Ground on 31 December"}</text>
      ${mode ? `<text class="b" x="${x1 - 84}" y="${g0 + 28}" text-anchor="middle" style="fill:#fff">If it had not sunk</text>` : ""}`;
  }
  $("#d").onchange = (e) => { d = DISTRICTS[e.target.value]; text(); };
  $("#mode").onclick = (e) => {
    if (!e.target.dataset.v) return;
    mode = +e.target.dataset.v;
    shown = 0;
    $("#mode").querySelectorAll("button").forEach((q) => q.setAttribute("aria-pressed", q === e.target));
    text();
  };
  $("#card").oninput = (e) => { cal = e.target.value / 100; $("#cardv").textContent = e.target.value + "%"; };
  $("#from").oninput = (e) => { from = +e.target.value; $("#fromv").textContent = from; text(); };
  text();
  return loop((dt) => {
    const goal = mode ? total() : year();
    shown = still ? goal : shown + (goal - shown) * (1 - Math.exp(-3.5 * dt));
    const k = [shown.toFixed(2), mode, d.name, from, svg.clientWidth, svg.clientHeight, cal].join();
    if (k !== last) { last = k; draw(); }
  });
}
