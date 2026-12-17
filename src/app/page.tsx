"use client";

import { Renderer } from "@openuidev/react-lang";
import { useEffect, useEffectEvent, useMemo, useRef, useState, type FormEvent } from "react";
import { DailyCard } from "@/game/DailyCard";
import { GameProvider, useGame } from "@/game/GameProvider";
import { InventBox, MissionMap } from "@/game/MissionMap";
import { BuildingLab, BuildSteps, MissionComplete, MissionSteps, SolvedStrip } from "@/game/MissionProgress";
import { MISSIONS, ownMissionId, type Mission } from "@/game/missions";
import { TopBar } from "@/game/TopBar";
import { FreshProvider } from "@/lab/parts/highlight";
import { closest, recordings } from "@/lab/recordings";
import { MissionLink } from "@/lab/share/MissionLink";
import { ShareButton } from "@/lab/share/ShareButton";
import { AnswerError, connectSource, ReplaySource, type AnswerSource } from "@/lab/stream/AnswerSource";
import { ExperimentSession } from "@/lab/stream/ExperimentSession";
import { ProgramDiff } from "@/lab/stream/ProgramDiff";
import { library } from "@/lib/library";

const FRESH_MS = 5000;
const VOTE_URL = "https://www.burnthechat.com/leaderboard/?project=6a5cb072-0af0-4a59-9594-02a0df205b54";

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
  const [problem, setProblem] = useState<{ message: string; isFollowUp: boolean; retry?: () => void; safety?: AnswerError["safety"] } | null>(null);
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
  // A mission opened from a friend's link, and a link that could not be opened.
  const [isShared, setIsShared] = useState(false);
  const [brokenLink, setBrokenLink] = useState(false);

  useEffect(() => {
    void connectSource().then(setSource);
    return () => running.current?.abort();
  }, []);

  /** Start a new mission (the answer replaces the experiment) or ask a follow-up (the answer patches it). */
  async function ask(asked: string, isFollowUp = false, fromExample = false, sharedProgram?: string) {
    if (!asked.trim()) return;
    const isOwn = !isFollowUp && source.live && !fromExample && sharedProgram === undefined;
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
      // A shared lab scores as a curated mission only when it was asked as one.
      const recorded =
        sharedProgram !== undefined
          ? recordings.find((entry) => entry.question === asked)
          : fromExample || !source.live
            ? closest(asked, recordings)
            : undefined;
      game.handle({ type: "missionStarted", id: recorded?.id ?? ownMissionId(asked), own: isOwn });
      setQuestion(asked);
      setIsExample(fromExample || sharedProgram !== undefined);
      setIsShared(false);
      setBrokenLink(false);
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
      } else {
        // A shared lab is replayed from its link: no model call.
        const from = sharedProgram !== undefined ? new ReplaySource(60, sharedProgram) : fromExample ? examples : source;
        await session.ask(from, asked, controller.signal);
        // An own mission scores only once the model has built it (a refused or failed one earns nothing).
        if (isOwn && !controller.signal.aborted) game.handle({ type: "missionBuilt" });
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      const canRetry = !(error instanceof AnswerError) || error.canRetry;
      const safety = error instanceof AnswerError ? error.safety : undefined;
      // An answer the safety check stopped part-way is not shown at all.
      if (safety && !isFollowUp) setProgram("");
      setProblem({
        message: error instanceof AnswerError ? error.message : "Something went wrong. Try again.",
        isFollowUp,
        retry: canRetry ? () => void ask(asked, isFollowUp, fromExample, sharedProgram) : undefined,
        safety,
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
  /** Open the mission a share link in the address bar carries, then take the link out of the address bar. */
  const openLink = useEffectEvent(async () => {
    const shared = await new MissionLink().read(window.location.hash);
    if (!shared) return;
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
    window.scrollTo({ top: 0 });
    if (shared === "broken") {
      goHome();
      setBrokenLink(true);
      return;
    }
    const mission = shared.kind === "mission" ? MISSIONS.find((entry) => entry.id === shared.id) : undefined;
    if (mission) void ask(mission.recording.question, false, true);
    else if (shared.kind === "lab") void ask(shared.question, false, false, shared.program);
    setIsShared(true);
  });
  useEffect(() => {
    const onHashChange = () => void openLink();
    onHashChange();
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);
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
          {brokenLink ? (
            <div className="notice" role="alert">
              <strong>This link looks broken</strong>
              <p>It may have been cut short when it was copied. Ask your friend to share it again, or pick a mission below.</p>
              <div className="notice__actions">
                <button type="button" className="btn btn--quiet" onClick={() => setBrokenLink(false)}>
                  Back to the mission map
                </button>
              </div>
            </div>
          ) : null}
          <InventBox live={source.live} onAsk={(asked) => void ask(asked)} />
          <DailyCard onPlay={play} />
          <MissionMap onPlay={play} />
        </>
      ) : (
        <section className="answer" aria-busy={isStreaming}>
          <div className="mission-bar">
            <button type="button" className="btn btn--quiet" onClick={goHome}>
              ← Mission map
            </button>
            <span className="mission-bar__tag">{missionNumber > 0 ? `Mission ${missionNumber} · ${MISSIONS[missionNumber - 1].name}` : "Your own mission"}</span>
            {isShared ? (
              <span className="shared-mark">
                Shared mission
                <a href={VOTE_URL} target="_blank" rel="noopener noreferrer">
                  Vote for Simulation Lab
                </a>
              </span>
            ) : null}
            {program && !isStreaming ? <ShareButton question={question} program={program} text="Try this Simulation Lab mission with me:" /> : null}
            {isBuilding ? null : isStreaming ? <BuildSteps program={program} /> : program ? <MissionSteps /> : null}
          </div>
          <SolvedStrip />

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
              <MissionComplete onPlay={play} onHome={goHome}>
                <ShareButton question={question} program={program} text="I just beat this science challenge in Simulation Lab, can you?" />
              </MissionComplete>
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
            <div className={`notice ${problem.safety ? "notice--gentle" : ""}`} role={problem.safety ? "status" : "alert"}>
              <strong>
                {problem.safety?.kind === "care"
                  ? "You matter"
                  : problem.safety
                    ? "Let's try a different question"
                    : problem.isFollowUp
                      ? "That change did not stick"
                      : "That lab did not come together"}
              </strong>
              <p>{problem.message}</p>
              {problem.safety && problem.safety.suggestions.length > 0 ? (
                <div className="chips">
                  {problem.safety.suggestions.map((suggestion) => {
                    const mission = MISSIONS.find((entry) => entry.recording.question === suggestion);
                    return (
                      <button key={suggestion} type="button" className="chip" onClick={() => (mission ? play(mission) : void ask(suggestion))}>
                        {mission ? `${mission.name}: ${suggestion}` : suggestion}
                      </button>
                    );
                  })}
                </div>
              ) : null}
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
