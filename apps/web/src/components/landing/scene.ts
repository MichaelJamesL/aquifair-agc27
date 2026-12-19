import * as THREE from "three";
import { CLAY_STRETCH, HILL_STRETCH, SINK_COLOURS } from "@/lib/ground";

/** public/landing/scene.json, built by apps/backend/scripts/build_landing_scene.py. */
type SceneData = {
  nx: number;
  ny: number;
  layers: string[];
  heightMax: number;
  dropMax: number;
  clayMax: number;
  days: string[];
  facts: { declared: number; low: number; high: number };
  districts: { name: string; leads: number; x: number; y: number }[];
  blocks: { x: number; y: number; mm3: number }[];
  regions: { id: string; name: string; at: [number, number]; mm3: number; rings: [number, number][][] }[];
};

export const CHAPTERS = ["hero", "gap", "sinking", "accounts", "leads", "pipes"] as const;
type Chapter = (typeof CHAPTERS)[number];

/** Sinking is drawn this many times taller than life. */
export const SINK_STRETCH = 800;
/** One unit is 200 m across; the block is 120 x 80 units. */
const UNIT = 200;
const W = 120;
const D = 80;
const BOTTOM = -24;
/** Units of height for 1 million m³, for the water column and the regions. */
const PER_MM3 = 0.72;
/** The same for the pipe blocks, which hold far less. */
const BLOCK_PER_MM3 = 5;
const PIN_HEIGHTS = [24, 12, 3, 26, 13];
const CITY_CENTRE = new THREE.Vector3(-21, 0.1, -5);
/** The province is drawn at 40 units to a degree around this point. */
const JAVA = { lon: 110.15, lat: -7.28, scale: 40 };
const SEMARANG = new THREE.Vector3((110.39 - JAVA.lon) * JAVA.scale, 0, (JAVA.lat + 7.03) * JAVA.scale);

/** What the scene looks like in one chapter. Everything from `day` on goes from 0 to 1. */
type Look = {
  from: [number, number, number];
  to: [number, number, number];
  /** when the text is below the scene: how much further away the camera stands, and how far it looks up */
  back: number;
  tilt: number;
  day: number;
  lights: number;
  sink: number;
  zone: number;
  city: number;
  province: number;
  column: number;
  blocks: number;
  pins: number;
};

const NIGHT = { back: 1.9, tilt: 0, day: 0, lights: 1, sink: 0, zone: 0, city: 1, province: 0, column: 1, blocks: 0, pins: 0 };
const DAY = { ...NIGHT, day: 1, lights: 0, column: 0 };
/** A phone held sideways: the city stands beside the text, as on wide screens. Same as `lying:` in globals.css. */
const LYING = "(orientation: landscape) and (max-height: 500px) and (max-width: 1023px)";

const LOOKS: Record<Chapter, Look> = {
  // looks above the column, so its top label clears the header on short windows too
  hero: { ...NIGHT, from: [-66, 25, -116], to: [-14, 18.5, 2], back: 2.5, tilt: 5.5 },
  gap: { ...NIGHT, from: [-92, 27, -70], to: [-22, 19, 3], back: 2.3, tilt: -4 },
  sinking: { ...NIGHT, from: [214, 104, -104], to: [0, -9, 2], lights: 0.1, sink: 1, column: 0 },
  accounts: { ...DAY, from: [-24, 122, 168], to: [0, 12, 2], city: 0, province: 1, column: 1 },
  leads: { ...DAY, from: [-16, 196, 172], to: [0, -4, 4], zone: 1, pins: 1 },
  pipes: { ...DAY, from: [-104, 128, 186], to: [0, -4, 2], blocks: 1 },
};

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ease = (v: number) => v * v * (3 - 2 * v);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const outQuart = (v: number) => 1 - Math.pow(1 - clamp(v), 4);
/** A hex colour as a GLSL constant in linear light. */
const rgb = (hex: string) => {
  const c = new THREE.Color(hex);
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
};

/** Ground height at a texture position, shared by everything that stands on the city. */
const GROUND = /* glsl */ `
  uniform sampler2D uBase;   // height, seen, land, built
  uniform sampler2D uDrop;   // metres lower at the end of each radar period, then clay
  uniform vec3 uPeriod;      // how much of each period has passed
  uniform float uSink, uDay, uFade, uTime;
  uniform vec3 uSky;
  float dropAt(vec2 uv) {
    vec3 d = texture(uDrop, uv).rgb * DROP_MAX;
    return d.r * uPeriod.x + (d.g - d.r) * uPeriod.y + (d.b - d.g) * uPeriod.z;
  }
  float before(vec2 uv) { return texture(uBase, uv).r * HILL; }
  float ground(vec2 uv) { return before(uv) - dropAt(uv) * SINK * uSink; }
  vec2 uvOf(vec3 p) { return vec2(p.x / ${W}.0 + 0.5, 0.5 - p.z / ${D}.0); }
`;

