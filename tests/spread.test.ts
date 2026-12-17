import assert from "node:assert/strict";
import { test } from "node:test";
import { createParser, mergeStatements } from "@openuidev/lang-core";
import { LabBench } from "../src/lab/measure/LabBench";
import { SpreadNetwork, SpreadRun, type SpreadSpec } from "../src/lab/spread/SpreadNetwork";
import { recordings } from "../src/lab/recordings";
import { library } from "../src/lib/library";

/** A 3-4-5 triangle plus a far village: A(0,0) B(3,0) C(3,4), D(13,4) hangs off C. */
const triangle = (speed: number, messengers: number | null = null, deadline: number | null = null): SpreadSpec => ({
  places: [
    { id: "a", name: "A", x: 0, y: 0 },
    { id: "b", name: "B", x: 3, y: 0 },
    { id: "c", name: "C", x: 3, y: 4 },
    { id: "d", name: "D", x: 13, y: 4 },
  ],
  roads: [
    { from: "a", to: "b" },
    { from: "b", to: "c" },
    { from: "a", to: "c" },
    { from: "c", to: "d" },
  ],
  start: "a",
  speed,
  messengers,
  deadline,
});

test("news reaches each place after its shortest road distance divided by the speed", () => {
  const network = new SpreadNetwork(triangle(2));
  assert.equal(network.arrivals.get("a"), 0);
  assert.equal(network.arrivals.get("b"), 3 / 2);
  assert.equal(network.arrivals.get("c"), 5 / 2); // straight road (5) beats a detour through b (3 + 4)
  assert.equal(network.arrivals.get("d"), 15 / 2);
});

test("the all-reached time is the last arrival, and only appears once everyone knows", () => {
  const network = new SpreadNetwork(triangle(5, null, 2));
  assert.equal(network.sample(2.9).allReachedAt, null);
  assert.equal(network.sample(2.9).reached, 3);
  assert.equal(network.sample(3).allReachedAt, 3);
  assert.equal(network.sample(10).reachedByDeadline, 3); // d heard at 3, after the deadline of 2
});

test("with one messenger each, the news can miss places", () => {
  // a sends only down its nearest road (to b), b on to c, and c back towards a (its nearer road), never to d.
  const one = new SpreadNetwork(triangle(1, 1));
  assert.equal(one.arrivals.get("c"), 7);
  assert.equal(one.arrivals.get("d"), Infinity);
  assert.equal(one.sample(100).reached, 3);
  assert.equal(one.sample(100).allReachedAt, null);
});

test("the bench reads a running spread through the spread quantities", () => {
  const run = new SpreadRun("map", new SpreadNetwork(triangle(2)));
  const bench = new LabBench();
  bench.connect(run);
  const reached = bench.add("map", "reached");
  const all = bench.add("map", "allReached");
  const time = bench.add("map", "spreadTime");
  run.advance(2);
  bench.sample();
  assert.equal(reached.value, 2);
  assert.equal(all.value, null);
  run.advance(100); // stops at the last arrival
  bench.sample();
  assert.equal(time.value, 7.5);
  assert.equal(all.value, 7.5);
  assert.equal(reached.value, 4);
});

test("Pass It On: the recording and its follow-up parse, horse riders miss the 1-day goal and the telegraph makes it", () => {
  const parser = createParser(library.toJSONSchema(), library.root);
  const news = recordings.find((recording) => recording.id === "news");
  assert.ok(news);
  for (const program of [news.program, ...news.followUps.map((followUp) => mergeStatements(news.program, followUp.patch))]) {
    const result = parser.parse(program);
    assert.equal(result.meta.incomplete, false);
    assert.deepEqual(result.meta.errors, []);
    assert.deepEqual(result.meta.unresolved, []);
    assert.deepEqual(result.meta.orphaned, []);
  }
  // Rebuild the kingdom from the program's Place and Road statements.
  const places = [...news.program.matchAll(/Place\("(\w+)", "(\w+)", (\d+), (\d+)\)/g)].map(([, id, name, x, y]) => ({ id, name, x: +x, y: +y }));
  const roads = [...news.program.matchAll(/Road\("(\w+)", "(\w+)"\)/g)].map(([, from, to]) => ({ from, to }));
  const allKnow = (speed: number) => new SpreadNetwork({ places, roads, start: "kingsford", speed, messengers: 3, deadline: 1 }).sample(1000).allReachedAt!;
  assert.equal(places.length, 8);
  assert.ok(allKnow(160) > 1.5 && allKnow(160) < 3, `horse: ${allKnow(160)} days`); // "about 2 days"
  assert.ok(allKnow(30) > 10, `foot: ${allKnow(30)} days`);
  assert.ok(allKnow(600) < 1, `pigeon: ${allKnow(600)} days`);
  assert.ok(allKnow(50000) * 24 * 60 < 30, "telegraph: minutes");
});
