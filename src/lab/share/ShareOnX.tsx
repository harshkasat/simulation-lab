"use client";

import { useSyncExternalStore } from "react";
import { XPost, type Achievement } from "./Achievement";

const noChange = () => () => {};
const origin = () => window.location.origin;
const noOrigin = () => null;

/** Opens X's composer with a brag post and the achievement's link; nothing when the achievement cannot be shared. */
export function ShareOnX({ achievement, small = false }: { achievement: Achievement; small?: boolean }) {
  const site = useSyncExternalStore(noChange, origin, noOrigin);
  const href = site ? new XPost().intentUrl(achievement, site) : null;
  if (!href) return null;
  return (
    <a className={small ? "btn btn--x btn--small" : "btn btn--x"} href={href} target="_blank" rel="noopener noreferrer">
      <span aria-hidden>𝕏</span> Share on X
    </a>
  );
}
