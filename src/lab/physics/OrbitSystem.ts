import { PLANET_G, type BodySample, type PlanetSpec, type ThingSpec } from "./things";

/** One free body under the planet's pull: a point with a size, so it lands when its edge meets the ground. */
interface Orbiter {
  id: string;
  mass: number;
  /** Distance from its centre to its edge, in m. */
  size: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  ax: number;
  ay: number;
  /** Radians swept round the planet's centre since the start (unwrapped, anticlockwise positive). */
  around: number;
  landed: boolean;
}

/**
 * Inverse-square gravity of one planet, centred on (0, 0), acting on every free body in its World.
 * Integrated with velocity Verlet at the caller's fixed step, which keeps the energy of an orbit
 * steady over many turns (Euler would spiral outwards). A body that touches the planet stops on
 * its surface. Matter.js is not used here: its gravity is uniform.
 */
export class OrbitSystem {
  private readonly bodies = new Map<string, Orbiter>();
  private readonly gm: number;

  constructor(
    readonly planet: PlanetSpec,
    things: readonly ThingSpec[],
  ) {
    this.gm = PLANET_G * planet.mass;
    for (const thing of things) {
      const start = this.startOf(thing);
      if (!start) continue;
      const [ax, ay] = this.pull(start.x, start.y);
      this.bodies.set(thing.id, { ...start, ax, ay, around: 0, landed: false });
      this.landIfTouching(this.bodies.get(thing.id)!);
    }
  }

  /** The speed that keeps a body going round in a circle `distance` m from the centre: √(GM/r). */
  circularSpeed(distance: number): number {
    return Math.sqrt(this.gm / distance);
  }

  step(seconds: number): void {
    for (const body of this.bodies.values()) {
      if (body.landed) continue;
      const angleBefore = Math.atan2(body.y, body.x);
      body.x += body.vx * seconds + 0.5 * body.ax * seconds * seconds;
      body.y += body.vy * seconds + 0.5 * body.ay * seconds * seconds;
      const [ax, ay] = this.pull(body.x, body.y);
      body.vx += 0.5 * (body.ax + ax) * seconds;
      body.vy += 0.5 * (body.ay + ay) * seconds;
      body.ax = ax;
      body.ay = ay;
      // The swept angle, kept in (-π, π] per step so crossing the ±π line does not jump a whole turn.
      let swept = Math.atan2(body.y, body.x) - angleBefore;
      if (swept > Math.PI) swept -= 2 * Math.PI;
      if (swept < -Math.PI) swept += 2 * Math.PI;
      body.around += swept;
      this.landIfTouching(body);
    }
  }

  sample(id: string): BodySample | null {
    const body = this.bodies.get(id);
    if (!body) return null;
    return {
      x: body.x,
      y: body.y,
      vx: body.vx,
      vy: body.vy,
      mass: body.mass,
      // Pointing along its motion; a landed body points straight up from the ground.
      angle: body.landed ? Math.atan2(body.y, body.x) : Math.atan2(body.vy, body.vx),
      altitude: Math.hypot(body.x, body.y) - this.planet.radius - body.size,
      around: body.around,
    };
  }

  /** Total energy (kinetic + gravitational) per kg of one body: constant while it flies. */
  energyPerKg(id: string): number {
    const body = this.bodies.get(id)!;
    return 0.5 * (body.vx ** 2 + body.vy ** 2) - this.gm / Math.hypot(body.x, body.y);
  }

  private pull(x: number, y: number): [number, number] {
    const distance = Math.hypot(x, y) || 1e-9;
    const strength = -this.gm / (distance * distance * distance);
    return [x * strength, y * strength];
  }

  private landIfTouching(body: Orbiter): void {
    const distance = Math.hypot(body.x, body.y) || 1e-9;
    const ground = this.planet.radius + body.size;
    if (distance > ground) return;
    body.x = (body.x / distance) * ground;
    body.y = (body.y / distance) * ground;
    body.vx = body.vy = body.ax = body.ay = 0;
    body.landed = true;
  }

  /** Where a body starts. A satellite sits above the planet's top; a ball or block at its own x, y from the centre. */
  private startOf(thing: ThingSpec): Omit<Orbiter, "ax" | "ay" | "around" | "landed"> | null {
    if (thing.kind === "satellite") {
      const angle = (thing.angle * Math.PI) / 180;
      return {
        id: thing.id,
        mass: thing.mass,
        size: 0,
        x: 0,
        y: this.planet.radius + thing.height,
        vx: thing.speed * Math.cos(angle),
        vy: thing.speed * Math.sin(angle),
      };
    }
    if (thing.kind === "ball" || thing.kind === "block") {
      const size = thing.kind === "ball" ? thing.radius : Math.max(thing.width, thing.height) / 2;
      return { id: thing.id, mass: thing.mass, size, x: thing.x, y: thing.y, vx: thing.vx, vy: thing.vy };
    }
    return null;
  }
}
