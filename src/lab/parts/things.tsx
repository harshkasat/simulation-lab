import { isElementNode } from "@openuidev/lang-core";
import { defineComponent } from "@openuidev/react-lang";
import { z } from "zod";
import { ballRadiusFor, blockSideFor, type ThingSpec } from "../physics/things";

/**
 * The things that can go inside a World. They draw nothing themselves: the World reads their
 * props and builds the simulation from them.
 */

const id = z.string();
const size = (max: number) => z.number().min(0.05).max(max);
const movingProps = {
  x: z.number().default(0),
  y: z.number().default(0),
  friction: z.number().min(0).max(1).default(0),
  bounciness: z.number().min(0).max(1).default(0),
  vx: z.number().min(-30).max(30).default(0),
  vy: z.number().min(-30).max(30).default(0),
  on: z.string().optional(),
  along: z.number().min(0).default(0),
};
const mass = z.number().min(0.1).max(100);
const sizeNote =
  "Pass null for the size so it follows the mass (equal masses look equal, and a mass Slider resizes the " +
  "body while it runs); give a size only when the question is about size itself.";
const startNote =
  "x, y: start position of its centre in m. friction: 0 (ice) to about 1 (rubber). " +
  "bounciness: 0 (no bounce) to 1 (perfect bounce). vx, vy: start velocity in m/s (vy up). " +
  "on: id of a Ground, Ramp or Wall to start resting on, `along` m from that surface's start " +
  "(a ramp's start is its top end); when `on` is set, x and y are ignored. Always use `on` for a thing " +
  "that should start at rest: a thing placed by x, y alone starts in mid-air and falls.";

const schemas = {
  Ball: z.object({ id, mass, radius: size(1).optional(), ...movingProps }),
  Block: z.object({ id, mass, width: size(3).optional(), height: size(3).optional(), ...movingProps }),
  Rocket: z.object({
    id,
    dryMass: z.number().min(0.5).max(1000),
    fuelMass: z.number().min(0).max(1000),
    thrust: z.number().min(0).max(50000),
    burnRate: z.number().min(0.05).max(100),
    on: z.string().optional(),
    along: z.number().min(0).default(0),
    x: z.number().default(0),
    y: z.number().default(0),
  }),
  Planet: z.object({ id, mass: z.number().min(10).max(5000), radius: z.number().min(1).max(20) }),
  Satellite: z.object({
    id,
    height: z.number().min(0).max(40).default(1.5),
    speed: z.number().min(0).max(30),
    angle: z.number().min(-90).max(90).default(0),
    mass: mass.default(1),
  }),
  Ground: z.object({ id, y: z.number().default(0) }),
  Ramp: z.object({ id, x: z.number(), y: z.number(), length: z.number().min(0.5).max(30), angle: z.number().min(0).max(80) }),
  Wall: z.object({ id, x: z.number(), y: z.number(), width: size(30), height: size(30) }),
  Rope: z.object({
    id,
    body: z.string(),
    anchorX: z.number(),
    anchorY: z.number(),
    length: z.number().min(0.1).max(20),
    startAngle: z.number().min(-170).max(170).default(0),
  }),
  Spring: z.object({
    id,
    body: z.string(),
    anchorX: z.number(),
    anchorY: z.number(),
    restLength: z.number().min(0.1).max(10),
    stiffness: z.number().min(1).max(2000),
  }),
};

const drawsNothing = () => null;

export const Ball = defineComponent({
  name: "Ball",
  description: `A ball that moves under gravity, bounces and rolls. mass in kg, radius in m. ${sizeNote} ${startNote}`,
  props: schemas.Ball,
  component: drawsNothing,
});

export const Block = defineComponent({
  name: "Block",
  description:
    "A rectangular block that slides with textbook friction (friction force = friction x normal force). " +
    `mass in kg, width and height in m. ${sizeNote} ${startNote}`,
  props: schemas.Block,
  component: drawsNothing,
});

export const Rocket = defineComponent({
  name: "Rocket",
  description:
    "A rocket (1.2 m tall) that stands upright and fires its engine from the start. While fuel remains the " +
    "engine pushes up with `thrust` newtons and burns `burnRate` kg of fuel each second, so the rocket gets " +
    "lighter and speeds up more and more; after burnout it coasts up, then falls. dryMass: kg without fuel. " +
    "fuelMass: kg of fuel. It only lifts off when thrust is more than its weight, 9.8 x (dryMass + fuelMass) " +
    "on Earth. on: id of the Ground to stand on, `along` m from its left end (always use `on`). The view " +
    "follows it upwards, so it may fly far above the World's height. Use it for rockets, launches, jetpacks " +
    "and anything pushed by an engine. Meters read its base: height is 0 on the ground.",
  props: schemas.Rocket,
  component: drawsNothing,
});

