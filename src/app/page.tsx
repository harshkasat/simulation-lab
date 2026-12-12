"use client";

import { Renderer } from "@openuidev/react-lang";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { closest, recordings } from "@/lab/recordings";
import { AnswerError, connectSource, ReplaySource, type AnswerSource } from "@/lab/stream/AnswerSource";
import { ExperimentSession } from "@/lab/stream/ExperimentSession";
import { library } from "@/lib/library";

export default function Page() {
  const [source, setSource] = useState<AnswerSource>(() => new ReplaySource());
  const [draft, setDraft] = useState("");
  const [question, setQuestion] = useState<string | null>(null);
  const [program, setProgram] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [problem, setProblem] = useState<{ message: string; retry?: () => void } | null>(null);
  const [followUpDraft, setFollowUpDraft] = useState("");
  const [isUpdating, setIsUpdating] = useState(false);
  // Counts new experiments, so each one starts with fresh sliders instead of the last one's values.
  const [experimentNumber, setExperimentNumber] = useState(0);
  const running = useRef<AbortController | null>(null);
  const session = useMemo(() => new ExperimentSession(setProgram), []);
  // Example chips always play their recording, even when a model is connected.
  const examples = useMemo(() => new ReplaySource(60), []);
  const [isExample, setIsExample] = useState(false);

  useEffect(() => {
    void connectSource().then(setSource);
    return () => running.current?.abort();
  }, []);

  /** Ask a new question (the answer replaces the experiment) or a follow-up (the answer patches it). */
  async function ask(asked: string, isFollowUp = false, fromExample = false) {
    if (!asked.trim()) return;
    running.current?.abort();
    const controller = new AbortController();
    running.current = controller;
    setProblem(null);
    if (isFollowUp) {
      setFollowUpDraft("");
      setIsUpdating(true);
    } else {
      setQuestion(asked);
      setIsExample(fromExample);
      setDraft("");
      setExperimentNumber((count) => count + 1);
      setIsStreaming(true);
    }
    try {
      if (isFollowUp) await session.followUp(source, asked, controller.signal);
      else await session.ask(fromExample ? examples : source, asked, controller.signal);
    } catch (error) {
      if (controller.signal.aborted) return;
      const canRetry = !(error instanceof AnswerError) || error.canRetry;
      setProblem({
        message: error instanceof AnswerError ? error.message : "Something went wrong. Try again.",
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
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void ask(draft);
  };
  const submitFollowUp = (event: FormEvent) => {
    event.preventDefault();
    void ask(followUpDraft, true);
  };
  // Suggest follow-ups that have a recorded answer; when live, only on a recorded example.
  const suggestions = source.live && !isExample ? [] : (closest(question ?? "", recordings)?.followUps ?? []);

  return (
    <main className="page">
      <header className="page__header">
        <button type="button" className="brand" onClick={goHome} title="Back to the start">
          <span className="brand__mark" aria-hidden />
          simulation lab
        </button>
        <span className={`badge ${source.live ? "badge--live" : ""}`} title={source.live ? "A model writes each answer" : "No model connected: recorded answers are replayed"}>
          {source.live ? "Live" : "Replay"}
        </span>
      </header>

      <section className={`ask ${question ? "ask--compact" : ""}`}>
        {question ? null : (
          <>
            <h1 className="ask__title">Ask a question, get an experiment you can poke.</h1>
            <p className="ask__lead">
              Every answer is a real running simulation, built for your question from lab parts. Drag the sliders
              and read the instruments.
            </p>
          </>
        )}
        <form className="ask__form" onSubmit={submit}>
          <input
            className="ask__input"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={question ? "Ask another question" : "Ask a science question, like: does a heavier pendulum swing slower?"}
            aria-label="Your question"
          />
          <button className="ask__button" type="submit" disabled={!draft.trim()}>
            Build it
          </button>
        </form>
        {question ? null : (
          <div className="ask__chips">
            {recordings.map((recording) => (
              <button key={recording.id} type="button" className="chip" onClick={() => void ask(recording.question, false, true)}>
                {recording.question}
              </button>
            ))}
          </div>
        )}
      </section>

      {question && (program || isStreaming) ? (
        <section className="answer" aria-busy={isStreaming}>
          <p className="answer__question">
            {isExample ? <span className="answer__example">Example</span> : null}
            You asked: <strong>{question}</strong>
            {isStreaming ? <span className="answer__status">building…</span> : null}
          </p>
          <Renderer key={experimentNumber} library={library} response={program} isStreaming={isStreaming} />
          {isStreaming ? null : (
            <div className="follow-up">
              <form className="ask__form" onSubmit={submitFollowUp}>
                <input
                  className="ask__input"
                  value={followUpDraft}
                  onChange={(event) => setFollowUpDraft(event.target.value)}
                  placeholder="Ask a follow-up to change this experiment"
                  aria-label="Follow-up question"
                />
                <button className="ask__button" type="submit" disabled={!followUpDraft.trim() || isUpdating}>
                  {isUpdating ? "Updating…" : "Change it"}
                </button>
              </form>
              <div className="ask__chips">
                {suggestions.map((followUp) => (
                  <button key={followUp.question} type="button" className="chip" onClick={() => void ask(followUp.question, true)}>
                    {followUp.question}
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      ) : null}

      {problem ? (
        <p className="notice" role="alert">
          {problem.message}
          {problem.retry ? (
            <button type="button" className="notice__retry" onClick={problem.retry}>
              Try again
            </button>
          ) : null}
        </p>
      ) : null}
    </main>
  );
}
