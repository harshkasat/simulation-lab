"use client";

import { useState, type PointerEvent } from "react";
import { formatValue } from "./bench";

export interface PlotPoint {
  x: number;
  y: number;
}

const WIDTH = 640;
const HEIGHT = 240;
const MARGIN = { top: 14, right: 16, bottom: 34, left: 52 };

/** Round tick values (1, 2 or 5 times a power of ten) covering [min, max]. */
function ticks(min: number, max: number, about: number): number[] {
  const rough = (max - min) / about;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((factor) => factor * power).find((candidate) => candidate >= rough) ?? rough;
  const values: number[] = [];
  for (let value = Math.ceil(min / step) * step; value <= max + step * 1e-9; value += step) values.push(value);
  return values;
}

const tickLabel = (value: number) => (Math.abs(value) >= 1000 ? Math.round(value).toLocaleString("en-US") : String(+value.toFixed(2)));

/**
 * One line on labelled axes, with a crosshair that reads out the nearest point on hover.
 * Used by Graph (a measurement over time) and Curve (a formula).
 */
export function LinePlot({ points, xLabel, yLabel }: { points: PlotPoint[]; xLabel: string; yLabel: string }) {
  const [hovered, setHovered] = useState<number | null>(null);
  const usable = points.filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y));

  if (usable.length < 2) {
    return (
      <svg className="lab-plot" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={`${yLabel} against ${xLabel}: waiting for data`}>
        <text className="lab-plot__empty" x={WIDTH / 2} y={HEIGHT / 2} textAnchor="middle">
          Waiting for data…
        </text>
      </svg>
    );
  }

  const xs = usable.map((point) => point.x);
  const ys = usable.map((point) => point.y);
  const xMin = Math.min(...xs);
  const xMax = Math.max(...xs, xMin + 1e-9);
  // Start the value axis at zero when the data allows, and leave a little headroom.
  const yLow = Math.min(0, ...ys);
  const yHigh = Math.max(...ys, yLow + 1e-9);
  const yMax = yHigh + (yHigh - yLow) * 0.08;
  const toX = (x: number) => MARGIN.left + ((x - xMin) / (xMax - xMin)) * (WIDTH - MARGIN.left - MARGIN.right);
  const toY = (y: number) => HEIGHT - MARGIN.bottom - ((y - yLow) / (yMax - yLow)) * (HEIGHT - MARGIN.top - MARGIN.bottom);
  const path = usable.map((point, index) => `${index === 0 ? "M" : "L"}${toX(point.x).toFixed(1)},${toY(point.y).toFixed(1)}`).join("");

  const onMove = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * WIDTH;
    let nearest = 0;
    usable.forEach((point, index) => {
      if (Math.abs(toX(point.x) - x) < Math.abs(toX(usable[nearest].x) - x)) nearest = index;
    });
    setHovered(nearest);
  };
  const marked = hovered !== null ? usable[Math.min(hovered, usable.length - 1)] : null;

  return (
    <svg
      className="lab-plot"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label={`${yLabel} against ${xLabel}`}
      onPointerMove={onMove}
      onPointerLeave={() => setHovered(null)}
    >
      {ticks(yLow, yMax, 4).map((value) => (
        <g key={`y${value}`}>
          <line className="lab-plot__grid" x1={MARGIN.left} x2={WIDTH - MARGIN.right} y1={toY(value)} y2={toY(value)} />
          <text className="lab-plot__tick" x={MARGIN.left - 8} y={toY(value) + 4} textAnchor="end">
            {tickLabel(value)}
          </text>
        </g>
      ))}
      {ticks(xMin, xMax, 6).map((value) => (
        <text key={`x${value}`} className="lab-plot__tick" x={toX(value)} y={HEIGHT - MARGIN.bottom + 16} textAnchor="middle">
          {tickLabel(value)}
        </text>
      ))}
      <text className="lab-plot__axis" x={WIDTH - MARGIN.right} y={HEIGHT - 4} textAnchor="end">
        {xLabel}
      </text>
      <text className="lab-plot__axis" x={MARGIN.left} y={10}>
        {yLabel}
      </text>
      <path className="lab-plot__line" d={path} />
      {marked ? (
        <g>
          <line className="lab-plot__crosshair" x1={toX(marked.x)} x2={toX(marked.x)} y1={MARGIN.top} y2={HEIGHT - MARGIN.bottom} />
          <circle className="lab-plot__dot" cx={toX(marked.x)} cy={toY(marked.y)} r={5} />
          <text className="lab-plot__readout" x={WIDTH - MARGIN.right} y={10} textAnchor="end">
            {xLabel} {formatValue(marked.x)} · {yLabel} {formatValue(marked.y)}
          </text>
        </g>
      ) : null}
    </svg>
  );
}
