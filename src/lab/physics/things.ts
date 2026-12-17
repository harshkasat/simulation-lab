/**
 * Plain descriptions of the things in a World, in SI units: metres, kilograms, seconds, degrees.
 * x points right and y points up; (0, 0) is the bottom-left corner of the view.
 */

interface MovingThing {
  id: string;
  mass: number;
  x: number;
  y: number;
  friction: number;
  bounciness: number;
  vx: number;
  vy: number;
  /** Id of a Ground, Ramp or Wall the thing starts resting on. Overrides x and y. */
  on?: string;
  /** Metres from the surface's start (a ramp's top end) when `on` is set. */
  along: number;
}

export interface BallSpec extends MovingThing {
  kind: "ball";
  radius: number;
}

export interface BlockSpec extends MovingThing {
  kind: "block";
  width: number;
  height: number;
}

/**
 * A rocket standing upright. While fuel remains its engine pushes up with `thrust` newtons and the
 * fuel burns away at `burnRate` kg/s, so the rocket gets lighter as it climbs.
 */
export interface RocketSpec {
  kind: "rocket";
  id: string;
  /** Mass without fuel, in kg. */
  dryMass: number;
  fuelMass: number;
  thrust: number;
  burnRate: number;
  x: number;
  y: number;
  on?: string;
  along: number;
}

/** Every rocket is drawn and simulated at this size, in metres. */
export const ROCKET_WIDTH = 0.36;
export const ROCKET_HEIGHT = 1.2;

/** Fuel left (kg) in a rocket whose engine has burned for `seconds`. */
export function fuelLeft(rocket: RocketSpec, seconds: number): number {
  return Math.max(0, rocket.fuelMass - rocket.burnRate * seconds);
}

/**
 * A toy planet centred on (0, 0) of its World. Its gravity pulls every free body towards its centre
 * with strength PLANET_G x mass / distance², replacing the World's uniform gravity.
 */
export interface PlanetSpec {
  kind: "planet";
  id: string;
  mass: number;
  radius: number;
}

/**
 * A small craft launched from `height` m above the top of the planet at `speed` m/s, `angle` degrees
 * above sideways (0 = straight sideways, to the right).
 */
export interface SatelliteSpec {
  kind: "satellite";
  id: string;
  height: number;
  speed: number;
  angle: number;
  mass: number;
}

/**
 * The toy gravitational constant (the real one is 6.67e-11). It lets a planet a few metres wide pull
 * like the Earth: mass 245 and radius 5 give 9.8 m/s² at the surface.
 */
export const PLANET_G = 1;

export interface GroundSpec {
  kind: "ground";
  id: string;
  y: number;
}

/** A slope whose low end is at (x, y) and which rises to the left. */
export interface RampSpec {
  kind: "ramp";
  id: string;
  x: number;
  y: number;
  length: number;
  angle: number;
}

/** A fixed rectangle centred on (x, y). */
export interface WallSpec {
  kind: "wall";
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A fixed-length link from a fixed anchor to a body. It places its body: hanging, swung out by startAngle. */
export interface RopeSpec {
  kind: "rope";
  id: string;
  body: string;
  anchorX: number;
  anchorY: number;
  length: number;
  startAngle: number;
}

/** A Hooke spring (stiffness in N/m) from a fixed anchor to a body. */
export interface SpringSpec {
  kind: "spring";
  id: string;
  body: string;
  anchorX: number;
  anchorY: number;
  restLength: number;
  stiffness: number;
}

export type BodySpec = BallSpec | BlockSpec;
export type SurfaceSpec = GroundSpec | RampSpec | WallSpec;
export type ThingSpec = BodySpec | RocketSpec | SurfaceSpec | RopeSpec | SpringSpec | PlanetSpec | SatelliteSpec;

/** What an instrument reads from a body at one instant. */
export interface BodySample {
  x: number;
  y: number;
  vx: number;
  vy: number;
  mass: number;
  /** Radians, anticlockwise. */
  angle: number;
  /** In a World with a Planet: metres above its surface, and radians swept round its centre since the start. */
  altitude?: number;
  around?: number;
  /** Rockets only: fuel left in kg, and the engine's push right now in newtons (0 after burnout). */
  fuel?: number;
  thrust?: number;
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/**
 * The size a body gets when a program gives none: every body is made of the same stuff, so size
 * follows mass (twice the width means eight times the mass). The limits keep 0.1 kg visible and
 * 100 kg inside a normal world.
 */
export function ballRadiusFor(mass: number): number {
  return clamp(0.15 * Math.cbrt(mass), 0.08, 0.6);
}

/** The side of a block of the given mass, by the same rule as ballRadiusFor. */
export function blockSideFor(mass: number): number {
  return clamp(0.3 * Math.cbrt(mass), 0.14, 1.2);
}

/**
 * Props that can change while the simulation keeps running. A change to any other prop restarts
 * the experiment from its start state.
 */
const LIVE_PROPS: Record<ThingSpec["kind"], readonly string[]> = {
  ball: ["mass", "friction", "bounciness", "radius"],
  block: ["mass", "friction", "bounciness", "width", "height"],
  // Any change to a rocket relaunches it: a new thrust is only worth seeing from the pad.
  rocket: [],
  ground: [],
  ramp: [],
  wall: [],
  rope: ["length"],
  spring: ["restLength", "stiffness"],
  // A new planet or launch setting relaunches the satellite: an orbit only makes sense from its start.
  planet: [],
  satellite: [],
};

/** Two lists with the same key differ only in live props. */
export function structureKey(things: readonly ThingSpec[]): string {
  return JSON.stringify(
    things.map((thing) =>
      Object.fromEntries(Object.entries(thing).filter(([key]) => !LIVE_PROPS[thing.kind].includes(key))),
    ),
  );
}
