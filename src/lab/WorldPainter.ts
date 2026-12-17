import { rampTop, type LabEngine } from "./physics/LabEngine";
import { ROCKET_HEIGHT, ROCKET_WIDTH, type BodySample, type PlanetSpec, type ThingSpec } from "./physics/things";

/** How much of the world the canvas shows, in metres. */
export interface WorldView {
  width: number;
  height: number;
}

/** Metres shown below y = 0, so a Ground at 0 is visible. */
export const BELOW_ZERO = 0.4;

const INK = "#231f3d";
/** A light graph-paper scene: pale grid, ink outlines, bright bodies. */
const COLOURS = {
  background: "#f6f9ff",
  grid: "rgba(87, 70, 232, 0.11)",
  gridLabel: "#6b6790",
  solid: "#ded8fb",
  solidEdge: INK,
  link: "#4b4670",
  label: INK,
  labelHalo: "rgba(255, 255, 255, 0.9)",
};
/** Bodies are filled in this order. */
const BODY_FILLS = ["#ff6b4a", "#2d9cff", "#ffc533", "#22b573"];
const TRAIL_SECONDS = 1.2;
/** Around a planet the trail shows the path of the last orbit or so. */
const ORBIT_TRAIL_SECONDS = 12;
/** The camera never pulls back further than this many planet radii, so an escaping craft simply leaves. */
const MAX_ZOOM_RADII = 8;

interface Point {
  x: number;
  y: number;
}

/** Draws the current state of a LabEngine onto a canvas. */
export class WorldPainter {
  private readonly trails = new Map<string, { time: number; x: number; y: number }[]>();
  /** The highest a rocket has been, for the altitude strip. */
  private peak = 0;
  /** Around a planet: metres from its centre to the nearest edge of the view, eased so the zoom glides. */
  private reach = 0;

  /** Forget the motion trails (the experiment restarted). */
  clearTrails(): void {
    this.trails.clear();
    this.peak = 0;
    this.reach = 0;
  }

  /** `width` and `height` are the canvas size in CSS pixels. */
  paint(ctx: CanvasRenderingContext2D, width: number, height: number, engine: LabEngine, view: WorldView): void {
    const planet = engine.planetGravity?.planet;
    if (planet) return this.paintPlanetWorld(ctx, width, height, engine, planet);
    const scale = width / view.width;
    const things = engine.currentThings;
    // The camera follows a rocket: once it is above 60% of the view, the view rises with it.
    const rocket = things.find((thing) => thing.kind === "rocket");
    const altitude = rocket ? (engine.sample(rocket.id)?.y ?? 0) : 0;
    const lift = Math.max(0, altitude - view.height * 0.6);
    this.peak = Math.max(this.peak, altitude);
    const toCanvas = (point: Point): Point => ({ x: point.x * scale, y: height - (point.y - lift + BELOW_ZERO) * scale });

    ctx.fillStyle = COLOURS.background;
    ctx.fillRect(0, 0, width, height);
    this.paintGrid(ctx, width, height, { ...view, lift }, toCanvas);

    for (const thing of things) this.paintSurface(ctx, thing, toCanvas, scale, width, height);

    const bodies = things.filter((thing) => thing.kind === "ball" || thing.kind === "block" || thing.kind === "rocket");
    const samples = new Map<string, BodySample>();
    for (const body of bodies) {
      const sample = engine.sample(body.id);
      if (sample) samples.set(body.id, sample);
    }
    bodies.forEach((body, index) => {
      const sample = samples.get(body.id);
      if (sample) this.paintTrail(ctx, body.id, sample, engine.time, BODY_FILLS[index % BODY_FILLS.length], toCanvas, TRAIL_SECONDS);
    });
    for (const thing of things) {
      if (thing.kind !== "rope" && thing.kind !== "spring") continue;
      const sample = samples.get(thing.body);
      if (!sample) continue;
      const anchor = toCanvas({ x: thing.anchorX, y: thing.anchorY });
      const end = toCanvas(sample);
      if (thing.kind === "rope") this.paintRope(ctx, anchor, end);
      else this.paintSpring(ctx, anchor, end);
    }
    bodies.forEach((body, index) => {
      const sample = samples.get(body.id);
      if (sample) this.paintBody(ctx, body, sample, BODY_FILLS[index % BODY_FILLS.length], toCanvas, scale, engine.time);
    });
    if (rocket) this.paintAltitude(ctx, width, height, altitude, Math.max(this.peak, view.height));
  }

