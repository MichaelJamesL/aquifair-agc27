// Idea 2: residents standing on ground that has sunk, and a district brief that changes with the reader's job.
import { D, DISTRICTS, T1, dropped, el, num, loop, still, label } from "./lib.js";

const SPAM = ["Semarang Barat", "Tugu", "Ngaliyan"]; // districts named for the West Semarang water project, opened January 2024
const COLS = [...DISTRICTS].filter((d) => d.people).sort((a, b) => b.city - a.city || a.r[2] - b.r[2]);
const ROLES = ["Planner", "Inspector", "Regulator", "Resident"];
const dry = (d) => d.people * (1 - d.cov), k = (v) => num(Math.round(v / 1000) * 1000);

export default function mount(root) {
  const ui = el(`<div class="split" style="grid-template-columns:minmax(0,1fr) 360px">
    <div class="stage" style="background:#e9f1f6"><div style="position:absolute;left:28px;top:24px;right:28px;z-index:2;display:flex;gap:32px;justify-content:space-between;align-items:start">
      <div style="max-width:640px"><h1 style="font-size:32px" aria-live="polite"></h1></div>
      <div style="width:250px;flex:none"><label class="field" for="th"><span>Sinking at least</span><output id="thv"></output></label><input type="range" id="th" min="5" max="90" step="5" value="60">
        <div class="keys" style="margin-top:6px"><span><i style="background:#e0812a;border-radius:9px"></i>No piped water</span><span><i style="background:#2e7cc0;border-radius:9px"></i>Piped water</span></div></div></div>
      <svg style="position:absolute;inset:0;width:100%;height:100%"></svg></div>
    <aside class="panel right"><div><small>I work as a</small><div class="seg" id="role" style="margin-top:4px">${ROLES.map((r, i) => `<button data-i="${i}" aria-pressed="${!i}" style="padding:6px 4px">${r}</button>`).join("")}</div></div>
      <div id="brief" aria-live="polite"></div>
      <p class="small">${label("Calculated")}&ensp;City columns count residents in 2023. Demak publishes families, not residents, so its columns count families in 2025. City coverage is worked out from customer numbers and the 65% city service level. Mijen has no radar reading and is left out.</p></aside></div>`);
  root.append(ui);
  const $ = (s) => ui.querySelector(s), svg = $("svg");
  let pick = COLS.find((d) => d.name === "Genuk"), role = 0, min = 60, grown = still ? 1 : 0, last = "";

  function draw() {
    const w = svg.clientWidth, h = svg.clientHeight, gap = 34, pad = 28, cw = (w - pad * 2 - gap) / COLS.length;
    const per = cw > 44 ? 5 : 4, p = Math.min(8.2, (cw - 8) / per, (h * 0.36) / Math.ceil(199 / per)), tall = Math.ceil(199 / per) * p;
    const y0 = tall + 150, perM = Math.min(150, (h - y0 - 190) / 1.4);
    let out = "", soil = `M0 ${y0}H${pad}`;
    COLS.forEach((d, i) => {
      const x = pad + i * cw + (d.city ? 0 : gap), y = y0 + dropped(...d.r, T1) * perM * grown, n = Math.round(d.people / 1000), no = Math.round(dry(d) / 1000);
      if (!d.city && COLS[i - 1].city) soil += `V${y0}H${x}`;
      soil += `V${y}H${x + cw}`;
      const dots = Array.from({ length: n }, (_, q) => `<circle cx="${x + (cw - per * p) / 2 + ((q % per) + 0.5) * p}" cy="${y - 5 - (Math.floor(q / per) + 0.5) * p}" r="${p * 0.4}" fill="${q < no ? "#e0812a" : "#2e7cc0"}"/>`).join("");
      out += `<g data-i="${i}" tabindex="0" role="button" aria-label="${d.name}" style="cursor:pointer" opacity="${d.r[2] >= min ? 1 : 0.28}"><rect x="${x}" y="${y0 - tall - 20}" width="${cw}" height="${h}" fill="${d === pick ? "rgba(255,255,255,.5)" : "transparent"}"/>${dots}</g>`;
    });
    soil += `V${y0}H${w}V${h}H0Z`;
    const names = COLS.map((d, i) => { const x = pad + (i + 0.5) * cw + (d.city ? 0 : gap) + 4, y = y0 + dropped(...d.r, T1) * perM * grown + 12; return `<text transform="translate(${x} ${y}) rotate(90)" style="font:${d === pick ? 600 : 500} 12px var(--sans);fill:#fff;pointer-events:none" opacity="${d.r[2] >= min ? 1 : 0.6}">${d.name}</text>`; }).join("");
    const demak = pad + COLS.filter((d) => d.city).length * cw + gap;
    svg.innerHTML = `${out}<path d="${soil}" fill="#77763a" style="pointer-events:none"/><path d="${soil.split(`V${h}`)[0]}" fill="none" stroke="#4f6b35" stroke-width="4" style="pointer-events:none"/>${names}
      <path d="M0 ${y0}H${w}" stroke="#14202b" stroke-width="1.5" stroke-dasharray="6 4" style="pointer-events:none"/>
      <text class="b" x="${demak}" y="${y0 - tall * 0.42}">Demak regency</text><text class="t" x="${demak}" y="${y0 - tall * 0.42 + 16}">1 dot = 1,000 families</text>
      <text class="b" x="${pad + cw * 8.25}" y="${y0 - tall * 0.82}">Semarang City</text><text class="t" x="${pad + cw * 8.25}" y="${y0 - tall * 0.82 + 16}">1 dot = 1,000 residents</text>
      <text class="t" x="${w - pad}" y="${h - 78}" text-anchor="end" style="fill:#fff">Dashed line: ground in 2015. The steps show metres sunk, the dots show people.</text>`;
  }
  const fig = (v, t) => `<div class="fig"><b>${v}</b><small>${t}</small></div>`;
  function brief() {
    const d = pick, unit = d.city ? "residents" : "families", m = dropped(...d.r, T1), now = Math.max(0, d.r[2]), slow = d.r[0] > 15 ? Math.round((1 - d.r[2] / d.r[0]) * 100) : null;
    const parts = [
      [[fig(k(dry(d)), `${unit} without piped water, out of ${k(d.people)}`), fig(`${num(now)} mm`, "sinking a year now"), fig(`${num(d.clay)} m`, "of soft clay under the mapped area"), fig(`${num(d.cov * 100)}%`, "have piped water")],
        SPAM.includes(d.name) ? "The West Semarang water project names this district. It opened in January 2024, so the 2023 coverage here is probably out of date. Ask PDAM for the new connection count."
          : now >= 60 && d.cov < 0.6 ? "Fast sinking and few pipes. Put this district near the top of the list, then check which blocks rank high in the pipe map." : now >= 60 ? "Sinks fast although most homes have pipes. Look at who still pumps before adding more pipe." : "Sinks slowly. Pipes here are about service, and will do little against sinking."],
      [[fig(d.leads, d.leads === 1 ? "lead to visit" : "leads to visit"), fig(d.unknown, "large new roofs of unknown use in a critical or damaged zone"), fig(`${num(d.noperm * 100)}%`, "of the mapped land is a critical or damaged zone"), fig(`${num(now)} mm`, "sinking a year now")],
        d.leads ? `Start with the ${d.leads} leads. All of them are factories. The unknown roofs are close by and can be checked on the same trip.` : d.unknown ? "No confirmed leads. A short trip to identify the unknown roofs would settle it." : "Nothing to visit here from the satellite list."],
      [[fig("Missing", "declared pumping. It is only published for the whole city or regency"), fig(d.leads, "possible unregistered business users"), fig("Rp 8.9 to 13.4 bn", "tax for each 1 Mm³ of undeclared business use"), fig(`${num(d.noperm * 100)}%`, "of the mapped land is a critical or damaged zone")],
        "Ask the revenue agency for declared volume by district. With that number this page could show the gap here and not only for the whole city."],
      [[fig(`${num(m, 2)} m`, "lower than in 2015"), fig(`${num(now)} mm`, now >= 20 ? `a year now, ${num(now / 85.6, 1)} bank cards` : "a year now"), fig(slow === null ? "Little change" : slow > 0 ? `${slow}% slower` : "Not slowing", "compared with 2015 to 2017"), fig(`${num((1 - d.cov) * 100)}%`, "of homes have no piped water")],
        now >= 60 ? "The ground is dropping fast. Floors, roads and drains will need raising over time." : now >= 20 ? "The ground is dropping at a moderate pace." : "The ground is close to stable."],
    ][role];
    $("#brief").innerHTML = `<h2 style="font-size:24px;line-height:30px">${d.name}</h2><div class="two" style="margin:12px 0 16px">${parts[0].join("")}</div><h3>${["What to do with this", "What to do with this", "What is still needed", "What this means"][role]}</h3><p style="margin-top:4px">${parts[1]}</p>`;
    const fast = COLS.filter((q) => q.city && q.r[2] >= min);
    $("h1").textContent = `About ${k(fast.reduce((s, q) => s + dry(q), 0))} residents have no piped water in ${fast.length > 1 ? `the ${fast.length} city districts` : `${fast[0].name}, the only city district`} sinking at least ${min} mm a year.`;
    $("#thv").textContent = min + " mm a year";
    last = "";
  }
  const choose = (e) => { const i = e.target.closest?.("g")?.dataset.i; if (i) { pick = COLS[i]; brief(); } };
  svg.onclick = choose;
  svg.onkeydown = (e) => (e.key === "Enter" || e.key === " ") && choose(e);
  $("#th").oninput = (e) => { min = +e.target.value; brief(); };
  $("#role").onclick = (e) => {
    if (!e.target.dataset.i) return;
    role = +e.target.dataset.i;
    $("#role").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b === e.target));
    brief();
  };
  brief();
  return loop((dt) => {
    grown = Math.min(1, grown + dt / 1.6);
    const key = [grown, svg.clientWidth, svg.clientHeight, pick.name, min].join();
    if (key !== last) { const f = document.activeElement?.closest?.("g")?.dataset.i; last = key; draw(); if (f) svg.querySelector(`g[data-i="${f}"]`)?.focus(); }
  });
}
