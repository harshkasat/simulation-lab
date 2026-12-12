"use client";

import { Renderer } from "@openuidev/react-lang";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { GameProvider, useGame } from "@/game/GameProvider";
import { InventBox, MissionMap } from "@/game/MissionMap";
import { BuildingLab, BuildSteps, MissionComplete, MissionSteps } from "@/game/MissionProgress";
import { MISSIONS, ownMissionId, type Mission } from "@/game/missions";
import { TopBar } from "@/game/TopBar";
import { FreshProvider } from "@/lab/parts/highlight";
import { closest, recordings } from "@/lab/recordings";
import { AnswerError, connectSource, ReplaySource, type AnswerSource } from "@/lab/stream/AnswerSource";
import { ExperimentSession } from "@/lab/stream/ExperimentSession";
import { ProgramDiff } from "@/lab/stream/ProgramDiff";
import { library } from "@/lib/library";

const FRESH_MS = 5000;

/** The wait for a remix, with a sense of time. */
function RemixWait() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setSeconds((passed) => passed + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <p className="remix-wait" role="status">
      <i aria-hidden />
      Rebuilding your lab… {seconds} s. This usually takes 5 to 25 seconds, and the experiment keeps running meanwhile.
    </p>
  );
}

export default function Page() {
  return (
    <GameProvider>
      <Lab />
    </GameProvider>
  );
}

