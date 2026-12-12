import type { BodySample } from "../physics/things";
import { PeriodDetector } from "./PeriodDetector";

/** One look at the running simulation. `body` is null when the body does not exist (yet). */
export interface Reading {
  time: number;
  gravity: number;
  body: BodySample | null;
}

/** Something an instrument can measure. Give it every reading in time order. */
export interface Quantity {
  /** The value now, or null when it cannot be told yet. */
  measure(reading: Reading): number | null;
  /** Forget what was seen so far (the experiment restarted or a setting changed). */
  reset(): void;
}

/** A quantity that depends only on the current reading. */
class InstantQuantity implements Quantity {
  constructor(private readonly formula: (body: BodySample, gravity: number) => number) {}

  measure({ body, gravity }: Reading): number | null {
    return body ? this.formula(body, gravity) : null;
  }

  reset(): void {}
}

class ElapsedTime implements Quantity {
  measure({ time }: Reading): number {
    return time;
  }

  reset(): void {}
}

/**
 * Time for one full back-and-forth, detected from the motion: the velocity changes sign at each
 * end of a swing, so its upward zero crossings are one period apart. It watches the direction
 * (sideways or up-down) in which the body moves more.
 */
class Period implements Quantity {
  private readonly sideways = new PeriodDetector();
  private readonly upDown = new PeriodDetector();
  private sidewaysMotion = 0;
  private upDownMotion = 0;

  measure({ time, body }: Reading): number | null {
    if (!body) return null;
    this.sideways.push(time, body.vx);
    this.upDown.push(time, body.vy);
    this.sidewaysMotion += body.vx * body.vx;
    this.upDownMotion += body.vy * body.vy;
    return (this.sidewaysMotion >= this.upDownMotion ? this.sideways : this.upDown).period;
  }

  reset(): void {
    this.sideways.reset();
    this.upDown.reset();
    this.sidewaysMotion = 0;
    this.upDownMotion = 0;
  }
}

/** How far sideways the body is from where it was when the experiment (re)started. */
class Distance implements Quantity {
  private origin: number | null = null;
  private lastTime = Infinity;

  measure({ time, body }: Reading): number | null {
    if (!body) return null;
    // Time jumping back means a restart: measure from the new start.
    if (this.origin === null || time < this.lastTime) this.origin = body.x;
    this.lastTime = time;
    return Math.abs(body.x - this.origin);
  }

  reset(): void {}
}

/** The highest the body has been since the experiment (re)started. */
class MaxHeight implements Quantity {
  private peak: number | null = null;
  private lastTime = Infinity;

  measure({ time, body }: Reading): number | null {
    if (!body) return null;
    // Time jumping back means a restart: the record starts again.
    if (this.peak === null || time < this.lastTime) this.peak = body.y;
    this.lastTime = time;
    this.peak = Math.max(this.peak, body.y);
    return this.peak;
  }

  reset(): void {}
}

const speedOf = (body: BodySample) => Math.hypot(body.vx, body.vy);

export const QUANTITY_NAMES = [
  "time",
  "speed",
  "height",
  "distance",
  "kineticEnergy",
  "potentialEnergy",
  "period",
  "maxHeight",
  "fuel",
] as const;
export type QuantityName = (typeof QUANTITY_NAMES)[number];

export const QUANTITIES: Record<QuantityName, { unit: string; create: () => Quantity }> = {
  time: { unit: "s", create: () => new ElapsedTime() },
  speed: { unit: "m/s", create: () => new InstantQuantity(speedOf) },
  height: { unit: "m", create: () => new InstantQuantity((body) => body.y) },
  distance: { unit: "m", create: () => new Distance() },
  kineticEnergy: { unit: "J", create: () => new InstantQuantity((body) => 0.5 * body.mass * speedOf(body) ** 2) },
  potentialEnergy: { unit: "J", create: () => new InstantQuantity((body, gravity) => body.mass * gravity * body.y) },
  period: { unit: "s", create: () => new Period() },
  maxHeight: { unit: "m", create: () => new MaxHeight() },
  fuel: { unit: "kg", create: () => new InstantQuantity((body) => body.fuel ?? 0) },
};
