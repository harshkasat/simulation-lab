import { rampTop, type LabEngine } from "./physics/LabEngine";
import type { BodySample, ThingSpec } from "./physics/things";

/** How much of the world the canvas shows, in metres. */
export interface WorldView {
  width: number;
  height: number;
}

/** Metres shown below y = 0, so a Ground at 0 is visible. */
export const BELOW_ZERO = 0.4;

const COLOURS = {
  background: "#111827",
  grid: "rgba(255, 255, 255, 0.06)",
  gridLabel: "rgba(255, 255, 255, 0.38)",
  solid: "#1f2a3d",
  solidEdge: "#8493ab",
  link: "#d5dbe6",
  label: "rgba(255, 255, 255, 0.72)",
  trail: "rgba(255, 255, 255, 0.5)",
};
/** Bodies are filled in this order: the accent first, then quiet tints. */
const BODY_FILLS = ["#ff6a3d", "#e8edf5", "#8fb4ff", "#ffd166"];
const TRAIL_SECONDS = 1.2;

interface Point {
  x: number;
  y: number;
}

/** Draws the current state of a LabEngine onto a canvas. */
export class WorldPainter {
  private readonly trails = new Map<string, { time: number; x: number; y: number }[]>();

  /** Forget the motion trails (the experiment restarted). */
  clearTrails(): void {
    this.trails.clear();
  }

  /** `width` and `height` are the canvas size in CSS pixels. */
  paint(ctx: CanvasRenderingContext2D, width: number, height: number, engine: LabEngine, view: WorldView): void {
    const scale = width / view.width;
    const toCanvas = (point: Point): Point => ({ x: point.x * scale, y: height - (point.y + BELOW_ZERO) * scale });

    ctx.fillStyle = COLOURS.background;
    ctx.fillRect(0, 0, width, height);
    this.paintGrid(ctx, width, height, view, toCanvas);

    const things = engine.currentThings;
    for (const thing of things) this.paintSurface(ctx, thing, toCanvas, scale, width, height);

    const bodies = things.filter((thing) => thing.kind === "ball" || thing.kind === "block");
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
      if (sample) this.paintBody(ctx, body, sample, BODY_FILLS[index % BODY_FILLS.length], toCanvas, scale);
    });
  }

  private paintGrid(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    view: WorldView,
    toCanvas: (point: Point) => Point,
  ): void {
    ctx.strokeStyle = COLOURS.grid;
    ctx.fillStyle = COLOURS.gridLabel;
    ctx.lineWidth = 1;
    ctx.font = "11px ui-sans-serif, system-ui, sans-serif";
    ctx.beginPath();
    for (let x = 0; x <= view.width; x++) {
      const at = Math.round(toCanvas({ x, y: 0 }).x) + 0.5;
      ctx.moveTo(at, 0);
      ctx.lineTo(at, height);
    }
    for (let y = 0; y <= view.height; y++) {
      const at = Math.round(toCanvas({ x: 0, y }).y) + 0.5;
      ctx.moveTo(0, at);
      ctx.lineTo(width, at);
    }
    ctx.stroke();
    // A metre scale up the left edge, so heights can be read off the picture.
    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";
    for (let y = 1; y < view.height; y++) {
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
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    for (let i = 1; i < trail.length; i++) {
      const from = toCanvas(trail[i - 1]);
      const to = toCanvas(trail[i]);
      ctx.globalAlpha = 0.35 * (i / trail.length);
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  private paintRope(ctx: CanvasRenderingContext2D, anchor: Point, end: Point): void {
    ctx.strokeStyle = COLOURS.link;
    ctx.lineWidth = 2;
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
    ctx.lineWidth = 2;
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
  ): void {
    const centre = toCanvas(sample);
    let labelOffset = 0;
    ctx.save();
    ctx.translate(centre.x, centre.y);
    ctx.rotate(-sample.angle); // the canvas turns clockwise, the lab anticlockwise
    ctx.fillStyle = colour;
    if (body.kind === "ball") {
      const radius = body.radius * scale;
      labelOffset = radius;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.fill();
      // A spoke, so rolling is visible.
      ctx.strokeStyle = "rgba(17, 24, 39, 0.35)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(radius, 0);
      ctx.stroke();
    } else if (body.kind === "block") {
      const w = body.width * scale;
      const h = body.height * scale;
      labelOffset = Math.hypot(w, h) / 2;
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h / 2, w, h, 3);
      ctx.fill();
    }
    ctx.restore();

    ctx.fillStyle = COLOURS.label;
    ctx.font = "12px ui-sans-serif, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText(body.id, centre.x, centre.y - labelOffset - 6);
  }
}
