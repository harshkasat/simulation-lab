import { createParser } from "@openuidev/lang-core";
import { library } from "../../lib/library";
import { recordings } from "../recordings";
import { LinkPreview } from "./LinkPreview";

/** What a share link opens: a curated mission by id, or a whole lab (question and program). */
export type SharedMission = { kind: "mission"; id: string } | { kind: "lab"; question: string; program: string };

/** The cap on a shared program: recordings are 1 to 3 KB, so this leaves room for many remixes. */
export const MAX_PROGRAM_CHARS = 12_000;
const MAX_QUESTION_CHARS = 300;
/** Caps on the link itself and on what it inflates to, so a crafted link cannot eat memory. */
const MAX_PAYLOAD_CHARS = 16_000;
const MAX_INFLATED_BYTES = 64_000;

/** Decides whether a program from outside may be played: valid OpenUI Lang for the lab's library, rooted in an Experiment. */
export class ProgramCheck {
  private readonly parser = createParser(library.toJSONSchema(), library.root);

  accepts(program: string): boolean {
    if (!program.trim() || program.length > MAX_PROGRAM_CHARS) return false;
    const result = this.parser.parse(program);
    return (
      result.root?.typeName === library.root &&
      !result.meta.incomplete &&
      result.meta.errors.length === 0 &&
      result.meta.unresolved.length === 0
    );
  }
}

/** Packs text into URL-safe characters and back: deflate-raw, then base64url. */
class TextPacker {
  async pack(text: string): Promise<string> {
    const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("deflate-raw"));
    const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  /** Throws on anything that is not a packed text within the size caps. */
  async unpack(packed: string): Promise<string> {
    if (packed.length > MAX_PAYLOAD_CHARS || !/^[\w-]+$/.test(packed)) throw new Error("bad payload");
    const binary = atob(packed.replace(/-/g, "+").replace(/_/g, "/"));
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let text = "";
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > MAX_INFLATED_BYTES) {
        await reader.cancel();
        throw new Error("payload too large");
      }
      text += decoder.decode(value, { stream: true });
    }
    return text + decoder.decode();
  }
}

/**
 * The URL fragment (after `#`) that carries a shared mission, so it never reaches a server.
 * `#mission=pendulum` names a curated mission left as recorded; `#lab=…` carries any other lab.
 */
export class MissionLink {
  constructor(
    private readonly check = new ProgramCheck(),
    private readonly packer = new TextPacker(),
  ) {}

  /** The fragment for what is on screen: the short form when it is an untouched curated mission. */
  async fragmentFor(question: string, program: string): Promise<string> {
    const recording = recordings.find((entry) => entry.question === question && entry.program.trim() === program.trim());
    if (recording) return `#mission=${recording.id}`;
    return `#lab=${await this.packer.pack(JSON.stringify({ q: question, p: program.trim() }))}`;
  }

  /**
   * The path to share: `/m/<id>` for an untouched curated mission, so link previews can show that mission
   * (crawlers never see a fragment); `/#lab=…` for any other lab, which gets the site's default preview.
   */
  async pathFor(question: string, program: string): Promise<string> {
    const fragment = await this.fragmentFor(question, program);
    const mission = /^#mission=(.+)$/.exec(fragment);
    return mission ? LinkPreview.missionPath(mission[1]) : `/${fragment}`;
  }

  /** null when the fragment is not a share link; "broken" when it is one that cannot be trusted. */
  async read(fragment: string): Promise<SharedMission | "broken" | null> {
    const match = /^#(mission|lab)=(.*)$/.exec(fragment);
    if (!match) return null;
    const [, kind, value] = match;
    if (kind === "mission") return recordings.some((entry) => entry.id === value) ? { kind: "mission", id: value } : "broken";
    try {
      const data: unknown = JSON.parse(await this.packer.unpack(value));
      const { q, p } = (data ?? {}) as { q?: unknown; p?: unknown };
      if (typeof q !== "string" || typeof p !== "string") return "broken";
      const question = q.trim();
      if (!question || question.length > MAX_QUESTION_CHARS || !this.check.accepts(p)) return "broken";
      return { kind: "lab", question, program: p };
    } catch {
      return "broken";
    }
  }
}
