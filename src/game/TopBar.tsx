"use client";

import { useRef } from "react";
import { Achievements } from "@/lab/share/Achievement";
import { ShareOnX } from "@/lab/share/ShareOnX";
import { BADGES, RANKS, missionsDone, rankFor, totalStars } from "./catalogue";
import { liveDailyStreak } from "./daily";
import { useGame } from "./GameProvider";
import { useClock } from "./useClock";

const icon = { width: 20, height: 20, viewBox: "0 0 24 24", "aria-hidden": true } as const;

export const Flame = () => (
  <svg {...icon} className="icon icon--flame">
    <path d="M12 2c1 4 5 5.500 5 10.500A5 5 0 0 1 7 12.500c0-1.800.8-3 1.800-4 .2 1.600 1 2.500 2 2.500C11.800 8 10.500 5 12 2z" />
  </svg>
);
const Star = () => (
  <svg {...icon} className="icon icon--star">
    <path d="M12 2.6l2.9 6 6.6.9-4.800 4.600 1.200 6.500L12 17.500l-5.900 3.100 1.200-6.500L2.500 9.500l6.600-.9z" />
  </svg>
);
const Trophy = () => (
  <svg {...icon} className="icon icon--trophy">
    <path d="M7 3h10v3h3v2a4 4 0 0 1-4 4h-.400A5 5 0 0 1 13 14.900V18h3v3H8v-3h3v-3.100A5 5 0 0 1 8.400 12H8a4 4 0 0 1-4-4V6h3zm0 5H6a2 2 0 0 0 1.200 1.800zm10 0v1.800A2 2 0 0 0 18 8z" />
  </svg>
);

const Speaker = ({ on }: { on: boolean }) => (
  <svg {...icon} className="icon icon--speaker">
    <path d="M4 9h4l5-4v14l-5-4H4z" />
    {on ? <path className="icon__line" d="M16 8.500a5 5 0 0 1 0 7M18.500 6a8.500 8.500 0 0 1 0 12" /> : <path className="icon__line" d="M16.500 9.500l5 5m0-5l-5 5" />}
  </svg>
);

/** Rank, XP, streak and stars, always in view. The rank opens the trophy shelf. */
export function TopBar({ live, onHome }: { live: boolean; onHome: () => void }) {
  const { progress, soundOn, toggleSound } = useGame();
  const shelf = useRef<HTMLDialogElement>(null);
  const now = useClock();
  const streak = now ? liveDailyStreak(progress, now) : 0;
  const standing = rankFor(progress.xp);
  const open = () => shelf.current?.showModal();

  return (
    <header className="topbar">
      <button type="button" className="brand" onClick={onHome} title="Back to the mission map">
        <span className="brand__mark" aria-hidden />
        Simulation Lab
      </button>
      <div className="topbar__stats">
        <button type="button" className="rank" onClick={open} title="Open your trophy shelf">
          <span className="rank__level" aria-hidden>
            {standing.level}
          </span>
          <span className="rank__body">
            <span className="rank__name">{standing.rank.name}</span>
            <span className="xpbar" role="progressbar" aria-label="XP towards the next rank" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(standing.fraction * 100)}>
              <span style={{ width: `${standing.fraction * 100}%` }} />
            </span>
          </span>
          <span className="rank__xp">{progress.xp} XP</span>
        </button>
        <span className="stat" title="Missions of the day finished in a row">
          <Flame />
          {streak}
          <span className="visually-hidden"> day daily streak</span>
        </span>
        <span className="stat" title="Stars earned">
          <Star />
          {totalStars(progress)}
          <span className="visually-hidden"> stars</span>
        </span>
        <button type="button" className="stat stat--button" onClick={open} title="Open your trophy shelf">
          <Trophy />
          {progress.badges.length}/{BADGES.length}
          <span className="visually-hidden"> badges</span>
        </button>
        <button type="button" className="stat stat--button" onClick={toggleSound} aria-pressed={soundOn} title={soundOn ? "Sound is on" : "Sound is off"}>
          <Speaker on={soundOn} />
          <span className="visually-hidden">Sound effects</span>
        </button>
        <span className={`badge ${live ? "badge--live" : ""}`} title={live ? "A model builds a mission for any question you type" : "No model connected: only the ready-made missions can be played"}>
          {live ? "Live" : "Replay"}
        </span>
      </div>

      <dialog ref={shelf} className="shelf" aria-labelledby="shelf-title">
        <form method="dialog" className="shelf__head">
          <h2 id="shelf-title">Your trophy shelf</h2>
          <button className="btn btn--quiet" aria-label="Close the trophy shelf">
            Close
          </button>
        </form>
        <p className="shelf__summary">
          <b>{progress.xp} XP</b> · Missions solved: {missionsDone(progress)} · {totalStars(progress)} stars · {streak} day daily streak
          {standing.next ? ` · ${standing.next.xp - progress.xp} XP to ${standing.next.name}` : " · top rank reached"}
        </p>
        <h3>Ranks</h3>
        <ol className="shelf__ranks">
          {RANKS.map((rank, index) => (
            <li key={rank.name} className={index + 1 === standing.level ? "is-current" : index + 1 < standing.level ? "is-passed" : ""}>
              <b>{index + 1}</b>
              <span>{rank.name}</span>
              <small>{rank.xp} XP</small>
            </li>
          ))}
        </ol>
        <h3>Badges</h3>
        <ul className="shelf__badges">
          {BADGES.map((badge) => {
            const earned = progress.badges.includes(badge.id);
            return (
              <li key={badge.id} className={earned ? "is-earned" : ""}>
                <Trophy />
                <span>
                  <b>{badge.name}</b>
                  <small>{earned ? "Earned" : badge.how}</small>
                </span>
                <em>+{badge.xp} XP</em>
                {earned ? <ShareOnX achievement={Achievements.ofBadge(badge.id, progress.xp)} small /> : null}
              </li>
            );
          })}
        </ul>
      </dialog>
    </header>
  );
}
