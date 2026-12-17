import { useSyncExternalStore } from "react";

const subscribe = (tick: () => void) => {
  const timer = window.setInterval(tick, 1000);
  return () => window.clearInterval(timer);
};
const seconds = () => Math.floor(Date.now() / 1000);
const onServer = () => null;

/** The visitor's clock, ticking each second. Null on the server and in the first browser render, so they match. */
export function useClock(): Date | null {
  const now = useSyncExternalStore(subscribe, seconds, onServer);
  return now === null ? null : new Date(now * 1000);
}
