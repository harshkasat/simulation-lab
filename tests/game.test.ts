import assert from "node:assert/strict";
import { test } from "node:test";
import { BADGES, RANKS, missionsDone, rankFor, totalStars } from "../src/game/catalogue";
import { LabGame, type GameEvent, type Reward } from "../src/game/LabGame";
import { MISSIONS, nextMission, ownMissionId } from "../src/game/missions";
import { LocalStorageProgressStore, MemoryProgressStore, emptyProgress, type ProgressStore } from "../src/game/progress";
import { StandardScoring } from "../src/game/scoring";
import { challengeHint, missionView, predictionHint } from "../src/game/steps";
import { goalFeedback } from "../src/lab/parts/goalFeedback";
import { Achievements } from "../src/lab/share/Achievement";

const start = (id: string, own = false): GameEvent => ({ type: "missionStarted", id, own });
const predict = (correct: boolean): GameEvent => ({ type: "predictionAnswered", correct });
const move: GameEvent = { type: "controlMoved" };
const solve: GameEvent = { type: "challengeSolved" };
/** An own mission's answer has arrived whole. */
const built: GameEvent = { type: "missionBuilt" };
const labels = { controls: ["Mass of the bob", "Length of the rope"], meters: ["Time for one full swing", "Speed of the bob"] };
const ready: GameEvent = { type: "missionReady", prediction: true, challenge: true, ...labels };

/** A game whose day the test sets, and whose "watch for a few seconds" timer the test fires by hand. No mission of the day unless one is given. */
function gameOn(day: { value: string }, store: ProgressStore = new MemoryProgressStore(), daily: string | null = null) {
  const timers: (() => void)[] = [];
  const game = new LabGame(store, new StandardScoring(), () => new Date(`${day.value}T12:00:00`), (_ms, done) => void timers.push(done), () => daily);
  const states = () => Object.values(game.snapshot().steps).map((step) => step.state);
  return { game, states, watch: () => timers.splice(0).forEach((done) => done()) };
}

/** Play a whole mission: predict, make some moves, watch, solve. */
function play({ game, watch }: ReturnType<typeof gameOn>, id: string, { correct = true, moves = 1, own = false } = {}): Reward | null {
  game.handle(start(id, own));
  game.handle(ready);
  game.handle(predict(correct));
  for (let i = 0; i < moves; i++) game.handle(move);
  watch();
  return game.handle(solve);
}

test("scoring: a prediction pays, a right one pays more, stars follow slider moves, and a hint costs a star", () => {
  const rules = new StandardScoring();
  assert.equal(rules.prediction(false), 10);
  assert.equal(rules.prediction(true), 25);
  assert.deepEqual([0, 3, 4, 6, 7, 40].map((moves) => rules.stars(moves, false)), [3, 3, 2, 2, 1, 1]);
  assert.deepEqual([1, 5, 9].map((moves) => rules.stars(moves, true)), [2, 1, 1], "never below one star");
  assert.equal(rules.challenge(1, 0), 40, "a first solve: 30 plus 10 a star");
  assert.equal(rules.challenge(3, 0), 60);
  assert.equal(rules.challenge(3, 1), 20, "a replay pays only for the extra stars");
  assert.equal(rules.challenge(2, 3), 0);
});

