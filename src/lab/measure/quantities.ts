import type { BodySample } from "../physics/things";
import { PeriodDetector } from "./PeriodDetector";
import type { ReactionStats } from "./ReactionTimer";
import type { SpreadSample } from "../spread/SpreadNetwork";

/** One look at the running simulation. `body` is null when the body does not exist (yet). */
export interface Reading {
  time: number;
  gravity: number;
  body: BodySample | null;
  /** From a ReactionTest instead of a World: its results so far. */
  reaction?: ReactionStats | null;
  /** From a Spread instead of a World: how far the news has got. */
  spread?: SpreadSample | null;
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
    if (this.peak === null || time < this.lastTime) this.peak = heightOf(body);
    this.lastTime = time;
    this.peak = Math.max(this.peak, heightOf(body));
    return this.peak;
  }

  reset(): void {}
}

/** Trips round the planet since the start, in either direction (null outside a planet World). */
class Orbits implements Quantity {
  measure({ body }: Reading): number | null {
    return body?.around === undefined ? null : Math.abs(body.around) / (2 * Math.PI);
  }

  reset(): void {}
}

/** One of a ReactionTest's results (null outside a ReactionTest). */
class ReactionStat implements Quantity {
  constructor(private readonly key: keyof ReactionStats) {}

  measure({ reaction }: Reading): number | null {
    return reaction ? reaction[this.key] : null;
  }

  reset(): void {}
}

/** How far news has spread over a Spread's map (null outside a Spread). */
class SpreadStat implements Quantity {
  constructor(private readonly read: (spread: SpreadSample, time: number) => number | null) {}

  measure({ spread, time }: Reading): number | null {
    return spread ? this.read(spread, time) : null;
  }

  reset(): void {}
}

const speedOf = (body: BodySample) => Math.hypot(body.vx, body.vy);
/** Height above the ground: above a planet's surface in a planet World, above y = 0 otherwise. */
const heightOf = (body: BodySample) => body.altitude ?? body.y;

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
  "altitude",
  "orbits",
  "reactionTime",
  "averageReaction",
  "reactionRounds",
  "reached",
  "spreadTime",
  "allReached",
  "reachedByDeadline",
] as const;
export type QuantityName = (typeof QUANTITY_NAMES)[number];

export const QUANTITIES: Record<QuantityName, { unit: string; create: () => Quantity }> = {
  time: { unit: "s", create: () => new ElapsedTime() },
  speed: { unit: "m/s", create: () => new InstantQuantity(speedOf) },
  height: { unit: "m", create: () => new InstantQuantity(heightOf) },
  distance: { unit: "m", create: () => new Distance() },
  kineticEnergy: { unit: "J", create: () => new InstantQuantity((body) => 0.5 * body.mass * speedOf(body) ** 2) },
  potentialEnergy: { unit: "J", create: () => new InstantQuantity((body, gravity) => body.mass * gravity * body.y) },
  period: { unit: "s", create: () => new Period() },
  maxHeight: { unit: "m", create: () => new MaxHeight() },
  fuel: { unit: "kg", create: () => new InstantQuantity((body) => body.fuel ?? 0) },
  altitude: { unit: "m", create: () => new InstantQuantity(heightOf) },
  orbits: { unit: "orbits", create: () => new Orbits() },
  reactionTime: { unit: "ms", create: () => new ReactionStat("last") },
  averageReaction: { unit: "ms", create: () => new ReactionStat("average") },
  reactionRounds: { unit: "rounds", create: () => new ReactionStat("rounds") },
  reached: { unit: "places", create: () => new SpreadStat((spread) => spread.reached) },
  spreadTime: { unit: "days", create: () => new SpreadStat((_, time) => time) },
  allReached: { unit: "days", create: () => new SpreadStat((spread) => spread.allReachedAt) },
  reachedByDeadline: { unit: "places", create: () => new SpreadStat((spread) => spread.reachedByDeadline) },
};
