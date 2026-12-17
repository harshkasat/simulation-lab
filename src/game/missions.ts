import { recordings, type Recording } from "../lab/recordings";
import type { Progress } from "./progress";

export type Difficulty = "Easy" | "Medium" | "Tricky" | "Hard";

/** The school subject a mission belongs to: the tabs on the mission map. */
export const SUBJECTS = ["physics", "finance", "history", "geography", "psychology"] as const;
export type Subject = (typeof SUBJECTS)[number];

/** A curated mission: a recorded experiment with a name and a place on the map. */
export interface Mission {
  id: string;
  name: string;
  topic: string;
  difficulty: Difficulty;
  subject: Subject;
  recording: Recording;
}

const DETAILS: Record<string, { name: string; topic: string; difficulty: Difficulty; subject: Subject }> = {
  pendulum: { name: "The Heavy Pendulum", topic: "Swinging", difficulty: "Easy", subject: "physics" },
  ramp: { name: "Slippery Slope", topic: "Friction", difficulty: "Easy", subject: "physics" },
  launch: { name: "Sky High", topic: "Throwing", difficulty: "Medium", subject: "physics" },
  collision: { name: "Smash Up", topic: "Collisions", difficulty: "Tricky", subject: "physics" },
  spring: { name: "Boing!", topic: "Springs", difficulty: "Medium", subject: "physics" },
  interest: { name: "Money Machine", topic: "Money maths", difficulty: "Medium", subject: "finance" },
  rocket: { name: "Lift-Off", topic: "Rockets", difficulty: "Medium", subject: "physics" },
  orbit: { name: "Into Orbit", topic: "Orbits", difficulty: "Hard", subject: "physics" },
  lemonade: { name: "Lemonade Stand", topic: "Prices and profit", difficulty: "Easy", subject: "finance" },
  rabbits: { name: "Rabbit Island", topic: "Populations", difficulty: "Medium", subject: "geography" },
  reaction: { name: "How Fast Is Your Brain?", topic: "Reaction time", difficulty: "Easy", subject: "psychology" },
  news: { name: "Pass It On", topic: "News before phones", difficulty: "Easy", subject: "history" },
};

/** The mission map, in playing order. A recording with no details still appears, under its question. */
export const MISSIONS: Mission[] = recordings.map((recording) => ({
  id: recording.id,
  ...(DETAILS[recording.id] ?? { name: recording.question, topic: "Science", difficulty: "Medium" as const, subject: "physics" as const }),
  recording,
}));

/** The missions shown under one subject tab of the map ("all" shows every mission). */
export const missionsIn = (subject: Subject | "all", missions: Mission[] = MISSIONS) =>
  subject === "all" ? missions : missions.filter((mission) => mission.subject === subject);

/** The first mission whose challenge is not solved yet: the one to suggest next. */
export function nextMission(progress: Progress, after?: string): Mission | undefined {
  const open = MISSIONS.filter((mission) => mission.id !== after && !(progress.missions[mission.id]?.stars > 0));
  const later = open.find((mission) => MISSIONS.indexOf(mission) > MISSIONS.findIndex((m) => m.id === after));
  return later ?? open[0];
}

/** A stable id for a mission the student invented, so its rewards are not paid twice. */
export const ownMissionId = (question: string) => `own:${question.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 80)}`;