test("steps unlock one at a time: predict, then experiment, then challenge, then learn", () => {
  const lab = gameOn({ value: "2026-03-02" });
  const { game, states, watch } = lab;
  assert.equal(game.handle(predict(true)), null, "nothing scores before a mission starts");

  game.handle(start("pendulum"));
  assert.deepEqual(states(), ["current", "locked", "locked", "locked"], "locked from the first moment, while the answer still streams");
  game.handle(ready);
  assert.equal(game.snapshot().steps.experiment.note, "Make your prediction to unlock the controls.");

  // Controls are shut before the prediction: a move does not count, and the challenge cannot be solved.
  game.handle(move);
  watch();
  assert.equal(game.snapshot().run.moves, 0);
  assert.equal(game.handle(solve), null);
  assert.deepEqual(states(), ["current", "locked", "locked", "locked"]);

  assert.equal(game.handle(predict(true))?.xp, 25);
  assert.equal(game.handle(predict(true)), null, "one prediction per run");
  assert.deepEqual(states(), ["done", "current", "locked", "locked"]);

  // Experiment is done only when a change has been made and then watched.
  watch();
  assert.deepEqual(states(), ["done", "current", "locked", "locked"], "watching without changing anything is not a test");
  game.handle(move);
  assert.deepEqual(states(), ["done", "current", "locked", "locked"], "a change is not a test until it has been watched");
  assert.equal(game.handle(solve), null);
  watch();
  assert.deepEqual(states(), ["done", "done", "current", "locked"]);
  assert.equal(game.snapshot().steps.learn.note, "Solve the challenge to unlock the answer.");

  for (let i = 0; i < 4; i++) game.handle(move);
  const solved = game.handle(solve);
  assert.equal(solved?.stars, 2, "5 moves is two stars");
  assert.equal(solved?.xp, 50);
  assert.deepEqual(states(), ["done", "done", "done", "done"], "solving unlocks Learn and completes the mission");
  assert.equal(game.handle(solve), null);
  game.handle(move);
  assert.equal(game.snapshot().run.moves, 5, "moves stop counting once the challenge is solved");
});

test("the unlock flow works on the rocket mission like on any other", () => {
  const lab = gameOn({ value: "2026-03-02" });
  lab.game.handle(start("rocket"));
  lab.game.handle({ type: "missionReady", prediction: true, challenge: true, controls: ["Engine thrust (push)", "Fuel on board"], meters: ["Highest point so far"] });
  assert.deepEqual(lab.states(), ["current", "locked", "locked", "locked"]);
  lab.game.handle(predict(true));
  lab.game.handle(move);
  lab.watch();
  assert.equal(lab.game.handle(solve)?.stars, 3);
  assert.deepEqual(lab.states(), ["done", "done", "done", "done"]);
  assert.ok(MISSIONS.some((mission) => mission.id === "rocket" && mission.name === "Lift-Off"));
});

test("a timer from an earlier mission cannot unlock the next one", () => {
  const { game, states, watch } = gameOn({ value: "2026-03-02" });
  game.handle(start("pendulum"));
  game.handle(predict(true));
  game.handle(move);
  game.handle(start("ramp"));
  game.handle(predict(true));
  watch();
  assert.deepEqual(states(), ["done", "current", "locked", "locked"]);
});

test("right and wrong predictions: confetti only when right, XP for guessing either way", () => {
  const { game } = gameOn({ value: "2026-03-02" });
  game.handle(start("ramp"));
  const wrong = game.handle(predict(false));
  assert.equal(wrong?.xp, 10);
  assert.equal(wrong?.celebrate, false);
  assert.equal(game.snapshot().steps.experiment.state, "current", "a wrong guess still unlocks the controls");

  game.handle(start("pendulum"));
  assert.equal(game.handle(predict(true))?.celebrate, true);
});

test("hints: a fallback is built from the experiment's own labels and never needs the answer", () => {
  assert.equal(predictionHint({ prediction: true, challenge: true, ...labels }), 'Move "Mass of the bob" and keep an eye on "Time for one full swing".');
  assert.equal(predictionHint({ prediction: true, challenge: true, controls: ["Friction"], meters: [] }), 'Move "Friction" and watch what changes.');
  assert.equal(predictionHint(null), "Run the experiment and watch closely.");
  assert.equal(challengeHint({ prediction: true, challenge: true, controls: ["Friction"], meters: ["Speed"] }), 'Use "Friction" and watch "Speed".');
  assert.match(challengeHint({ prediction: true, challenge: true, ...labels }), /one control at a time \("Mass of the bob" or "Length of the rope"\)/);

  const { game } = gameOn({ value: "2026-03-02" });
  game.handle(start("pendulum"));
  game.handle(ready);
  assert.match(missionView(game.snapshot().run, game.rules).predictionHint, /Mass of the bob/);
});

