"use client";

import { defineComponent, reactive, useStateField } from "@openuidev/react-lang";
import { z } from "zod";

const sliderProps = z.object({
  label: z.string(),
  value: reactive(z.number()),
  min: z.number(),
  max: z.number(),
  step: z.number().optional(),
  unit: z.string().optional(),
});

function SliderView({ props }: { props: z.infer<typeof sliderProps> }) {
  const field = useStateField("value", props.value);
  const value = typeof field.value === "number" ? field.value : props.min;
  return (
    <label className="lab-slider">
      <span className="lab-slider__label">{props.label}</span>
      <span className="lab-slider__value">
        {value}
        {props.unit ? <small> {props.unit}</small> : null}
      </span>
      <input
        type="range"
        min={props.min}
        max={props.max}
        step={props.step ?? (props.max - props.min) / 100}
        value={value}
        onChange={(event) => field.setValue(Number(event.target.value))}
      />
    </label>
  );
}

export const Slider = defineComponent({
  name: "Slider",
  description:
    "A slider the student drags. Bind `value` to a $variable and use that $variable in a thing's props " +
    "(mass, length, friction, angle, gravity ...) so the running simulation changes with it.",
  props: sliderProps,
  component: SliderView,
});

const toggleProps = z.object({
  label: z.string(),
  value: reactive(z.boolean()),
});

function ToggleView({ props }: { props: z.infer<typeof toggleProps> }) {
  const field = useStateField("value", props.value);
  return (
    <label className="lab-toggle">
      <input type="checkbox" checked={field.value === true} onChange={(event) => field.setValue(event.target.checked)} />
      <span>{props.label}</span>
    </label>
  );
}

export const Toggle = defineComponent({
  name: "Toggle",
  description:
    "An on/off switch bound to a boolean $variable. Use the $variable in expressions, for example " +
    "`$onMoon ? 1.62 : 9.8` as a World's gravity.",
  props: toggleProps,
  component: ToggleView,
});
