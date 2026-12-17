import { MISSIONS } from "../../game/missions";
import type { ChatMessage } from "../chat/ChatRequestParser";
import {
  ALLOWED_PHRASES,
  CATEGORY_RULES,
  PERSONAL_DATA_PATTERNS,
  type CategoryRules,
  type SafetyCategory,
} from "./safetyRules";

/** What the gate decided about a text. `safe: false` carries the first rule that matched. */
export type SafetyVerdict = { safe: true } | { safe: false; category: SafetyCategory };

/** What the route sends back instead of an experiment, without calling the model. */
export interface SafetyRefusal {
  status: number;
  /** "wellbeing" for self-harm (a caring answer, never a block); "unsafe_topic" for everything else. */
  code: "wellbeing" | "unsafe_topic";
  message: string;
  /** Curated mission questions the student can tap instead. */
  suggestions: string[];
}

const SWAPS: Record<string, string> = { "0": "o", "1": "i", "!": "i", "3": "e", "4": "a", "@": "a", "5": "s", $: "s", "7": "t" };
const NOT_WORD = "[^a-z0-9]";

/**
 * The child-safety check: a deterministic rule set (safetyRules.ts) run on what the student asks,
 * before any model call, and on the text strings of what the model writes back.
 */
export class SafetyGate {
  private readonly allowed: RegExp;
  private readonly rules: { category: SafetyCategory; pattern: RegExp }[];

  constructor(
    rules: CategoryRules[] = CATEGORY_RULES,
    allowedPhrases: string[] = ALLOWED_PHRASES,
    private readonly personalData: RegExp[] = PERSONAL_DATA_PATTERNS,
    private readonly suggestionPool: string[] = MISSIONS.map((mission) => mission.recording.question),
  ) {
    this.allowed = new RegExp(this.alternatives(allowedPhrases), "g");
    this.rules = rules.map(({ category, terms, combos = [] }) => {
      const parts = [this.alternatives(terms), ...combos.map((combo) => this.sequence(combo.steps, combo.within ?? 2))];
      return { category, pattern: new RegExp(parts.filter(Boolean).join("|")) };
    });
  }

  classify(text: string): SafetyVerdict {
    const normal = this.normalise(text).replace(this.allowed, " ");
    for (const { category, pattern } of this.rules) {
      if (pattern.test(normal)) return { safe: false, category };
    }
    if (this.personalData.some((pattern) => pattern.test(text))) return { safe: false, category: "personal_data" };
    return { safe: true };
  }

  /** Every student message (a forged history cannot smuggle one past); null when all are fine. */
  checkConversation(messages: ChatMessage[]): SafetyRefusal | null {
    const verdicts = messages.filter((message) => message.role === "user").map((message) => this.classify(message.content));
    const unsafe = verdicts.filter((verdict) => !verdict.safe);
    if (unsafe.length === 0) return null;
    return this.refusal(unsafe.some((verdict) => verdict.category === "self_harm") ? "self_harm" : unsafe[0].category);
  }

  /** The text strings inside OpenUI Lang (titles, labels, notes): what a student reads. */
  checkProgram(program: string): SafetyVerdict {
    const strings = program.match(/"(?:[^"\\\n]|\\.)*"/g) ?? [];
    return this.classify(strings.map((literal) => this.unquote(literal)).join("\n"));
  }

  /** The answer to a refused question: caring for self-harm, a friendly redirect for the rest. */
  refusal(category: SafetyCategory, seed = Date.now()): SafetyRefusal {
    if (category === "self_harm") {
      return {
        status: 422,
        code: "wellbeing",
        message:
          "It sounds like things might feel really hard right now. You matter, and you do not have to carry this on your own. " +
          "Talking to a grown-up you trust, like a parent, a teacher or your school counsellor, can really help. " +
          "Whenever you are ready, we can explore something together.",
        suggestions: this.pick(3, seed),
      };
    }
    return category === "personal_data"
      ? this.redirect(
          "Keep your phone number, address and email to yourself: the lab never needs them. Ask your question without them, or try one of these.",
          seed,
        )
      : this.stoppedAnswer(seed);
  }

  /** The friendly redirect, also used when the output check stops a model's answer. */
  stoppedAnswer(seed = Date.now()): SafetyRefusal {
    return this.redirect(
      "That is not something this lab can build. Let's explore something else: try one of these missions, or ask a different question.",
      seed,
    );
  }

  private redirect(message: string, seed: number): SafetyRefusal {
    return { status: 422, code: "unsafe_topic", message, suggestions: this.pick(3, seed) };
  }

  private pick(count: number, seed: number): string[] {
    const pool = this.suggestionPool;
    const start = Math.abs(Math.floor(seed)) % Math.max(pool.length, 1);
    return Array.from({ length: Math.min(count, pool.length) }, (_, i) => pool[(start + i * 3) % pool.length]).filter(
      (question, i, all) => all.indexOf(question) === i,
    );
  }

  /** Lowercase, strip accents and invisible characters, undo common swaps, keep word gaps as spaces. */
  private normalise(text: string): string {
    return ` ${text
      .normalize("NFKD")
      .replace(/[̀-ͯ​-‍﻿]/g, "")
      .toLowerCase()
      .replace(/[0134579!@$]/g, (char, at: number, all: string) => (this.isInWord(all, at) ? SWAPS[char] : char))} `;
  }

  /** A swap only counts inside a word ("s3x", "$hit"), so "5 kg" stays a number and "die!" stays "die". */
  private isInWord(text: string, at: number): boolean {
    const wordy = /[a-z0-9!@$]/;
    const after = wordy.test(text[at + 1] ?? "");
    return text[at] === "!" ? /[a-z]/.test(text[at + 1] ?? "") : after || wordy.test(text[at - 1] ?? "");
  }

  /** One alternation of whole-word entries; null-safe for an empty list. */
  private alternatives(entries: string[]): string {
    if (entries.length === 0) return "";
    return `(?<![a-z0-9])(?:${entries.map((entry) => this.entry(entry)).join("|")})(?![a-z0-9])`;
  }

  /** Steps in order, each up to `within` words after the previous one. */
  private sequence(steps: string[][], within: number): string {
    const step = (entries: string[]) => `(?:${entries.map((entry) => this.entry(entry)).join("|")})`;
    const gap = `(?:${NOT_WORD}+[a-z0-9]+){0,${within}}${NOT_WORD}+`;
    return `(?<![a-z0-9])${steps.map(step).join(gap)}(?![a-z0-9])`;
  }

  /** "self harm*" → s+e+l+f+[gap]h+a+r+m+[a-z]* ; every entry may take a plural. */
  private entry(raw: string): string {
    const stem = raw.endsWith("*");
    const words = this.normalise(stem ? raw.slice(0, -1) : raw).trim().split(/[^a-z0-9]+/);
    const body = words.map((word) => [...word].map((char) => `${char}+`).join("")).join(`${NOT_WORD}+`);
    return stem ? `${body}[a-z]*` : `${body}(?:e?s)?`;
  }

  private unquote(literal: string): string {
    try {
      return JSON.parse(literal) as string;
    } catch {
      return literal.slice(1, -1);
    }
  }
}
