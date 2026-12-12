import Matter from "matter-js";

/**
 * Textbook sliding friction (force = coefficient x normal force) for blocks on fixed surfaces.
 * Matter's own friction slows a body by a fixed amount per step whatever the gravity or slope,
 * so it cannot reproduce a = g (sin angle - mu cos angle). Blocks therefore get zero Matter
 * friction and this class pushes back along the surface before every step.
 *
 * ponytail: the force acts at the block's centre and only against fixed surfaces, so blocks
 * never tip and block-on-block contact is frictionless. Apply it at the contact point when an
 * experiment needs tipping or stacked blocks.
 */
export class CoulombFriction {
  private readonly coefficients = new Map<Matter.Body, number>();

  constructor(private readonly pixelsPerMetre: number) {}

  setCoefficient(body: Matter.Body, coefficient: number): void {
    this.coefficients.set(body, Math.max(0, coefficient));
  }

  /** Call before each engine step. gravity in m/s², stepSeconds in s. */
  apply(engine: Matter.Engine, gravity: number, stepSeconds: number): void {
    const handled = new Set<Matter.Body>();
    for (const pair of engine.pairs.list) {
      if (!pair.isActive) continue;
      const block = this.coefficients.has(pair.bodyA) ? pair.bodyA : pair.bodyB;
      const surface = block === pair.bodyA ? pair.bodyB : pair.bodyA;
      const coefficient = this.coefficients.get(block);
      if (coefficient === undefined || !surface.isStatic || handled.has(block)) continue;

      // Matter's normal points from bodyB to bodyA; turn it to point from the surface to the block.
      const side = block === pair.bodyA ? 1 : -1;
      const normalX = pair.collision.normal.x * side;
      const normalY = pair.collision.normal.y * side;
      // Gravity pulls along +y in Matter, so this is positive only when the surface is underneath.
      const pressing = -normalY * gravity;
      if (pressing <= 0) continue;
      handled.add(block);

      const alongX = -normalY;
      const alongY = normalX;
      const velocity = Matter.Body.getVelocity(block);
      const slideSpeed = ((velocity.x * alongX + velocity.y * alongY) * 60) / this.pixelsPerMetre;
      // The speed along the surface after this step if there were no friction.
      const freeSpeed = slideSpeed + gravity * alongY * stepSeconds;
      const mostSpeedRemoved = coefficient * pressing * stepSeconds;
      const acceleration =
        Math.abs(freeSpeed) <= mostSpeedRemoved
          ? -freeSpeed / stepSeconds // enough grip to hold the block still
          : -Math.sign(freeSpeed) * coefficient * pressing;

      const force = block.mass * acceleration * this.pixelsPerMetre * 1e-6;
      Matter.Body.applyForce(block, block.position, { x: alongX * force, y: alongY * force });
    }
  }
}
