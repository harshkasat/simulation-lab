import type { Progress } from "./progress";

export interface Rank {
  name: string;
  /** XP needed to reach this rank. */
  xp: number;
}

/** The lab ranks, lowest first. */
export const RANKS: Rank[] = [
  { name: "Lab Rookie", xp: 0 },
  { name: "Tinkerer", xp: 60 },
  { name: "Experimenter", xp: 150 },
  { name: "Investigator", xp: 300 },
  { name: "Senior Scientist", xp: 500 },
  { name: "Professor", xp: 750 },
];

export interface RankStanding {
  rank: Rank;
  /** 1 for the first rank. */
  level: number;
  next: Rank | null;
  /** How far towards the next rank, 0 to 1 (1 at the top rank). */
  fraction: number;
}

export function rankFor(xp: number): RankStanding {
  const index = RANKS.findLastIndex((rank) => xp >= rank.xp);
  const rank = RANKS[Math.max(index, 0)];
  const next = RANKS[index + 1] ?? null;
  return { rank, level: Math.max(index, 0) + 1, next, fraction: next ? (xp - rank.xp) / (next.xp - rank.xp) : 1 };
}

export const totalStars = (progress: Progress) => Object.values(progress.missions).reduce((sum, mission) => sum + mission.stars, 0);

export const missionsDone = (progress: Progress) => Object.values(progress.missions).filter((mission) => mission.stars > 0).length;

export interface Badge {
  id: string;
  name: string;
  /** How to earn it, in the student's words. */
  how: string;
  /** Bonus XP paid when it is earned, so achievements push the rank forward. */
  xp: number;
  earned(progress: Progress): boolean;
}

/** Badges for specific feats. Each one is decided from the progress alone, so adding one is one entry. */
export const BADGES: Badge[] = [
  { id: "sharp-guess", name: "Sharp Guess", how: "Get a prediction right first time", xp: 20, earned: (p) => p.correctPredictions >= 1 },
  { id: "bullseye", name: "Bullseye", how: "Solve a challenge with three stars", xp: 30, earned: (p) => Object.values(p.missions).some((m) => m.stars === 3) },
  { id: "inventor", name: "Inventor", how: "Invent a mission with your own question", xp: 20, earned: (p) => p.ownMissions >= 1 },
  { id: "remixer", name: "Remixer", how: "Change a lab with a follow-up question", xp: 10, earned: (p) => p.followUps >= 1 },
  { id: "lab-regular", name: "Lab Regular", how: "Solve five missions", xp: 50, earned: (p) => missionsDone(p) >= 5 },
  { id: "on-a-roll", name: "On a Roll", how: "Play three days in a row", xp: 30, earned: (p) => p.streak >= 3 },
  { id: "daily-habit", name: "Daily Habit", how: "Finish the mission of the day three days in a row", xp: 40, earned: (p) => p.dailyStreak >= 3 },
  { id: "week-of-wonder", name: "Week of Wonder", how: "Finish the mission of the day seven days in a row", xp: 100, earned: (p) => p.dailyStreak >= 7 },
];
