"use client";

import { defineComponent } from "@openuidev/react-lang";
import { useEffect, useState } from "react";
import { z } from "zod";
import { QUANTITIES, QUANTITY_NAMES } from "../measure/quantities";
import { formatValue, useBench } from "./bench";
import { LinePlot, type PlotPoint } from "./LinePlot";

const graphProps = z.object({
  label: z.string(),
  body: z.string(),
  quantity: z.enum(QUANTITY_NAMES),
  seconds: z.number().min(2).max(60).default(8),
});

function GraphView({ props }: { props: z.infer<typeof graphProps> }) {
  const bench = useBench();
  const [points, setPoints] = useState<PlotPoint[]>([]);
  const seconds = props.seconds ?? 8;

  useEffect(() => {
    const instrument = bench.add(props.body, props.quantity);
    const stop = bench.subscribe((event) => {
      if (event === "restart") return setPoints([]);
      const value = instrument.value;
      const time = bench.time;
      setPoints((trace) => {
        // Nothing new while paused, and nothing to plot until the instrument has a value.
        if (value === null || trace[trace.length - 1]?.x === time) return trace;
        return [...trace.filter((point) => point.x > time - seconds), { x: time, y: value }];
      });
    });
    return () => {
      stop();
      bench.remove(instrument);
    };
  }, [bench, props.body, props.quantity, seconds]);

  return (
    <figure className="lab-card lab-graph">
      <figcaption className="lab-card__kicker">{props.label}</figcaption>
      <LinePlot points={points} xLabel="time (s)" yLabel={`${props.quantity} (${QUANTITIES[props.quantity]?.unit})`} />
    </figure>
  );
}

export const Graph = defineComponent({
  name: "Graph",
  description:
    "A live graph of one measured quantity of one body against time, drawn from the running simulation. " +
    "body and quantity as for Meter. seconds: how much history to show (default 8).",
  props: graphProps,
  component: GraphView,
});

const curveProps = z.object({
  label: z.string(),
  x: z.array(z.number()),
  y: z.array(z.number()),
  xLabel: z.string().default("x"),
  yLabel: z.string().default("y"),
});

function CurveView({ props }: { props: z.infer<typeof curveProps> }) {
  const xs = props.x ?? [];
  const ys = props.y ?? [];
  const points = xs.slice(0, ys.length).map((x, index) => ({ x: Number(x), y: Number(ys[index]) }));
  return (
    <figure className="lab-card lab-curve">
      <figcaption className="lab-card__kicker">{props.label}</figcaption>
      <LinePlot points={points} xLabel={props.xLabel ?? "x"} yLabel={props.yLabel ?? "y"} />
    </figure>
  );
}

export const Curve = defineComponent({
  name: "Curve",
  description:
    "A curve drawn from a formula, for maths and money questions that need no physics World (growth, " +
    "interest, profit against price, a population over the years, any y = f(x)). x and y are lists of numbers of the same length: make x with " +
    "@Range(from, to, count) and y with @Each(xs, \"t\", <formula using t and $variables>), so the curve " +
    "redraws when a Slider moves. Use it instead of a World, never together with one.",
  props: curveProps,
  component: CurveView,
});

const readoutProps = z.object({
  label: z.string(),
  value: z.number(),
  unit: z.string().optional(),
});

function ReadoutView({ props }: { props: z.infer<typeof readoutProps> }) {
  return (
    <div className="lab-meter">
      <span className="lab-meter__label">{props.label}</span>
      <span className="lab-meter__value">
        {formatValue(typeof props.value === "number" ? props.value : null)}
        {props.unit ? <small> {props.unit}</small> : null}
      </span>
    </div>
  );
}

export const Readout = defineComponent({
  name: "Readout",
  description:
    "Shows one number worked out from a formula of $variables (for example the final amount under a " +
    "Curve). For anything measured in a World use Meter instead.",
  props: readoutProps,
  component: ReadoutView,
});