  /**
   * A World with a Planet: the camera centres on the planet and zooms out to hold everything the
   * bodies have reached lately, the craft fly with long fading trails, and nothing has an "up".
   */
  private paintPlanetWorld(ctx: CanvasRenderingContext2D, width: number, height: number, engine: LabEngine, planet: PlanetSpec): void {
    const bodies = engine.currentThings.filter((thing) => thing.kind === "satellite" || thing.kind === "ball" || thing.kind === "block");
    const samples = new Map<string, BodySample>();
    for (const body of bodies) {
      const sample = engine.sample(body.id);
      if (sample) samples.set(body.id, sample);
    }
    // A margin of a quarter, so a craft and its label stay inside the frame.
    let reach = planet.radius * 1.5;
    for (const point of [...samples.values(), ...[...this.trails.values()].flat()]) {
      reach = Math.max(reach, Math.hypot(point.x, point.y) * 1.25);
    }
    reach = Math.min(reach, planet.radius * MAX_ZOOM_RADII);
    this.reach = this.reach ? this.reach + (reach - this.reach) * 0.04 : reach;
    const scale = Math.min(width, height) / (2 * this.reach);
    const toCanvas = (point: Point): Point => ({ x: width / 2 + point.x * scale, y: height / 2 - point.y * scale });

    ctx.fillStyle = COLOURS.background;
    ctx.fillRect(0, 0, width, height);
    // Faint rings one planet radius apart give the scene a scale, like the grid does elsewhere.
    ctx.strokeStyle = COLOURS.grid;
    ctx.lineWidth = 1;
    for (let ring = 2; ring * planet.radius * scale < Math.hypot(width, height) / 2; ring++) {
      ctx.beginPath();
      ctx.arc(width / 2, height / 2, ring * planet.radius * scale, 0, Math.PI * 2);
      ctx.stroke();
    }
    this.paintPlanet(ctx, toCanvas({ x: 0, y: 0 }), planet.radius * scale);

    bodies.forEach((body, index) => {
      const sample = samples.get(body.id);
      if (sample) this.paintTrail(ctx, body.id, sample, engine.time, BODY_FILLS[index % BODY_FILLS.length], toCanvas, ORBIT_TRAIL_SECONDS);
    });
    bodies.forEach((body, index) => {
      const sample = samples.get(body.id);
      if (!sample) return;
      if (body.kind === "satellite") this.paintSatellite(ctx, body.id, sample, toCanvas);
      else this.paintBody(ctx, body, sample, BODY_FILLS[index % BODY_FILLS.length], toCanvas, scale, engine.time);
    });
  }

