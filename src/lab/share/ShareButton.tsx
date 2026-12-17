"use client";

import { useEffect, useMemo, useState } from "react";
import { MissionLink } from "./MissionLink";

/**
 * Shares the lab on screen as a link. The link is built ahead of the tap, so copying stays inside
 * the tap (browsers refuse clipboard writes after an await). Phones also get the share sheet.
 */
export function ShareButton({ question, program, text }: { question: string; program: string; text: string }) {
  const links = useMemo(() => new MissionLink(), []);
  const [url, setUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  // When the browser refuses the clipboard, the link is shown to copy by hand.
  const [showLink, setShowLink] = useState(false);

  useEffect(() => {
    let current = true;
    void links.fragmentFor(question, program).then((fragment) => {
      if (current) setUrl(`${window.location.origin}${window.location.pathname}${fragment}`);
    });
    return () => {
      current = false;
    };
  }, [links, question, program]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2500);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const share = () => {
    if (!url) return;
    const copying = navigator.clipboard?.writeText(url) ?? Promise.reject(new Error("no clipboard"));
    void copying.then(() => setCopied(true), () => setShowLink(true));
    if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
      navigator.share({ title: "Simulation Lab", text, url }).catch(() => undefined);
    }
  };

  return (
    <>
      <button type="button" className="btn btn--quiet share-btn" onClick={share} disabled={!url} aria-live="polite">
        {copied ? "Link copied" : "Share"}
      </button>
      {showLink && url ? (
        <input className="share-link" readOnly value={url} aria-label="Link to copy" autoFocus onFocus={(event) => event.target.select()} />
      ) : null}
    </>
  );
}
