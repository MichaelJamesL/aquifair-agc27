// Idea 5: declared and estimated pumping as tanker trucks passing in real time, plus what declaring the gap is worth.
import { el, num, loop, fit, still, label } from "./lib.js";

const TRUCK = 5000, perSec = (mm3) => (mm3 * 1e9) / 31_536_000; // litres
const LANES = [["Declared to the province", 10.07, "#155a96", "Official"], ["Estimated use, low end", 27.9, "#ee9b2f", "Validated"], ["Estimated use, high end", 54.7, "#ee9b2f", "Validated"]];
const TAX = [8.85, 13.43], COLLECTED = 22.61; // bn Rp per Mm3 of undeclared business use; groundwater tax collected in 2023

export default function mount(root) {
  const ui = el(`<div class="taps">
    <div class="head"><div><h1>Every truck is 5,000 litres pumped from under Semarang City.</h1><p>The top road carries what was declared in 2023. The two below carry what the city probably used. At 1× the trucks pass at the real pace.</p></div>
      <div class="side"><div class="seg" id="sp">${[1, 4, 10].map((v) => `<button data-v="${v}" aria-pressed="${v === 1}">${v}×</button>`).join("")}</div><small style="display:block;margin-top:8px" id="clock"></small></div></div>
    ${LANES.map(([n, v, , k]) => `<section class="lane"><div class="meta"><h2>${n}</h2>${label(k)}<small>${v} Mm³ a year, one truck every ${num(TRUCK / perSec(v), 1)} seconds</small><span class="n"></span></div><canvas aria-hidden="true"></canvas></section>`).join("")}
    <div class="foot">
      <div style="flex:1;max-width:520px"><div class="field"><h2 style="color:var(--ink)">What if more of it were declared?</h2>${label("Scenario")}</div>
        <label class="field" for="mm" style="margin-top:10px"><span>Business use brought into the books</span><output id="mmv"></output></label><input type="range" id="mm" min="0" max="10" step="0.5" value="2">
        <svg id="tax" viewBox="0 0 520 80" style="width:100%;margin-top:8px;overflow:visible" role="img" aria-label="Tax comparison"></svg></div>
      <div style="flex:1;max-width:480px"><h3>What the gap is not</h3><p style="margin-top:6px">It is not all lost tax. Household wells are exempt and could be up to 25 Mm³ of the estimate, and public supply wells up to 10. Only undeclared business use is taxable, so the slider shows a scenario and not a forecast.</p></div>
    </div></div>`);
  root.append(ui);
  const $ = (s) => ui.querySelector(s), cvs = [...ui.querySelectorAll("canvas")], ns = [...ui.querySelectorAll(".lane .n")];
  let t = still ? 60 : 0, speed = 1;

  function truck(c, x, y, color) {
    const box = (fill, X, Y, w, h, r = 0) => { c.fillStyle = fill; c.beginPath(); c.roundRect(x + X, y + Y, w, h, r); c.fill(); };
    const disc = (fill, X, r) => { c.fillStyle = fill; c.beginPath(); c.arc(x + X, y - 4, r, 0, 7); c.fill(); };
    box(color, -118, -38, 84, 27, 13);
    box("rgba(255,255,255,.28)", -106, -33, 60, 3);
    box("#14202b", -31, -34, 27, 27, [5, 9, 3, 3]);
    box("#14202b", -122, -10, 116, 4);
    box("#cfe0ec", -17, -29, 10, 10);
    for (const w of [-106, -88, -18]) { disc("#14202b", w, 7); disc("#c9c5bb", w, 2.6); }
  }
  function draw() {
    LANES.forEach(([, mm3, color], i) => {
      const [c, w, h] = fit(cvs[i]), every = TRUCK / perSec(mm3), y = 62, n = Math.floor(t / every) + 1, per = Math.floor((w - 96) / 9);
      c.clearRect(0, 0, w, h);
      c.fillStyle = "#c9c5bb";
      c.fillRect(0, y + 3, w, 2);
      for (let k = n - 1; k >= 0; k--) {
        const x = (t - k * every) * 150;
        if (x > w + 130) break;
        truck(c, x, y, color);
      }
      c.fillStyle = color; // one square per truck that has passed
      for (let k = 0; k < Math.min(n, per * 4); k++) c.fillRect(48 + (k % per) * 9, y + 16 + Math.floor(k / per) * 9, 6.5, 6.5);
      ns[i].textContent = `${num(n)} truck${n > 1 ? "s" : ""}, ${num(n * TRUCK)} litres`;
    });
    $("#clock").textContent = `${num(t)} seconds of pumping shown`;
  }
  function tax() {
    const m = +$("#mm").value, lo = m * TAX[0], hi = m * TAX[1], X = (v) => (v / 140) * 520;
    $("#mmv").textContent = num(m, 1) + " Mm³ a year";
    $("#tax").innerHTML = `<rect y="2" width="${X(COLLECTED)}" height="14" rx="3" fill="#155a96"/><text class="t" x="${X(COLLECTED) + 10}" y="14">Rp ${num(COLLECTED, 1)} bn collected in 2023</text>
      <rect y="34" width="${X(lo)}" height="14" fill="#ee9b2f"/><rect x="${X(lo) + 2}" y="34" width="${Math.max(0, X(hi) - X(lo) - 2)}" height="14" rx="3" fill="#f9d48f"/>
      <text class="t" y="68">${m ? `Rp ${num(lo, 1)} to ${num(hi, 1)} bn more each year, ${num(lo / COLLECTED, 1)} to ${num(hi / COLLECTED, 1)} times what was collected` : "Move the slider to see the extra tax"}</text>`;
  }
  $("#mm").oninput = tax;
  $("#sp").onclick = (e) => {
    if (!e.target.dataset.v) return;
    speed = +e.target.dataset.v;
    $("#sp").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b === e.target));
  };
  tax();
  return loop((dt) => { if (!still) t += dt * speed; draw(); });
}
