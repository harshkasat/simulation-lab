import assert from "node:assert/strict";
import { test } from "node:test";
import { createParser, createStore, evaluateRoot, mergeStatements, type ElementNode } from "@openuidev/lang-core";
import { MISSIONS, SUBJECTS, missionsIn } from "../src/game/missions";
import { recordings } from "../src/lab/recordings";
import { library } from "../src/lib/library";

const schema = library.toJSONSchema();
const functions = Object.fromEntries(
  Object.entries(schema.functions ?? {}).flatMap(([name, spec]) => {
    const defined = library.functions?.[name];
    return defined ? [[name, { ...spec, fn: defined.fn }]] : [];
  }),
);

/** Runs a recorded program as the renderer does, with some $variables moved, and returns its evaluated parts by kind. */
function run(id: string, state: Record<string, unknown> = {}, patch?: string) {
  const recording = recordings.find((entry) => entry.id === id)!;
  const program = patch ? mergeStatements(recording.program, patch) : recording.program;
  const result = createParser(schema, library.root).parse(program);
  const store = createStore();
  store.initialize(result.stateDeclarations ?? {}, {});
  for (const [name, value] of Object.entries(state)) store.set(name, value);
  const ctx = { getState: (name: string) => store.get(name), resolveRef: () => undefined, functions };
  const root = evaluateRoot(result, { ctx, library, store, errors: [] })!;
  const parts = (root.props.sections as ElementNode[]).filter(Boolean);
  const readout = (label: RegExp) => parts.find((part) => part.typeName === "Readout" && label.test(String(part.props.label)))!.props.value as number;
  const curve = parts.find((part) => part.typeName === "Curve")!.props as { x: number[]; y: number[]; label: string };
  return { readout, curve };
}

test("each subject tab shows exactly the missions of that subject, and All shows every one", () => {
  assert.deepEqual(missionsIn("all"), MISSIONS);
  assert.deepEqual(missionsIn("finance").map((mission) => mission.id), ["interest", "lemonade"]);
  assert.ok(missionsIn("geography").some((mission) => mission.id === "rabbits"));
  assert.ok(missionsIn("physics").every((mission) => mission.subject === "physics"));
  const counted = SUBJECTS.reduce((sum, subject) => sum + missionsIn(subject).length, 0);
  assert.equal(counted, MISSIONS.length, "every mission sits under exactly one subject");
});

test("lemonade: profit is sales minus costs, and a sweet spot over $40 sits inside the price slider", () => {
  const atDefault = run("lemonade");
  assert.ok(atDefault.readout(/^Profit/) < 40, "the challenge is not already solved at the start");
  const prices = Array.from({ length: 16 }, (_, step) => 0.25 + step * 0.25);
  const profits = prices.map((price) => run("lemonade", { $price: price }).readout(/^Profit/));
  const winners = prices.filter((_, index) => profits[index] >= 40 && profits[index] <= 46);
  assert.ok(winners.length >= 3, `a findable sweet spot, got ${winners}`);
  assert.ok(profits[0] < 40 && profits[15] < 40, "both the cheapest and the dearest price earn less");
  const at2 = run("lemonade", { $price: 2 });
  assert.equal(at2.readout(/^Profit/), at2.readout(/^Money in/) - at2.readout(/^Cost/));
  const hot = run("lemonade", { $price: 2 }, recordings.find((entry) => entry.id === "lemonade")!.followUps[0].patch);
  assert.ok(hot.readout(/^Cups sold/) > at2.readout(/^Cups sold/), "a hot day brings more customers");
});

test("rabbits: the population grows, then levels off at what the island can feed", () => {
  const long = run("rabbits", { $years: 30 });
  const counts = long.curve.y;
  assert.equal(Math.round(counts[0]), 10, "ten rabbits arrive");
  assert.ok(Math.abs(counts[counts.length - 1] - 600) < 5, `levels off near 600, got ${counts[counts.length - 1]}`);
  assert.ok(counts.every((count) => count <= 600), "never above the island's limit");
  assert.ok(run("rabbits").readout(/^Rabbits at the end/) < 900, "the challenge is not already solved at the start");
  const fed = run("rabbits", { $years: 30, $moreFood: true });
  assert.equal(fed.readout(/^Most rabbits/), 1000);
  const end = fed.readout(/^Rabbits at the end/);
  assert.ok(end >= 900 && end <= 1000, `planting grass makes the challenge reachable, got ${end}`);
  const foxes = run("rabbits", { $years: 10 }, recordings.find((entry) => entry.id === "rabbits")!.followUps[0].patch);
  assert.ok(foxes.readout(/^Rabbits at the end/) < run("rabbits").readout(/^Rabbits at the end/), "foxes slow the growth");
});
