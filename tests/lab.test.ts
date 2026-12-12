import assert from "node:assert/strict";
import { test } from "node:test";
import { createParser, mergeStatements } from "@openuidev/lang-core";
import { PeriodDetector } from "../src/lab/measure/PeriodDetector";
import { QUANTITIES } from "../src/lab/measure/quantities";
import { LabEngine } from "../src/lab/physics/LabEngine";
import { toThingSpec } from "../src/lab/parts/things";
import { recordings } from "../src/lab/recordings";
import { library } from "../src/lib/library";

const GRAVITY = 9.8;
const still = { x: 0, y: 0, friction: 0, bounciness: 0, vx: 0, vy: 0, along: 0 };

test("every recorded program is valid OpenUI Lang for the library", () => {
  const parser = createParser(library.toJSONSchema(), library.root);
  const assertValid = (program: string, name: string) => {
    const result = parser.parse(program);
    assert.ok(result.root, `${name}: no root`);
    assert.equal(result.meta.incomplete, false, `${name}: incomplete`);
    assert.deepEqual(result.meta.errors, [], `${name}: errors`);
    assert.deepEqual(result.meta.unresolved, [], `${name}: unresolved references`);
    assert.deepEqual(result.meta.orphaned, [], `${name}: orphaned statements`);
  };
  for (const recording of recordings) {
    assertValid(recording.program, recording.id);
    // A follow-up is a patch: it must still be a valid program once merged in.
    for (const followUp of recording.followUps) {
      const merged = mergeStatements(recording.program, followUp.patch);
      assertValid(merged, `${recording.id} + "${followUp.question}"`);
    }
  }
});

test("the period detector finds the period of a sine wave", () => {
  const detector = new PeriodDetector();
  const period = 1.7;
  for (let time = 0; time < 10; time += 1 / 60) {
    detector.push(time, Math.sin((2 * Math.PI * time) / period + 0.4));
  }
  assert.ok(detector.period !== null);
  assert.ok(Math.abs(detector.period - period) / period < 0.005, `got ${detector.period}`);
});

/** Run a pendulum in the engine for 20 s and read its period with the same Meter quantity the app uses. */
function measuredPendulumPeriod(length: number, startAngle: number): number {
  const engine = new LabEngine();
  engine.load(
    [
      { kind: "ball", id: "bob", mass: 1, radius: 0.1, ...still },
      { kind: "rope", id: "rope", body: "bob", anchorX: 4, anchorY: 4.5, length, startAngle },
    ],
    GRAVITY,
  );
  const period = QUANTITIES.period.create();
  let measured: number | null = null;
  for (let frame = 0; frame < 60 * 20; frame++) {
    engine.advance(1 / 60);
    measured = period.measure({ time: engine.time, gravity: GRAVITY, body: engine.sample("bob") });
  }
  assert.ok(measured !== null);
  return measured;
}

test("a simulated pendulum swings with the textbook period 2π√(L/g)", () => {
  for (const length of [0.5, 1, 2, 3]) {
    const measured = measuredPendulumPeriod(length, 10);
    const textbook = 2 * Math.PI * Math.sqrt(length / GRAVITY);
    const error = measured / textbook - 1;
    console.log(`L = ${length} m: measured ${measured.toFixed(4)} s, textbook ${textbook.toFixed(4)} s, error ${(error * 100).toFixed(2)}%`);
    assert.ok(Math.abs(error) < 0.01);
  }
});

test("a block on a ramp speeds up at g (sin θ − μ cos θ), and stays put when friction wins", () => {
  for (const [angle, friction] of [[30, 0], [30, 0.2], [45, 0.3], [30, 0.7]]) {
    const engine = new LabEngine();
    engine.load(
      [
        { kind: "ramp", id: "ramp", x: 6, y: 0, length: 5, angle },
        { kind: "block", id: "crate", mass: 2, width: 0.4, height: 0.3, ...still, friction, on: "ramp" },
      ],
      GRAVITY,
    );
    for (let frame = 0; frame < 60; frame++) engine.advance(1 / 60);
    const crate = engine.sample("crate");
    assert.ok(crate);
    const theta = (angle * Math.PI) / 180;
    const textbook = Math.max(0, GRAVITY * (Math.sin(theta) - friction * Math.cos(theta))) * engine.time;
    const speed = Math.hypot(crate.vx, crate.vy);
    console.log(`${angle}°, μ = ${friction}: speed after 1 s ${speed.toFixed(3)} m/s, textbook ${textbook.toFixed(3)} m/s`);
    assert.ok(Math.abs(speed - textbook) < 0.03);
  }
});