test("the challenge hint costs one star, and warmer-or-colder feedback reads the gap to the goal", () => {
  const lab = gameOn({ value: "2026-03-02" });
  const { game, watch } = lab;
  game.handle(start("pendulum"));
  game.handle(ready);
  game.handle({ type: "hintUsed" });
  assert.equal(game.snapshot().run.hintUsed, false, "no hint before the challenge is open");
  game.handle(predict(true));
  game.handle(move);
  watch();
  game.handle({ type: "hintUsed" });
  assert.equal(missionView(game.snapshot().run, game.rules).hintUsed, true);
  assert.equal(game.handle(solve)?.stars, 2, "one move would be three stars without the hint");

  assert.equal(goalFeedback(null, 5, 0.3, "m/s"), "Waiting for a reading…");
  assert.equal(goalFeedback(3, 5, 0.3, "m/s"), "Too low: you need about 2.00 m/s more.");
  assert.equal(goalFeedback(7.5, 5, 0.3, "m/s"), "Too high: you need about 2.50 m/s less.");
  assert.equal(goalFeedback(5.6, 5, 0.3), "So close! A touch lower.");
  assert.equal(goalFeedback(5.2, 5, 0.3), "On target!");
});

test("nobody gets stuck: after enough moves the answer can be shown, for no stars and no challenge XP", () => {
  const { game, states, watch } = gameOn({ value: "2026-03-02" });
  const view = () => missionView(game.snapshot().run, game.rules);
  game.handle(start("spring"));
  game.handle(ready);
  game.handle(predict(false));
  game.handle(move);
  watch();
  assert.equal(view().canReveal, false, "not after one move");
  game.handle({ type: "answerRevealed" });
  assert.equal(game.snapshot().run.revealed, false);

  for (let i = 0; i < 7; i++) game.handle(move);
  assert.equal(view().canReveal, true, "after 8 moves");
  const xpBefore = game.snapshot().progress.xp;
  assert.equal(game.handle({ type: "answerRevealed" }), null, "no reward for giving up");
  assert.deepEqual(states(), ["done", "done", "done", "done"], "Learn is unlocked");
  assert.equal(game.snapshot().progress.xp, xpBefore);
  assert.equal(game.snapshot().progress.missions.spring.stars, 0);
  assert.equal(game.handle(solve), null, "a solve after the answer was shown does not score");

  // A mission a model wrote may be impossible, so its answer can be asked for as soon as the challenge opens.
  game.handle(start("own:anything", true));
  game.handle(built);
  game.handle(ready);
  game.handle(predict(true));
  assert.equal(view().canReveal, false, "but not before the challenge is open");
  game.handle(move);
  watch();
  assert.equal(view().canReveal, true);
});

test("a generated mission with a missing step skips it cleanly instead of locking the student out", () => {
  const { game, states, watch } = gameOn({ value: "2026-03-02" });
  game.handle(start("own:no-prediction", true));
  game.handle(built);
  game.handle({ type: "missionReady", prediction: false, challenge: true, ...labels });
  assert.deepEqual(states(), ["skipped", "current", "locked", "locked"], "no prediction: the controls are open at once");
  game.handle(move);
  watch();
  assert.equal(game.handle(solve)?.stars, 3);

  game.handle(start("own:no-challenge", true));
  game.handle(built);
  game.handle({ type: "missionReady", prediction: true, challenge: false, ...labels });
  game.handle(predict(true));
  assert.deepEqual(states(), ["done", "current", "skipped", "locked"]);
  game.handle(move);
  watch();
  assert.deepEqual(states(), ["done", "done", "skipped", "done"], "no challenge: testing something unlocks Learn");

  game.handle(start("own:bare", true));
  game.handle(built);
  game.handle({ type: "missionReady", prediction: false, challenge: false, controls: [], meters: [] });
  assert.deepEqual(states(), ["skipped", "skipped", "skipped", "done"]);
});

