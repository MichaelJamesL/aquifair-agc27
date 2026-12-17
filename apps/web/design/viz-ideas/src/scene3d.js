import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { el, loop, still } from "./lib.js";

/** Renderer, camera, orbit controls and HTML labels for one screen. Grid cell (x, y) maps to (x - 60, height, 40 - y). */
export function scene3d(host, { bg, from, target }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  host.prepend(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(bg);
  const camera = new THREE.PerspectiveCamera(32, 1, 1, 1200);
  camera.position.set(...from);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(...target);
  Object.assign(controls, { enableDamping: !still, maxPolarAngle: 1.62, minDistance: 50, maxDistance: 420 });
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd9d2c2, 1.85));
  const sun = new THREE.DirectionalLight(0xfff4e0, 2.2);
  sun.position.set(-70, 90, -30);
  scene.add(sun);

  const labels = [], v = new THREE.Vector3();
  let goal = null;
  const size = () => {
    const w = host.clientWidth, h = host.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(size);
  ro.observe(host);
  size();
  controls.addEventListener("start", () => (goal = null));
  const s = {
    THREE, scene, camera, renderer, controls, onframe: null,
    label(text, pos, cls = "") {
      const node = el(`<span class="lbl ${cls}">${text}</span>`);
      host.append(node);
      const l = { node, pos, show: true };
      labels.push(l);
      return l;
    },
    fly(p) { still ? camera.position.set(...p) : (goal = new THREE.Vector3(...p)); },
    ray(e) {
      const r = renderer.domElement.getBoundingClientRect(), c = new THREE.Raycaster();
      c.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
      return c;
    },
  };
  const stop = loop((dt, t) => {
    if (goal) { camera.position.lerp(goal, 1 - Math.exp(-4 * dt)); if (camera.position.distanceTo(goal) < 0.5) goal = null; }
    s.onframe?.(dt, t);
    controls.update();
    renderer.render(scene, camera);
    for (const l of labels) {
      v.set(...l.pos()).project(camera);
      l.node.style.display = l.show && v.z < 1 ? "" : "none";
      l.node.style.transform = `translate(${((v.x + 1) / 2) * host.clientWidth}px, ${((1 - v.y) / 2) * host.clientHeight}px) translate(-50%, -100%)`;
    }
  });
  s.dispose = () => {
    stop(); ro.disconnect(); controls.dispose();
    scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
    renderer.dispose(); renderer.forceContextLoss();
  };
  return s;
}
