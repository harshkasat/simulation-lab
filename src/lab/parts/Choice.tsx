"use client";

import { defineComponent, reactive, useStateField } from "@openuidev/react-lang";
import { z } from "zod";
import { useFresh } from "./highlight";
import { useMission } from "./mission";
import { SPREAD_STYLES } from "./Spread.styles";

const choiceProps = z.object({
  label: z.string(),
  value: reactive(z.number()),
  options: z.array(z.string()),
  values: z.array(z.number()),
});

function ChoiceView({ props }: { props: z.infer<typeof choiceProps> }) {
  const field = useStateField("value", props.value);
  const { report, view } = useMission();
  const fresh = useFresh(props.label);
  const values = props.values ?? [];
  const locked = view?.steps.experiment.state === "locked";
  const choose = (value: number) => {
    if (value === field.value) return;
    field.setValue(value);
    report({ type: "controlMoved" });
  };
  return (
    <fieldset className={`lab-choice${fresh}`}>
      <style href="simulation-lab-spread" precedence="default">
        {SPREAD_STYLES}
      </style>
      <legend className="lab-choice__label">{props.label}</legend>
      <div className="lab-choice__options" role="radiogroup" aria-label={props.label}>
        {(props.options ?? []).slice(0, values.length).map((option, index) => {
          const chosen = field.value === values[index];
          return (
            <button
              key={index}
              type="button"
              role="radio"
              aria-checked={chosen}
              className={`lab-option ${chosen ? "is-chosen" : ""}`}
              disabled={locked}
              onClick={() => choose(values[index])}
            >
              {option}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export const Choice = defineComponent({
  name: "Choice",
  description:
    "Buttons for picking one of a few named options (2 to 5), for example how news travels. Bind `value` to a $variable; " +
    "`values` are the numbers the $variable takes for each option, in the same order as `options` (for example the speed of " +
    "each way to travel). Use it like a Slider when the choices have names.",
  props: choiceProps,
  component: ChoiceView,
});
