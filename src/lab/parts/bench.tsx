"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { LabBench } from "../measure/LabBench";
import type { QuantityName } from "../measure/quantities";

/** A bench nobody connects to, so instruments outside an Experiment simply read nothing. */
const BenchContext = createContext(new LabBench());

export const BenchProvider = BenchContext.Provider;

export function useBench(): LabBench {
  return useContext(BenchContext);
}

/** The live value of one quantity of one body, refreshed a few times a second. */
export function useMeasurement(body: string, quantity: QuantityName): number | null {
  const bench = useBench();
  const [value, setValue] = useState<number | null>(null);

  useEffect(() => {
    const instrument = bench.add(body, quantity);
    const stop = bench.subscribe(() => setValue(instrument.value));
    return () => {
      stop();
      bench.remove(instrument);
    };
  }, [bench, body, quantity]);

  return value;
}

/** Numbers as a student should read them: a few significant digits, no noise. */
export function formatValue(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "–";
  const size = Math.abs(value);
  // A body resting a hair below zero reads as zero, not "-0.00".
  if (size < 0.005) return "0.00";
  if (size >= 10000) return Math.round(value).toLocaleString("en-US");
  if (size >= 100) return value.toFixed(1);
  return value.toFixed(2);
}
