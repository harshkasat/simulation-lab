import type { Progress } from "./progress";

/** A date as YYYY-MM-DD in the visitor's local time. */
export const dayOf = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

const DAY_MS = 86_400_000;

const dayBefore = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate() - 1);

/** Whole local days since 1970-01-01: the same number all day, one more at each local midnight (summer time included). */
const dayNumber = (date: Date) => Math.round(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS);

/** The mission of the day: one a day, in map order, the same for every visitor on the same local date. */
export function dailyMission<T>(date: Date, missions: readonly T[]): T | undefined {
  return missions.length > 0 ? missions[dayNumber(date) % missions.length] : undefined;
}

/** Milliseconds until the next local midnight, when a new mission of the day starts. */
export function msUntilNextDaily(now: Date): number {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime();
}

/** A streak after one more active day: the same day keeps it, the next day extends it, a gap starts it again. */
export function nextStreak(streak: number, lastDay: string | null, today: Date): number {
  if (lastDay === dayOf(today)) return streak;
  return lastDay === dayOf(dayBefore(today)) ? streak + 1 : 1;
}

/** Whether today's mission of the day is done. */
export const dailyDone = (progress: Progress, today: Date) => progress.lastDailyDay === dayOf(today);

/** The daily streak as it stands today: alive while the last daily was today or yesterday, 0 once a day was missed. */
export function liveDailyStreak(progress: Progress, today: Date): number {
  const alive = progress.lastDailyDay === dayOf(today) || progress.lastDailyDay === dayOf(dayBefore(today));
  return alive ? progress.dailyStreak : 0;
}
