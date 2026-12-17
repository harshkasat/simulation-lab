import type { LabEvent, MissionSteps } from "../lab/parts/mission";
import { BADGES, rankFor, type Badge, type Rank } from "./catalogue";
import { dailyMission, dayOf, nextStreak } from "./daily";
import { MISSIONS } from "./missions";
import { emptyProgress, missionXp, type Progress, type ProgressStore } from "./progress";
import { StandardScoring, type ScoringRules } from "./scoring";
import { canReveal, idleRun, stepsOf, type MissionRun } from "./steps";

/** Everything the game hears: what the lab parts report, plus what the page knows. */
export type GameEvent =
  | LabEvent
  /** own: the student typed the question and a model builds the mission. */
  | { type: "missionStarted"; id: string; own: boolean }
  /** An own mission's answer arrived whole: only now does it count (a refused or failed one never does). */
  | { type: "missionBuilt" }
  | { type: "followUpAsked" };

/** Something the student just earned, ready to show. */
export interface Reward {
  title: string;
  /** XP for the deed itself; each badge adds its own bonus on top. */
  xp: number;
  /** Bonus XP for finishing the mission of the day; 0 for any other reward. */
  daily: number;
  /** Stars for a solved challenge; 0 for any other reward. */
  stars: number;
  badges: Badge[];
  /** The new rank, when this reward reached one. */
  rank: Rank | null;
  /** A big moment (a right prediction, a solved challenge): worth confetti. */
  celebrate: boolean;
}

export interface GameSnapshot {
  progress: Progress;
  run: MissionRun;
  steps: MissionSteps;
}

const snapshotOf = (progress: Progress, run: MissionRun): GameSnapshot => ({ progress, run, steps: stepsOf(run) });

/** The state before anything is loaded: what the server renders, so the first browser render matches it. */
export const EMPTY_SNAPSHOT: GameSnapshot = snapshotOf(emptyProgress(), idleRun());

/**
 * One student's game: events come in, steps unlock, rewards go out, progress is saved through the
 * store. It knows nothing about React, the physics or how a part is drawn.
 */
export class LabGame {
  private current: GameSnapshot;
  /** Counts missions started, so a timer from an earlier mission cannot touch this one. */
  private serial = 0;
  private readonly listeners = new Set<() => void>();
  private readonly rewardListeners = new Set<(reward: Reward) => void>();

  constructor(
    private readonly store: ProgressStore,
    readonly rules: ScoringRules = new StandardScoring(),
    private readonly now: () => Date = () => new Date(),
    /** Calls `done` after `ms`. Tests pass their own, to move time by hand. */
    private readonly wait: (ms: number, done: () => void) => void = (ms, done) => void setTimeout(done, ms),
    /** The id of the mission of the day on a date. Tests pass their own, so the real rotation does not touch them. */
    private readonly dailyOf: (date: Date) => string | null = (date) => dailyMission(date, MISSIONS)?.id ?? null,
  ) {
    this.current = snapshotOf(store.load(), idleRun());
  }

  /** The latest state. The same object until something changes. */
  readonly snapshot = (): GameSnapshot => this.current;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  onReward(listener: (reward: Reward) => void): () => void {
    this.rewardListeners.add(listener);
    return () => this.rewardListeners.delete(listener);
  }

