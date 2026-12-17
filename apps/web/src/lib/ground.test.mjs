// Run: node --test src/lib/ground.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { bridged, cellsAlong, districtAt, dropAt, span, toCell, toLngLat } from "./ground.ts";

const grid = JSON.parse(readFileSync(new URL("../../../backend/data/ground.json", import.meta.url), "utf8"));
const [first, last] = span(grid);
const [p1, p2, p3] = grid.periods.map((p) => p.mm_yr);

test("the drop adds up the three rates and keeps its sign", () => {
  const all = p1.findIndex((r, i) => r !== null && p2[i] !== null && p3[i] !== null);
  assert.equal(dropAt(grid, all, first), 0);
  const mm = dropAt(grid, all, last) * 1000;
  assert.ok(Math.abs(mm - (p1[all] * 3.154 + p2[all] * 4.994 + p3[all] * 3.764)) < 1, `${mm}`);
  const rising = p1.findIndex((r) => r < -3);
  assert.ok(dropAt(grid, rising, first + 1) < 0);
});

test("a missing period makes the drop unknown from then on", () => {
  const cell = p2.findIndex((r, i) => r === null && p1[i] !== null && grid.height_m[i] !== null);
  assert.notEqual(dropAt(grid, cell, first + 2), null);
  assert.equal(dropAt(grid, cell, last), null);
});

test("the 3D shape never changes a measured rate", () => {
  bridged(grid).forEach((rates, k) =>
    grid.periods[k].mm_yr.forEach((rate, i) => rate !== null && assert.ok(Math.abs(rates[i] - rate) < 1e-4)),
  );
});

test("grid and map positions agree", () => {
  for (const [x, y] of [[0, 0], [119, 79], [40, 66]]) {
    const back = toCell(grid, ...toLngLat(grid, x, y));
    assert.ok(Math.hypot(back[0] - x, back[1] - y) < 1e-3);
  }
  // the builder placed the boreholes with a real projection: 0.05 cell = 10 m
  for (const b of grid.boreholes) {
    const [x, y] = toCell(grid, b.lon, b.lat);
    assert.ok(Math.hypot(x - b.x, y - b.y) < 0.05, b.id);
  }
});

test("a line visits each cell once, in order", () => {
  const cells = cellsAlong(grid, [0, 0], [10, 0]);
  assert.deepEqual(cells.map((c) => c.cell), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.ok(cells.every((c, i) => !i || c.t > cells[i - 1].t));
});

test("a hole in a district is outside it", () => {
  const ring = (r) => [[-r, -r], [r, -r], [r, r], [-r, r], [-r, -r]];
  const map = { features: [{ properties: { kecamatan: "A" }, geometry: { type: "Polygon", coordinates: [ring(2), ring(1)] } }] };
  assert.equal(districtAt(map, [1.5, 0]), "A");
  assert.equal(districtAt(map, [0, 0]), null);
});
