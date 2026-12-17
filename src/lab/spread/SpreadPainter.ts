import type { PlaceSpec, SpreadNetwork } from "./SpreadNetwork";

const INK = "#231f3d";
const COLOURS = {
  meadow: "#eef8e4",
  dot: "rgba(34, 181, 115, 0.16)",
  road: "#e9d3a6",
  roadEdge: "#c9a96a",
  roadLabel: "#7a6540",
  waiting: "#ffffff",
  heard: "#ffc533",
  start: "#ff6b4a",
  messenger: "#2d9cff",
  wire: "#5746e8",
};
/** A trip shorter than this many time units is drawn as a flash along the road, not a walker. */
const FLASH_UNITS = 0.05;

interface Point {
  x: number;
  y: number;
}

/** Draws a SpreadNetwork at one moment: roads, villages that have or have not heard, and messengers on their way. */
export class SpreadPainter {
  constructor(private readonly calm: boolean) {}

  paint(ctx: CanvasRenderingContext2D, width: number, height: number, network: SpreadNetwork, time: number, view: { width: number; height: number }, distanceUnit: string): void {
    const scale = Math.min(width / view.width, height / view.height);
    const left = (width - view.width * scale) / 2;
    const top = (height - view.height * scale) / 2;
    const at = (place: PlaceSpec): Point => ({ x: left + place.x * scale, y: top + (view.height - place.y) * scale });

    ctx.fillStyle = COLOURS.meadow;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = COLOURS.dot;
    for (let x = 12; x < width; x += 24) for (let y = 12; y < height; y += 24) ctx.fillRect(x, y, 2, 2);

    const drawn = new Set<string>();
    for (const road of network.spec.roads) {
      const a = network.places.get(road.from);
      const b = network.places.get(road.to);
      const key = [road.from, road.to].sort().join("|");
      if (!a || !b || drawn.has(key)) continue;
      drawn.add(key);
      this.paintRoad(ctx, at(a), at(b), Math.hypot(a.x - b.x, a.y - b.y), distanceUnit);
    }

    for (const place of network.spec.places) {
      const heardAt = network.arrivals.get(place.id) ?? Infinity;
      this.paintPlace(ctx, at(place), place, place.id === network.spec.start, heardAt <= time, time >= network.endTime ? Infinity : time - heardAt, scale);
    }

    for (const trip of network.trips) {
      if (time < trip.depart || time >= trip.arrive) continue;
      const from = network.places.get(trip.from);
      const to = network.places.get(trip.to);
      // Only messengers still carrying news to a place that has not heard yet are worth watching.
      if (!from || !to || (network.arrivals.get(trip.to) ?? Infinity) <= time) continue;
      const share = (time - trip.depart) / (trip.arrive - trip.depart || 1);
      if (trip.arrive - trip.depart < FLASH_UNITS) this.paintFlash(ctx, at(from), at(to), share);
      else this.paintMessenger(ctx, at(from), at(to), share, time);
    }
  }

  private paintRoad(ctx: CanvasRenderingContext2D, a: Point, b: Point, length: number, unit: string): void {
    ctx.lineCap = "round";
    ctx.strokeStyle = COLOURS.roadEdge;
    ctx.lineWidth = 11;
    this.line(ctx, a, b);
    ctx.strokeStyle = COLOURS.road;
    ctx.lineWidth = 8;
    this.line(ctx, a, b);
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const text = `${Math.round(length)} ${unit}`;
    ctx.font = "600 11px system-ui, sans-serif";
    const w = ctx.measureText(text).width + 8;
    ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
    ctx.beginPath();
    ctx.roundRect(mid.x - w / 2, mid.y - 8, w, 16, 8);
    ctx.fill();
    ctx.fillStyle = COLOURS.roadLabel;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, mid.x, mid.y);
  }

  private paintMessenger(ctx: CanvasRenderingContext2D, a: Point, b: Point, share: number, time: number): void {
    const x = a.x + (b.x - a.x) * share;
    // A little bob as they travel; none when the student asked for less motion.
    const y = a.y + (b.y - a.y) * share - (this.calm ? 0 : Math.abs(Math.sin(time * 9)) * 3);
    ctx.fillStyle = "rgba(35, 31, 61, 0.15)";
    ctx.beginPath();
    ctx.ellipse(x, y + 9, 7, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLOURS.messenger;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x, y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // A scroll of news in hand.
    ctx.fillStyle = "#fff";
    ctx.fillRect(x - 3.5, y - 3, 7, 6);
    ctx.strokeRect(x - 3.5, y - 3, 7, 6);
  }

  private paintFlash(ctx: CanvasRenderingContext2D, a: Point, b: Point, share: number): void {
    ctx.strokeStyle = COLOURS.wire;
    ctx.lineWidth = 4;
    ctx.setLineDash([6, 6]);
    this.line(ctx, a, { x: a.x + (b.x - a.x) * share, y: a.y + (b.y - a.y) * share });
    ctx.setLineDash([]);
  }

  private paintPlace(ctx: CanvasRenderingContext2D, p: Point, place: PlaceSpec, isStart: boolean, heard: boolean, since: number, scale: number): void {
    const r = Math.max(13, Math.min(20, 16 * scale));
    // A ripple for a moment after the news arrives.
    if (heard && !this.calm && since < 0.6) {
      ctx.strokeStyle = `rgba(255, 197, 51, ${1 - since / 0.6})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 4 + since * 40, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = isStart ? COLOURS.start : heard ? COLOURS.heard : COLOURS.waiting;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // A tiny house: walls and a roof.
    ctx.fillStyle = "#fff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.rect(p.x - 5, p.y - 1, 10, 7);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(p.x - 7.5, p.y);
    ctx.lineTo(p.x, p.y - 7.5);
    ctx.lineTo(p.x + 7.5, p.y);
    ctx.closePath();
    ctx.fillStyle = isStart ? "#ffc533" : "#ff6b4a";
    ctx.fill();
    ctx.stroke();

    ctx.font = "700 13px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.95)";
    const label = heard && !isStart ? `${place.name} ✓` : place.name;
    ctx.strokeText(label, p.x, p.y + r + 4);
    ctx.fillStyle = INK;
    ctx.fillText(label, p.x, p.y + r + 4);
  }

  private line(ctx: CanvasRenderingContext2D, a: Point, b: Point): void {
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
}