  readonly handle = (event: GameEvent): Reward | null => {
    const before = this.current.progress;
    const progress = structuredClone(before);
    let run = { ...this.current.run };
    let title = "";
    let xp = 0;
    let stars = 0;
    let celebrate = false;
    /** The challenge was solved or its answer shown: the mission is finished. */
    let finished = false;

    if (event.type === "missionStarted") {
      this.serial += 1;
      run = idleRun(event.id, event.own);
      // An own mission is only shown as started; it is recorded and rewarded at missionBuilt.
      if (event.own) {
        this.current = snapshotOf(before, run);
        this.notify();
        return null;
      }
      progress.missions[event.id] ??= { predicted: false, stars: 0, followedUp: false };
    } else if (event.type === "missionBuilt") {
      if (!run.own || !run.id) return null;
      if (!progress.missions[run.id]) {
        progress.missions[run.id] = { predicted: false, stars: 0, followedUp: false };
        progress.ownMissions += 1;
      }
    } else {
      const mission = run.id ? progress.missions[run.id] : undefined;
      if (!mission) return null;
      const steps = this.current.steps;
      if (event.type === "missionReady") {
        run.shape = { prediction: event.prediction, challenge: event.challenge, controls: event.controls, meters: event.meters };
      } else if (event.type === "controlMoved") {
        // Controls stay shut until the prediction is in, and stop counting once the challenge is over.
        if (steps.experiment.state === "locked" || run.solved || run.revealed) return null;
        run.moves += 1;
        if (!run.tested) this.watchExperiment();
      } else if (event.type === "predictionAnswered") {
        if (run.predicted) return null;
        run.predicted = true;
        // Only the first prediction ever made on a mission scores: a replay already knows the answer.
        xp = mission.predicted ? 0 : this.rules.prediction(event.correct);
        if (!mission.predicted && event.correct) progress.correctPredictions += 1;
        mission.xp = missionXp(mission, this.rules) + xp;
        mission.predicted = true;
        run.predictionXp = xp;
        title = event.correct ? "Right first time!" : "Prediction made";
        celebrate = event.correct;
      } else if (event.type === "hintUsed") {
        if (steps.challenge.state !== "current" || run.hintUsed) return null;
        run.hintUsed = true;
      } else if (event.type === "challengeSolved") {
        if (steps.challenge.state !== "current") return null;
        stars = this.rules.stars(run.moves, run.hintUsed);
        xp = this.rules.challenge(stars, mission.stars);
        mission.xp = missionXp(mission, this.rules) + xp;
        mission.stars = Math.max(mission.stars, stars);
        run.solved = true;
        run.stars = stars;
        run.challengeXp = xp;
        title = "Challenge solved!";
        celebrate = true;
        finished = true;
      } else if (event.type === "answerRevealed") {
        if (!canReveal(run, this.rules)) return null;
        run.revealed = true;
        finished = true;
      } else {
        progress.followUps += 1;
        xp = mission.followedUp ? 0 : this.rules.followUp();
        mission.followedUp = true;
        title = "Nice follow-up!";
      }
    }

    const today = this.now();
    const daily = finished ? this.payDaily(progress, run.id, today) : 0;
    progress.xp += xp + daily;
    this.countDay(progress, today);
    const badges = BADGES.filter((badge) => !progress.badges.includes(badge.id) && badge.earned(progress));
    progress.badges.push(...badges.map((badge) => badge.id));
    progress.xp += badges.reduce((bonus, badge) => bonus + badge.xp, 0);
    const standing = rankFor(progress.xp);
    const rank = standing.rank === rankFor(before.xp).rank ? null : standing.rank;

    this.current = snapshotOf(progress, run);
    this.store.save(progress);
    this.notify();

    if (xp === 0 && daily === 0 && stars === 0 && badges.length === 0 && !rank) return null;
    const reward: Reward = { title: title || (daily ? "Mission of the day done!" : "New badge!"), xp, daily, stars, badges, rank, celebrate };
    for (const listener of this.rewardListeners) listener(reward);
    return reward;
  };

  /** The Experiment step is done once a change has been watched for a few seconds. */
  private watchExperiment(): void {
    const serial = this.serial;
    this.wait(this.rules.observeMs, () => {
      if (serial !== this.serial || this.current.run.tested) return;
      this.current = snapshotOf(this.current.progress, { ...this.current.run, tested: true });
      this.notify();
    });
  }

  /** A day streak of days played: the day after the last one extends it, a gap starts it again. */
  private countDay(progress: Progress, today: Date): void {
    progress.streak = nextStreak(progress.streak, progress.lastDay, today);
    progress.lastDay = dayOf(today);
  }

  /** Finishing the mission of the day pays a bonus once a day and extends the daily streak. Returns the bonus. */
  private payDaily(progress: Progress, id: string | null, today: Date): number {
    if (!id || id !== this.dailyOf(today) || progress.lastDailyDay === dayOf(today)) return 0;
    progress.dailyStreak = nextStreak(progress.dailyStreak, progress.lastDailyDay, today);
    progress.lastDailyDay = dayOf(today);
    return this.rules.dailyBonus();
  }

  private notify(): void {
    for (const listener of this.listeners) listener();
  }
}
