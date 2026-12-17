import type { ScoringRules } from "./scoring";

/** What a student has done on one mission, kept so nothing is rewarded twice. */
export interface MissionRecord {
  predicted: boolean;
  /** Best stars for the challenge; 0 means not solved yet. */
  stars: number;
  followedUp: boolean;
  /** XP from this mission's prediction and challenge; missing in saves made before it was kept. */
  xp?: number;
}

/** XP a mission has paid so far. Saves from before it was kept get the least the rules paid for what the record shows. */
export function missionXp(record: MissionRecord, rules: ScoringRules): number {
  return record.xp ?? (record.stars > 0 ? rules.challenge(record.stars, 0) : 0) + (record.predicted ? rules.prediction(false) : 0);
}

/** Everything the game remembers about one student. */
export interface Progress {
  xp: number;
  missions: Record<string, MissionRecord>;
  correctPredictions: number;
  ownMissions: number;
  followUps: number;
  /** Ids of earned badges, oldest first. */
  badges: string[];
  streak: number;
  /** The last day the student played, as YYYY-MM-DD in local time. */
  lastDay: string | null;
  /** Missions of the day finished on consecutive days, as of lastDailyDay. */
  dailyStreak: number;
  /** The last day the mission of the day was finished, as YYYY-MM-DD in local time. */
  lastDailyDay: string | null;
}

export function emptyProgress(): Progress {
  return { xp: 0, missions: {}, correctPredictions: 0, ownMissions: 0, followUps: 0, badges: [], streak: 0, lastDay: null, dailyStreak: 0, lastDailyDay: null };
}

/** Where progress is kept between visits. */
export interface ProgressStore {
  load(): Progress;
  save(progress: Progress): void;
}

/** Keeps progress for as long as the page (or a test) lives. */
export class MemoryProgressStore implements ProgressStore {
  constructor(private progress: Progress = emptyProgress()) {}

  load(): Progress {
    return structuredClone(this.progress);
  }

  save(progress: Progress): void {
    this.progress = structuredClone(progress);
  }
}

/** Keeps progress in the browser. Anything unreadable counts as a fresh start. */
export class LocalStorageProgressStore implements ProgressStore {
  constructor(
    private readonly storage: Pick<Storage, "getItem" | "setItem">,
    private readonly key = "simulation-lab.progress.v1",
  ) {}

  load(): Progress {
    try {
      const saved: unknown = JSON.parse(this.storage.getItem(this.key) ?? "null");
      if (!saved || typeof saved !== "object" || typeof (saved as Progress).xp !== "number") return emptyProgress();
      return { ...emptyProgress(), ...(saved as Progress) };
    } catch {
      return emptyProgress();
    }
  }

  save(progress: Progress): void {
    try {
      this.storage.setItem(this.key, JSON.stringify(progress));
    } catch {
      // Storage is full or blocked: the game goes on, it is just not saved.
    }
  }
}

/** The browser's store, or memory where there is no usable localStorage (server render, private mode). */
export function browserProgressStore(): ProgressStore {
  try {
    if (typeof window !== "undefined") return new LocalStorageProgressStore(window.localStorage);
  } catch {
    // Reading window.localStorage can throw when storage is blocked.
  }
  return new MemoryProgressStore();
}
