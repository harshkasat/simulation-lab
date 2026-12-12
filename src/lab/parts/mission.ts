"use client";

import { createContext, useContext } from "react";

/** What the lab parts tell whoever is listening (the game layer). */
export type LabEvent =
  /** The experiment has fully arrived: which steps it has, and the labels a hint can name. */
  | { type: "missionReady"; prediction: boolean; challenge: boolean; controls: string[]; meters: string[] }
  | { type: "predictionAnswered"; correct: boolean }
  | { type: "controlMoved" }
  | { type: "challengeSolved" }
  | { type: "hintUsed" }
  | { type: "answerRevealed" };

/** locked: not yet reachable. current: the step to do now. done: finished. skipped: this mission has no such step. */
export type StepState = "locked" | "current" | "done" | "skipped";

export interface Step {
  state: StepState;
  /** While locked: one short line that says how to unlock it. */
  note: string;
}

/** The mission loop, one step at a time. */
export interface MissionSteps {
  predict: Step;
  experiment: Step;
  challenge: Step;
  learn: Step;
}

/** What the listener wants shown on the cards. Null when nobody is keeping score: then nothing is locked. */
export interface MissionView {
  steps: MissionSteps;
  /** Slider and toggle moves made so far in this mission. */
  moves: number;
  /** Stars earned for the challenge in this run; 0 until it is solved. */
  stars: number;
  /** One line that tells the student how stars are earned. */
  starRule: string;
  /** XP earned for the prediction and the challenge in this run; null until earned. */
  predictionXp: number | null;
  challengeXp: number | null;
  /** Nudges built from the experiment's own labels, used when the mission's author wrote none. */
  predictionHint: string;
  challengeHint: string;
  hintUsed: boolean;
  /** What asking for the challenge hint costs, in the student's words. */
  hintCost: string;
  /** The student may give up on the challenge and read the answer. */
  canReveal: boolean;
  revealed: boolean;
}

/** The small interface between the lab parts and a game: parts report, and show what comes back. */
export interface MissionBoard {
  report(event: LabEvent): void;
  view: MissionView | null;
}

const MissionContext = createContext<MissionBoard>({ report: () => {}, view: null });

export const MissionProvider = MissionContext.Provider;

export function useMission(): MissionBoard {
  return useContext(MissionContext);
}
