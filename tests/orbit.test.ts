import assert from "node:assert/strict";
import { test } from "node:test";
import { createParser, mergeStatements } from "@openuidev/lang-core";
import { QUANTITIES } from "../src/lab/measure/quantities";
import { LabEngine } from "../src/lab/physics/LabEngine";
import { PLANET_G, type PlanetSpec } from "../src/lab/physics/things";
import { recordings } from "../src/lab/recordings";
import { library } from "../src/lib/library";

const planet: PlanetSpec = { kind: "planet", id: "planet", mass: 245, radius: 5 };
const HEIGHT = 1.5;
const r = planet.radius + HEIGHT;
const circular = Math.sqrt((PLANET_G * planet.mass) / r);
const period = (2 * Math.PI * r) / circular;

function launch(speed: number): LabEngine {
  const engine = new LabEngine();
  engine.load([planet, { kind: "satellite", id: "sat", height: HEIGHT, speed, angle: 0, mass: 1 }], 9.8);
  return engine;
}

/** Fly for `seconds` in 60 fps frames, the way the World does, and report the satellite's distance range. */
function fly(engine: LabEngine, seconds: number) {
  let nearest = Infinity;
  let farthest = 0;
  for (let frame = 0; frame < seconds * 60; frame++) {
    engine.advance(1 / 60);
    const sat = engine.sample("sat")!;
    const distance = Math.hypot(sat.x, sat.y);
    nearest = Math.min(nearest, distance);
    farthest = Math.max(farthest, distance);
  }
  return { nearest, farthest, sat: engine.sample("sat")! };
}

test("a satellite launched at √(GM/r) stays on its circle for five orbits, and the energy holds", () => {
  const engine = launch(circular);
  const energyBefore = engine.planetGravity!.energyPerKg("sat");
  const { nearest, farthest } = fly(engine, period * 5);
  const energyAfter = engine.planetGravity!.energyPerKg("sat");
  const drift = Math.max(farthest - r, r - nearest) / r;
  const energyDrift = Math.abs(energyAfter / energyBefore - 1);
  console.log(`circular orbit: radius within ${(drift * 100).toFixed(4)}%, energy drift ${(energyDrift * 100).toExponential(2)}% over 5 orbits`);
  assert.ok(drift < 0.02);
  assert.ok(energyDrift < 1e-4);
});

test("an elliptical orbit conserves energy over several orbits", () => {
  const engine = launch(circular * 1.25);
  const before = engine.planetGravity!.energyPerKg("sat");
  fly(engine, 60);
  const drift = Math.abs(engine.planetGravity!.energyPerKg("sat") / before - 1);
  console.log(`ellipse: energy drift ${(drift * 100).toExponential(2)}% over 60 s`);
  assert.ok(drift < 1e-3);
});

test("slower than orbit speed it falls back and lands; faster it swings out and returns; past escape speed it leaves", () => {
  const slow = fly(launch(circular * 0.8), period);
  assert.ok(Math.abs(Math.hypot(slow.sat.x, slow.sat.y) - planet.radius) < 1e-9, "landed on the surface");
  assert.equal(slow.sat.vx, 0);
  assert.ok(Math.abs(slow.sat.altitude!) < 1e-9, "altitude reads 0 on the ground");

  const ellipse = fly(launch(circular * 1.2), period * 4);
  assert.ok(ellipse.farthest > r * 1.5 && ellipse.nearest > r * 0.99, "an ellipse whose low point is the launch point");

  const escape = fly(launch(circular * Math.SQRT2 * 1.05), 60);
  assert.ok(Math.hypot(escape.sat.x, escape.sat.y) > r * 20, "gone");
  assert.ok(Math.hypot(escape.sat.vx, escape.sat.vy) > 0.2, "still moving away");
});

test("the orbits meter counts trips round the planet; altitude is measured from the surface", () => {
  const engine = launch(circular);
  const orbits = QUANTITIES.orbits.create();
  const altitude = QUANTITIES.altitude.create();
  let count: number | null = null;
  for (let frame = 0; frame < period * 2.5 * 60; frame++) {
    engine.advance(1 / 60);
    const reading = { time: engine.time, gravity: 9.8, body: engine.sample("sat") };
    count = orbits.measure(reading);
    assert.ok(Math.abs(altitude.measure(reading)! - HEIGHT) < 0.05);
  }
  assert.ok(count !== null && Math.abs(count - 2.5) < 0.01, `got ${count}`);
});

test("Into Orbit and its follow-up parse with no errors, and the heavier planet raises orbit speed by √2", () => {
  const orbit = recordings.find((recording) => recording.id === "orbit");
  assert.ok(orbit);
  const parser = createParser(library.toJSONSchema(), library.root);
  for (const program of [orbit.program, ...orbit.followUps.map((followUp) => mergeStatements(orbit.program, followUp.patch))]) {
    const result = parser.parse(program);
    assert.deepEqual(result.meta.errors, []);
    assert.deepEqual(result.meta.unresolved, []);
    assert.deepEqual(result.meta.orphaned, []);
  }
  assert.match(orbit.followUps[0].patch, /Planet\("planet", 490, 5\)/);
});
