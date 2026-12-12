import { rampTop, type LabEngine } from "./physics/LabEngine";
import { ROCKET_HEIGHT, ROCKET_WIDTH, type BodySample, type ThingSpec } from "./physics/things";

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

interface Point {
  x: number;
  y: number;
}

/** Draws the current state of a LabEngine onto a canvas. */
export class WorldPainter {
  private readonly trails = new Map<string, { time: number; x: number; y: number }[]>();
  /** The highest a rocket has been, for the altitude strip. */
  private peak = 0;

  /** Forget the motion trails (the experiment restarted). */
  clearTrails(): void {
    this.trails.clear();
    this.peak = 0;
  }

  /** `width` and `height` are the canvas size in CSS pixels. */
  paint(ctx: CanvasRenderingContext2D, width: number, height: number, engine: LabEngine, view: WorldView): void {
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
      if (sample) this.paintTrail(ctx, body.id, sample, engine.time, BODY_FILLS[index % BODY_FILLS.length], toCanvas);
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
  ): void {
    const trail = this.trails.get(id) ?? [];
    this.trails.set(id, trail);
    const last = trail[trail.length - 1];
    if (!last || time > last.time) trail.push({ time, x: sample.x, y: sample.y });
    while (trail.length > 0 && trail[0].time < time - TRAIL_SECONDS) trail.shift();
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
