"use client";

import { dailyDone, dailyMission, liveDailyStreak, msUntilNextDaily } from "./daily";
import { useGame } from "./GameProvider";
import { MissionIcon } from "./MissionIcon";
import { MISSIONS, type Mission } from "./missions";
import { Flame } from "./TopBar";
import { useClock } from "./useClock";

const countdown = (ms: number) => {
  const total = Math.ceil(ms / 1000);
  const [h, m, s] = [Math.floor(total / 3600), Math.floor(total / 60) % 60, total % 60];
  return `${h}h ${String(m).padStart(2, "0")}m ${String(s).padStart(2, "0")}s`;
};

/** Today's mission, the bonus for finishing it, the daily streak and the time until the next one. */
export function DailyCard({ onPlay }: { onPlay: (mission: Mission) => void }) {
  const { game, progress } = useGame();
  const now = useClock();
  const mission = now ? dailyMission(now, MISSIONS) : undefined;
  // Until the browser knows its own date, keep the space so nothing jumps.
  if (!now || !mission) return <section className="daily daily--waiting" aria-hidden />;

  const done = dailyDone(progress, now);
  const streak = liveDailyStreak(progress, now);
  return (
    <section className={`daily ${done ? "is-done" : ""}`} aria-labelledby="daily-title">
      <span className="daily__art" aria-hidden>
        <MissionIcon id={mission.id} size={84} />
      </span>
      <div className="daily__body">
        <span className="daily__kicker">Mission of the day</span>
        <h2 id="daily-title">{mission.name}</h2>
        <p className="daily__meta">
          {mission.topic}
          <span className={`difficulty difficulty--${mission.difficulty.toLowerCase()}`}>{mission.difficulty}</span>
          {done ? <b className="daily__state">Done today</b> : <b className="daily__bonus">+{game.rules.dailyBonus()} XP bonus</b>}
        </p>
      </div>
      <div className="daily__side">
        <span className="daily__streak" title="Missions of the day finished in a row">
          <Flame />
          {streak} day{streak === 1 ? "" : "s"} in a row
        </span>
        <span className="daily__next">
          Next mission in <time>{countdown(msUntilNextDaily(now))}</time>
        </span>
        <button type="button" className={`btn ${done ? "btn--quiet" : "btn--primary"}`} onClick={() => onPlay(mission)}>
          {done ? "Play again" : "Play today's mission"}
        </button>
      </div>
    </section>
  );
}
