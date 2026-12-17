import type { ReactNode } from "react";
import "./MissionIcon.css";

const INK = "#231f3d";
const line = { stroke: INK, strokeWidth: 3, strokeLinecap: "round", strokeLinejoin: "round", fill: "none" } as const;

/** One small drawing per curated mission, in the same ink-and-colour style as the experiment canvas. */
const DRAWINGS: Record<string, ReactNode> = {
  pendulum: (
    <>
      <path {...line} d="M14 10h36M32 10l14 32" />
      <path {...line} strokeDasharray="1 7" d="M32 10L18 42" />
      <circle cx="46" cy="44" r="9" fill="#ff6b4a" stroke={INK} strokeWidth="3" />
    </>
  ),
  ramp: (
    <>
      <path d="M8 52h48L8 20z" fill="#ded8fb" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <rect x="20" y="13" width="15" height="12" rx="2" fill="#ffc533" stroke={INK} strokeWidth="3" transform="rotate(33.700 27 19)" />
    </>
  ),
  launch: (
    <>
      <path {...line} strokeDasharray="2 7" d="M8 52Q30-8 56 50" />
      <circle cx="33" cy="21" r="8" fill="#2d9cff" stroke={INK} strokeWidth="3" />
      <path {...line} d="M6 56h52" />
    </>
  ),
  collision: (
    <>
      <circle cx="22" cy="36" r="14" fill="#ff6b4a" stroke={INK} strokeWidth="3" />
      <circle cx="48" cy="42" r="8" fill="#2d9cff" stroke={INK} strokeWidth="3" />
      <path {...line} d="M40 18l4 6M47 14v8M54 18l-4 6M6 54h52" />
    </>
  ),
  spring: (
    <>
      <path {...line} d="M16 8h32M32 8v4l-8 4 16 5-16 5 16 5-8 4v3" />
      <circle cx="32" cy="46" r="10" fill="#22b573" stroke={INK} strokeWidth="3" />
    </>
  ),
  interest: (
    <>
      <path {...line} d="M8 8v46h48" />
      <path {...line} stroke="#5746e8" d="M12 48c18-2 30-10 40-36" />
      <circle cx="42" cy="42" r="8" fill="#ffc533" stroke={INK} strokeWidth="3" />
    </>
  ),
  rocket: (
    <>
      <path d="M32 6c9 8 11 20 8 34H24c-3-14-1-26 8-34z" fill="#fff" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <path d="M24 30l-9 10 9 0zM40 30l9 10-9 0z" fill="#ff6b4a" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <circle cx="32" cy="22" r="5" fill="#2d9cff" stroke={INK} strokeWidth="3" />
      <path {...line} stroke="#ffc533" strokeWidth="4" d="M28 46v8M36 46v10" />
    </>
  ),
  orbit: (
    <>
      <ellipse cx="32" cy="32" rx="27" ry="15" fill="none" stroke={INK} strokeWidth="2.500" strokeDasharray="2 6" strokeLinecap="round" transform="rotate(-20 32 32)" />
      <circle cx="32" cy="32" r="12" fill="#8fd0ff" stroke={INK} strokeWidth="3" />
      <path d="M25 28c3-3 7-2 8 1s-3 5-6 3zM35 37c2-2 5-1 5 1s-3 3-5 1z" fill="#22b573" />
      <path d="M50 14l4 4-4 4-4-4z" fill="#fff" stroke={INK} strokeWidth="2.500" strokeLinejoin="round" />
      <path d="M45 10l-3 3M55 22l3 3" stroke="#2d9cff" strokeWidth="4" strokeLinecap="round" />
    </>
  ),
  lemonade: (
    <>
      <path d="M18 18h28l-4 38H22z" fill="#fff" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <path d="M20 30h24l-2.600 24H22.600z" fill="#ffc533" />
      <path {...line} d="M38 18l6-12" />
      <circle cx="46" cy="20" r="8" fill="#fff36b" stroke={INK} strokeWidth="3" />
      <path {...line} strokeWidth="2" d="M46 14v12M40 20h12" />
    </>
  ),
  rabbits: (
    <>
      <path d="M4 52c8-10 48-10 56 0z" fill="#22b573" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <ellipse cx="26" cy="16" rx="4" ry="11" fill="#fff" stroke={INK} strokeWidth="3" transform="rotate(-12 26 16)" />
      <ellipse cx="36" cy="16" rx="4" ry="11" fill="#fff" stroke={INK} strokeWidth="3" transform="rotate(12 36 16)" />
      <circle cx="31" cy="36" r="11" fill="#fff" stroke={INK} strokeWidth="3" />
      <circle cx="27" cy="34" r="1.800" fill={INK} />
      <circle cx="35" cy="34" r="1.800" fill={INK} />
      <circle cx="31" cy="39" r="2" fill="#ff6b4a" />
    </>
  ),
  reaction: (
    <>
      <path d="M14 30c0-12 9-20 19-20s18 7 18 17c0 6-3 10-7 13v12H26v-6h-6c-3 0-5-2-5-5v-5l-3-2z" fill="#ffd9ec" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <path {...line} d="M30 20c3 0 5 2 5 5M38 30c0-3 3-5 6-4M26 34c2 2 5 2 7 0" />
      <path d="M50 4l-8 13h6l-5 11 11-15h-6l4-9z" fill="#ffc533" stroke={INK} strokeWidth="2.500" strokeLinejoin="round" />
    </>
  ),
  news: (
    <>
      <path {...line} stroke="#c9a96a" strokeWidth="5" d="M14 46L32 20L50 44" />
      <circle cx="14" cy="46" r="7" fill="#ff6b4a" stroke={INK} strokeWidth="3" />
      <circle cx="32" cy="20" r="7" fill="#ffc533" stroke={INK} strokeWidth="3" />
      <circle cx="50" cy="44" r="7" fill="#fff" stroke={INK} strokeWidth="3" />
      <circle cx="43" cy="34" r="5" fill="#2d9cff" stroke={INK} strokeWidth="2.500" />
      <path {...line} strokeWidth="2.500" d="M24 9l3 4M32 6v5M40 9l-3 4" />
    </>
  ),
  flask: (
    <>
      <path d="M26 8h12M28 8v16L14 50a4 4 0 0 0 4 6h28a4 4 0 0 0 4-6L36 24V8" fill="#fff" stroke={INK} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
      <path d="M21 40h22l6 11a2 2 0 0 1-2 3H17a2 2 0 0 1-2-3z" fill="#5746e8" />
      <circle cx="29" cy="47" r="2.500" fill="#fff" />
      <circle cx="37" cy="43" r="1.500" fill="#fff" />
    </>
  ),
};

export function MissionIcon({ id, size = 64 }: { id: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      {DRAWINGS[id] ?? DRAWINGS.flask}
    </svg>
  );
}
