"use client";

import { defineComponent, useIsStreaming } from "@openuidev/react-lang";
import { useEffect, useMemo, useRef, useState } from "react";
import { z } from "zod";
import { LabEngine } from "../physics/LabEngine";
import type { ThingSpec } from "../physics/things";
import { BELOW_ZERO, WorldPainter } from "../WorldPainter";
import { useBench } from "./bench";
import { useFresh } from "./highlight";
import { thingParts, toThingSpec } from "./things";

/** Instruments are read every frame; the screen numbers refresh every this many frames. */
const FRAMES_PER_PUBLISH = 3;

const worldProps = z.object({
  things: z.array(z.union(thingParts.map((part) => part.ref))),
  gravity: z.number().min(0).max(30).default(9.8),
  width: z.number().min(2).max(40).default(8),
  height: z.number().min(2).max(30).default(5),
});

function WorldView({ props }: { props: z.infer<typeof worldProps> }) {
  const bench = useBench();
  const isStreaming = useIsStreaming();
  const [engine] = useState(() => new LabEngine());
  const [painter] = useState(() => new WorldPainter());
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [playing, setPlaying] = useState(true);
  const running = playing && !isStreaming;
  const fresh = useFresh("World");

  const gravity = props.gravity ?? 9.8;
  const view = useMemo(
    () => ({ width: Math.max(props.width ?? 8, 1), height: Math.max(props.height ?? 5, 1) }),
    [props.width, props.height],
  );
  // The things as text: the effect below should run when a value changes, not on every render.
  const thingsKey = JSON.stringify((props.things ?? []).map(toThingSpec).filter(Boolean));

  useEffect(() => {
    bench.connect(engine);
    return () => bench.disconnect(engine);
  }, [bench, engine]);

  useEffect(() => {
    const result = engine.load(JSON.parse(thingsKey) as ThingSpec[], gravity);
    if (result === "rebuilt") {
      painter.clearTrails();
      bench.restart();
    } else if (result === "tuned") {
      bench.forget();
    }
  }, [engine, painter, bench, thingsKey, gravity]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    let frame = 0;
    let frameCount = 0;
    let lastTime: number | null = null;

    const draw = (now: number) => {
      if (running && lastTime !== null) engine.advance((now - lastTime) / 1000);
      lastTime = now;
      bench.sample();
      if (frameCount++ % FRAMES_PER_PUBLISH === 0) bench.publish();

      // Match the canvas to its box (and the screen's pixel density) before drawing.
      const ratio = window.devicePixelRatio || 1;
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      painter.paint(ctx, width, height, engine, view);
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [engine, painter, bench, view, running]);

  const restart = () => {
    engine.reset();
    painter.clearTrails();
    bench.restart();
    setPlaying(true);
  };

  return (
    <figure className={`lab-world${fresh}`}>
      <canvas
        ref={canvasRef}
        className="lab-world__canvas"
        style={{ aspectRatio: `${view.width} / ${view.height + BELOW_ZERO}` }}
        aria-label="Running simulation"
      />
      <figcaption className="lab-world__bar">
        <button type="button" className="lab-button" onClick={() => setPlaying(!playing)} disabled={isStreaming}>
          {playing ? "Pause" : "Play"}
        </button>
        <button type="button" className="lab-button" onClick={restart} disabled={isStreaming}>
          Restart
        </button>
        <span className="lab-world__note">{thingsKey.includes('"kind":"planet"') ? "gravity pulls towards the planet's centre" : `gravity ${gravity} m/s²`}</span>
      </figcaption>
    </figure>
  );
}

export const World = defineComponent({
  name: "World",
  description:
    "The simulated 2D world: a canvas that runs real physics on the things in it, with play, pause and " +
    "restart. Distances are in metres, x to the right and y up; (0, 0) is the bottom-left corner and the " +
    "view is `width` m wide (default 8) and `height` m tall (default 5). Keep every thing inside it. " +
    "gravity in m/s² (default 9.8; the Moon is 1.62). Use one World per Experiment. With a Planet in it, the " +
    "planet's own pull replaces `gravity` and the view frames the planet and the orbit by itself.",
  props: worldProps,
  component: WorldView,
});
