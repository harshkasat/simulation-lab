import Matter from "matter-js";
import { CoulombFriction } from "./CoulombFriction";
import { OrbitSystem } from "./OrbitSystem";
import {
  fuelLeft,
  ROCKET_HEIGHT,
  ROCKET_WIDTH,
  structureKey,
  type BodySample,
  type BodySpec,
  type RocketSpec,
  type RopeSpec,
  type SpringSpec,
  type SurfaceSpec,
  type ThingSpec,
} from "./things";

/** Matter works in pixels with y pointing down; the lab works in metres with y pointing up. */
const PX = 100;
const STEP_SECONDS = 1 / 240;
/** Longest stretch of time one advance() will simulate, so a background tab does not fast-forward. */
const MAX_ADVANCE_SECONDS = 0.1;
const SURFACE_THICKNESS = 0.1;

export type LoadResult = "rebuilt" | "tuned" | "unchanged";

interface Vec {
  x: number;
  y: number;
}

/** The top face of a surface: where it starts, which way it runs, and which way is "off" it. */
interface SurfaceTop {
  start: Vec;
  along: Vec;
  normal: Vec;
  /** Radians, anticlockwise. */
  tilt: number;
}

const radians = (degrees: number) => (degrees * Math.PI) / 180;
const unit = (x: number, y: number): Vec => {
  const length = Math.hypot(x, y) || 1e-6;
  return { x: x / length, y: y / length };
};
const toMatter = (point: Vec): Vec => ({ x: point.x * PX, y: -point.y * PX });

/** Where a ramp's top end is and how its surface runs. Also used to draw it. */
export function rampTop(ramp: { x: number; y: number; length: number; angle: number }): SurfaceTop {
  const angle = radians(ramp.angle);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    start: { x: ramp.x - ramp.length * cos, y: ramp.y + ramp.length * sin },
    along: { x: cos, y: -sin },
    normal: { x: sin, y: cos },
    tilt: -angle,
  };
}

function surfaceTop(surface: SurfaceSpec): SurfaceTop {
  if (surface.kind === "ramp") return rampTop(surface);
  const start =
    surface.kind === "ground"
      ? { x: 0, y: surface.y }
      : { x: surface.x - surface.width / 2, y: surface.y + surface.height / 2 };
  return { start, along: { x: 1, y: 0 }, normal: { x: 0, y: 1 }, tilt: 0 };
}

/**
 * The physics of one World: builds Matter bodies from thing specs, steps them at a fixed rate,
 * and reports body states in SI units.
 */
export class LabEngine {
  private engine = Matter.Engine.create();
  private friction = new CoulombFriction(PX);
  private things: ThingSpec[] = [];
  private gravity = 9.8;
  private readonly bodies = new Map<string, Matter.Body>();
  private pendingSeconds = 0;
  private elapsedSeconds = 0;
  /** Set when the World has a Planet: then the planet's pull moves the free bodies, not Matter. */
  private orbit: OrbitSystem | null = null;

  /** Simulated seconds since the experiment (re)started. */
  get time(): number {
    return this.elapsedSeconds;
  }

  get currentGravity(): number {
    return this.gravity;
  }

  get currentThings(): readonly ThingSpec[] {
    return this.things;
  }

  /** The planet's gravity, when the World has a Planet. */
  get planetGravity(): OrbitSystem | null {
    return this.orbit;
  }

  /**
   * Take a new description of the world. Live props (mass, friction, bounciness, rope length,
   * spring settings, gravity) are applied to the running simulation; any other change restarts it.
   */
  load(things: ThingSpec[], gravity: number): LoadResult {
    const changed = gravity !== this.gravity || JSON.stringify(things) !== JSON.stringify(this.things);
    // A rocket that has already flown would not show a new gravity: launch it again.
    const relaunch = gravity !== this.gravity && things.some((thing) => thing.kind === "rocket");
    const sameStructure = !relaunch && structureKey(things) === structureKey(this.things);
    const previous = this.things;
    this.things = things;
    this.gravity = gravity;
    if (!sameStructure) {
      this.rebuild();
      return "rebuilt";
    }
    if (!changed) return "unchanged";
    this.tune(previous);
    return "tuned";
  }

  /** Put everything back to its start state. */
  reset(): void {
    this.rebuild();
  }

