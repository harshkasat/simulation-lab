"use client";

import { useRef, useState, type FormEvent } from "react";
import { Stars } from "@/lab/parts/Stars";
import { Achievements } from "@/lab/share/Achievement";
import { ShareOnX } from "@/lab/share/ShareOnX";
import { missionsDone, totalStars } from "./catalogue";
import { useGame } from "./GameProvider";
import { MissionIcon } from "./MissionIcon";
import { MISSIONS, missionsIn, nextMission, SUBJECTS, type Mission, type Subject } from "./missions";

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

type SubjectTab = Subject | "all";

const TABS: Record<SubjectTab, { label: string; icon: string }> = {
  all: { label: "All", icon: "✨" },
  physics: { label: "Physics", icon: "🚀" },
  finance: { label: "Finance", icon: "💰" },
  history: { label: "History", icon: "🏛️" },
  geography: { label: "Geography", icon: "🌍" },
  psychology: { label: "Psychology", icon: "🧠" },
};

/** A row of subject filters above the map; each shows how many missions it holds. */
function SubjectTabs({ active, onPick }: { active: SubjectTab; onPick: (tab: SubjectTab) => void }) {
  return (
    <div className="subjects" role="group" aria-label="Show missions by subject">
      {(["all", ...SUBJECTS] as SubjectTab[]).map((tab) => {
        const count = missionsIn(tab).length;
        return (
          <button
            key={tab}
            type="button"
            className={`subject ${count === 0 ? "is-empty" : ""}`}
            aria-pressed={active === tab}
            onClick={() => onPick(tab)}
          >
            <span className="subject__icon" aria-hidden>
              {TABS[tab].icon}
            </span>
            {TABS[tab].label}
            <span className="subject__count">
              {count}
              <span className="visually-hidden"> {count === 1 ? "mission" : "missions"}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** The curated missions, filtered by subject. Nothing is locked: the map only suggests where to go next. */
export function MissionMap({ onPlay }: { onPlay: (mission: Mission) => void }) {
  const { progress } = useGame();
  const [subject, setSubject] = useState<SubjectTab>("all");
  const next = nextMission(progress);
  const shown = missionsIn(subject);
  return (
    <section className="map" aria-labelledby="map-title">
      <header className="map__head">
        <h2 id="map-title">Mission map</h2>
        <p>
          {missionsDone(progress)} of {MISSIONS.length} solved · {totalStars(progress)} of {MISSIONS.length * 3} stars. Play them in any order.
        </p>
      </header>
      <SubjectTabs active={subject} onPick={setSubject} />
      {shown.length === 0 ? (
        <p className="map__empty" role="status">
          {TABS[subject].icon} {TABS[subject].label} missions are on their way. Try another subject, or invent your own above!
        </p>
      ) : null}
      <ol className="map__grid">
        {shown.map((mission) => {
          const index = MISSIONS.indexOf(mission);
          const stars = progress.missions[mission.id]?.stars ?? 0;
          const isNext = next?.id === mission.id;
          const brag = Achievements.ofProgress(mission.id, progress);
          return (
            <li key={mission.id} className="map__item">
              <button type="button" className={`mission ${isNext ? "is-next" : ""} ${stars > 0 ? "is-done" : ""} ${brag ? "has-share" : ""}`} onClick={() => onPlay(mission)}>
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
              {/* Beside the card, not inside it: a link in a button is invalid and its click would open the mission. */}
              {brag ? (
                <span className="mission__share">
                  <ShareOnX achievement={brag} small />
                </span>
              ) : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
