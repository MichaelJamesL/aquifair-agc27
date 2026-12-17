// Idea 6: the 22 pipe-priority blocks as towers whose segments show why a block ranks high.
import { D, NX, NY, idx, el, num, tip, label } from "./lib.js";
import { scene3d } from "./scene3d.js";

const PARTS = [["Unserved demand", "#2e7cc0", "d"], ["Soft clay", "#707018", "clay"], ["Not on new supply", "#ee9b2f", "sup"]];
const TALL = 34;
const norm = (k) => { const v = D.cells.map((c) => c[k]), a = Math.min(...v), b = Math.max(...v); return v.map((q) => (q - a) / (b - a)); };
const SHARE = [norm("d"), norm("clay"), norm("sup").map((v) => 1 - v)]; // same rescaling as services/pipes.py

export default function mount(root) {
  const ui = el(`<div class="split three">
    <aside class="panel">
      <div><h2>Which block needs pipes first, and why</h2></div>
      <p>Each tower is a 4 km block. Its height is the priority score. The three colours show what pushes it up.</p>
      <div>${label("Scenario")} <small>Your weights, not a prediction</small></div>
      <div id="w"></div>
      <div class="keys">${PARTS.map(([n, c]) => `<span><i style="background:${c}"></i>${n}</span>`).join("")}</div>
      <div><label class="field" for="bud"><span>Blocks we can afford first</span><output id="budv"></output></label><input type="range" id="bud" min="1" max="22" value="5">
        <div class="fig" style="margin-top:8px"><b id="cov"></b><small id="covt"></small></div></div>
      <p class="small">Ranking places inside the city failed our validation, so this shows what your priorities imply. Demand is a 4 km model estimate with a wide range. Hover a tower to see it.</p>
    </aside>
    <div class="stage"></div>
    <aside class="panel right"><h2>Ranking</h2><ol class="rank" style="height:${D.cells.length * 36}px"></ol></aside></div>`);
  root.append(ui);
  const stage = ui.querySelector(".stage");
  const s3 = scene3d(stage, { bg: "#eef1f1", from: [96, 132, 196], target: [0, 2, 2] }), { THREE, scene } = s3;
  const PALE = new THREE.Color("#e4e1d8");
  const weights = [50, 35, 15], ALL = D.cells.reduce((s, c) => s + c.d, 0);
  let budget = 5;
  ui.querySelector("#w").innerHTML = PARTS.map(([n], i) => `<label class="field" for="w${i}"><span>${n}</span><output>${weights[i]}</output></label><input type="range" id="w${i}" min="0" max="100" value="${weights[i]}">`).join("");

  // quiet basemap: land, sea and hills
  const g = new THREE.PlaneGeometry(NX - 1, NY - 1, NX - 1, NY - 1).rotateX(-Math.PI / 2), col = new Float32Array(NX * NY * 3);
  for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
    const i = idx(x, y), k = (NY - 1 - y) * NX + x;
    g.attributes.position.setY(k, D.sea[i] ? -0.4 : (D.h[i] / 10) * 0.008);
    col.set(D.sea[i] ? [0.5, 0.67, 0.78] : D.built[i] > 55 ? [0.74, 0.72, 0.66] : [0.86, 0.85, 0.79], k * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  scene.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true })));

  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const towers = D.cells.map((c, n) => {
    const X = c.x + 10 - 60, Z = 40 - c.y - 10;
    const segs = PARTS.map(([, color]) => { const m = new THREE.Mesh(box, new THREE.MeshLambertMaterial({ color })); m.position.set(X, 0, Z); m.scale.set(9, 0.01, 9); m.userData = { n, color }; scene.add(m); return m; });
    const plate = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([[-9.8, -9.8], [9.8, -9.8], [9.8, 9.8], [-9.8, 9.8]].map(([a, b]) => new THREE.Vector3(X + a, 2.3, Z + b))), new THREE.LineBasicMaterial({ color: "#8d97a1" }));
    scene.add(plate);
    const t = { c, segs, plate, h: [0, 0, 0], goal: [0, 0, 0], top: 0 };
    t.label = s3.label("", () => [X, t.top + 1.2, Z]);
    return t;
  });
  s3.label("Java Sea", () => [-52, 1, -34], "soft");

  const list = ui.querySelector(".rank");
  const rows = D.cells.map((c, n) => {
    const li = el(`<li><span class="mono"></span><div style="min-width:0"><div class="nm" title="${c.names.join(", ")}">${c.names.join(", ")}</div><div class="bar">${PARTS.map(([, k], i) => `<i style="background:${k};border-radius:${i === 2 ? "0 4px 4px 0" : 0}"></i>`).join("")}</div></div><span class="mono"></span></li>`);
    li.onpointerenter = () => hot(n);
    li.onpointerleave = () => hot(-1);
    list.append(li);
    return li;
  });
  let on = -1;
  function hot(n) {
    if (n === on) return;
    on = n;
    rows.forEach((r, i) => r.classList.toggle("on", i === n));
    towers.forEach((t, i) => { t.plate.material.color.set(i === n ? "#14202b" : "#8d97a1"); t.segs.forEach((m) => m.material.emissive.set(i === n ? "#2a2418" : "#000")); });
  }
  function score() {
    const sum = weights.reduce((a, b) => a + b, 0) || 1;
    const parts = D.cells.map((_, n) => SHARE.map((s, k) => (s[n] * weights[k]) / sum));
    const total = parts.map((p) => p[0] + p[1] + p[2]);
    const ranked = total.map((v, n) => [v, n]).sort((a, b) => b[0] - a[0]), got = ranked.slice(0, budget).reduce((s, [, n]) => s + D.cells[n].d, 0);
    ui.querySelector("#budv").textContent = budget;
    ui.querySelector("#cov").textContent = num((got / ALL) * 100) + "%";
    ui.querySelector("#covt").textContent = `of unserved demand sits in these blocks, ${num(got / 1e6, 1)} of ${num(ALL / 1e6, 1)} Mm³ a year (central estimate)`;
    ranked.forEach(([v, n], r) => {
      const inn = r < budget;
      towers[n].segs.forEach((m) => { m.material.color.set(m.userData.color); if (!inn) m.material.color.lerp(PALE, 0.78); });
      rows[n].style.opacity = inn ? 1 : 0.5;
      towers[n].goal = parts[n].map((p) => p * TALL);
      towers[n].label.node.textContent = r < 5 ? `${r + 1}. ${D.cells[n].names[0]}` : "";
      const li = rows[n], [a, b] = li.querySelectorAll(".mono");
      li.style.transform = `translateY(${r * 36}px)`;
      a.textContent = r + 1; b.textContent = v.toFixed(2);
      li.querySelectorAll(".bar i").forEach((q, k) => (q.style.width = parts[n][k] * 100 + "%"));
    });
  }
  ui.querySelectorAll("#w input").forEach((inp, i) => (inp.oninput = () => { weights[i] = +inp.value; ui.querySelectorAll("#w output")[i].textContent = inp.value; score(); }));
  ui.querySelector("#bud").oninput = (e) => { budget = +e.target.value; score(); };
  score();

  const cv = s3.renderer.domElement, all = towers.flatMap((t) => t.segs);
  cv.onpointermove = (e) => {
    const hit = !e.buttons && s3.ray(e).intersectObjects(all)[0], n = hit ? hit.object.userData.n : -1;
    hot(n);
    if (n < 0) return tip();
    const c = D.cells[n];
    tip(e, `<b>${c.names.join(", ")}</b>Unserved demand ${num(c.d / 1e6, 1)} Mm³ a year (range ${num(c.lo / 1e6, 1)} to ${num(c.hi / 1e6, 1)})<br>Soft clay ${num(c.clay)} m<br>Sinking ${num(Math.max(0, c.sink))} mm a year`);
  };
  cv.onpointerleave = () => { tip(); hot(-1); };
  s3.onframe = (dt) => towers.forEach((t) => {
    let y = 1.2;
    t.segs.forEach((m, k) => {
      t.h[k] += (t.goal[k] - t.h[k]) * (1 - Math.exp(-7 * dt));
      m.position.y = y; m.scale.y = Math.max(0.001, t.h[k] - 0.15); m.visible = t.h[k] > 0.05;
      y += t.h[k];
    });
    t.top = y;
  });
  return s3.dispose;
}