  /** Move the simulation forward by real elapsed seconds, in fixed steps. */
  advance(seconds: number): void {
    this.pendingSeconds += Math.min(seconds, MAX_ADVANCE_SECONDS);
    while (this.pendingSeconds >= STEP_SECONDS) {
      this.pendingSeconds -= STEP_SECONDS;
      this.step();
    }
  }

  sample(id: string): BodySample | null {
    if (this.orbit) return this.orbit.sample(id);
    const body = this.bodies.get(id);
    if (!body) return null;
    const velocity = Matter.Body.getVelocity(body); // pixels per 1/60 s
    const rocket = this.things.find((thing): thing is RocketSpec => thing.kind === "rocket" && thing.id === id);
    const fuel = rocket ? fuelLeft(rocket, this.elapsedSeconds) : undefined;
    return {
      ...(rocket ? { fuel, thrust: fuel ? rocket.thrust : 0 } : {}),
      x: body.position.x / PX,
      // A rocket's height is read at its base, so it is 0 on the ground.
      y: -body.position.y / PX - (rocket ? ROCKET_HEIGHT / 2 : 0),
      vx: (velocity.x * 60) / PX,
      vy: (-velocity.y * 60) / PX,
      mass: body.mass,
      angle: -body.angle,
    };
  }

  private step(): void {
    if (this.orbit) {
      this.orbit.step(STEP_SECONDS);
      this.elapsedSeconds += STEP_SECONDS;
      return;
    }
    this.friction.apply(this.engine, this.gravity, STEP_SECONDS);
    for (const thing of this.things) {
      if (thing.kind === "spring") this.pullSpring(thing);
      if (thing.kind === "rocket") this.burn(thing);
    }
    Matter.Engine.update(this.engine, STEP_SECONDS * 1000);
    for (const thing of this.things) {
      if (thing.kind === "rope") this.holdRope(thing);
    }
    this.elapsedSeconds += STEP_SECONDS;
  }

  /**
   * Keep a roped body exactly `length` from its anchor. After Matter has moved the body, put it
   * back on the circle and turn its velocity to run along the circle, keeping the speed it had
   * along the circle before the move. Using the speed from before the move is what conserves
   * energy; Matter's own rigid link (and the naive "drop the outward speed") loses about half a
   * pendulum's energy in 20 s.
   *
   * ponytail: a rigid link, so the rope also pushes (it never goes slack). Fine for pendulums.
   */
  private holdRope(rope: RopeSpec): void {
    const body = this.bodies.get(rope.body);
    if (!body) return;
    const anchor = toMatter({ x: rope.anchorX, y: rope.anchorY });
    // Matter keeps the position from before its move; its types do not list the field.
    const previous = (body as Matter.Body & { positionPrev: Vec }).positionPrev;
    const before = unit(previous.x - anchor.x, previous.y - anchor.y);
    const after = unit(body.position.x - anchor.x, body.position.y - anchor.y);
    const velocity = Matter.Body.getVelocity(body);
    // The direction along the circle is the outward direction turned a quarter turn.
    const speedAlongCircle = velocity.x * -before.y + velocity.y * before.x;
    Matter.Body.setPosition(body, {
      x: anchor.x + after.x * rope.length * PX,
      y: anchor.y + after.y * rope.length * PX,
    });
    Matter.Body.setVelocity(body, { x: speedAlongCircle * -after.y, y: speedAlongCircle * after.x });
  }

  /** Slide a roped body along its rope to a new length, keeping its velocity. */
  private resizeRope(rope: RopeSpec): void {
    const body = this.bodies.get(rope.body);
    if (!body) return;
    const anchor = toMatter({ x: rope.anchorX, y: rope.anchorY });
    const out = unit(body.position.x - anchor.x, body.position.y - anchor.y);
    Matter.Body.setPosition(body, {
      x: anchor.x + out.x * rope.length * PX,
      y: anchor.y + out.y * rope.length * PX,
    });
  }

  /**
   * One step of a rocket's engine: while fuel remains, push up with the thrust and take the burnt
   * fuel off the rocket's mass. With thrust below weight the ground simply keeps holding it up.
   */
  private burn(rocket: RocketSpec): void {
    const body = this.bodies.get(rocket.id);
    if (!body) return;
    const fuel = fuelLeft(rocket, this.elapsedSeconds);
    const mass = rocket.dryMass + fuel;
    if (body.mass !== mass) Matter.Body.setMass(body, mass);
    if (fuel > 0) Matter.Body.applyForce(body, body.position, { x: 0, y: -rocket.thrust * PX * 1e-6 });
  }