  /** A round planet: a soft atmosphere, blue sea and a few green lands. */
  private paintPlanet(ctx: CanvasRenderingContext2D, centre: Point, radius: number): void {
    const air = ctx.createRadialGradient(centre.x, centre.y, radius, centre.x, centre.y, radius * 1.12);
    air.addColorStop(0, "rgba(45, 156, 255, 0.25)");
    air.addColorStop(1, "rgba(45, 156, 255, 0)");
    ctx.fillStyle = air;
    ctx.beginPath();
    ctx.arc(centre.x, centre.y, radius * 1.12, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(centre.x, centre.y, radius, 0, Math.PI * 2);
    ctx.fillStyle = "#8fd0ff";
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = "#22b573";
    for (const [x, y, size] of [[-0.35, 0.3, 0.38], [0.4, -0.2, 0.3], [-0.1, -0.55, 0.22], [0.55, 0.5, 0.16]]) {
      ctx.beginPath();
      ctx.ellipse(centre.x + x * radius, centre.y - y * radius, size * radius * 1.3, size * radius, 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(centre.x, centre.y, radius, 0, Math.PI * 2);
    ctx.stroke();
  }

  /** A small craft pointing the way it moves: body, nose, two solar panels. Drawn at a fixed size so it stays visible when the view zooms out. */
  private paintSatellite(ctx: CanvasRenderingContext2D, id: string, sample: BodySample, toCanvas: (point: Point) => Point): void {
    const at = toCanvas(sample);
    ctx.save();
    ctx.translate(at.x, at.y);
    ctx.rotate(-sample.angle);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.lineJoin = "round";
    ctx.fillStyle = "#2d9cff";
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.rect(-5, side > 0 ? 6 : -16, 10, 10);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(-10, -6);
    ctx.lineTo(6, -6);
    ctx.lineTo(13, 0);
    ctx.lineTo(6, 6);
    ctx.lineTo(-10, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#ff6b4a";
    ctx.beginPath();
    ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = COLOURS.label;
    ctx.strokeStyle = COLOURS.labelHalo;
    ctx.lineWidth = 4;
    ctx.font = "600 13px ui-rounded, ui-sans-serif, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.strokeText(id, at.x, at.y - 18);
    ctx.fillText(id, at.x, at.y - 18);
  }

  /** A strip up the right edge: where the rocket is between the ground and the highest it has been. */
  private paintAltitude(ctx: CanvasRenderingContext2D, width: number, height: number, altitude: number, top: number): void {
    const x = width - 18;
    const bottom = height - 16;
    const length = height - 56;
    const at = bottom - (Math.max(0, altitude) / top) * length;
    ctx.strokeStyle = COLOURS.grid;
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x, bottom);
    ctx.lineTo(x, bottom - length);
    ctx.stroke();
    ctx.strokeStyle = BODY_FILLS[0];
    ctx.beginPath();
    ctx.moveTo(x, bottom);
    ctx.lineTo(x, at);
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(x, at, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = "700 13px ui-rounded, ui-sans-serif, system-ui, sans-serif";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText(`${Math.max(0, altitude).toFixed(1)} m up`, x - 12, at);
    ctx.font = "600 11px ui-rounded, ui-sans-serif, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillStyle = COLOURS.gridLabel;
    ctx.fillText(`${top.toFixed(0)} m`, x - 4, bottom - length - 6);
  }

  private paintGrid(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    view: WorldView & { lift: number },
    toCanvas: (point: Point) => Point,
  ): void {
    const low = Math.floor(view.lift);
    const high = Math.ceil(view.lift + view.height);
    ctx.strokeStyle = COLOURS.grid;
    ctx.fillStyle = COLOURS.gridLabel;
    ctx.lineWidth = 1;
    ctx.font = "600 11px ui-rounded, ui-sans-serif, system-ui, sans-serif";
    ctx.beginPath();
    for (let x = 0; x <= view.width; x++) {
      const at = Math.round(toCanvas({ x, y: 0 }).x) + 0.5;
      ctx.moveTo(at, 0);
      ctx.lineTo(at, height);
    }
    for (let y = low; y <= high; y++) {
      const at = Math.round(toCanvas({ x: 0, y }).y) + 0.5;
      ctx.moveTo(0, at);
      ctx.lineTo(width, at);
    }
    ctx.stroke();
    // A metre scale up the left edge, so heights can be read off the picture.
    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";
    for (let y = Math.max(1, low); y < high; y++) {
      ctx.fillText(`${y} m`, 6, toCanvas({ x: 0, y }).y - 3);
    }
  }

  private paintSurface(
    ctx: CanvasRenderingContext2D,
    thing: ThingSpec,
    toCanvas: (point: Point) => Point,
    scale: number,
    width: number,
    height: number,
  ): void {
    ctx.fillStyle = COLOURS.solid;
    ctx.strokeStyle = COLOURS.solidEdge;
    ctx.lineWidth = 2;
    if (thing.kind === "ground") {
      const top = toCanvas({ x: 0, y: thing.y }).y;
      ctx.fillRect(0, top, width, height - top);
      ctx.beginPath();
      ctx.moveTo(0, top);
      ctx.lineTo(width, top);
      ctx.stroke();
    } else if (thing.kind === "wall") {
      const corner = toCanvas({ x: thing.x - thing.width / 2, y: thing.y + thing.height / 2 });
      ctx.fillRect(corner.x, corner.y, thing.width * scale, thing.height * scale);
      ctx.strokeRect(corner.x, corner.y, thing.width * scale, thing.height * scale);
    } else if (thing.kind === "ramp") {
      // A wedge: the slope, then straight down from its top end to the level of its low end.
      const top = toCanvas(rampTop(thing).start);
      const low = toCanvas(thing);
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(low.x, low.y);
      ctx.lineTo(top.x, low.y);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(low.x, low.y);
      ctx.stroke();
    }
  }

  private paintTrail(
    ctx: CanvasRenderingContext2D,
    id: string,
    sample: BodySample,
    time: number,
    colour: string,
    toCanvas: (point: Point) => Point,
    seconds: number,
  ): void {
    const trail = this.trails.get(id) ?? [];
    this.trails.set(id, trail);
    const last = trail[trail.length - 1];
    if (!last || time > last.time) trail.push({ time, x: sample.x, y: sample.y });
    while (trail.length > 0 && trail[0].time < time - seconds) trail.shift();
    if (trail.length < 2) return;

    ctx.strokeStyle = colour;
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    for (let i = 1; i < trail.length; i++) {
      const from = toCanvas(trail[i - 1]);
      const to = toCanvas(trail[i]);
      ctx.globalAlpha = 0.75 * (i / trail.length);
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  private paintRope(ctx: CanvasRenderingContext2D, anchor: Point, end: Point): void {
    ctx.strokeStyle = COLOURS.link;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(anchor.x, anchor.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();
    this.paintAnchor(ctx, anchor);
  }

  private paintSpring(ctx: CanvasRenderingContext2D, anchor: Point, end: Point): void {
    const coils = 12;
    const halfWidth = 8;
    const length = Math.hypot(end.x - anchor.x, end.y - anchor.y) || 1;
    const along = { x: (end.x - anchor.x) / length, y: (end.y - anchor.y) / length };
    ctx.strokeStyle = COLOURS.link;
    ctx.lineWidth = 3;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(anchor.x, anchor.y);
    for (let i = 1; i < coils * 2; i++) {
      const distance = (length * i) / (coils * 2);
      const side = i % 2 === 0 ? -halfWidth : halfWidth;
      ctx.lineTo(anchor.x + along.x * distance - along.y * side, anchor.y + along.y * distance + along.x * side);
    }
    ctx.lineTo(end.x, end.y);
    ctx.stroke();
    this.paintAnchor(ctx, anchor);
  }

  private paintAnchor(ctx: CanvasRenderingContext2D, anchor: Point): void {
    ctx.fillStyle = COLOURS.link;
    ctx.beginPath();
    ctx.arc(anchor.x, anchor.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  private paintBody(
    ctx: CanvasRenderingContext2D,
    body: ThingSpec,
    sample: BodySample,
    colour: string,
    toCanvas: (point: Point) => Point,
    scale: number,
    time: number,
  ): void {
    if (body.kind === "rocket") return this.paintRocket(ctx, body.id, sample, toCanvas, scale, time);
    const centre = toCanvas(sample);
    let labelOffset = 0;
    ctx.save();
    ctx.translate(centre.x, centre.y);
    ctx.rotate(-sample.angle); // the canvas turns clockwise, the lab anticlockwise
    ctx.fillStyle = colour;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    if (body.kind === "ball") {
      const radius = body.radius * scale;
      labelOffset = radius;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // A spoke, so rolling is visible.
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(radius, 0);
      ctx.stroke();
    } else if (body.kind === "block") {
      const w = body.width * scale;
      const h = body.height * scale;
      labelOffset = Math.hypot(w, h) / 2;
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h / 2, w, h, 4);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    ctx.fillStyle = COLOURS.label;
    ctx.strokeStyle = COLOURS.labelHalo;
    ctx.lineWidth = 4;
    ctx.lineJoin = "round";
    ctx.font = "600 13px ui-rounded, ui-sans-serif, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.strokeText(body.id, centre.x, centre.y - labelOffset - 6);
    ctx.fillText(body.id, centre.x, centre.y - labelOffset - 6);
  }

  /** A rocket standing on its base at the sample point: body, nose cone, fins, window, and a flame while it burns. */
  private paintRocket(ctx: CanvasRenderingContext2D, id: string, sample: BodySample, toCanvas: (point: Point) => Point, scale: number, time: number): void {
    const base = toCanvas(sample);
    const w = ROCKET_WIDTH * scale;
    const h = ROCKET_HEIGHT * scale;
    const nose = h * 0.3;
    ctx.save();
    ctx.translate(base.x, base.y);
    ctx.lineJoin = "round";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;

    if (sample.thrust) {
      // The flame grows with the thrust and flickers a little so it reads as burning.
      const length = Math.min(h * 1.6, h * (0.35 + sample.thrust / 400)) * (0.88 + 0.12 * Math.sin(time * 60));
      for (const [colour, size] of [["#ff6b4a", 1], ["#ffc533", 0.6]] as const) {
        ctx.fillStyle = colour;
        ctx.beginPath();
        ctx.moveTo(-w * 0.4 * size, 0);
        ctx.quadraticCurveTo(0, length * size * 1.3, w * 0.4 * size, 0);
        ctx.fill();
      }
    }
    // Fins.
    ctx.fillStyle = "#ff6b4a";
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo((side * w) / 2, -h * 0.32);
      ctx.lineTo(side * w * 1.05, 0);
      ctx.lineTo((side * w) / 2, -h * 0.06);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    // Body and nose cone.
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.rect(-w / 2, -(h - nose), w, h - nose);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#ff6b4a";
    ctx.beginPath();
    ctx.moveTo(-w / 2, -(h - nose));
    ctx.quadraticCurveTo(0, -h * 1.12, w / 2, -(h - nose));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Window.
    ctx.fillStyle = "#2d9cff";
    ctx.beginPath();
    ctx.arc(0, -h * 0.5, w * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = COLOURS.label;
    ctx.strokeStyle = COLOURS.labelHalo;
    ctx.lineWidth = 4;
    ctx.font = "600 13px ui-rounded, ui-sans-serif, system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.strokeText(id, base.x + w * 1.3, base.y - h * 0.6);
    ctx.fillText(id, base.x + w * 1.3, base.y - h * 0.6);
  }
}
