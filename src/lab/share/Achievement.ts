import { BADGES, RANKS, rankFor, type Badge } from "../../game/catalogue";
import type { Reward } from "../../game/LabGame";
import { MISSIONS, type Mission } from "../../game/missions";
import { missionXp, type Progress } from "../../game/progress";
import { StandardScoring, type ScoringRules } from "../../game/scoring";
import type { MissionRun } from "../../game/steps";
import { LinkPreview } from "./LinkPreview";

export type AchievementKind = "mission" | "badge" | "rank";

/** Something a student earned, as a share link carries it. Every field comes from a catalogue or is a clamped number: never typed text. */
export interface Achievement {
  kind: AchievementKind;
  /** A curated mission id; null when the achievement happened outside one (or in the student's own mission). */
  mission: string | null;
  /** 0 to 3. */
  stars: number;
  /** XP earned on that mission. */
  xp: number;
  /** The student's rank name, from the rank list. */
  rank: string;
  /** For a badge: its id, from the badge list. */
  badge: string | null;
}

const VERSION = 1;
const MAX_CODE_CHARS = 300;
const MAX_XP = 9999;
const KINDS: readonly AchievementKind[] = ["mission", "badge", "rank"];

const clamp = (value: unknown, max: number): number | null =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(0, Math.round(value))) : null;

/**
 * The `<code>` in `/a/<code>`: base64url of a tiny versioned JSON payload. Decoding is strict: ids and the rank
 * must be in the real catalogues, numbers are clamped, and anything else is refused (the page shows the site card).
 */
export class AchievementCode {
  constructor(private readonly missions: Mission[] = MISSIONS) {}

  /** The code for an achievement, or null when it is not one the catalogues know (an own mission, say). */
  encode(achievement: Achievement): string | null {
    const valid = this.validate({ v: VERSION, k: achievement.kind, m: achievement.mission, s: achievement.stars, x: achievement.xp, r: achievement.rank, b: achievement.badge });
    if (!valid) return null;
    // Rebuilt from the checked fields only, so nothing else can ride along.
    const payload = { v: VERSION, k: valid.kind, m: valid.mission, s: valid.stars, x: valid.xp, r: valid.rank, b: valid.badge };
    return btoa(JSON.stringify(payload)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  /** The achievement a code carries, or null for anything tampered, oversized or unknown. */
  decode(code: string): Achievement | null {
    if (!code || code.length > MAX_CODE_CHARS || !/^[\w-]+$/.test(code)) return null;
    try {
      return this.validate(JSON.parse(atob(code.replace(/-/g, "+").replace(/_/g, "/"))));
    } catch {
      return null;
    }
  }

  missionFor(achievement: Achievement): Mission | undefined {
    return this.missions.find((mission) => mission.id === achievement.mission);
  }

  badgeFor(achievement: Achievement): Badge | undefined {
    return BADGES.find((badge) => badge.id === achievement.badge);
  }

  private validate(data: unknown): Achievement | null {
    if (typeof data !== "object" || data === null || Array.isArray(data)) return null;
    const { v, k, m, s, x, r, b } = data as Record<string, unknown>;
    if (v !== VERSION || !KINDS.includes(k as AchievementKind)) return null;
    const kind = k as AchievementKind;
    const mission = m == null ? null : this.missions.find((entry) => entry.id === m)?.id;
    const badge = b == null ? null : BADGES.find((entry) => entry.id === b)?.id;
    const rank = RANKS.find((entry) => entry.name === r)?.name;
    const stars = clamp(s ?? 0, 3);
    const xp = clamp(x ?? 0, MAX_XP);
    if (mission === undefined || badge === undefined || !rank || stars === null || xp === null) return null;
    if (kind === "mission" && !mission) return null;
    if (kind === "badge" && !badge) return null;
    return { kind, mission, stars, xp, rank, badge: kind === "badge" ? badge : null };
  }
}

/** Turns a moment of play into something to share, only when there is something real: a solve with stars, a badge, a new rank. */
export class Achievements {
  /** A solved curated mission, with all the XP it has paid (a replay pays only what is new); null for an own mission, a shown answer or an unfinished run. */
  static ofRun(run: MissionRun, progress: Progress, rules: ScoringRules = new StandardScoring()): Achievement | null {
    if (!run.solved || run.stars < 1 || !Achievements.curated(run.id)) return null;
    const record = progress.missions[run.id];
    const xp = record ? missionXp(record, rules) : Achievements.xpOf(run);
    return { kind: "mission", mission: run.id, stars: run.stars, xp, rank: rankFor(progress.xp).rank.name, badge: null };
  }

  /** A curated mission already solved, from saved progress (the map card, a reopened mission); null when it is not. */
  static ofProgress(missionId: string, progress: Progress, rules: ScoringRules = new StandardScoring()): Achievement | null {
    const record = progress.missions[missionId];
    if (!record || record.stars < 1 || !Achievements.curated(missionId)) return null;
    return { kind: "mission", mission: missionId, stars: record.stars, xp: missionXp(record, rules), rank: rankFor(progress.xp).rank.name, badge: null };
  }

  /** A new rank (the bigger news) or else the first new badge in a reward; null when it has neither. */
  static ofReward(reward: Reward, run: MissionRun, totalXp: number): Achievement | null {
    const badge = reward.badges[0];
    if (!reward.rank && !badge) return null;
    const mission = Achievements.curated(run.id) ? run.id : null;
    return { kind: reward.rank ? "rank" : "badge", mission, stars: run.stars, xp: Achievements.xpOf(run), rank: rankFor(totalXp).rank.name, badge: reward.rank ? null : badge.id };
  }

  /** A badge already on the trophy shelf. */
  static ofBadge(badgeId: string, totalXp: number): Achievement {
    return { kind: "badge", mission: null, stars: 0, xp: 0, rank: rankFor(totalXp).rank.name, badge: badgeId };
  }

  private static curated(id: string | null): id is string {
    return MISSIONS.some((mission) => mission.id === id);
  }

  private static xpOf(run: MissionRun): number {
    return (run.predictionXp ?? 0) + (run.challengeXp ?? 0);
  }
}

/** The post a "Share on X" tap opens in X's composer: short, positive brag text and the achievement link. */
export class XPost {
  static readonly intent = "https://x.com/intent/post";
  static readonly signature = "made with @openuidev #buildinpublic";

  constructor(private readonly codes = new AchievementCode()) {}

  text(achievement: Achievement): string {
    const mission = this.codes.missionFor(achievement);
    const brag =
      achievement.kind === "badge"
        ? `I earned the ${this.codes.badgeFor(achievement)?.name} badge in ${LinkPreview.product} 🏆 Can you get it too?`
        : achievement.kind === "rank"
          ? `I ranked up to ${achievement.rank} in ${LinkPreview.product} 🔬 Can you catch me?`
          : `I just got ${"⭐".repeat(achievement.stars)} on ${mission?.name} in ${LinkPreview.product} 🚀 Can you beat my score?`;
    return `${brag} ${XPost.signature}`;
  }

  /** The composer URL for an achievement shared from `origin`, or null when the achievement cannot be shared. */
  intentUrl(achievement: Achievement, origin: string): string | null {
    const code = this.codes.encode(achievement);
    if (!code) return null;
    const params = new URLSearchParams({ text: this.text(achievement), url: `${origin}${LinkPreview.achievementPath(code)}` });
    return `${XPost.intent}?${params}`;
  }
}