  /** Hooke's law, applied as a force so the stiffness is a real N/m value. */
  private pullSpring(spring: SpringSpec): void {
    const body = this.bodies.get(spring.body);
    if (!body) return;
    const anchor = toMatter({ x: spring.anchorX, y: spring.anchorY });
    const dx = body.position.x - anchor.x;
    const dy = body.position.y - anchor.y;
    const length = Math.hypot(dx, dy) || 1e-6;
    const stretchMetres = length / PX - spring.restLength;
    const force = -spring.stiffness * stretchMetres * PX * 1e-6;
    Matter.Body.applyForce(body, body.position, { x: (dx / length) * force, y: (dy / length) * force });
  }

  private rebuild(): void {
    this.engine = Matter.Engine.create();
    this.friction = new CoulombFriction(PX);
    this.bodies.clear();
    this.pendingSeconds = 0;
    this.elapsedSeconds = 0;
    this.applyGravity();
    // ponytail: a planet World runs only planet gravity (no surfaces, ropes or rockets); mixing both needs a combined integrator.
    const planet = this.things.find((thing) => thing.kind === "planet");
    this.orbit = planet ? new OrbitSystem(planet, this.things) : null;
    if (this.orbit) return;

    const surfaces = new Map<string, SurfaceSpec>();
    for (const thing of this.things) {
      if (thing.kind === "ground" || thing.kind === "ramp" || thing.kind === "wall") {
        surfaces.set(thing.id, thing);
        Matter.Composite.add(this.engine.world, this.createSurface(thing));
      }
    }
    for (const thing of this.things) {
      if (thing.kind === "ball" || thing.kind === "block" || thing.kind === "rocket") {
        const body = this.createBody(thing, thing.on ? surfaces.get(thing.on) : undefined);
        this.bodies.set(thing.id, body);
        Matter.Composite.add(this.engine.world, body);
      }
    }
    for (const thing of this.things) {
      if (thing.kind === "rope") this.attachRope(thing);
    }
  }

  /** Apply live props to the running simulation. `previous` is the same list before the change. */
  private tune(previous: ThingSpec[]): void {
    this.applyGravity();
    if (this.orbit) return;
    this.things.forEach((thing, index) => {
      if (thing.kind === "ball" || thing.kind === "block") {
        const body = this.bodies.get(thing.id);
        if (!body) return;
        this.resize(body, previous[index] as BodySpec, thing);
        this.applyMaterial(body, thing);
      } else if (thing.kind === "rope") {
        this.resizeRope(thing);
      }
    });
  }

  /** Grow or shrink a running body to its new size, keeping it sitting on whatever holds it up. */
  private resize(body: Matter.Body, before: BodySpec, after: BodySpec): void {
    const [widthBefore, heightBefore] = before.kind === "ball" ? [before.radius, before.radius] : [before.width, before.height];
    const [width, height] = after.kind === "ball" ? [after.radius, after.radius] : [after.width, after.height];
    if (width === widthBefore && height === heightBefore) return;

    // Matter scales along the world's axes, so turn the body upright first.
    const angle = body.angle;
    Matter.Body.setAngle(body, 0);
    Matter.Body.scale(body, width / widthBefore, height / heightBefore);
    Matter.Body.setAngle(body, angle);

    // A bigger body would sink into its support: move its centre out by what its underside grew.
    const up = this.supportNormal(body);
    if (!up) return;
    const growth = (after.kind === "ball" ? height - heightBefore : (height - heightBefore) / 2) * PX;
    Matter.Body.setPosition(body, { x: body.position.x + up.x * growth, y: body.position.y + up.y * growth });
  }

  /** The direction away from the fixed surface the body is resting on, if it is resting on one. */
  private supportNormal(body: Matter.Body): Vec | null {
    for (const pair of this.engine.pairs.list) {
      if (!pair.isActive || (pair.bodyA !== body && pair.bodyB !== body)) continue;
      const other = pair.bodyA === body ? pair.bodyB : pair.bodyA;
      // Matter's normal points from bodyB to bodyA; "up" is towards -y.
      const side = pair.bodyA === body ? 1 : -1;
      const normal = { x: pair.collision.normal.x * side, y: pair.collision.normal.y * side };
      if (other.isStatic && normal.y < 0) return normal;
    }
    return null;
  }

