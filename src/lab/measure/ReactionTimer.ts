/**
 * idle: no run yet. waiting: the target is hidden for a random wait. go: the target is showing.
 * early: the last tap came before the target (a retry, not a score). scored: a round was timed.
 * done: the run has all its rounds.
 */
export type ReactionPhase = "idle" | "waiting" | "go" | "early" | "scored" | "done";

/** One run of rounds, all taken with the distraction on or all with it off. */
export interface ReactionRun {
  distracted: boolean;
  rounds: number;
  /** Reaction times in ms, one per scored round. */
  times: number[];
}

/** What instruments read from a reaction test. Times in ms. */
export interface ReactionStats {
  /** The latest scored round. */
  last: number | null;
  /** The average of the latest finished run. */
  average: number | null;
  /** Rounds scored in the current run. */
  rounds: number;
}

export interface ReactionSettings {
  rounds: number;
  /** The random wait before the target shows, in seconds. */
  minWait: number;
  maxWait: number;
  distracted: boolean;
}

export const averageOf = (times: number[]) => (times.length ? times.reduce((sum, time) => sum + time, 0) / times.length : null);

/**
 * A reaction-time test with no screen: it runs the rounds, times each tap from the moment the
 * target showed, and treats a tap before the target as a retry. Clock (ms) and dice are injected.
 */
export class ReactionTimer {
  phase: ReactionPhase = "idle";
  readonly runs: ReactionRun[] = [];
  private settings: ReactionSettings = { rounds: 5, minWait: 1, maxWait: 3, distracted: false };
  private shownAt = 0;
  private startedAt: number | null = null;

  constructor(
    private readonly clock: () => number,
    private readonly random: () => number = Math.random,
  ) {}

  /** Begins a new run. Returns how long to wait (ms) before calling show(). */
  start(settings: ReactionSettings): number {
    this.settings = settings;
    this.runs.push({ distracted: settings.distracted, rounds: settings.rounds, times: [] });
    this.startedAt ??= this.clock();
    return this.arm();
  }

  /** Hides the target for the next round (after a score or an early tap). Returns the wait in ms. */
  arm(): number {
    this.phase = "waiting";
    const { minWait, maxWait } = this.settings;
    return (minWait + this.random() * Math.max(0, maxWait - minWait)) * 1000;
  }

  /** The wait is over: the target shows now. */
  show(): void {
    if (this.phase !== "waiting") return;
    this.phase = "go";
    this.shownAt = this.clock();
  }

  /** A tap at time `at` (ms, same clock). Early taps are retries; taps between rounds are ignored. */
  tap(at = this.clock()): "early" | "scored" | "ignored" {
    if (this.phase === "waiting") {
      this.phase = "early";
      return "early";
    }
    const run = this.current;
    if (this.phase !== "go" || !run) return "ignored";
    run.times.push(Math.max(0, at - this.shownAt));
    this.phase = run.times.length >= run.rounds ? "done" : "scored";
    return "scored";
  }

  /** Stops an unfinished run and forgets it. */
  cancel(): void {
    if (this.current && this.phase !== "done") this.runs.pop();
    this.phase = this.runs.length ? "done" : "idle";
  }

  /** The run in progress, or the last one. */
  get current(): ReactionRun | undefined {
    return this.runs[this.runs.length - 1];
  }

  /** Seconds since the first run started. */
  get elapsed(): number {
    return this.startedAt === null ? 0 : (this.clock() - this.startedAt) / 1000;
  }

  get stats(): ReactionStats {
    const finished = this.runs.filter((run) => run.times.length >= run.rounds);
    const last = this.runs.flatMap((run) => run.times).at(-1) ?? null;
    return {
      last,
      average: averageOf(finished.at(-1)?.times ?? []),
      rounds: this.phase === "idle" ? 0 : (this.current?.times.length ?? 0),
    };
  }
}
