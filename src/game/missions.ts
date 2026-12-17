import { recordings, type Recording } from "../lab/recordings";
import type { Progress } from "./progress";

export type Difficulty = "Easy" | "Medium" | "Tricky" | "Hard";

/** A curated mission: a recorded experiment with a name and a place on the map. */
export interface Mission {
  id: string;
  name: string;
  topic: string;
  difficulty: Difficulty;
  recording: Recording;
}

const DETAILS: Record<string, { name: string; topic: string; difficulty: Difficulty }> = {
  pendulum: { name: "The Heavy Pendulum", topic: "Swinging", difficulty: "Easy" },
  ramp: { name: "Slippery Slope", topic: "Friction", difficulty: "Easy" },
  launch: { name: "Sky High", topic: "Throwing", difficulty: "Medium" },
  collision: { name: "Smash Up", topic: "Collisions", difficulty: "Tricky" },
  spring: { name: "Boing!", topic: "Springs", difficulty: "Medium" },
  interest: { name: "Money Machine", topic: "Money maths", difficulty: "Medium" },
  rocket: { name: "Lift-Off", topic: "Rockets", difficulty: "Medium" },
  orbit: { name: "Into Orbit", topic: "Orbits", difficulty: "Hard" },
};

/** The mission map, in playing order. A recording with no details still appears, under its question. */
export const MISSIONS: Mission[] = recordings.map((recording) => ({
  id: recording.id,
  ...(DETAILS[recording.id] ?? { name: recording.question, topic: "Science", difficulty: "Medium" as const }),
  recording,
}));

/** The first mission whose challenge is not solved yet: the one to suggest next. */
export function nextMission(progress: Progress, after?: string): Mission | undefined {
  const open = MISSIONS.filter((mission) => mission.id !== after && !(progress.missions[mission.id]?.stars > 0));
  const later = open.find((mission) => MISSIONS.indexOf(mission) > MISSIONS.findIndex((m) => m.id === after));
  return later ?? open[0];
}

/** A stable id for a mission the student invented, so its rewards are not paid twice. */
export const ownMissionId = (question: string) => `own:${question.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 80)}`;