test("badges pay bonus XP on top of the deed, and the reward that crosses a rank says so", () => {
  for (const badge of BADGES) assert.ok(badge.xp > 0, badge.id);
  const lab = gameOn({ value: "2026-03-02" });
  const rewards: Reward[] = [];
  lab.game.onReward((reward) => rewards.push(reward));

  lab.game.handle(start("pendulum"));
  const predicted = lab.game.handle(predict(true));
  assert.equal(predicted?.xp, 25);
  assert.deepEqual(predicted?.badges.map((badge) => [badge.id, badge.xp]), [["sharp-guess", 20]]);
  assert.equal(lab.game.snapshot().progress.xp, 45, "25 for the prediction plus 20 for the badge");
  assert.equal(predicted?.rank, null);

  lab.game.handle(move);
  lab.watch();
  const solved = lab.game.handle(solve);
  assert.deepEqual(solved?.badges.map((badge) => badge.id), ["bullseye"]);
  assert.equal(lab.game.snapshot().progress.xp, 45 + 60 + 30);
  assert.equal(solved?.rank?.name, "Tinkerer");
  assert.equal(rewards.length, 2, "listeners hear each reward");
});

test("a replay pays only for what is new: better stars, not the prediction again", () => {
  const lab = gameOn({ value: "2026-03-02" });
  assert.equal(play(lab, "ramp", { correct: false, moves: 9 })?.stars, 1);
  assert.equal(lab.game.snapshot().progress.xp, 10 + 40);

  lab.game.handle(start("ramp"));
  assert.equal(lab.game.snapshot().run.moves, 0, "a new run starts counting again");
  assert.equal(lab.game.handle(predict(true)), null, "the prediction was already made on this mission");
  assert.equal(lab.game.snapshot().progress.correctPredictions, 0);
  lab.game.handle(move);
  lab.watch();
  const better = lab.game.handle(solve);
  assert.equal(better?.stars, 3);
  assert.equal(better?.xp, 20);
  assert.equal(lab.game.snapshot().progress.missions.ramp.stars, 3);
  assert.equal(totalStars(lab.game.snapshot().progress), 3);
});

test("ranks grow with XP and the bar fills towards the next one", () => {
  assert.equal(RANKS.length, 6);
  assert.deepEqual(rankFor(0), { rank: RANKS[0], level: 1, next: RANKS[1], fraction: 0 });
  assert.equal(rankFor(59).rank.name, "Lab Rookie");
  assert.equal(rankFor(60).rank.name, "Tinkerer");
  assert.equal(rankFor(105).fraction, 0.5);
  const top = rankFor(5000);
  assert.equal(top.rank.name, "Professor");
  assert.equal(top.next, null);
  assert.equal(top.fraction, 1);
});

test("badges: own question, follow-up (paid once per mission), and five missions solved", () => {
  const lab = gameOn({ value: "2026-03-02" });
  const { game } = lab;
  const own = ownMissionId("  Why do skydivers stop speeding up? ");
  assert.equal(own, "own:why-do-skydivers-stop-speeding-up-");
  game.handle(start(own, true));
  assert.deepEqual(game.handle(built)?.badges.map((badge) => badge.id), ["inventor"]);
  game.handle(start(own, true));
  assert.equal(game.handle(built), null, "asking the same question again is not a new invention");
  assert.equal(game.snapshot().progress.ownMissions, 1);

  const followUp = game.handle({ type: "followUpAsked" });
  assert.equal(followUp?.xp, 5);
  assert.deepEqual(followUp?.badges.map((badge) => badge.id), ["remixer"]);
  assert.equal(game.handle({ type: "followUpAsked" }), null, "the second follow-up on a mission earns nothing");

  let last: Reward | null = null;
  for (const mission of MISSIONS.slice(0, 5)) last = play(lab, mission.id);
  assert.equal(missionsDone(game.snapshot().progress), 5);
  assert.ok(last?.badges.some((badge) => badge.id === "lab-regular"));
  assert.equal(nextMission(game.snapshot().progress)?.id, MISSIONS[5].id, "the map suggests the first unsolved mission");
  assert.equal(new Set(BADGES.map((badge) => badge.id)).size, BADGES.length);
});