function Lab() {
  const { game, progress, run } = useGame();
  const [source, setSource] = useState<AnswerSource>(() => new ReplaySource());
  const [question, setQuestion] = useState<string | null>(null);
  const [program, setProgram] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [problem, setProblem] = useState<{ message: string; isFollowUp: boolean; retry?: () => void } | null>(null);
  const [followUpDraft, setFollowUpDraft] = useState("");
  const [isUpdating, setIsUpdating] = useState(false);
  // Counts new experiments, so each one starts with fresh sliders instead of the last one's values.
  const [experimentNumber, setExperimentNumber] = useState(0);
  const running = useRef<AbortController | null>(null);
  const session = useMemo(() => new ExperimentSession(setProgram), []);
  // Curated missions always play their recording, even when a model is connected.
  const examples = useMemo(() => new ReplaySource(60), []);
  const [isExample, setIsExample] = useState(false);
  // What the last remix changed: a line to read, and the labels of the parts to light up for a moment.
  const [remix, setRemix] = useState<{ summary: string; changed: boolean } | null>(null);
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const experiment = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void connectSource().then(setSource);
    return () => running.current?.abort();
  }, []);

  /** Start a new mission (the answer replaces the experiment) or ask a follow-up (the answer patches it). */
  async function ask(asked: string, isFollowUp = false, fromExample = false) {
    if (!asked.trim()) return;
    running.current?.abort();
    const controller = new AbortController();
    running.current = controller;
    setProblem(null);
    setRemix(null);
    if (isFollowUp) {
      setFollowUpDraft("");
      setIsUpdating(true);
    } else {
      // Without a model a typed question plays the closest recording, so it scores as that mission.
      const recorded = fromExample || !source.live ? closest(asked, recordings) : undefined;
      game.handle({ type: "missionStarted", id: recorded?.id ?? ownMissionId(asked), own: source.live && !fromExample });
      setQuestion(asked);
      setIsExample(fromExample);
      setExperimentNumber((count) => count + 1);
      setIsStreaming(true);
    }
    try {
      if (isFollowUp) {
        const before = session.program;
        await session.followUp(source, asked, controller.signal);
        if (controller.signal.aborted) return;
        const diff = new ProgramDiff(before, session.program);
        setRemix({ summary: diff.summary, changed: !diff.isEmpty });
        if (diff.isEmpty) return;
        game.handle({ type: "followUpAsked" });
        setFresh(new Set(diff.labels));
        window.setTimeout(() => setFresh(new Set()), FRESH_MS);
        experiment.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      } else await session.ask(fromExample ? examples : source, asked, controller.signal);
    } catch (error) {
      if (controller.signal.aborted) return;
      const canRetry = !(error instanceof AnswerError) || error.canRetry;
      setProblem({
        message: error instanceof AnswerError ? error.message : "Something went wrong. Try again.",
        isFollowUp,
        retry: canRetry ? () => void ask(asked, isFollowUp, fromExample) : undefined,
      });
    } finally {
      if (running.current === controller) {
        setIsStreaming(false);
        setIsUpdating(false);
      }
    }
  }

  const goHome = () => {
    running.current?.abort();
    setQuestion(null);
    setProblem(null);
    setIsStreaming(false);
    setIsUpdating(false);
  };
  const play = (mission: Mission) => {
    window.scrollTo({ top: 0 });
    void ask(mission.recording.question, false, true);
  };
  const submitFollowUp = (event: FormEvent) => {
    event.preventDefault();
    void ask(followUpDraft, true);
  };
  // Suggest follow-ups that have a recorded answer; when live, only on a curated mission.
  const suggestions = source.live && !isExample ? [] : (closest(question ?? "", recordings)?.followUps ?? []);
  const missionNumber = MISSIONS.findIndex((mission) => mission.id === run.id) + 1;
  // The first line of an answer is the experiment itself: from then on it draws while it streams.
  // Until then a typed question shows the build screen (a recording starts at once and needs none).
  const isBuilding = isStreaming && !isExample && !program.includes("\n");
  const firstFollowUp = run.id !== null && !progress.missions[run.id]?.followedUp;

  return (
    <main className="page">
      <TopBar live={source.live} onHome={goHome} />

      {question === null ? (
        <>
          <InventBox live={source.live} onAsk={(asked) => void ask(asked)} />
          <MissionMap onPlay={play} />
        </>
      ) : (
        <section className="answer" aria-busy={isStreaming}>
          <div className="mission-bar">
            <button type="button" className="btn btn--quiet" onClick={goHome}>
              ← Mission map
            </button>
            <span className="mission-bar__tag">{missionNumber > 0 ? `Mission ${missionNumber} · ${MISSIONS[missionNumber - 1].name}` : "Your own mission"}</span>
            {isBuilding ? null : isStreaming ? <BuildSteps program={program} /> : program ? <MissionSteps /> : null}
          </div>

          {isBuilding ? <BuildingLab question={question} program={program} /> : null}
          <div ref={experiment} className="answer__experiment">
            {remix && !isStreaming ? (
              <p className={`remix-result ${remix.changed ? "" : "remix-result--none"}`} role="status">
                {remix.summary}
              </p>
            ) : null}
            <FreshProvider value={fresh}>
              {program ? <Renderer key={experimentNumber} library={library} response={program} isStreaming={isStreaming} /> : null}
            </FreshProvider>
          </div>

          {program && !isStreaming ? (
            <>
              <MissionComplete onPlay={play} onHome={goHome} />
              <div className="follow-up">
                <h3>Remix this lab</h3>
                <p>
                  Ask for a change and the lab rebuilds around it.
                  {firstFollowUp ? " Your first remix here earns 5 XP." : ""}
                </p>
                <form className="ask-form" onSubmit={submitFollowUp}>
                  <input
                    value={followUpDraft}
                    onChange={(event) => setFollowUpDraft(event.target.value)}
                    placeholder="Try: what about on the Moon?"
                    aria-label="Follow-up question"
                  />
                  <button className="btn btn--primary" type="submit" disabled={!followUpDraft.trim() || isUpdating}>
                    {isUpdating ? "Rebuilding…" : "Remix it"}
                  </button>
                </form>
                {isUpdating ? <RemixWait /> : null}
                {remix && !isUpdating ? <p className={`remix-result ${remix.changed ? "" : "remix-result--none"}`}>{remix.summary}</p> : null}
                {suggestions.length > 0 ? (
                  <div className="chips">
                    {suggestions.map((followUp) => (
                      <button key={followUp.question} type="button" className="chip" disabled={isUpdating} onClick={() => void ask(followUp.question, true)}>
                        {followUp.question}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            </>
          ) : null}

          {problem ? (
            <div className="notice" role="alert">
              <strong>{problem.isFollowUp ? "That change did not stick" : "That lab did not come together"}</strong>
              <p>{problem.message}</p>
              <div className="notice__actions">
                {problem.retry ? (
                  <button type="button" className="btn btn--primary" onClick={problem.retry}>
                    Try again
                  </button>
                ) : null}
                {problem.isFollowUp ? null : (
                  <button type="button" className="btn btn--quiet" onClick={goHome}>
                    Back to the mission map
                  </button>
                )}
              </div>
            </div>
          ) : null}
        </section>
      )}
    </main>
  );
}
