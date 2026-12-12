import { defineFunction } from "@openuidev/react-lang";
import { z } from "zod";

/**
 * Maths the language does not have built in (it has + - * / % and rounding only). Programs call
 * these as @Pow(...), @Range(...) and so on; they are pure and run in the browser.
 */

const degrees = (value: number) => (value * Math.PI) / 180;

export const labFunctions = [
  defineFunction({
    name: "Pow",
    description: "base raised to the power exponent, e.g. growth: start * @Pow(1 + rate / 100, years).",
    params: z.object({ base: z.number(), exponent: z.number() }),
    returns: z.number(),
    fn: ({ base, exponent }) => Math.pow(base, exponent),
  }),
  defineFunction({
    name: "Sqrt",
    description: "Square root.",
    params: z.object({ value: z.number() }),
    returns: z.number(),
    fn: ({ value }) => Math.sqrt(value),
  }),
  defineFunction({
    name: "Sin",
    description: "Sine of an angle in degrees, e.g. a launch's upward speed: speed * @Sin(angle).",
    params: z.object({ degrees: z.number() }),
    returns: z.number(),
    fn: (args) => Math.sin(degrees(args.degrees)),
  }),
  defineFunction({
    name: "Cos",
    description: "Cosine of an angle in degrees, e.g. a launch's sideways speed: speed * @Cos(angle).",
    params: z.object({ degrees: z.number() }),
    returns: z.number(),
    fn: (args) => Math.cos(degrees(args.degrees)),
  }),
  defineFunction({
    name: "Range",
    description: "A list of `count` evenly spaced numbers from `from` to `to` inclusive, for a Curve's x.",
    params: z.object({ from: z.number(), to: z.number(), count: z.number() }),
    returns: z.array(z.number()),
    fn: ({ from, to, count }) => {
      const steps = Math.min(Math.max(Math.round(count), 2), 500);
      return Array.from({ length: steps }, (_, index) => from + ((to - from) * index) / (steps - 1));
    },
  }),
];
