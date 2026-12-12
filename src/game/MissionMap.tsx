"use client";

import { useRef, useState, type FormEvent } from "react";
import { Stars } from "@/lab/parts/Stars";
import { missionsDone, totalStars } from "./catalogue";
import { useGame } from "./GameProvider";
import { MissionIcon } from "./MissionIcon";
import { MISSIONS, nextMission, type Mission } from "./missions";

const IDEAS = [
  "Why doesn't a heavy ball fall faster than a light one?",
  "How far does a ball fly when it rolls off a table?",
  "Why does a bouncy ball lose height on every bounce?",
  "How big does a loan get if nobody pays it back?",
];

/** The heart of the game: type any question and the lab builds a mission for it. */
export function InventBox({ live, onAsk }: { live: boolean; onAsk: (question: string) => void }) {
  const [draft, setDraft] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (draft.trim()) onAsk(draft);
  };
  const suggest = (idea: string) => {
    setDraft(idea);
    input.current?.focus();
  };
  return (
    <section className="invent" aria-labelledby="invent-title">
      <div className="invent__art" aria-hidden>
        <MissionIcon id="flask" size={112} />
      </div>
      <div className="invent__body">
        <span className="invent__kicker">Your question, your mission</span>
        <h1 id="invent-title">Invent your own mission</h1>
        <p className="invent__lead">
          Ask anything you wonder about. The lab builds a real experiment for it, with sliders to drag, a prediction to
          make and a challenge to beat.
        </p>
        <form className="invent__form" onSubmit={submit}>
          <input
            ref={input}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="What do you wonder about? Try: does a heavier pendulum swing slower?"
            aria-label="Your question"
          />
          <button type="submit" className="btn btn--sun" disabled={!draft.trim()}>
            Build my lab
          </button>
        </form>
        <div className="invent__ideas">
          <span>Need an idea?</span>
          {IDEAS.map((idea) => (
            <button key={idea} type="button" className="chip chip--onprimary" onClick={() => suggest(idea)}>
              {idea}
            </button>
          ))}
        </div>
        <p className="invent__note">
          {live
            ? "A fresh lab takes about 20 to 60 seconds to build. You earn the Inventor badge for your first one."
            : "No model is connected right now, so your question is matched to the closest ready-made mission."}
        </p>
      </div>
    </section>
  );
}

/** The seven curated missions. Nothing is locked: the map only suggests where to go next. */
export function MissionMap({ onPlay }: { onPlay: (mission: Mission) => void }) {
  const { progress } = useGame();
  const next = nextMission(progress);
  return (
    <section className="map" aria-labelledby="map-title">
      <header className="map__head">
        <h2 id="map-title">Mission map</h2>
        <p>
          {missionsDone(progress)} of {MISSIONS.length} solved · {totalStars(progress)} of {MISSIONS.length * 3} stars. Play them in any order.
        </p>
      </header>
      <ol className="map__grid">
        {MISSIONS.map((mission, index) => {
          const stars = progress.missions[mission.id]?.stars ?? 0;
          const isNext = next?.id === mission.id;
          return (
            <li key={mission.id}>
              <button type="button" className={`mission ${isNext ? "is-next" : ""} ${stars > 0 ? "is-done" : ""}`} onClick={() => onPlay(mission)}>
                {isNext ? <span className="mission__next">Next up</span> : null}
                <span className={`mission__art mission__art--${index % 4}`}>
                  <MissionIcon id={mission.id} />
                </span>
                <span className="mission__meta">
                  Mission {index + 1} · {mission.topic}
                </span>
                <strong className="mission__name">{mission.name}</strong>
                <span className="mission__question">{mission.recording.question}</span>
                <span className="mission__foot">
                  <Stars earned={stars} />
                  <span className={`difficulty difficulty--${mission.difficulty.toLowerCase()}`}>{mission.difficulty}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