test("a day streak grows on consecutive days and starts again after a gap", () => {
  const day = { value: "2026-03-02" };
  const { game } = gameOn(day);
  game.handle(start("pendulum"));
  assert.equal(game.snapshot().progress.streak, 1);
  game.handle(predict(true));
  assert.equal(game.snapshot().progress.streak, 1, "the same day counts once");
  day.value = "2026-03-03";
  game.handle(start("ramp"));
  day.value = "2026-03-04";
  const third = game.handle(start("launch"));
  assert.equal(game.snapshot().progress.streak, 3);
  assert.deepEqual(third?.badges.map((badge) => badge.id), ["on-a-roll"]);
  day.value = "2026-03-09";
  game.handle(start("spring"));
  assert.equal(game.snapshot().progress.streak, 1);
});

test("progress persists: a new game on the same storage carries on, and bad data is a fresh start", () => {
  const saved = new Map<string, string>();
  const storage = { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => void saved.set(key, value) };
  const day = { value: "2026-03-02" };

  const first = gameOn(day, new LocalStorageProgressStore(storage));
  play(first, "pendulum");

  const second = gameOn(day, new LocalStorageProgressStore(storage)).game;
  assert.deepEqual(second.snapshot().progress, first.game.snapshot().progress);
  assert.equal(second.snapshot().progress.xp, 135);
  assert.equal(second.snapshot().run.id, null, "the run is not saved, only the progress");

  saved.set("simulation-lab.progress.v1", "{not json");
  assert.deepEqual(new LocalStorageProgressStore(storage).load(), emptyProgress());
  const blocked = { getItem: () => null, setItem: () => { throw new Error("quota"); } };
  assert.doesNotThrow(() => gameOn(day, new LocalStorageProgressStore(blocked)).game.handle(start("ramp")));
});

test("every recorded experiment is a named mission, and its prediction and challenge carry a hint", () => {
  assert.equal(MISSIONS.length, 12);
  for (const mission of MISSIONS) {
    assert.notEqual(mission.name, mission.recording.question, mission.id);
    assert.match(mission.recording.program, /PredictionCard\(.*\$guess, ".+"\)/, `${mission.id}: prediction hint`);
    assert.match(mission.recording.program, /Challenge\(.*\d, ".+"\)/, `${mission.id}: challenge hint`);
  }
});

test("a remix is summed up from what changed: a changed value, an added part, or nothing", async () => {
  const { mergeStatements } = await import("@openuidev/lang-core");
  const { ProgramDiff } = await import("../src/lab/stream/ProgramDiff");
  const pendulum = MISSIONS[0].recording;

  const moon = new ProgramDiff(pendulum.program, mergeStatements(pendulum.program, pendulum.followUps[0].patch));
  assert.equal(moon.summary, "Remix applied: gravity is now 1.62 m/s²");
  assert.deepEqual(moon.labels, ["World"]);

  const withSwitch = mergeStatements(pendulum.program, `$onMoon = true\nworld = World([bob, rope], $onMoon ? 1.62 : 9.8, 6, 3.6)\nmoonToggle = Toggle("On the Moon", $onMoon)\nroot = Experiment("x", [world, moonToggle])`);
  const applied = new ProgramDiff(pendulum.program, withSwitch);
  assert.equal(applied.summary, "Remix applied: gravity is now 1.62 m/s² · new switch: On the Moon (on)");
  assert.deepEqual(applied.labels, ["World", "On the Moon"]);
  const offered = new ProgramDiff(pendulum.program, withSwitch.replace("$onMoon = true", "$onMoon = false"));
  assert.equal(offered.summary, "Remix applied: new switch: On the Moon (off)", "a switch left off is reported as off, and gravity is not claimed");

  const longer = new ProgramDiff(pendulum.program, mergeStatements(pendulum.program, "$length = 3"));
  assert.equal(longer.summary, "Remix applied: Length of the rope is now 3 m");
  const launch = MISSIONS[2].recording;
  assert.match(new ProgramDiff(launch.program, mergeStatements(launch.program, launch.followUps[0].patch)).summary, /added: fence/);

  const same = new ProgramDiff(pendulum.program, mergeStatements(pendulum.program, "world = World([bob, rope], 9.8, 6, 3.6)"));
  assert.equal(same.isEmpty, true);
  assert.match(same.summary, /Nothing changed/);
});

