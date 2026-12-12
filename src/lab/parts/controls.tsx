"use client";

import { defineComponent, reactive, useStateField } from "@openuidev/react-lang";
import { useRef, type CSSProperties, type KeyboardEvent } from "react";
import { z } from "zod";
import { useFresh } from "./highlight";
import { useMission } from "./mission";

/** Keys that move a range input. A burst of them counts as one move, like one drag. */
const MOVE_KEYS = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"];
const KEY_BURST_MS = 800;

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
  const { report, view } = useMission();
  const lastKey = useRef(0);
  const fresh = useFresh(props.label);
  const value = typeof field.value === "number" ? field.value : props.min;
  const fill = ((value - props.min) / (props.max - props.min || 1)) * 100;
  const onKeyDown = (event: KeyboardEvent) => {
    if (!MOVE_KEYS.includes(event.key)) return;
    if (event.timeStamp - lastKey.current > KEY_BURST_MS) report({ type: "controlMoved" });
    lastKey.current = event.timeStamp;
  };
  return (
    <label className={`lab-slider${fresh}`}>
      <span className="lab-slider__label">{props.label}</span>
      <output className="lab-slider__value">
        {value}
        {props.unit ? <small> {props.unit}</small> : null}
      </output>
      <input
        type="range"
        min={props.min}
        max={props.max}
        step={props.step ?? (props.max - props.min) / 100}
        value={value}
        disabled={view?.steps.experiment.state === "locked"}
        style={{ "--fill": `${fill}%` } as CSSProperties}
        onPointerDown={() => report({ type: "controlMoved" })}
        onKeyDown={onKeyDown}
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
  const { report, view } = useMission();
  const fresh = useFresh(props.label);
  const change = (checked: boolean) => {
    field.setValue(checked);
    report({ type: "controlMoved" });
  };
  return (
    <label className={`lab-toggle${fresh}`}>
      <input type="checkbox" role="switch" checked={field.value === true} disabled={view?.steps.experiment.state === "locked"} onChange={(event) => change(event.target.checked)} />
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