export const Planet = defineComponent({
  name: "Planet",
  description:
    "A toy planet, drawn round, whose gravity pulls every free body towards its centre, weaker with distance " +
    "squared (inverse-square, as for real planets and moons). A World with a Planet uses this pull instead of " +
    "its `gravity`, has no up or down, and frames the planet and anything going round it; give it no Ground, " +
    "Ramp, Wall, Rope, Spring or Rocket. mass: toy units (its gravity constant is 1, so mass 245 with radius 5 " +
    "pulls with Earth's 9.8 m/s² at the surface). radius in m. Speed for a circular orbit at r m from the " +
    "centre: @Sqrt(mass / r); escape speed is 1.41 times that.",
  props: schemas.Planet,
  component: drawsNothing,
});

export const Satellite = defineComponent({
  name: "Satellite",
  description:
    "A small craft (satellite, cannonball, spaceship or moon) launched from `height` m above the top of the " +
    "World's Planet at `speed` m/s, `angle` degrees above straight sideways (default 0 = sideways). Only works " +
    "with a Planet. Slower than orbit speed it falls back and lands on the planet; at orbit speed it goes round " +
    "in a circle; faster it swings out in an oval; past 1.41 times orbit speed it escapes. Any change relaunches " +
    "it. mass in kg (does not change the orbit). Meters: altitude (m above the surface), speed, orbits.",
  props: schemas.Satellite,
  component: drawsNothing,
});

export const Ground = defineComponent({
  name: "Ground",
  description: "Flat fixed floor across the whole world, with its top at height y (default 0).",
  props: schemas.Ground,
  component: drawsNothing,
});

export const Ramp = defineComponent({
  name: "Ramp",
  description:
    "A fixed straight slope. (x, y) is its low end; it rises to the left at `angle` degrees above " +
    "horizontal, so things slide down to the right. length in m along the slope.",
  props: schemas.Ramp,
  component: drawsNothing,
});

export const Wall = defineComponent({
  name: "Wall",
  description: "A fixed rectangle (wall, step or table) centred on (x, y). width and height in m.",
  props: schemas.Wall,
  component: drawsNothing,
});

export const Rope = defineComponent({
  name: "Rope",
  description:
    "A fixed-length rope from a fixed anchor point (anchorX, anchorY) to the centre of the body with id " +
    "`body`. Rope + Ball makes a pendulum. The rope places its body: hanging `length` m from the anchor, " +
    "swung out by startAngle degrees from straight down (so the body's own x, y are ignored).",
  props: schemas.Rope,
  component: drawsNothing,
});

export const Spring = defineComponent({
  name: "Spring",
  description:
    "A spring from a fixed anchor point (anchorX, anchorY) to the centre of the body with id `body`. " +
    "restLength in m, stiffness in N/m. The body starts at its own x, y, so start it away from the rest " +
    "length to make it bounce.",
  props: schemas.Spring,
  component: drawsNothing,
});

export const thingParts = [Ball, Block, Rocket, Planet, Satellite, Ground, Ramp, Wall, Rope, Spring];

/** Turn one child of a World into a thing spec, or null while it is incomplete or not a thing. */
export function toThingSpec(node: unknown): ThingSpec | null {
  if (!isElementNode(node) || !(node.typeName in schemas)) return null;
  const typeName = node.typeName as keyof typeof schemas;
  // A null argument means "skipped", so the default applies.
  const given = Object.fromEntries(Object.entries(node.props).filter(([, value]) => value !== null));
  let parsed = schemas[typeName].safeParse(given);
  if (!parsed.success) {
    // A slider can push a number past the range a part allows: use the nearest allowed value.
    for (const issue of parsed.error.issues) {
      const prop = String(issue.path[0]);
      if (issue.code === "too_small") given[prop] = issue.minimum;
      if (issue.code === "too_big") given[prop] = issue.maximum;
    }
    parsed = schemas[typeName].safeParse(given);
    if (!parsed.success) return null;
  }
  // No size given: it follows the mass, so equal masses look equal and a mass slider resizes the body.
  const sized: Record<string, unknown> = { ...parsed.data };
  if (typeName === "Ball") sized.radius ??= ballRadiusFor(sized.mass as number);
  if (typeName === "Block") {
    sized.width ??= blockSideFor(sized.mass as number);
    sized.height ??= blockSideFor(sized.mass as number);
  }
  return { kind: typeName.toLowerCase(), ...sized } as ThingSpec;
}