test("size follows mass: equal masses look equal, and a mass change resizes the resting body in place", () => {
  const ball = (id: string, mass: number, along: number) => {
    const spec = toThingSpec({ type: "element", typeName: "Ball", partial: false, props: { id, mass, on: "floor", along } });
    assert.ok(spec && spec.kind === "ball");
    return spec;
  };
  assert.equal(ball("a", 4, 1).radius, ball("b", 4, 4).radius);
  assert.ok(ball("a", 8, 1).radius > ball("b", 1, 4).radius);
  assert.ok(ball("a", 0.1, 1).radius >= 0.08 && ball("a", 100, 1).radius <= 0.6, "extremes stay visible and fit");

  const engine = new LabEngine();
  const floor = { kind: "ground" as const, id: "floor", y: 0 };
  engine.load([floor, ball("a", 1, 1), ball("b", 4, 4)], GRAVITY);
  for (let frame = 0; frame < 60; frame++) engine.advance(1 / 60);

  const heavier = ball("a", 4, 1);
  assert.equal(engine.load([floor, heavier, ball("b", 4, 4)], GRAVITY), "tuned", "no restart");
  const justAfter = engine.sample("a");
  assert.ok(justAfter && Math.abs(justAfter.y - heavier.radius) < 0.01, `resized ball sits on the floor at once (y = ${justAfter?.y})`);
  for (let frame = 0; frame < 30; frame++) engine.advance(1 / 60);
  const a = engine.sample("a");
  const b = engine.sample("b");
  assert.ok(a && b);
  assert.ok(engine.time > 1.4, "the clock kept running");
  assert.equal(a.mass, 4);
  assert.ok(Math.abs(a.y - b.y) < 0.01, "two 4 kg balls rest at the same height, so they are the same size");
  assert.ok(Math.abs(a.vy) < 0.05, `the resized ball stays at rest (vy = ${a.vy})`);
});

/** Launch a rocket from the ground and run it for `seconds`; returns the engine and the peak height seen. */
function flyRocket(rocket: { dryMass: number; fuelMass: number; thrust: number; burnRate: number }, seconds: number) {
  const engine = new LabEngine();
  engine.load([{ kind: "ground", id: "pad", y: 0 }, { kind: "rocket", id: "rocket", x: 0, y: 0, on: "pad", along: 6, ...rocket }], GRAVITY);
  const peak = QUANTITIES.maxHeight.create();
  const fuel = QUANTITIES.fuel.create();
  let highest = 0;
  let burnout: number | null = null;
  for (let frame = 0; frame < 60 * seconds; frame++) {
    engine.advance(1 / 60);
    const reading = { time: engine.time, gravity: GRAVITY, body: engine.sample("rocket") };
    highest = peak.measure(reading) ?? 0;
    if (burnout === null && fuel.measure(reading) === 0) burnout = engine.time;
  }
  return { engine, highest, burnout };
}

test("a rocket stays on the pad while its thrust is below its weight, and climbs when it is above", () => {
  // 14 kg weighs 137 N. With 1 kg of fuel gone in 0.5 s it never gets below 127 N.
  const weak = flyRocket({ dryMass: 13, fuelMass: 1, thrust: 100, burnRate: 2 }, 3);
  assert.ok(weak.highest < 0.02, `a 100 N engine lifted a 137 N rocket to ${weak.highest} m`);
  const strong = flyRocket({ dryMass: 13, fuelMass: 1, thrust: 400, burnRate: 2 }, 3);
  assert.ok(strong.highest > 1, `a 400 N engine only reached ${strong.highest} m`);
  assert.equal(strong.engine.sample("rocket")?.mass, 13, "the burnt fuel is gone from its mass");
});

test("a rocket's burnout time and peak height match constant thrust on a linearly falling mass", () => {
  const rocket = { dryMass: 10, fuelMass: 4, thrust: 250, burnRate: 1 };
  const { highest, burnout } = flyRocket(rocket, 14);
  const burnTime = rocket.fuelMass / rocket.burnRate;
  const start = rocket.dryMass + rocket.fuelMass;
  const ratio = Math.log(start / rocket.dryMass);
  // v = (F/k) ln(m0/m) - g t and h = (F/k) (t - (m/k) ln(m0/m)) - g t²/2 at burnout, then a free climb of v²/2g.
  const speed = (rocket.thrust / rocket.burnRate) * ratio - GRAVITY * burnTime;
  const height = (rocket.thrust / rocket.burnRate) * (burnTime - (rocket.dryMass / rocket.burnRate) * ratio) - (GRAVITY * burnTime ** 2) / 2;
  const expected = height + speed ** 2 / (2 * GRAVITY);
  assert.ok(burnout !== null && Math.abs(burnout - burnTime) < 0.03, `burnout at ${burnout} s, expected ${burnTime} s`);
  assert.ok(Math.abs(highest - expected) / expected < 0.03, `peak ${highest} m, formula ${expected} m`);
});

test("the rocket mission is a real rocket: no apology, a Rocket with sliders, and follow-ups that still parse", () => {
  const rocket = recordings.find((recording) => recording.id === "rocket");
  assert.ok(rocket);
  assert.match(rocket.program, /rocket = Rocket\("rocket", 10, \$fuel, \$thrust, 1, "pad", 6\)/);
  assert.doesNotMatch(rocket.program, /cannot simulate/);
  assert.equal(rocket.followUps.length, 2);
  const parser = createParser(library.toJSONSchema(), library.root);
  for (const program of [rocket.program, ...rocket.followUps.map((followUp) => mergeStatements(rocket.program, followUp.patch))]) {
    const result = parser.parse(program);
    assert.deepEqual([result.meta.errors, result.meta.unresolved, result.meta.orphaned], [[], [], []]);
  }
  // At its start values the mission's rocket lifts off (150 N against 137 N) but does not reach the 60 m goal.
  const start = flyRocket({ dryMass: 10, fuelMass: 4, thrust: 150, burnRate: 1 }, 12);
  assert.ok(start.highest > 15 && start.highest < 50, `start values reach ${start.highest} m`);
  const fat = flyRocket({ dryMass: 10, fuelMass: 12, thrust: 150, burnRate: 1 }, 5);
  assert.ok(fat.highest < 0.02, "overloaded with fuel it sits on the pad at first, as the prediction says");
});
