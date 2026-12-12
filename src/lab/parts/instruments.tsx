"use client";

import { defineComponent } from "@openuidev/react-lang";
import { z } from "zod";
import { QUANTITIES, QUANTITY_NAMES } from "../measure/quantities";
import { formatValue, useMeasurement } from "./bench";

const meterProps = z.object({
  label: z.string(),
  body: z.string(),
  quantity: z.enum(QUANTITY_NAMES),
  unit: z.string().optional(),
});

function MeterView({ props }: { props: z.infer<typeof meterProps> }) {
  const value = useMeasurement(props.body, props.quantity);
  return (
    <div className="lab-meter">
      <span className="lab-meter__label">{props.label}</span>
      <span className="lab-meter__value">
        {formatValue(value)}
        <small> {props.unit ?? QUANTITIES[props.quantity]?.unit}</small>
      </span>
      {value === null && props.quantity === "period" ? <span className="lab-meter__hint">measuring one full swing…</span> : null}
    </div>
  );
}

export const Meter = defineComponent({
  name: "Meter",
  description:
    "An instrument that measures the running simulation (not a formula). body: id of the Ball or Block " +
    "to watch. quantity: time (s since start), speed (m/s), height (m above y = 0), distance (m travelled sideways from its start), kineticEnergy (J), " +
    "potentialEnergy (J, relative to y = 0) or period (s for one full back-and-forth, detected from the " +
    "motion). unit is only needed to override the default.",
  props: meterProps,
  component: MeterView,
});
