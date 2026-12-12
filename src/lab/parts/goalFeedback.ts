import { formatValue } from "./bench";

/** "Warmer or colder" for a challenge: how the watched value stands against the goal, in words. */
export function goalFeedback(value: number | null, target: number, tolerance: number, unit = ""): string {
  if (value === null || !Number.isFinite(value)) return "Waiting for a reading…";
  const gap = Math.abs(value - target);
  const low = value < target;
  if (gap <= tolerance) return "On target!";
  if (gap <= tolerance * 3) return `So close! A touch ${low ? "higher" : "lower"}.`;
  const amount = `${formatValue(gap)}${unit ? ` ${unit}` : ""}`;
  return `${low ? "Too low" : "Too high"}: you need about ${amount} ${low ? "more" : "less"}.`;
}
