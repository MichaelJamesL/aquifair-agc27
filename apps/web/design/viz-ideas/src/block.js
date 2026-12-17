// Idea 1: the city as a block of ground that sinks over time, can be cut open and pulled apart.
import { D, NX, NY, T0, T1, idx, dropAt, sinkRamp, clayRamp, SINK_STOPS, CLAY_STOPS, ZONES, gradient, el, num, tip, still, label } from "./lib.js";
import { scene3d } from "./scene3d.js";

const HILL = 10 / D.pix, CLAY = 30 / D.pix;      // hills 10x, clay 30x taller than life
const BOTTOM = -25, MAXDROP = 1.4;
const lin = (c) => c.map((v) => ((v / 255 + 0.055) / 1.055) ** 2.4); // vertex colours are linear in three.js

export default function mount(root) {
  const ui = el(`<div class="split">
    <aside class="panel">
      <div><h2>The ground under Semarang, 2015 to 2026</h2></div>
      <p>Drag to turn the block. Press play to let it sink. The stain grows where the soft clay is thickest, and the hills barely move.</p>
      <div>${label("Measured")} <small>Sentinel-1 radar, 200 m cells</small></div>
      <div><h3 style="margin-bottom:8px">Colour the surface by</h3>
        <div class="seg" id="by"><button data-v="sink" aria-pressed="true">Sinking</button><button data-v="clay" aria-pressed="false">Clay</button><button data-v="zone" aria-pressed="false">Permit zone</button></div>
        <div id="legend" style="margin-top:12px"></div></div>
      <div><label class="field" for="cut"><span>Cut away from the sea side</span><output id="cutv">0 km</output></label><input type="range" id="cut" min="0" max="62" value="0"></div>
      <div><label class="field" for="apart"><span>Pull the layers apart</span><output id="apartv">0%</output></label><input type="range" id="apart" min="0" max="100" value="0"></div>
      <div><label class="field" for="ex"><span>Sinking drawn taller by</span><output id="exv">600×</output></label><input type="range" id="ex" min="100" max="1000" step="50" value="600"></div>
      <p class="small">The drop since 2015 adds up three measured yearly rates, 2015 to 2017, 2018 to 2022 and 2023 to 2026.</p>
      <p class="small">Real sinking is about a metre over 24 km, too small to see at true scale. Hills are drawn 10× and clay 30× taller than life. Houses show where land is built up and are not real buildings. This is not a flood map.</p>
    </aside>
    <div class="stage">
      <div class="core"></div>
      <div class="views seg"><button data-p="-78,92,-196">From the sea</button><button data-p="86,96,186">From the hills</button><button data-p="6,262,14">From above</button></div>
      <div class="timeline"><button class="btn main" id="play">Play</button><span class="yr" id="yr"></span><input class="track" type="range" id="year" aria-label="Year" min="${T0}" max="${T1}" step="0.05" value="${T0}"></div>
    </div></div>`);
  root.append(ui);
  const $ = (s) => ui.querySelector(s), stage = $(".stage");
  const s3 = scene3d(stage, { bg: "#eef1f1", from: [-78, 92, -196], target: [6, -19, 0] }), { THREE, scene } = s3;

  let year = T0, playing = !still, by = "sink", cutRow = NY - 1, apart = 0, ex = 600, dirty = true, pin = [76, 46];
  if (still) year = T1;

  // ---- geometry
  const up = { surf: 0, clay: 0, sand: 0 };
  const ground = (i) => (D.h[i] / 10) * HILL;
  const top = (i) => (D.sea[i] ? -0.3 : ground(i) - (dropAt(i, year) * ex) / D.pix);
  // clay is squeezed from above, so its base stays put; keep a sliver where the exaggerated sinking would cross it
  const base = (i) => Math.min(ground(i) - D.clay[i] * CLAY - 0.05, top(i) - 0.15);
  const index = [];
  for (let y = 0; y < NY - 1; y++) for (let x = 0; x < NX - 1; x++) { const a = idx(x, y); index.push(a, a + 1, a + NX, a + 1, a + NX + 1, a + NX); }
  const sheet = () => {
    const g = new THREE.BufferGeometry();
    const p = new Float32Array(NX * NY * 3);
    for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) { const i = idx(x, y) * 3; p[i] = x - 60; p[i + 2] = 40 - y; }
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(NX * NY * 3), 3));
    g.setIndex(index);
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    m.frustumCulled = false;
    scene.add(m);
    return m;
  };
  const surf = sheet(), clayTop = sheet(), sandTop = sheet();
  const wall = (color) => {
    const m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide, flatShading: true }));
    m.frustumCulled = false;
    scene.add(m);
    return m;
  };
  const clayWall = wall("#8d8a3a"), sandWall = wall("#dcc79a"), seaWall = wall("#9fc4de");
  const edge = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: "#14202b" }));
  edge.frustumCulled = false;
  scene.add(edge);

  const houses = [];
  for (let y = 1; y < NY - 1; y++) for (let x = 1; x < NX - 1; x++) {
    const i = idx(x, y), r = ((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1 + 1) % 1;
    if (!D.sea[i] && D.built[i] > 55 && r < D.built[i] / 160) houses.push([x, y, i, 0.35 + r * 0.9]);
  }
  const homes = new THREE.InstancedMesh(new THREE.BoxGeometry(0.42, 1, 0.42), new THREE.MeshLambertMaterial({ color: "#fffdf8" }), houses.length);
  homes.frustumCulled = false;
  scene.add(homes);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 13), new THREE.MeshBasicMaterial({ color: "#14202b" }));
  scene.add(pole);

  const ringPath = () => {
    const p = [];
    for (let x = 0; x < NX; x++) p.push([x, cutRow]);
    for (let y = cutRow; y >= 0; y--) p.push([NX - 1, y]);
    for (let x = NX - 1; x >= 0; x--) p.push([x, 0]);
    for (let y = 0; y <= cutRow; y++) p.push([0, y]);
    return p;
  };
  const setWall = (m, path, hi, lo) => {
    const p = new Float32Array(path.length * 6), ix = [];
    path.forEach(([x, y], k) => { const i = idx(x, y); p.set([x - 60, hi(i), 40 - y, x - 60, lo(i), 40 - y], k * 6); if (k) ix.push(2 * k - 2, 2 * k - 1, 2 * k, 2 * k - 1, 2 * k + 1, 2 * k); });
    m.geometry.dispose();
    m.geometry = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(p, 3));
    m.geometry.setIndex(ix);
    m.geometry.computeVertexNormals();
  };
  const hexRgb = (h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
  const mat = new THREE.Matrix4();

  function rebuild() {
    up.surf = apart * 17; up.sand = -apart * 13;
    const P = surf.geometry.attributes.position.array, C = surf.geometry.attributes.color.array;
    const P2 = clayTop.geometry.attributes.position.array, C2 = clayTop.geometry.attributes.color.array;
    const P3 = sandTop.geometry.attributes.position.array, C3 = sandTop.geometry.attributes.color.array;
    const sand = lin(hexRgb("#dcc79a"));
    for (let i = 0; i < NX * NY; i++) {
      const t = top(i), k = i * 3;
      P[k + 1] = t + up.surf; P2[k + 1] = t - 0.12; P3[k + 1] = base(i) + up.sand;
      let c = D.sea[i] ? [174, 207, 228] : by === "sink" ? sinkRamp(dropAt(i, year) / MAXDROP) : by === "clay" ? clayRamp(D.clay[i] / 115) : hexRgb(ZONES[D.zone[i]]?.[1] ?? "#e6e3db");
      if (by === "sink" && !D.sea[i] && !D.ok[i]) c = c.map((v) => v * 0.62 + 205 * 0.38); // no radar reading here
      C.set(lin(c), k); C2.set(lin(clayRamp(D.clay[i] / 115)), k); C3.set(sand, k);
    }
    for (const m of [surf, clayTop, sandTop]) {
      m.geometry.attributes.position.needsUpdate = m.geometry.attributes.color.needsUpdate = true;
      m.geometry.setDrawRange(0, cutRow * (NX - 1) * 6);
      m.geometry.computeVertexNormals();
    }
    clayTop.visible = sandTop.visible = apart > 0.01;
    const path = ringPath();
    setWall(clayWall, path, (i) => top(i) - 0.12, base);
    setWall(sandWall, path, (i) => base(i) + up.sand, () => BOTTOM + up.sand);
    setWall(seaWall, path, (i) => (D.sea[i] ? 0.05 : top(i)) + up.surf, (i) => (D.sea[i] ? top(i) - 0.5 : top(i)) + up.surf);
    edge.geometry.dispose();
    edge.geometry = new THREE.BufferGeometry().setFromPoints(path.map(([x, y]) => new THREE.Vector3(x - 60, ground(idx(x, y)) + up.surf + 0.1, 40 - y)));
    houses.forEach(([x, y, i, h], n) => {
      const on = y < cutRow ? 1 : 0;
      mat.makeScale(on, h * on || 1e-6, on).setPosition(x - 60, top(i) + up.surf + h / 2, 40 - y);
      homes.setMatrixAt(n, mat);
    });
    homes.instanceMatrix.needsUpdate = true;
    const pi = idx(...pin);
    pole.visible = pin[1] <= cutRow;
    pole.position.set(pin[0] - 60, top(pi) + up.surf + 6.5, 40 - pin[1]);
    $("#yr").textContent = Math.floor(year);
    $("#year").value = year;
    core();
  }

  // ---- labels
  for (const n of ["Sayung", "Genuk", "Semarang Utara", "Semarang Barat", "Mranggen", "Banyumanik"]) {
    const d = D.names.find((q) => q.name === n), x = Math.round(d.x), y = Math.round(d.y);
    const l = s3.label(n, () => [x - 60, top(idx(x, y)) + up.surf + 2.6, 40 - y]);
    l.y = y;
    houses.labels = [...(houses.labels ?? []), l];
  }
  const sea = s3.label("Java Sea", () => [-28, 1 + up.surf, -33], "soft");
  const west = idx(0, 40);
  s3.label("Soft clay", () => [56, (top(idx(116, cutRow)) + base(idx(116, cutRow))) / 2, 40 - cutRow], "soft");
  s3.label("Deep aquifer, where wells pump", () => [30, BOTTOM + up.sand + 3, 40 - cutRow], "soft");
  s3.label("Line: ground in 2015", () => [-59, ground(west) + up.surf + 1.5, 0], "soft");

  // ---- the pinned spot
  function core() {
    const i = idx(...pin), pts = [];
    for (let t = T0; t <= T1 + 0.01; t += 0.2) pts.push([((t - T0) / (T1 - T0)) * 218, (dropAt(i, t) / 1.4) * 84]);
    const d = dropAt(i, year), q = D.names[D.dist[i]], n = q?.name ?? "this spot", X = ((year - T0) / (T1 - T0)) * 218, Y = (d / 1.4) * 84;
    $(".core").innerHTML = `<small>Pinned spot, ${n}</small><div class="big">${num(d, 2)} m lower</div>
      <small>than in 2015, on ${num(D.clay[i])} m of soft clay${D.ok[i] ? "" : ". No radar reading, filled from neighbours"}</small>
      <svg viewBox="0 -4 218 108" role="img" aria-label="Ground level since 2015"><line x1="0" x2="218" y1="0" y2="0" stroke="#c9c5bb"/>
      <path d="M${pts.map((p) => p.join()).join("L")}" fill="none" stroke="#d9741f" stroke-width="2" stroke-linejoin="round" opacity=".35"/>
      <path d="M${pts.filter((p) => p[0] <= X + 0.1).concat([[X, Y]]).map((p) => p.join()).join("L")}" fill="none" stroke="#d9741f" stroke-width="2" stroke-linejoin="round"/>
      <circle cx="${X}" cy="${Y}" r="5" fill="#d9741f" stroke="#fff" stroke-width="2"/>
      <text x="0" y="103">2015</text><text x="218" y="103" text-anchor="end">2026</text></svg>${q?.cov != null ? `<small>About ${num(q.cov * 100)}% of ${n} has piped water.</small><br>` : ""}<small>Click the surface to move the pin.</small>`;
  }
  function legend() {
    $("#legend").innerHTML = by === "sink" ? `<div class="scale" style="background:${gradient(SINK_STOPS)}"></div><div class="ends"><span>0</span><span>metres since 2015</span><span>1.4</span></div><small>Greyed colour: no radar reading, filled from neighbours.</small>`
      : by === "clay" ? `<div class="scale" style="background:${gradient(CLAY_STOPS)}"></div><div class="ends"><span>0</span><span>metres of soft clay</span><span>115</span></div>`
      : `<div class="keys">${ZONES.filter(Boolean).map(([n, c]) => `<span><i style="background:${c}"></i>${n}</span>`).join("")}</div>`;
  }
  legend();

  // ---- input
  const press = (group, b) => group.querySelectorAll("button").forEach((q) => q.setAttribute("aria-pressed", q === b));
  $("#by").onclick = (e) => { if (!e.target.dataset.v) return; by = e.target.dataset.v; press($("#by"), e.target); legend(); dirty = true; };
  $(".views").onclick = (e) => e.target.dataset.p && s3.fly(e.target.dataset.p.split(",").map(Number));
  $("#cut").oninput = (e) => { cutRow = NY - 1 - +e.target.value; $("#cutv").textContent = num((+e.target.value * D.pix) / 1000, 1) + " km"; sea.show = cutRow > 74; houses.labels.forEach((l) => (l.show = l.y < cutRow)); dirty = true; };
  $("#apart").oninput = (e) => { apart = +e.target.value / 100; $("#apartv").textContent = e.target.value + "%"; dirty = true; };
  $("#ex").oninput = (e) => { ex = +e.target.value; $("#exv").textContent = num(ex) + "×"; dirty = true; };
  const play = (on) => { playing = on; $("#play").textContent = on ? "Pause" : "Play"; };
  play(playing);
  $("#play").onclick = () => { if (!playing && year >= T1) year = T0; play(!playing); };
  $("#year").oninput = (e) => { year = +e.target.value; play(false); dirty = true; };
  const cell = (e) => {
    const h = s3.ray(e).intersectObject(surf)[0];
    return h && [Math.round(h.point.x + 60), Math.round(40 - h.point.z)];
  };
  const cv = s3.renderer.domElement;
  let down = null;
  cv.onpointerdown = (e) => (down = [e.clientX, e.clientY]);
  cv.onpointermove = (e) => {
    if (e.buttons) return tip();
    const c = cell(e);
    if (!c || D.sea[idx(...c)]) return tip();
    const i = idx(...c);
    tip(e, `<b>${D.names[D.dist[i]]?.name ?? "Outside the district map"}</b>${num(dropAt(i, year), 2)} m lower than in 2015<br>${num(D.clay[i])} m of soft clay<br>Permit zone: ${ZONES[D.zone[i]]?.[0] ?? "none"}`);
  };
  cv.onpointerleave = () => tip();
  cv.onclick = (e) => { if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return; const c = cell(e); if (c && !D.sea[idx(...c)]) { pin = c; dirty = true; } };

  s3.onframe = (dt) => {
    if (playing) { year = Math.min(T1, year + dt * 1.7); dirty = true; if (year >= T1) play(false); }
    if (dirty) { dirty = false; rebuild(); }
  };
  return s3.dispose;
}
