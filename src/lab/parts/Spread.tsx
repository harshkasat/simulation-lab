"use client";

import { defineComponent, useIsStreaming } from "@openuidev/react-lang";
import { useEffect, useMemo, useRef, useState } from "react";
import { z } from "zod";
import { SpreadPainter } from "../spread/SpreadPainter";
import { SpreadNetwork, SpreadRun, type PlaceSpec, type RoadSpec, type SpreadSpec } from "../spread/SpreadNetwork";
import { useBench } from "./bench";
import { useFresh } from "./highlight";
import { SPREAD_STYLES } from "./Spread.styles";

/** Time units of the story that pass in one real second, so walking takes a while and a telegraph is a blink. */
const UNITS_PER_SECOND = 0.5;
const FRAMES_PER_PUBLISH = 3;

export const Place = defineComponent({
  name: "Place",
  description: "A village, town or other place on a Spread's map. x, y: its position in the map's distance unit (km by default) from the bottom-left corner. Only works inside a Spread's `places`.",
  props: z.object({
    id: z.string(),
    name: z.string(),
    x: z.number().min(0).max(5000),
    y: z.number().min(0).max(5000),
  }),
  component: () => null,
});

export const Road = defineComponent({
  name: "Road",
  description: "A two-way road between two Places (by id). Its length is the straight distance between them. Only works inside a Spread's `roads`.",
  props: z.object({ from: z.string(), to: z.string() }),
  component: () => null,
});

const spreadProps = z.object({
  id: z.string(),
  places: z.array(Place.ref),
  roads: z.array(Road.ref),
  start: z.string(),
  speed: z.number().min(0.1).max(1000000),
  messengers: z.number().int().min(1).max(8).optional(),
  deadline: z.number().min(0.01).max(1000).optional(),
  news: z.string().optional(),
  timeUnit: z.enum(["days", "hours", "minutes"]).default("days"),
  distanceUnit: z.string().default("km"),
  width: z.number().min(1).max(5000).default(400),
  height: z.number().min(1).max(5000).default(260),
});

type Props = z.infer<typeof spreadProps>;

const propsOf = <T,>(nodes: unknown[] | undefined) =>
  (nodes ?? []).map((node) => (node as { props?: T } | null)?.props).filter((props): props is T => Boolean(props));

function specOf(props: Props): SpreadSpec {
  return {
    places: propsOf<PlaceSpec>(props.places).filter((place) => typeof place.id === "string" && Number.isFinite(place.x) && Number.isFinite(place.y)),
    roads: propsOf<RoadSpec>(props.roads),
    start: props.start ?? "",
    speed: typeof props.speed === "number" ? props.speed : 1,
    messengers: typeof props.messengers === "number" ? Math.max(1, Math.round(props.messengers)) : null,
    deadline: typeof props.deadline === "number" ? props.deadline : null,
  };
}