test("a remix keeps the mission where it was, and its change reaches the experiment while the controls are locked", async () => {
  const { LabEngine } = await import("../src/lab/physics/LabEngine");
  const lab = gameOn({ value: "2026-03-02" });
  const { game, states, watch } = lab;
  game.handle(start("pendulum"));
  game.handle(ready);

  // Before predicting: the controls are locked, yet the remixed gravity is what the engine runs with.
  const engine = new LabEngine();
  const things = [
    { kind: "ball" as const, id: "bob", mass: 1, radius: 0.1, x: 0, y: 0, friction: 0, bounciness: 0, vx: 0, vy: 0, along: 0 },
    { kind: "rope" as const, id: "rope", body: "bob", anchorX: 3, anchorY: 3.4, length: 1.6, startAngle: 15 },
  ];
  engine.load(things, 9.8);
  game.handle({ type: "followUpAsked" });
  engine.load(things, 1.62);
  assert.equal(engine.currentGravity, 1.62);
  assert.deepEqual(states(), ["current", "locked", "locked", "locked"], "a remix does not unlock anything");

  game.handle(predict(true));
  game.handle(move);
  watch();
  game.handle(solve);
  const before = structuredClone(game.snapshot());
  // The remix adds a switch, so the experiment reports its shape again.
  game.handle({ ...ready, controls: [...labels.controls, "On the Moon"] });
  game.handle({ type: "followUpAsked" });
  const after = game.snapshot();
  assert.deepEqual(states(), ["done", "done", "done", "done"]);
  assert.deepEqual({ ...after.run, shape: null }, { ...before.run, shape: null }, "prediction, moves, stars and XP of the run are untouched");
  assert.equal(after.progress.missions.pendulum.stars, 3);
});

test("an own mission counts only once it is built: a refused or failed one earns no XP and no badge", () => {
  const day = { value: "2026-12-18" };
  const { game } = gameOn(day);
  const rewards: Reward[] = [];
  game.onReward((reward) => rewards.push(reward));

  // Sent, then refused by the safety check or failed: nothing is recorded or paid.
  assert.equal(game.handle(start(ownMissionId("how do i make a bomb"), true)), null);
  assert.equal(game.snapshot().run.id, ownMissionId("how do i make a bomb"), "the run still shows the question being built");
  const untouched = game.snapshot().progress;
  assert.equal(untouched.xp, 0);
  assert.equal(untouched.ownMissions, 0);
  assert.deepEqual(untouched.badges, []);
  assert.deepEqual(untouched.missions, {});
  assert.deepEqual(rewards, []);

  // A built one still earns the Inventor badge, once.
  game.handle(start(ownMissionId("why is the sky blue"), true));
  const reward = game.handle(built);
  assert.deepEqual(reward?.badges.map((badge) => badge.id), ["inventor"]);
  assert.equal(game.snapshot().progress.ownMissions, 1);
  assert.ok(game.snapshot().progress.xp > 0);
  game.handle(start(ownMissionId("why is the sky blue"), true));
  assert.equal(game.handle(built), null, "the same question again pays nothing");
  assert.equal(game.snapshot().progress.ownMissions, 1);

  // A curated mission never needs missionBuilt, and missionBuilt does nothing there.
  game.handle(start("pendulum"));
  assert.ok(game.snapshot().progress.missions.pendulum);
  assert.equal(game.handle(built), null);
});

test("a replay from 1 to 3 stars shares the mission's total XP, on the banner and the map card alike", () => {
  const lab = gameOn({ value: "2026-03-02" });
  play(lab, "rabbits", { moves: 9 });
  const replay = play(lab, "rabbits", { moves: 1 });
  assert.equal(replay?.xp, 20, "the replay itself pays only the 2 new stars");
  const { run, progress } = lab.game.snapshot();
  // 25 for a right first prediction, 30 + 10 for the 1-star solve, 20 for the 2 new stars: 85.
  assert.equal(Achievements.ofRun(run, progress)?.xp, 85);
  assert.deepEqual(Achievements.ofRun(run, progress), Achievements.ofProgress("rabbits", progress));
});
