"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { GroundGrid } from "@/lib/api";
import { CLAY_STRETCH, HILL_STRETCH, SEA, bridged, elapsed, paint, type ColourBy, type Point } from "@/lib/ground";

const BOTTOM = -25;
const TARGET = new THREE.Vector3(4, -14, 0);
export type View = "sea" | "hills" | "above";
const CAMERA: Record<View, number[]> = { sea: [-82, 78, -200], hills: [80, 84, 200], above: [4, 262, 14] };

type Props = {
  grid: GroundGrid;
  by: ColourBy;
  /** decimal year */
  t: number;
  /** how many times taller than life the sinking is drawn */
  stretch: number;
  /** rows of cells cut away from the sea side */
  cut: number;
  /** 0 to 1: how far the surface is lifted off the clay */
  lift: number;
  /** a new object moves the camera, also to the view it already had */
  view: { name: View };
  pin: Point;
  spots: { name: string; x: number; y: number }[];
  onPin: (cell: Point) => void;
};

type Label = { node: HTMLSpanElement; at: () => [number, number, number] | null };

/** The city as a block of ground. Grid cell (x, y) sits at (x - 60, height, 40 - y); one unit is 200 m. */
export function GroundBlock(props: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const propsRef = useRef(props);
  const sceneRef = useRef<{ rebuild: () => void; look: (view: View) => void } | null>(null);
  propsRef.current = props;
  const { grid, by, t, stretch, cut, lift, view, pin, spots } = props;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const { nx, ny, cell_m: size, height_m, clay_m } = grid;
    const shape = bridged(grid);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    const canvas = renderer.domElement;
    canvas.className = "absolute inset-0 h-full w-full cursor-grab active:cursor-grabbing";
    host.prepend(canvas);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#eef2f7");
    const camera = new THREE.PerspectiveCamera(30, 1, 1, 1500);
    const controls = new OrbitControls(camera, canvas);
    controls.target.copy(TARGET);
    Object.assign(controls, { maxPolarAngle: 1.6, minDistance: 50, maxDistance: 600 });
    // one finger sideways turns the block, up and down still scrolls the page
    canvas.style.touchAction = "pan-y";
    const sky = new THREE.HemisphereLight("#ffffff", "#c9ccd4", 2.3);
    const sun = new THREE.DirectionalLight("#ffffff", 1.5);
    sun.position.set(-70, 60, -40);
    scene.add(sky, sun);

    // what the block looks like now; rebuild() reads it from the props
    let years: number[] = [];
    let last = ny - 1;
    let up = 0;
    const cellOf = (x: number, y: number) => y * nx + x;
    const before = (i: number) => (height_m[i] ?? 0) * (HILL_STRETCH / size);
    const top = (i: number) =>
      height_m[i] === null
        ? 0
        : before(i) - (years.reduce((mm, time, k) => mm + shape[k][i] * time, 0) / 1000) * (propsRef.current.stretch / size);
    // the clay is squeezed from above, so its base stays put; the sliver keeps a strongly stretched drop above it
    const base = (i: number) => Math.min(before(i) - (clay_m[i] ?? 0) * (CLAY_STRETCH / size), top(i) - 0.1);

    const index: number[] = [];
    for (let y = 0; y < ny - 1; y++)
      for (let x = 0; x < nx - 1; x++) {
        const a = cellOf(x, y);
        index.push(a, a + 1, a + nx, a + 1, a + nx + 1, a + nx);
      }
    const addMesh = (material: THREE.Material) => {
      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
      mesh.frustumCulled = false;
      scene.add(mesh);
      return mesh;
    };
    // colours are a 1-pixel-per-cell texture, so a cell keeps its own colour and never blends into the next
    const skin = () => {
      const texture = new THREE.CanvasTexture(document.createElement("canvas"));
      texture.magFilter = texture.minFilter = THREE.NearestFilter;
      texture.generateMipmaps = false;
      texture.colorSpace = THREE.SRGBColorSpace;
      return texture;
    };
    const sheet = (map: THREE.Texture) => {
      const mesh = addMesh(new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide }));
      const position = new Float32Array(nx * ny * 3);
      const uv = new Float32Array(nx * ny * 2);
      for (let y = 0; y < ny; y++)
        for (let x = 0; x < nx; x++) {
          const i = cellOf(x, y);
          position.set([x - 60, 0, 40 - y], i * 3);
          uv.set([(x + 0.5) / nx, (y + 0.5) / ny], i * 2);
        }
      mesh.geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
      mesh.geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
      mesh.geometry.setIndex(index);
      return mesh;
    };
    const skins = [skin(), skin()];
    paint(skins[1].image as HTMLCanvasElement, grid, "clay", 0);
    const surface = sheet(skins[0]);
    const clayTop = sheet(skins[1]);
    const solid = (colour: string) =>
      new THREE.MeshLambertMaterial({ color: colour, side: THREE.DoubleSide, flatShading: true });
    const clayWall = addMesh(solid("#a8937e"));
    const deepWall = addMesh(solid("#e1e8f1"));
    const seaWall = addMesh(solid(SEA));
    const line = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: "#0b1f4b" }));
    line.frustumCulled = false;
    scene.add(line);

    const wall = (mesh: THREE.Mesh, path: Point[], high: (i: number) => number, low: (i: number) => number) => {
      const position = new Float32Array(path.length * 6);
      const faces: number[] = [];
      path.forEach(([x, y], k) => {
        const i = cellOf(x, y);
        position.set([x - 60, high(i), 40 - y, x - 60, low(i), 40 - y], k * 6);
        if (k) faces.push(2 * k - 2, 2 * k - 1, 2 * k, 2 * k - 1, 2 * k + 1, 2 * k);
      });
      mesh.geometry.dispose();
      mesh.geometry = new THREE.BufferGeometry();
      mesh.geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
      mesh.geometry.setIndex(faces);
      mesh.geometry.computeVertexNormals();
    };
    const raise = (mesh: THREE.Mesh, height: (i: number) => number) => {
      const position = mesh.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < nx * ny; i++) position.setY(i, height(i));
      position.needsUpdate = true;
      mesh.geometry.setDrawRange(0, last * (nx - 1) * 6);
      mesh.geometry.computeVertexNormals();
    };

    // boreholes and the pin are drawn through the ground, or the block would hide them
    const rod = (colour: string, radius: number) => {
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius, 1),
        new THREE.MeshBasicMaterial({ color: colour, depthTest: false, transparent: true }),
      );
      mesh.renderOrder = 2;
      scene.add(mesh);
      return mesh;
    };
    const stand = (mesh: THREE.Mesh, x: number, y: number, low: number, high: number) => {
      mesh.position.set(x - 60, (low + high) / 2, 40 - y);
      mesh.scale.y = Math.max(0.1, high - low);
    };
    const holes = grid.boreholes.map((hole) => ({
      ...hole,
      cell: cellOf(Math.round(hole.x), Math.round(hole.y)),
      rod: rod("#4b3a2e", 0.28),
    }));
    const pole = rod("#1450a0", 0.22);
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(1.1),
      new THREE.MeshBasicMaterial({ color: "#1450a0", depthTest: false, transparent: true }),
    );
    ball.renderOrder = 2;
    scene.add(ball);

    // ---- labels, most important first: a label that would cover an earlier one is left out
    const labels: Label[] = [];
    const label = (text: string, kind: "plain" | "strong" | "hole", at: Label["at"]) => {
      const node = document.createElement("span");
      node.textContent = text;
      node.className = `pointer-events-none absolute left-0 top-0 whitespace-nowrap text-[13px] leading-[18px] ${
        kind === "hole"
          ? "rounded-sm bg-[#4b3a2e] px-1 font-semibold text-white"
          : `[text-shadow:0_0_3px_#fff,0_0_3px_#fff,0_0_3px_#fff] ${kind === "strong" ? "font-semibold text-ink" : "text-ink-2"}`
      }`;
      host.append(node);
      labels.push({ node, at });
    };
    for (const hole of holes)
      label(`${hole.id} ${hole.clay_m} m`, "hole", () =>
        hole.y > last ? null : [hole.x - 60, Math.max(top(hole.cell), before(hole.cell)) + up + 5, 40 - hole.y],
      );
    const front = (x: number, height: (i: number) => number, shown: (i: number) => boolean): Label["at"] => () => {
      const i = cellOf(x, last);
      // only while the camera looks at the cut face
      return camera.position.z < 40 - last && shown(i) ? [x - 60, height(i), 40 - last] : null;
    };
    label(
      "Soft clay (estimate)",
      "strong",
      front(100, (i) => (top(i) + base(i)) / 2 - 1, (i) => (clay_m[i] ?? 0) > 40),
    );
    label("Below the clay: no depth data", "plain", front(20, () => BOTTOM + 3, () => true));
    label("Java Sea", "plain", () => (last > 72 ? [-25, up + 1, -33] : null));
    for (const { name, x, y } of propsRef.current.spots)
      label(name, "strong", () => (y > last ? null : [x - 60, top(cellOf(x, y)) + up + 1.5, 40 - y]));
    label("Line: ground in Nov 2014", "plain", () => [-59, before(cellOf(0, 26)) + up + 2, 14]);

    const point = new THREE.Vector3();
    const placeLabels = () => {
      const taken: [number, number, number, number][] = [];
      const { clientWidth: w, clientHeight: h } = host;
      for (const { node, at } of labels) {
        const where = at();
        if (where) point.set(...where).project(camera);
        const x = ((point.x + 1) / 2) * w;
        const y = ((1 - point.y) / 2) * h;
        const half = node.offsetWidth / 2 + 4;
        const box: [number, number, number, number] = [x - half, y - 20, x + half, y + 2];
        const free = taken.every((b) => box[2] < b[0] || box[0] > b[2] || box[3] < b[1] || box[1] > b[3]);
        const show = where !== null && point.z < 1 && free && box[0] > 0 && box[2] < w && box[1] > 0 && box[3] < h;
        if (show) taken.push(box);
        node.style.visibility = show ? "visible" : "hidden";
        node.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
      }
    };

    let frame = 0;
    const draw = () => {
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        renderer.render(scene, camera);
        placeLabels();
      });
    };
    controls.addEventListener("change", draw);

    const rebuild = () => {
      const now = propsRef.current;
      years = elapsed(grid, now.t);
      last = ny - 1 - now.cut;
      up = now.lift * 18;
      paint(skins[0].image as HTMLCanvasElement, grid, now.by, now.t);
      skins.forEach((texture) => (texture.needsUpdate = true));
      raise(surface, (i) => top(i) + up);
      clayTop.visible = now.lift > 0;
      if (clayTop.visible) raise(clayTop, (i) => top(i) - 0.05);
      const path: Point[] = [];
      for (let x = 0; x < nx; x++) path.push([x, last]);
      for (let y = last; y >= 0; y--) path.push([nx - 1, y]);
      for (let x = nx - 1; x >= 0; x--) path.push([x, 0]);
      for (let y = 0; y <= last; y++) path.push([0, y]);
      wall(clayWall, path, (i) => (height_m[i] === null ? base(i) : top(i) - 0.05), base);
      wall(deepWall, path, base, () => BOTTOM);
      wall(seaWall, path, (i) => (height_m[i] === null ? up : top(i) + up), (i) => top(i) + up - 0.4);
      line.geometry.dispose();
      line.geometry = new THREE.BufferGeometry().setFromPoints(
        path.map(([x, y]) => new THREE.Vector3(x - 60, before(cellOf(x, y)) + up + 0.1, 40 - y)),
      );
      for (const hole of holes) {
        hole.rod.visible = hole.y <= last;
        const ground = before(hole.cell);
        stand(hole.rod, hole.x, hole.y, ground - hole.clay_m * (CLAY_STRETCH / size), ground + up + 5);
      }
      const [px, py] = now.pin;
      const at = top(cellOf(px, py)) + up;
      pole.visible = ball.visible = py <= last;
      stand(pole, px, py, at, at + 8);
      ball.position.set(px - 60, at + 8, 40 - py);
      draw();
    };

    const look = (name: View) => {
      // a narrow screen needs more distance to fit the width of the block
      const back = Math.max(1, 1.2 / camera.aspect);
      camera.position.fromArray(CAMERA[name]).sub(TARGET).multiplyScalar(back).add(TARGET);
      controls.target.copy(TARGET);
      controls.update();
      draw();
    };

    let sized = false;
    const observer = new ResizeObserver(() => {
      const { clientWidth: w, clientHeight: h } = host;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      if (!sized) look(propsRef.current.view.name);
      sized = true;
      draw();
    });
    observer.observe(host);

    let down: [number, number] | null = null;
    const press = (event: PointerEvent) => (down = [event.clientX, event.clientY]);
    const pick = (event: MouseEvent) => {
      if (!down || Math.hypot(event.clientX - down[0], event.clientY - down[1]) > 5) return;
      const box = canvas.getBoundingClientRect();
      const ray = new THREE.Raycaster();
      ray.setFromCamera(
        new THREE.Vector2(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2),
        camera,
      );
      // the bounds would be those of the first shape
      surface.geometry.computeBoundingSphere();
      const hit = ray.intersectObject(surface)[0];
      if (hit) propsRef.current.onPin([Math.round(hit.point.x + 60), Math.round(40 - hit.point.z)]);
    };
    canvas.addEventListener("pointerdown", press);
    canvas.addEventListener("click", pick);

    sceneRef.current = { rebuild, look };
    rebuild();
    return () => {
      sceneRef.current = null;
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      labels.forEach(({ node }) => node.remove());
      scene.traverse((object) => {
        const { geometry, material } = object as THREE.Mesh;
        geometry?.dispose();
        (material as THREE.Material | undefined)?.dispose();
      });
      skins.forEach((texture) => texture.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    };
  }, [grid, spots]);

  useEffect(() => sceneRef.current?.rebuild(), [by, t, stretch, cut, lift, pin]);
  useEffect(() => sceneRef.current?.look(view.name), [view]);

  return <div ref={hostRef} className="absolute inset-0 overflow-hidden" />;
}
