import assert from "node:assert/strict";
import { test } from "node:test";
import { createParser, mergeStatements } from "@openuidev/lang-core";
import { LabBench, type BenchSource } from "../src/lab/measure/LabBench";
import { ReactionTimer } from "../src/lab/measure/ReactionTimer";
import { recordings } from "../src/lab/recordings";
import { library } from "../src/lib/library";

/** A timer on a hand-moved clock, with a fixed die so waits are predictable. */
function setup() {
  const clock = { now: 0 };
  const timer = new ReactionTimer(() => clock.now, () => 0.5);
  const settings = { rounds: 3, minWait: 1, maxWait: 3, distracted: false };
  /** Waits out the round, then taps `ms` after the target shows. */
  const round = (ms: number) => {
    timer.show();
    clock.now += ms;
    return timer.tap();
  };
  return { clock, timer, settings, round };
}

test("the wait is random between minWait and maxWait", () => {
  const { timer, settings } = setup();
  assert.equal(timer.start(settings), 2000);
});

test("last, average and rounds are computed from the taps", () => {
  const { timer, settings, round } = setup();
  timer.start(settings);
  assert.deepEqual(timer.stats, { last: null, average: null, rounds: 0 });
  assert.equal(round(300), "scored");
  timer.arm();
  round(200);
  // The average waits for a full run.
  assert.deepEqual(timer.stats, { last: 200, average: null, rounds: 2 });
  timer.arm();
  round(250);
  assert.equal(timer.phase, "done");
  assert.deepEqual(timer.stats, { last: 250, average: 250, rounds: 3 });
});

test("a tap before the target is a retry, not a score", () => {
  const { timer, settings, round } = setup();
  timer.start(settings);
  assert.equal(timer.tap(), "early");
  assert.deepEqual(timer.stats.rounds, 0);
  timer.arm();
  round(320);
  assert.deepEqual(timer.current?.times, [320]);
  // A tap between rounds is ignored.
  assert.equal(timer.tap(), "ignored");
  assert.equal(timer.stats.rounds, 1);
});

test("a new run counts its own rounds and keeps the last full run's average", () => {
  const { timer, settings, round } = setup();
  timer.start(settings);
  for (const ms of [300, 300, 300]) {
    round(ms);
    timer.arm();
  }
  timer.start({ ...settings, distracted: true });
  round(500);
  assert.deepEqual(timer.stats, { last: 500, average: 300, rounds: 1 });
  timer.cancel();
  assert.equal(timer.runs.length, 1);
  assert.equal(timer.phase, "done");
});

test("meters on a bench read the reaction test by its id", () => {
  const { timer, settings, round } = setup();
  const bench = new LabBench();
  const source: BenchSource = { time: 0, currentGravity: 0, sample: () => null, reaction: (id) => (id === "me" ? timer.stats : null) };
  bench.connect(source);
  const last = bench.add("me", "reactionTime");
  const rounds = bench.add("me", "reactionRounds");
  const other = bench.add("you", "reactionTime");
  timer.start(settings);
  round(280);
  bench.sample();
  assert.equal(last.value, 280);
  assert.equal(rounds.value, 1);
  assert.equal(other.value, null);
});

test("the reaction mission and its follow-up parse with zero errors", () => {
  const reaction = recordings.find((recording) => recording.id === "reaction");
  assert.ok(reaction);
  assert.match(reaction.program, /ReactionTest\(/);
  const parser = createParser(library.toJSONSchema(), library.root);
  for (const program of [reaction.program, ...reaction.followUps.map((followUp) => mergeStatements(reaction.program, followUp.patch))]) {
    const result = parser.parse(program);
    assert.deepEqual([result.meta.errors, result.meta.unresolved, result.meta.orphaned], [[], [], []]);
  }
});
