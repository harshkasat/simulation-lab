import type { MissionSteps, MissionView, Step } from "../lab/parts/mission";
import type { ScoringRules } from "./scoring";

/** Which steps a mission has, and the labels a hint can name. */
export interface MissionShape {
  prediction: boolean;
  challenge: boolean;
  controls: string[];
  meters: string[];
}

/** The mission being played right now. */
export interface MissionRun {
  id: string | null;
  /** The student typed the question and a model wrote the mission. */
  own: boolean;
  /** Null until the experiment has fully arrived; until then every step is assumed to exist. */
  shape: MissionShape | null;
  predicted: boolean;
  moves: number;
  /** A control was changed and the result watched for a few seconds. */
  tested: boolean;
  hintUsed: boolean;
  solved: boolean;
  /** The student asked for the answer instead of solving the challenge. */
  revealed: boolean;
  /** 0 until the challenge is solved. */
  stars: number;
  predictionXp: number | null;
  challengeXp: number | null;
}

export const idleRun = (id: string | null = null, own = false): MissionRun => ({
  id,
  own,
  shape: null,
  predicted: false,
  moves: 0,
  tested: false,
  hintUsed: false,
  solved: false,
  revealed: false,
  stars: 0,
  predictionXp: null,
  challengeXp: null,
});

const step = (present: boolean, unlocked: boolean, done: boolean, note: string): Step => {
  if (!present) return { state: "skipped", note: "" };
  if (!unlocked) return { state: "locked", note };
  return { state: done ? "done" : "current", note: "" };
};

/**
 * The unlock rules: Predict, then Experiment, then Challenge, then Learn, one at a time.
 * A step the mission does not have is skipped, so a mission with a part missing can still be finished.
 */
export function stepsOf(run: MissionRun): MissionSteps {
  const hasPrediction = run.shape?.prediction ?? true;
  const hasControls = run.shape ? run.shape.controls.length > 0 : true;
  const hasChallenge = run.shape?.challenge ?? true;
  const predicted = run.predicted || !hasPrediction;
  const tested = run.tested || !hasControls;
  const challenged = run.solved || run.revealed || !hasChallenge;
  return {
    predict: step(hasPrediction, true, run.predicted, ""),
    experiment: step(hasControls, predicted, run.tested, "Make your prediction to unlock the controls."),
    challenge: step(
      hasChallenge,
      predicted && tested,
      run.solved || run.revealed,
      predicted ? "Change a control and watch what happens to unlock the challenge." : "Make your prediction first.",
    ),
    learn: step(
      true,
      predicted && tested && challenged,
      true,
      predicted && tested && hasChallenge ? "Solve the challenge to unlock the answer." : "Finish the steps above to unlock the answer.",
    ),
  };
}

/** Nobody gets stuck: a mission a model wrote may be impossible, and anyone may give up after enough moves. */
export function canReveal(run: MissionRun, rules: ScoringRules): boolean {
  return stepsOf(run).challenge.state === "current" && (run.own || run.moves >= rules.stuckMoves);
}

const quoted = (labels: string[]) => labels.map((label) => `"${label}"`).join(" or ");

/** A nudge for a wrong prediction when the mission's author wrote none: what to try and what to watch, never the answer. */
export function predictionHint(shape: MissionShape | null): string {
  const control = shape?.controls[0];
  const meter = shape?.meters[0];
  if (!control) return "Run the experiment and watch closely.";
  return meter ? `Move ${quoted([control])} and keep an eye on "${meter}".` : `Move ${quoted([control])} and watch what changes.`;
}

/** Which control to try for the challenge, when the mission's author did not say. */
export function challengeHint(shape: MissionShape | null): string {
  const controls = shape?.controls ?? [];
  const meter = shape?.meters[0];
  if (controls.length === 0) return "Watch the reading and press Restart to try again.";
  const watch = meter ? ` and watch "${meter}"` : "";
  return controls.length === 1 ? `Use ${quoted(controls)}${watch}.` : `Change one control at a time (${quoted(controls.slice(0, 3))})${watch}.`;
}

/** Everything the cards show, worked out from the run and the rules. */
export function missionView(run: MissionRun, rules: ScoringRules): MissionView {
  return {
    steps: stepsOf(run),
    moves: run.moves,
    stars: run.stars,
    starRule: rules.starRule,
    predictionXp: run.predictionXp,
    challengeXp: run.challengeXp,
    predictionHint: predictionHint(run.shape),
    challengeHint: challengeHint(run.shape),
    hintUsed: run.hintUsed,
    hintCost: rules.hintCost,
    canReveal: canReveal(run, rules),
    revealed: run.revealed,
  };
}