const NOISE = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
`;

const LAND_VERTEX = /* glsl */ `
  out vec2 vAt;
  out vec3 vWorld;
  void main() {
    vAt = uvOf(position);
    vWorld = (modelMatrix * vec4(position.x, ground(vAt), position.z, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  }`;

const LAND_FRAGMENT = /* glsl */ `
  uniform sampler2D uZoneMap;
  uniform float uZone;
  in vec2 vAt;
  in vec3 vWorld;

  vec3 zoneColour(float code) {
    if (code < 1.5) return ${rgb("#8cbef0")};
    if (code < 2.5) return ${rgb("#faf3ba")};
    if (code < 3.5) return ${rgb("#f8a9a9")};
    if (code < 4.5) return ${rgb("#e0595d")};
    return ${rgb("#c3eeaf")};
  }
  // the app's plum steps, turned around: on the night ground more sinking is brighter
  vec3 plum(float m) {
    vec3 c = mix(${rgb("#1b2f63")}, ${rgb(SINK_COLOURS[3])}, clamp(m / 0.4, 0.0, 1.0));
    c = mix(c, ${rgb(SINK_COLOURS[2])}, clamp((m - 0.4) / 0.4, 0.0, 1.0));
    c = mix(c, ${rgb(SINK_COLOURS[1])}, clamp((m - 0.8) / 0.4, 0.0, 1.0));
    return mix(c, ${rgb(SINK_COLOURS[0])}, clamp((m - 1.2) / 0.4, 0.0, 1.0));
  }
  void main() {
    vec2 px = 1.0 / vec2(GRID);
    ivec2 cell = ivec2(vAt * vec2(GRID));
    vec4 base = texture(uBase, vAt);
    float gx = ground(vAt + vec2(px.x, 0.0)) - ground(vAt - vec2(px.x, 0.0));
    float gy = ground(vAt + vec2(0.0, px.y)) - ground(vAt - vec2(0.0, px.y));
    vec3 n = normalize(vec3(-gx, 1.0, gy));
    vec3 eye = normalize(cameraPosition - vWorld);

    // sea: fine ripples that flatten with distance, and streaks of light from the waterfront
    float range = distance(cameraPosition, vWorld);
    vec2 q = vWorld.xz * vec2(1.6, 3.4);
    float calm = 1.0 - smoothstep(60.0, 190.0, range);
    float w1 = noise(q + vec2(uTime * 0.5, uTime * 0.35)) - 0.5;
    float w2 = noise(q * 2.7 + vec2(-uTime * 0.6, uTime * 0.5)) - 0.5;
    vec3 wn = normalize(vec3((w1 + w2) * 0.16 * calm, 1.0, (w1 - w2) * 0.2 * calm));
    float fresnel = pow(1.0 - max(0.0, dot(eye, wn)), 4.0);
    vec3 seaNight = mix(${rgb("#0a1a40")}, ${rgb("#2f5fae")}, fresnel);
    float glow = 0.0;
    for (int k = 1; k <= 6; k++) glow += texture(uBase, vAt - vec2(w1 * 0.006, float(k) * 0.016)).a * (1.0 - float(k) / 8.0);
    seaNight += glow * ${rgb("#aecbec")} * (0.05 + 0.2 * smoothstep(0.0, 0.5, w1 + w2 + 0.1)) * (1.0 - uSink);
    vec3 seaDay = mix(${rgb("#cfe0f0")}, ${rgb("#bfd6ec")}, (w1 + 0.5) * calm);

    // land
    float light = clamp(dot(n, normalize(vec3(-0.55, 0.62, -0.5))), 0.0, 1.0);
    float metres = base.r * HEIGHT_MAX;
    vec3 night = mix(${rgb("#122a5f")}, ${rgb("#2b5aa8")}, smoothstep(0.0, 220.0, metres)) * (0.35 + light);
    vec3 day = mix(${rgb("#ffffff")}, ${rgb("#d9e3ef")}, smoothstep(0.0, 240.0, metres)) * (0.62 + 0.42 * light);
    day = mix(day, day * ${rgb("#c3cfde")}, base.a * 0.55);
    vec3 c = mix(night, day, uDay);

    // sinking; a cell without a radar reading is grey
    float seen = step(0.5, texelFetch(uBase, cell, 0).g);
    vec3 sunk = mix(${rgb("#5d6880")} * (0.45 + 0.5 * light), plum(dropAt(vAt)) * (0.55 + 0.6 * light), seen);
    c = mix(c, sunk, uSink);

    float code = texelFetch(uZoneMap, cell, 0).r * 255.0;
    c = mix(c, zoneColour(code) * (0.66 + 0.4 * light), uZone * 0.8 * step(0.5, code));

    // a line for every 25 m of height
    float level = metres / 25.0;
    float wide = max(fwidth(level), 1e-4);
    float line = 1.0 - smoothstep(0.0, 1.4, abs(fract(level - 0.5) - 0.5) / wide);
    line *= smoothstep(0.9, 1.1, level) * (1.0 - smoothstep(0.35, 0.8, wide));
    c = mix(c, mix(${rgb("#aecbec")}, ${rgb("#93a3b8")}, uDay), line * mix(0.34, 0.6, uDay));

    c = mix(mix(seaNight, seaDay, uDay), c, smoothstep(0.35, 0.65, base.b));
    float far = smoothstep(110.0, 260.0, range) * (1.0 - uDay) * (1.0 - uSink) * 0.8;
    gl_FragColor = vec4(mix(uSky, c, uFade * (1.0 - far)), 1.0);
    #include <colorspace_fragment>
  }`;

/** Night air: a pale band over the horizon. By day it is the plain page ground. */
const SKY_FRAGMENT = /* glsl */ `
  in vec3 vWorld;
  void main() {
    float y = normalize(vWorld - cameraPosition).y;
    float band = exp(-max(0.0, y + 0.08) * 5.5) * 0.55;
    gl_FragColor = vec4(mix(uSky, ${rgb("#3f74c4")}, band * (1.0 - uDay) * (1.0 - uSink)), 1.0);
    #include <colorspace_fragment>
  }`;

const WALL_VERTEX = /* glsl */ `
  out float vTop;
  out float vClay;
  out vec3 vLocal;
  void main() {
    vec2 at = clamp(uvOf(position), vec2(0.003), vec2(0.997));
    vTop = ground(at);
    // the clay is squeezed from above, so its base stays put
    vClay = min(before(at) - texture(uDrop, at).a * CLAY, vTop);
    vLocal = vec3(position.x, position.y > 0.5 ? vTop : ${BOTTOM}.0, position.z);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(vLocal, 1.0);
  }`;

/** The clay is an estimate, so it is hatched. Nobody has depth data for what is under it, so that fades out. */
const WALL_FRAGMENT = /* glsl */ `
  in float vTop;
  in float vClay;
  in vec3 vLocal;
  void main() {
    float y = vLocal.y;
    float hatch = smoothstep(0.35, 0.5, abs(fract((vLocal.x + vLocal.z + y) * 0.45) - 0.5));
    vec3 clay = mix(${rgb("#6d5f55")}, ${rgb("#c3b2a1")}, uDay) * (0.86 + 0.2 * hatch);
    float deep = clamp((vClay - y) / (vClay + ${-BOTTOM}.0), 0.0, 1.0);
    float along = vLocal.x + vLocal.z;
    float bend = (noise(vec2(along * 0.06, 3.0)) - 0.5) * 3.0;
    float grain = noise(vec2(along * 0.35, (y + bend) * 2.2)) * 0.22;
    vec3 under = mix(${rgb("#21407f")}, ${rgb("#d2dbe7")}, uDay) * (0.82 + grain);
    under = mix(under, uSky, smoothstep(0.1, 1.0, deep));
    float thick = step(0.05, vTop - vClay);
    vec3 c = mix(under, clay, step(vClay, y) * thick);
    float seam = 1.0 - smoothstep(0.0, 1.5, abs(y - vClay) / max(fwidth(y), 1e-4));
    c = mix(c, ${rgb("#d8c9b8")}, seam * 0.5 * thick);
    gl_FragColor = vec4(mix(uSky, c, uFade), 1.0);
    #include <colorspace_fragment>
  }`;

const LIGHT_VERTEX = /* glsl */ `
  uniform float uPixel, uLights;
  out float vGlow;
  out float vWarm;
  void main() {
    vec4 view = modelViewMatrix * vec4(position.x, ground(uvOf(position)) + 0.18, position.z, 1.0);
    gl_Position = projectionMatrix * view;
    vWarm = position.y;
    gl_PointSize = uPixel * (1.3 + vWarm * 1.2 + step(0.95, vWarm) * 3.4) * 150.0 / -view.z;
    vGlow = uLights * (0.55 + 0.45 * vWarm) * (0.82 + 0.18 * sin(uTime * (0.6 + vWarm) + position.x * 9.0));
  }`;

const LIGHT_FRAGMENT = /* glsl */ `
  in float vGlow;
  in float vWarm;
  void main() {
    float r = length(gl_PointCoord - 0.5) * 2.0;
    float a = smoothstep(1.0, 0.0, r);
    a = a * a * 0.75 + smoothstep(0.42, 0.2, r);
    gl_FragColor = vec4(mix(${rgb("#bcd6ff")}, ${rgb("#fff8ec")}, vWarm) * a * vGlow, 1.0);
    #include <colorspace_fragment>
  }`;

const COLUMN_VERTEX = /* glsl */ `
  uniform float uUnits;
  out vec3 vLocal;
  out vec3 vN;
  out vec3 vEye;
  void main() {
    vLocal = vec3(position.x, position.y * uUnits, position.z);
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    vN = normalMatrix * normal;
    vEye = -view.xyz;
    gl_Position = projectionMatrix * view;
  }`;

/** The route line of the app, stood on end: solid declared stop, dashed orange distance, pale blue estimate. */
const COLUMN_PARTS = [
  `c = mix(${rgb("#ffffff")} * (0.72 + 0.3 * side), ${rgb("#0b1f4b")} * (1.0 + 0.9 * side), uDay);
   a = 1.0;`,
  `float dash = smoothstep(0.52, 0.56, fract(vLocal.y / 1.6));
   c = ${rgb("#ee7a1b")} * (1.0 + 0.35 * rim);
   a = mix(0.94, 0.1 + 0.3 * rim, dash);`,
  `float turn = atan(vLocal.z, vLocal.x);
   float wave = 0.5 + 0.25 * sin(turn * 2.0 + vLocal.y * 0.5 - uTime * 0.9 + 1.6 * sin(vLocal.y * 0.35 + uTime * 0.4))
     + 0.25 * sin(turn * 5.0 - vLocal.y * 0.9 + uTime * 0.7 + 1.3 * sin(turn * 3.0 + vLocal.y * 0.6));
   c = mix(${rgb("#aecbec")}, ${rgb("#1450a0")}, uDay) * (0.8 + 0.55 * rim + 0.25 * wave);
   a = 0.3 + 0.2 * wave + 0.5 * rim;`,
];

export type Stage = {
  /** chapter position (1.5 = halfway from the second to the third) and how far the current chapter has been read, 0-1 */
  go: (position: number, within: number) => void;
  setRunning: (on: boolean) => void;
  dispose: () => void;
};

type Label = { node: HTMLElement; at: THREE.Vector3; show: () => number; parent: THREE.Object3D; beside: number };

export async function createStage(
  host: HTMLElement,
  { still, onReady, onYear, onSky }: {
    still: boolean;
    onReady: () => void;
    onYear: (decimalYear: number) => void;
    onSky: (colour: string) => void;
  },
): Promise<Stage> {
  const get = async (url: string) => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    return response;
  };
  const [data, buffer] = await Promise.all([
    get("/landing/scene.json").then((r) => r.json() as Promise<SceneData>),
    get("/landing/ground.bin").then((r) => r.arrayBuffer()),
  ]);
  const { nx, ny } = data;
  const size = nx * ny;
  const layer = (name: string) => new Uint8Array(buffer, data.layers.indexOf(name) * size, size);
  const pack = (names: string[], filter: THREE.MagnificationTextureFilter) => {
    const out = new Uint8Array(size * 4);
    names.forEach((name, k) => layer(name).forEach((value, i) => (out[i * 4 + k] = value)));
    const texture = new THREE.DataTexture(out, nx, ny, THREE.RGBAFormat);
    texture.magFilter = texture.minFilter = filter;
    texture.needsUpdate = true;
    return texture;
  };
  const textures = [
    pack(["height", "seen", "land", "built"], THREE.LinearFilter),
    pack(["drop1", "drop2", "drop3", "clay"], THREE.LinearFilter),
    pack(["zone"], THREE.NearestFilter),
  ];

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  let ratio = Math.min(2, window.devicePixelRatio);
  renderer.setPixelRatio(ratio);
  const canvas = renderer.domElement;
  canvas.className = "absolute inset-0 h-full w-full";
  host.prepend(canvas);
  const scene = new THREE.Scene();
  const nightSky = new THREE.Color("#0b1f4b");
  const daySky = new THREE.Color("#eef2f7");
  const sky = nightSky.clone();
  scene.background = sky;
  const camera = new THREE.PerspectiveCamera(30, 1, 1, 900);

  const uniforms = {
    uBase: { value: textures[0] },
    uDrop: { value: textures[1] },
    uZoneMap: { value: textures[2] },
    uPeriod: { value: new THREE.Vector3() },
    uSink: { value: 0 },
    uDay: { value: 0 },
    uZone: { value: 0 },
    uLights: { value: 1 },
    uFade: { value: 1 },
    uTime: { value: 0 },
    uSky: { value: sky },
    uPixel: { value: 1 },
    uShow: { value: 1 },
  };
  const defines = {
    GRID: `${nx}.0, ${ny}.0`,
    HEIGHT_MAX: data.heightMax.toFixed(1),
    DROP_MAX: data.dropMax.toFixed(3),
    HILL: ((data.heightMax * HILL_STRETCH) / UNIT).toFixed(3),
    SINK: (SINK_STRETCH / UNIT).toFixed(3),
    CLAY: ((data.clayMax * CLAY_STRETCH) / UNIT).toFixed(3),
  };
  const shader = (vertex: string, fragment: string, options: THREE.ShaderMaterialParameters = {}) =>
    new THREE.ShaderMaterial({
      defines,
      uniforms,
      vertexShader: GROUND + vertex,
      fragmentShader: GROUND + NOISE + fragment,
      ...options,
    });

  // ---- the city. The shaders move the vertices, so the bounds three.js would cull by are wrong
  const city = new THREE.Group();
  scene.add(city);
  const put = <T extends THREE.Object3D>(object: T) => {
    object.frustumCulled = false;
    city.add(object);
    return object;
  };
  const sheet = new THREE.PlaneGeometry(W, D, nx * 2 - 1, ny * 2 - 1).rotateX(-Math.PI / 2);
  put(new THREE.Mesh(sheet, shader(LAND_VERTEX, LAND_FRAGMENT)));

  const air = new THREE.Mesh(
    new THREE.SphereGeometry(500, 48, 32),
    shader(
      `out vec3 vWorld;
      void main() {
        vWorld = position + cameraPosition;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
      }`,
      SKY_FRAGMENT,
      { side: THREE.BackSide, depthWrite: false },
    ),
  );
  air.frustumCulled = false;
  air.renderOrder = -1;
  scene.add(air);

  // the four cut faces: each rim point once at the top (y = 1) and once at the bottom (y = 0)
  const rim: number[] = [];
  const faces: number[] = [];
  const corners = [
    [-W / 2, -D / 2],
    [W / 2, -D / 2],
    [W / 2, D / 2],
    [-W / 2, D / 2],
  ];
  corners.forEach(([ax, az], side) => {
    const [bx, bz] = corners[(side + 1) % 4];
    for (let k = 0; k <= 300; k++) {
      const n = rim.length / 3;
      const x = mix(ax, bx, k / 300);
      const z = mix(az, bz, k / 300);
      rim.push(x, 1, z, x, 0, z);
      if (k) faces.push(n - 2, n - 1, n, n - 1, n + 1, n);
    }
  });
  const rimGeometry = new THREE.BufferGeometry();
  rimGeometry.setAttribute("position", new THREE.Float32BufferAttribute(rim, 3));
  rimGeometry.setIndex(faces);
  put(new THREE.Mesh(rimGeometry, shader(WALL_VERTEX, WALL_FRAGMENT, { side: THREE.DoubleSide })));

  // where the ground was in November 2014
  const rimPoints: THREE.Vector3[] = [];
  for (let k = 0; k < rim.length; k += 6) rimPoints.push(new THREE.Vector3(rim[k], 0, rim[k + 2]));
  put(
    new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(rimPoints),
      shader(
        `void main() {
          vec2 at = clamp(uvOf(position), vec2(0.003), vec2(0.997));
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x, before(at) + 0.12, position.z, 1.0);
        }`,
        "void main() { gl_FragColor = vec4(vec3(1.0), uSink * 0.9); }",
        { transparent: true },
      ),
    ),
  );

  // one light for every built-up hectare: a cell is 1 ha, so its built share is the chance that it holds a light
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const spots: number[] = [];
  layer("built").forEach((share, i) => {
    if (random() >= share / 255) return;
    const x = ((i % nx) + random()) / nx;
    const y = (Math.floor(i / nx) + random()) / ny;
    spots.push((x - 0.5) * W, random(), (0.5 - y) * D);
  });
  const lightGeometry = new THREE.BufferGeometry();
  lightGeometry.setAttribute("position", new THREE.Float32BufferAttribute(spots, 3));
  put(
    new THREE.Points(
      lightGeometry,
      shader(LIGHT_VERTEX, LIGHT_FRAGMENT, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    ),
  );

  // ---- the water column
  const { declared, low, high } = data.facts;
  const column = new THREE.Group();
  scene.add(column);
  const parts = [
    [0, declared],
    [declared, low],
    [low, high],
  ].map(([start, end], k) => {
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(3, 3, 1, 72, 1, k > 0).translate(0, 0.5, 0),
      new THREE.ShaderMaterial({
        uniforms: { ...uniforms, uUnits: { value: (end - start) * PER_MM3 } },
        vertexShader: COLUMN_VERTEX,
        fragmentShader: `
          uniform float uDay, uTime, uShow;
          in vec3 vLocal;
          in vec3 vN;
          in vec3 vEye;
          ${NOISE}
          void main() {
            vec3 n = normalize(vN);
            float rim = pow(1.0 - abs(dot(n, normalize(vEye))), 2.0);
            float side = 0.5 + 0.5 * n.x;
            vec3 c;
            float a;
            ${COLUMN_PARTS[k]}
            gl_FragColor = vec4(c, a * uShow);
            #include <colorspace_fragment>
          }`,
        transparent: true,
        side: k ? THREE.DoubleSide : THREE.FrontSide,
        depthWrite: k === 0,
      }),
    );
    mesh.renderOrder = 3 + k;
    mesh.position.y = start * PER_MM3;
    column.add(mesh);
    return { mesh, start, end };
  });
  const ringMaterial = new THREE.MeshBasicMaterial({ color: "#aecbec" });
  const rings = [low, high].map((value) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.15, 0.34, 14, 96).rotateX(Math.PI / 2), ringMaterial);
    ring.position.y = value * PER_MM3;
    ring.renderOrder = 6;
    column.add(ring);
    return { ring, value };
  });
  let grown = still ? 1 : 0;

  // ---- Central Java: the 35 regencies and cities, as tall as the volume they declared
  const hemisphere = new THREE.HemisphereLight("#ffffff", "#b7c4d6", 2.1);
  const sun = new THREE.DirectionalLight("#ffffff", 1.9);
  sun.position.set(-60, 90, 50);
  scene.add(hemisphere, sun);
  const province = new THREE.Group();
  scene.add(province);
  const most = Math.max(...data.regions.map((region) => region.mm3));
  const middle = new THREE.Color("#5f97d8");
  const border = new THREE.LineBasicMaterial({ color: "#ffffff" });
  for (const { mm3, rings: outlines } of data.regions) {
    const shapes = outlines.map(
      (ring) =>
        new THREE.Shape(ring.map(([x, y]) => new THREE.Vector2((x - JAVA.lon) * JAVA.scale, (y - JAVA.lat) * JAVA.scale))),
    );
    const geometry = new THREE.ExtrudeGeometry(shapes, { depth: mm3 * PER_MM3, bevelEnabled: false }).rotateX(-Math.PI / 2);
    const share = Math.sqrt(mm3 / most);
    const color = new THREE.Color("#d3e3f6").lerp(middle, Math.min(1, share * 2)).lerp(nightSky, Math.max(0, share * 2 - 1));
    province.add(
      new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color })),
      new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 50), border),
    );
  }

  // ---- the 22 blocks of 4 km, as tall as the demand that pipes could take over
  const tileFill = new THREE.MeshLambertMaterial({ color: "#2b70c4", transparent: true, depthWrite: false });
  const tileLine = new THREE.LineBasicMaterial({ color: "#1450a0", transparent: true });
  const tileGeometry = new THREE.BoxGeometry(19, 1, 19).translate(0, 0.5, 0);
  const tileEdges = new THREE.EdgesGeometry(tileGeometry);
  // a block is 40 cells of 100 m wide; x and y are its south-west corner
  const blockAt = (block: SceneData["blocks"][number]) =>
    new THREE.Vector3(block.x / 2 - W / 2 + 10, 0.4, D / 2 - block.y / 2 - 10);
  const tiles = data.blocks.map((block) => {
    const tile = new THREE.Group();
    tile.add(new THREE.Mesh(tileGeometry, tileFill), new THREE.LineSegments(tileEdges, tileLine));
    tile.position.copy(blockAt(block));
    city.add(tile);
    return { tile, height: block.mm3 * BLOCK_PER_MM3 };
  });

  // ---- one pin per district with leads. It marks the middle of the district: lead positions are for inspectors only
  const pinMaterial = new THREE.MeshLambertMaterial({ color: "#0b1f4b" });
  const pins = data.districts.map((district, k) => {
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1, 12).translate(0, 0.5, 0), pinMaterial);
    pin.position.set(district.x / 2 - W / 2, 0, D / 2 - district.y / 2);
    city.add(pin);
    // neighbours get different heights, or their names would cover each other on a phone
    return { pin, height: PIN_HEIGHTS[k % PIN_HEIGHTS.length] };
  });

  // ---- labels
  let position = 0;
  let within = 0;
  const labels: Label[] = [];
  const addLabel = (parent: THREE.Object3D, at: THREE.Vector3, show: () => number, className: string, text: string, lead = "", beside = 0) => {
    const node = document.createElement("span");
    node.className = `pointer-events-none absolute left-0 top-0 whitespace-nowrap ${className}`;
    const strong = document.createElement("b");
    strong.textContent = lead;
    node.append(...(lead ? [strong] : []), text);
    host.append(node);
    labels.push({ node, at, show, parent, beside });
  };
  const near = (index: number) => clamp(1 - Math.abs(position - index) * 2.2);
  const onColumn = () => Math.max(near(0), near(1)) * clamp(grown * 4 - 3);
  const figure =
    "text-[15px] font-semibold leading-5 text-white md:text-[17px] [&>b]:block [&>b]:text-[26px] [&>b]:font-bold [&>b]:leading-none [&>b]:tracking-[-0.02em] md:[&>b]:text-[40px]";
  const up = (mm3: number) => new THREE.Vector3(0, mm3 * PER_MM3, 0);
  addLabel(column, up(declared * 0.5), onColumn, figure, "declared", String(declared), 4.2);
  addLabel(column, up(low), onColumn, figure, "low estimate", String(low), 4.2);
  addLabel(column, up(high), onColumn, figure, "high estimate", String(high), 4.2);
  const beside = "text-[15px] leading-5 text-ink [&>b]:font-semibold";
  addLabel(column, up(high), () => near(3), beside, " estimate", `${low}–${high}`, 2);
  for (const region of data.regions.filter(({ id, mm3 }) => mm3 === most || id === "3374").sort((a, b) => a.mm3 - b.mm3)) {
    const [x, y] = region.id === "3374" ? [SEMARANG.x, SEMARANG.z] : [(region.at[0] - JAVA.lon) * JAVA.scale, (JAVA.lat - region.at[1]) * JAVA.scale];
    const tag = "rounded-md bg-navy-900 px-2 py-1 text-[14px] leading-5 text-white [&>b]:mr-1.5 [&>b]:text-[16px]";
    addLabel(province, new THREE.Vector3(x, region.mm3 * PER_MM3 + 2, y), () => near(3), tag, region.id === "3374" ? "Semarang City" : region.name, String(region.mm3), region.id === "3374" ? 2 : -6);
  }
  addLabel(city, new THREE.Vector3(0, 0.5, -33), () => near(2), "text-[14px] text-blue-200", "Java Sea");
  addLabel(city, new THREE.Vector3(60.5, -15, -14), () => near(2), "text-[14px] font-semibold text-white", "Soft clay (estimate)");
  addLabel(city, new THREE.Vector3(60, -3, -40), () => near(2), "text-[14px] text-white", "White line: ground in Nov 2014", "", 3);
  data.districts.forEach((district, k) =>
    addLabel(
      city,
      pins[k].pin.position.clone().setY(pins[k].height + 1),
      () => near(4),
      "rounded-md bg-navy-900 px-2 py-1 text-[14px] leading-5 text-white [&>b]:mr-1.5 [&>b]:text-[18px]",
      district.name,
      String(district.leads),
    ),
  );
  const zoneName = "text-[14px] font-semibold text-ink";
  addLabel(city, new THREE.Vector3(-30, 1, 1), () => near(4), zoneName, "Damaged zone");
  addLabel(city, new THREE.Vector3(26, 1, -1), () => near(4), zoneName, "Critical zone");
  for (const block of [...data.blocks].sort((a, b) => b.mm3 - a.mm3).slice(0, 3))
    addLabel(
      city,
      blockAt(block).setY(block.mm3 * BLOCK_PER_MM3 + 3),
      () => near(5),
      "rounded-md bg-surface px-2 py-1 text-[14px] leading-5 text-ink shadow-pop",
      " million m³",
      String(block.mm3),
    );

  const spot = new THREE.Vector3();
  const right = new THREE.Vector3();
  const placeLabels = () => {
    const { clientWidth: w, clientHeight: h } = host;
    const sideways = right.setFromMatrixColumn(camera.matrixWorld, 0);
    const taken: [number, number, number, number][] = [];
    for (const { node, at, show, parent, beside } of labels) {
      const alpha = show();
      if (alpha < 0.01) {
        node.style.opacity = "0";
        continue;
      }
      parent.localToWorld(spot.copy(at)).addScaledVector(sideways, beside).project(camera);
      // a label near the edge stays on the screen
      const x = Math.max(8, Math.min(((spot.x + 1) / 2) * w, w - node.offsetWidth - 8));
      const y = ((1 - spot.y) / 2) * h;
      // the first label wins; one that would cover it is left out
      const box: [number, number, number, number] = [x, y - node.offsetHeight / 2, x + node.offsetWidth, y + node.offsetHeight / 2];
      const free = taken.every((b) => box[2] < b[0] || box[0] > b[2] || box[3] < b[1] || box[1] > b[3]);
      if (free) taken.push(box);
      node.style.opacity = free ? alpha.toFixed(2) : "0";
      node.style.transform = `translate(${x}px, ${y}px) translateY(-50%)`;
    }
  };

  // ---- the scene for the current scroll position
  const days = data.days.map((day) => 1970 + Date.parse(day) / (365.25 * 86_400_000));
  const eye = new THREE.Vector3();
  const aim = new THREE.Vector3();
  const other = new THREE.Vector3();
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  let stacked = false;
  let lying = false;

  const apply = () => {
    const last = CHAPTERS.length - 1;
    const index = Math.min(last, Math.floor(position));
    const a = LOOKS[CHAPTERS[index]];
    const b = LOOKS[CHAPTERS[Math.min(last, index + 1)]];
    const t = ease(clamp(position - index));
    const at = (key: Exclude<keyof Look, "from" | "to">) => mix(a[key], b[key], t);
    eye.fromArray(a.from).lerp(other.fromArray(b.from), t);
    aim.fromArray(a.to).lerp(other.fromArray(b.to), t);
    if (stacked) aim.y += at("tilt");
    else if (lying) aim.y += Math.max(0, at("tilt"));
    if (stacked) eye.sub(aim).multiplyScalar(at("back") * (at("tilt") ? Math.max(1, 800 / host.clientHeight) : 1)).add(aim);

    const day = at("day");
    sky.copy(nightSky).lerp(daySky, day);
    onSky(sky.getStyle());
    uniforms.uDay.value = day;
    uniforms.uSink.value = at("sink");
    uniforms.uZone.value = at("zone");
    uniforms.uLights.value = at("lights");

    // one leaves before the other comes, or they would pass through each other
    const late = (v: number) => ease(clamp(v * 1.8 - 0.8));
    const here = late(at("city"));
    uniforms.uFade.value = here;
    city.visible = here > 0.01;
    city.position.y = (here - 1) * 70;
    const java = late(at("province"));
    province.visible = java > 0.08; // flatter than this, the faces cut through each other
    province.position.y = (java - 1) * 70;
    province.scale.y = Math.max(0.01, java);

    // the years pass while the third chapter is read
    const year = mix(days[0], days[days.length - 1], still || position > 2.02 ? 1 : position < 1.5 ? 0 : within);
    const passed = days.slice(0, -1).map((start, k) => clamp((year - start) / (days[k + 1] - start)));
    uniforms.uPeriod.value.set(passed[0], passed[1], passed[2]);
    onYear(year);

    const abroad = at("province") > 0;
    const standing = abroad ? Math.min(at("column"), java) : at("column");
    column.visible = standing > (abroad ? 0.08 : 0.01);
    column.position.copy(abroad ? SEMARANG : CITY_CENTRE);
    if (abroad) column.position.y = province.position.y;
    column.scale.setScalar(1);
    if (abroad) column.scale.x = column.scale.z = 0.42;
    uniforms.uShow.value = standing;
    const level = grown * high * standing;
    for (const { mesh, start, end } of parts) {
      mesh.visible = level > start;
      mesh.scale.y = Math.max(0.0001, Math.min(level, end) - start) * PER_MM3;
    }
    for (const { ring, value } of rings) ring.visible = level >= value - 0.01;
    ringMaterial.color.set(day > 0.5 ? "#1450a0" : "#aecbec");

    const blocks = at("blocks");
    tileFill.opacity = blocks * 0.42;
    tileLine.opacity = blocks;
    tiles.forEach(({ tile, height }, k) => {
      tile.visible = blocks > 0.01;
      tile.scale.y = Math.max(0.01, height * ease(clamp(blocks * 1.6 - k * 0.025)));
    });
    const pinned = at("pins") * here;
    for (const { pin, height } of pins) {
      pin.visible = pinned > 0.01;
      pin.scale.y = Math.max(0.01, height * pinned);
    }

    camera.position.copy(eye);
    camera.position.x += pointer.sx * 5;
    camera.position.y += pointer.sy * 3;
    camera.lookAt(aim);
  };

  // ---- loop
  let frame = 0;
  let running = false;
  let before = 0;
  let ready = false;
  let slow = 0;
  let intro = still ? 1 : 0;
  const goal = { position: 0, within: 0 };

  const render = () => {
    apply();
    renderer.render(scene, camera);
    placeLabels();
    if (ready) return;
    ready = true;
    onReady();
  };

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    lying = window.matchMedia(LYING).matches;
    stacked = w < 1024 && !lying;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // the text holds the left side, or the lower part on narrow screens, so the subject moves to the rest
    camera.setViewOffset(w, h, stacked ? 0 : w * -0.2, stacked ? h * 0.22 : 0, w, h);
    camera.updateProjectionMatrix();
    uniforms.uPixel.value = ratio * (h / 900);
    render();
  };

  const tick = (time: number) => {
    frame = requestAnimationFrame(tick);
    const dt = Math.min(0.1, (time - before) / 1000);
    before = time;
    const follow = 1 - Math.exp(-7 * dt);
    position += (goal.position - position) * follow;
    within += (goal.within - within) * follow;
    pointer.sx += (pointer.x - pointer.sx) * follow * 0.4;
    pointer.sy += (pointer.y - pointer.sy) * follow * 0.4;
    uniforms.uTime.value += dt;
    if (intro < 1) {
      intro = Math.min(1, intro + dt / 2.4);
      grown = outQuart((intro - 0.2) / 0.8);
    }
    // a weak graphics chip gets fewer pixels instead of a slow page
    slow = dt > 0.028 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 24 && ratio > 0.75) {
      slow = 0;
      ratio = Math.max(0.75, ratio * 0.75);
      renderer.setPixelRatio(ratio);
      resize();
      return;
    }
    render();
  };

  const observer = new ResizeObserver(resize);
  observer.observe(host);
  const onPointer = (event: PointerEvent) => {
    if (event.pointerType !== "mouse") return;
    pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
    pointer.y = 1 - (event.clientY / window.innerHeight) * 2;
  };
  if (!still) window.addEventListener("pointermove", onPointer, { passive: true });

  return {
    go(next, read) {
      goal.position = next;
      goal.within = read;
      // with reduced motion the chapters change in one cut
      if (!still || position === Math.round(next)) return;
      position = Math.round(next);
      render();
    },
    setRunning(on) {
      if (still || on === running) return;
      running = on;
      cancelAnimationFrame(frame);
      if (!on) return;
      before = performance.now();
      frame = requestAnimationFrame(tick);
    },
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("pointermove", onPointer);
      labels.forEach(({ node }) => node.remove());
      scene.traverse((object) => {
        const { geometry, material } = object as THREE.Mesh;
        geometry?.dispose();
        (material as THREE.Material | undefined)?.dispose();
      });
      textures.forEach((texture) => texture.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
