"use client";

import { defineComponent } from "@openuidev/react-lang";
import { z } from "zod";
import { QUANTITIES, QUANTITY_NAMES } from "../measure/quantities";
import { formatValue, useMeasurement } from "./bench";
import { useFresh } from "./highlight";

const meterProps = z.object({
  label: z.string(),
  body: z.string(),
  quantity: z.enum(QUANTITY_NAMES),
  unit: z.string().optional(),
});

function MeterView({ props }: { props: z.infer<typeof meterProps> }) {
  const value = useMeasurement(props.body, props.quantity);
  const fresh = useFresh(props.label);
  return (
    <div className={`lab-meter${fresh}`}>
      <span className="lab-meter__label">{props.label}</span>
      <span className="lab-meter__value">
        {formatValue(value, props.unit ?? QUANTITIES[props.quantity]?.unit)}
        <small> {props.unit ?? QUANTITIES[props.quantity]?.unit}</small>
      </span>
      {value === null && props.quantity === "period" ? <span className="lab-meter__hint">measuring one full swing…</span> : null}
      {value === null && props.quantity === "averageReaction" ? <span className="lab-meter__hint">finish a full run…</span> : null}
    </div>
  );
}

export const Meter = defineComponent({
  name: "Meter",
  description:
    "An instrument that measures the running simulation (not a formula). body: id of the Ball, Block, Rocket or Satellite " +
    "to watch. quantity: time (s since start), speed (m/s), height (m above y = 0), distance (m travelled sideways from its start), kineticEnergy (J), " +
    "potentialEnergy (J, relative to y = 0), period (s for one full back-and-forth, detected from the " +
    "motion), maxHeight (m, the highest point reached since the start), fuel (kg of fuel left in a Rocket), " +
    "altitude (m above a Planet's surface; height means the same in a planet World) or orbits (trips round the Planet " +
    "since the launch, e.g. 1.00 after one full orbit); for a ReactionTest, body is its id and quantity is reactionTime (ms, the latest tap), averageReaction (ms, average of the latest full run) or reactionRounds (rounds done). unit is only needed to override the default.",
  props: meterProps,
  component: MeterView,
});