  private applyGravity(): void {
    this.engine.gravity.x = 0;
    this.engine.gravity.y = this.gravity;
    this.engine.gravity.scale = PX * 1e-6; // m/s² to pixels/ms²
  }

  private createSurface(surface: SurfaceSpec): Matter.Body {
    const options = { isStatic: true, friction: 1, restitution: 0 };
    if (surface.kind === "wall") {
      const centre = toMatter(surface);
      return Matter.Bodies.rectangle(centre.x, centre.y, surface.width * PX, surface.height * PX, options);
    }
    // Ground and ramps are slabs lying just under their top face.
    const top = surfaceTop(surface);
    const length = surface.kind === "ramp" ? surface.length : 2000;
    const thickness = surface.kind === "ramp" ? SURFACE_THICKNESS : 10;
    const middle = surface.kind === "ramp" ? length / 2 : 0;
    const centre = toMatter({
      x: top.start.x + top.along.x * middle - (top.normal.x * thickness) / 2,
      y: top.start.y + top.along.y * middle - (top.normal.y * thickness) / 2,
    });
    return Matter.Bodies.rectangle(centre.x, centre.y, length * PX, thickness * PX, {
      ...options,
      angle: -top.tilt,
    });
  }

  private createBody(spec: BodySpec | RocketSpec, restingOn?: SurfaceSpec): Matter.Body {
    const halfAlong = spec.kind === "ball" ? spec.radius : (spec.kind === "rocket" ? ROCKET_WIDTH : spec.width) / 2;
    const halfUp = spec.kind === "ball" ? spec.radius : (spec.kind === "rocket" ? ROCKET_HEIGHT : spec.height) / 2;
    let centre: Vec = { x: spec.x, y: spec.y };
    let tilt = 0;
    if (restingOn) {
      const top = surfaceTop(restingOn);
      const distance = spec.along + halfAlong;
      centre = {
        x: top.start.x + top.along.x * distance + top.normal.x * halfUp,
        y: top.start.y + top.along.y * distance + top.normal.y * halfUp,
      };
      tilt = top.tilt;
    }
    const at = toMatter(centre);
    const options = { frictionAir: 0, angle: -tilt };
    if (spec.kind === "rocket") {
      // Upright and never turning: infinite inertia locks the rotation.
      const rocket = Matter.Bodies.rectangle(at.x, at.y, ROCKET_WIDTH * PX, ROCKET_HEIGHT * PX, { frictionAir: 0, friction: 1, restitution: 0, inertia: Infinity });
      Matter.Body.setMass(rocket, spec.dryMass + spec.fuelMass);
      return rocket;
    }
    const body =
      spec.kind === "ball"
        ? Matter.Bodies.circle(at.x, at.y, spec.radius * PX, options)
        : // Blocks slide under CoulombFriction instead of Matter's friction.
          Matter.Bodies.rectangle(at.x, at.y, spec.width * PX, spec.height * PX, {
            ...options,
            friction: 0,
            frictionStatic: 0,
          });
    this.applyMaterial(body, spec);
    Matter.Body.setVelocity(body, { x: (spec.vx * PX) / 60, y: (-spec.vy * PX) / 60 });
    return body;
  }

  private applyMaterial(body: Matter.Body, spec: BodySpec): void {
    if (spec.mass > 0 && body.mass !== spec.mass) Matter.Body.setMass(body, spec.mass);
    body.restitution = Math.min(Math.max(spec.bounciness, 0), 1);
    // ponytail: balls keep Matter's contact friction so they roll; only blocks get textbook friction.
    if (spec.kind === "ball") body.friction = Math.max(0, spec.friction);
    else this.friction.setCoefficient(body, spec.friction);
  }

  /** A rope places its body: hanging `length` below the anchor, swung out by startAngle. */
  private attachRope(rope: RopeSpec): void {
    const body = this.bodies.get(rope.body);
    if (!body) return;
    const swing = radians(rope.startAngle);
    Matter.Body.setPosition(
      body,
      toMatter({
        x: rope.anchorX + rope.length * Math.sin(swing),
        y: rope.anchorY - rope.length * Math.cos(swing),
      }),
    );
  }
}
