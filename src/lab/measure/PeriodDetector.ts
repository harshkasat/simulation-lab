/**
 * Measures the period of an oscillating signal (one that swings above and below zero) from the
 * times it crosses zero going upwards. Feed it samples in time order.
 */
export class PeriodDetector {
  /** A swing must dip this far below zero, as a fraction of the biggest value seen, to count. */
  private static readonly NOISE_FRACTION = 0.05;

  private previous: { time: number; value: number } | null = null;
  private largest = 0;
  private dippedBelowZero = false;
  private lastCrossing: number | null = null;
  private latestPeriod: number | null = null;

  /** Seconds for one full cycle, or null until two upward crossings have been seen. */
  get period(): number | null {
    return this.latestPeriod;
  }

  push(time: number, value: number): void {
    const previous = this.previous;
    this.previous = { time, value };
    this.largest = Math.max(this.largest, Math.abs(value));
    if (value < -this.largest * PeriodDetector.NOISE_FRACTION) this.dippedBelowZero = true;
    if (!previous || !this.dippedBelowZero || previous.value >= 0 || value < 0) return;

    // Estimate the exact crossing time on the straight line between the two samples.
    const crossing = previous.time + ((time - previous.time) * -previous.value) / (value - previous.value);
    if (this.lastCrossing !== null) this.latestPeriod = crossing - this.lastCrossing;
    this.lastCrossing = crossing;
    this.dippedBelowZero = false;
  }

  reset(): void {
    this.previous = null;
    this.largest = 0;
    this.dippedBelowZero = false;
    this.lastCrossing = null;
    this.latestPeriod = null;
  }
}
