"use client";

import { useEffect } from "react";

/** Sends a visitor on to the mission in the app; link-preview crawlers run no script and stay on the preview tags. */
export function OpenMission({ href }: { href: string }) {
  useEffect(() => window.location.replace(href), [href]);
  return null;
}