/** "2 days 6 hours", "14 minutes": a clock a child can read. */
export function clockText(time: number, unit: string): string {
  if (unit !== "days") return `${time < 10 ? time.toFixed(1) : Math.round(time)} ${unit}`;
  const minutes = Math.round(time * 24 * 60);
  if (minutes < 60) return `${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
  const days = Math.floor(minutes / (24 * 60));
  const hours = Math.floor((minutes % (24 * 60)) / 60);
  const parts = [days > 0 ? `${days} ${days === 1 ? "day" : "days"}` : "", hours > 0 || days === 0 ? `${hours} ${hours === 1 ? "hour" : "hours"}` : ""];
  return parts.filter(Boolean).join(" ");
}

function SpreadView({ props }: { props: Props }) {
  const bench = useBench();
  const isStreaming = useIsStreaming();
  const fresh = useFresh("World");
  const specKey = JSON.stringify(specOf(props));
  const network = useMemo(() => new SpreadNetwork(JSON.parse(specKey) as SpreadSpec), [specKey]);
  const [run] = useState(() => new SpreadRun(props.id ?? "", network));
  const [painter] = useState(() => new SpreadPainter(typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches));
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [playing, setPlaying] = useState(true);
  const [time, setTime] = useState(0);
  const running = playing && !isStreaming;
  const view = { width: Math.max(props.width ?? 400, 1), height: Math.max(props.height ?? 260, 1) };
  const timeUnit = props.timeUnit ?? "days";
  const distanceUnit = props.distanceUnit ?? "km";

  useEffect(() => {
    bench.connect(run);
    return () => bench.disconnect(run);
  }, [bench, run]);

  // A new map or a new speed sends the news off again from the start.
  useEffect(() => {
    run.load(network);
    bench.restart();
  }, [run, network, bench]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    let frame = 0;
    let frameCount = 0;
    let lastTime: number | null = null;
    const draw = (now: number) => {
      if (running && lastTime !== null) run.advance(((now - lastTime) / 1000) * UNITS_PER_SECOND);
      lastTime = now;
      bench.sample();
      if (frameCount++ % FRAMES_PER_PUBLISH === 0) {
        bench.publish();
        setTime(run.time);
      }
      const ratio = window.devicePixelRatio || 1;
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      painter.paint(ctx, width, height, run.network, run.time, view, distanceUnit);
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
    // view is rebuilt each render from two numbers; those numbers are the real dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, painter, bench, running, view.width, view.height, distanceUnit]);

  const restart = () => {
    run.reset();
    bench.restart();
    setPlaying(true);
  };

  const sample = network.sample(time);
  const deadline = network.spec.deadline;
  const never = network.endTime <= time && sample.reached < sample.total;
  return (
    <figure className={`lab-world lab-spread${fresh}`}>
      <style href="simulation-lab-spread" precedence="default">
        {SPREAD_STYLES}
      </style>
      <div className="lab-spread__head">
        {props.news ? <p className="lab-spread__news">{props.news}</p> : <span />}
        <div className="lab-spread__clock" role="timer" aria-live="off">
          <small>Time since the news began</small>
          <strong>{clockText(time, timeUnit)}</strong>
          {deadline !== null ? <small className={time > deadline ? "is-late" : ""}>Deadline: {clockText(deadline, timeUnit)}</small> : null}
        </div>
      </div>
      <canvas ref={canvasRef} className="lab-world__canvas" style={{ aspectRatio: `${view.width} / ${view.height}` }} aria-label="Map of places, with the news spreading along the roads" />
      <figcaption className="lab-world__bar">
        <button type="button" className="lab-button" onClick={() => setPlaying(!playing)} disabled={isStreaming}>
          {playing ? "Pause" : "Play"}
        </button>
        <button type="button" className="lab-button" onClick={restart} disabled={isStreaming}>
          Restart
        </button>
        <span className="lab-world__note" role="status">
          {sample.reached} of {sample.total} places have heard{never ? ` · ${sample.total - sample.reached} never will: no messenger goes there` : ""}
        </span>
      </figcaption>
    </figure>
  );
}

export const Spread = defineComponent({
  name: "Spread",
  description:
    "A map where news (or a rumour, an invention, a song, a language) spreads from place to place along roads, " +
    "used instead of a World for history and geography questions about how things spread or travelled. A big clock shows the time passing, " +
    "and messengers travel each road at `speed` (distance unit per time unit; km per day by default: on foot about 30, " +
    "stagecoach about 100, horse rider relay about 160, carrier pigeon about 600, telegraph about 50000). Every place that hears passes it " +
    "on down its roads (only its `messengers` nearest roads, if set, never back to whoever told it), so a place hears after its shortest " +
    "road distance divided by the speed. places: 5 to 10 Place statements spread over the map; roads: Road statements joining them, each " +
    "place on at least one. start: id of the place that hears first. deadline: optional time limit shown on the clock, for a challenge. " +
    "news: one cheerful line of what is spreading. width and height: the map's size in the distance unit (default 400 by 260). " +
    "Meters on a Spread use its id as body and quantity reached (places that have heard), spreadTime (time since it began), allReached " +
    "(time when the last place heard; empty until then) or reachedByDeadline (places that heard by the deadline); pass the Spread's timeUnit " +
    "as the Meter's unit when it is not days.",
  props: spreadProps,
  component: SpreadView,
});
