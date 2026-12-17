import assert from "node:assert/strict";
import { test } from "node:test";
import { BADGES } from "../src/game/catalogue";
import { dailyDone, dailyMission, liveDailyStreak, msUntilNextDaily } from "../src/game/daily";
import { LabGame } from "../src/game/LabGame";
import { MISSIONS } from "../src/game/missions";
import { MemoryProgressStore } from "../src/game/progress";
import { StandardScoring } from "../src/game/scoring";

const at = (day: string, time = "12:00:00") => new Date(`${day}T${time}`);
const seven = ["a", "b", "c", "d", "e", "f", "g"];
const eight = [...seven, "h"];

test("the mission of the day: the same all day, the next one tomorrow, for any number of missions", () => {
  for (const missions of [seven, eight]) {
    assert.equal(dailyMission(at("2026-12-18", "00:00:01"), missions), dailyMission(at("2026-12-18", "23:59:59"), missions), "the same all day");
    const week = Array.from({ length: missions.length }, (_, i) => dailyMission(new Date(2026, 11, 18 + i), missions));
    assert.equal(new Set(week).size, missions.length, "every mission comes up once before any repeats");
    for (let i = 1; i < week.length; i++) assert.equal(missions.indexOf(week[i]!), (missions.indexOf(week[i - 1]!) + 1) % missions.length, "rotates in map order");
  }
  // Across a month, a year end and a summer-time switch (Europe and the US both change clocks in March).
  for (const [before, after] of [["2026-01-31", "2026-02-01"], ["2026-12-31", "2027-01-01"], ["2027-03-27", "2027-03-28"], ["2027-03-13", "2027-03-14"]]) {
    assert.equal(eight.indexOf(dailyMission(at(after), eight)!), (eight.indexOf(dailyMission(at(before), eight)!) + 1) % 8, `${before} to ${after}`);
  }
  assert.equal(dailyMission(at("2026-12-18"), []), undefined);
  assert.ok(MISSIONS.includes(dailyMission(at("2026-12-18"), MISSIONS)!), "works with the real curated missions, however many there are");
});

test("the countdown runs to the next local midnight", () => {
  assert.equal(msUntilNextDaily(at("2026-12-18", "23:59:00")), 60_000);
  assert.equal(msUntilNextDaily(at("2026-12-18", "00:00:00")), 86_400_000);
});

/** A game on a day the test sets, where the mission of the day is always "ramp". */
function dailyGame(day: { value: string }) {
  const timers: (() => void)[] = [];
  const game = new LabGame(new MemoryProgressStore(), new StandardScoring(), () => at(day.value), (_ms, done) => void timers.push(done), () => "ramp");
  const finish = (id: string, how: "solve" | "reveal" = "solve") => {
    game.handle({ type: "missionStarted", id, own: false });
    game.handle({ type: "predictionAnswered", correct: true });
    const moves = how === "solve" ? 1 : new StandardScoring().stuckMoves;
    for (let i = 0; i < moves; i++) game.handle({ type: "controlMoved" });
    timers.splice(0).forEach((done) => done());
    return game.handle(how === "solve" ? { type: "challengeSolved" } : { type: "answerRevealed" });
  };
  return { game, finish, progress: () => game.snapshot().progress };
}

test("finishing the mission of the day pays a bonus once a day, by solving it or by asking for the answer", () => {
  const day = { value: "2026-12-18" };
  const { finish, progress } = dailyGame(day);

  assert.equal(finish("pendulum")?.daily, 0, "another mission pays no daily bonus");
  assert.equal(dailyDone(progress(), at(day.value)), false);

  const xpBefore = progress().xp;
  const solved = finish("ramp");
  assert.equal(solved?.daily, 25);
  assert.equal(solved?.xp, 60, "the challenge XP is unchanged; the bonus is on top");
  assert.equal(progress().xp, xpBefore + 25 /* prediction */ + 60 + 25 + solved!.badges.reduce((sum, badge) => sum + badge.xp, 0));
  assert.equal(dailyDone(progress(), at(day.value)), true);

  assert.equal(finish("ramp")?.daily ?? 0, 0, "a replay the same day pays no second bonus");
  assert.equal(progress().dailyStreak, 1);

  day.value = "2026-12-19";
  const revealed = finish("ramp", "reveal");
  assert.equal(revealed?.daily, 25, "the stuck path finishes the daily too");
  assert.equal(revealed?.title, "Mission of the day done!");
  assert.equal(progress().dailyStreak, 2);
});

test("the daily streak counts consecutive days, and a missed day breaks it", () => {
  const day = { value: "2026-12-30" };
  const { finish, progress } = dailyGame(day);
  const earned: string[] = [];
  for (const date of ["2026-12-30", "2026-12-31", "2027-01-01"]) {
    day.value = date;
    earned.push(...(finish("ramp")?.badges.map((badge) => badge.id) ?? []));
  }
  assert.equal(progress().dailyStreak, 3, "across a year end");
  assert.ok(earned.includes("daily-habit"));
  assert.equal(liveDailyStreak(progress(), at("2027-01-01")), 3, "today");
  assert.equal(liveDailyStreak(progress(), at("2027-01-02")), 3, "tomorrow it is still alive, waiting for today's");
  assert.equal(liveDailyStreak(progress(), at("2027-01-03")), 0, "a missed day shows as broken");

  day.value = "2027-01-03";
  finish("ramp");
  assert.equal(progress().dailyStreak, 1, "and starts again");
});

test("daily streak badges: three days and seven days, each paying XP once", () => {
  const day = { value: "2026-12-01" };
  const { finish, progress } = dailyGame(day);
  for (let date = 1; date <= 7; date++) {
    day.value = `2026-12-0${date}`;
    finish("ramp");
  }
  assert.equal(progress().dailyStreak, 7);
  assert.deepEqual(progress().badges.filter((id) => id.startsWith("daily") || id === "week-of-wonder"), ["daily-habit", "week-of-wonder"]);
  const badge = (id: string) => BADGES.find((b) => b.id === id)!;
  assert.ok(badge("daily-habit").xp > 0 && badge("week-of-wonder").xp > badge("daily-habit").xp);
});
