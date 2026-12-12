/** One statement of a program: `name = Type(args)` or `$name = value`. */
interface Statement {
  type: string | null;
  args: string[];
  source: string;
}

/** Split `a, [b, c], "d, e"` at its top-level commas. */
function splitArgs(text: string): string[] {
  const args: string[] = [];
  let depth = 0;
  let quoted = false;
  let current = "";
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"' && text[i - 1] !== "\\") quoted = !quoted;
    if (!quoted && "([".includes(char)) depth += 1;
    if (!quoted && ")]".includes(char)) depth -= 1;
    if (char === "," && depth === 0 && !quoted) {
      args.push(current.trim());
      current = "";
    } else current += char;
  }
  if (current.trim()) args.push(current.trim());
  return args;
}

// ponytail: reads one statement per line, which is how every recording and model answer is written;
// use the lang-core parser if multi-line statements ever appear.
function statementsOf(program: string): Map<string, Statement> {
  const statements = new Map<string, Statement>();
  for (const line of program.split("\n")) {
    const match = /^\s*(\$?\w+)\s*=\s*(.+?)\s*$/.exec(line);
    if (!match) continue;
    const call = /^(\w+)\((.*)\)$/.exec(match[2]);
    statements.set(match[1], { type: call?.[1] ?? null, args: call ? splitArgs(call[2]) : [], source: match[2] });
  }
  return statements;
}

const unquote = (text: string | undefined) => (text && /^".*"$/.test(text) ? text.slice(1, -1) : undefined);

const KIND: Record<string, string> = { Slider: "slider", Toggle: "switch", Meter: "meter", Readout: "readout", Graph: "graph", Curve: "curve" };
/** Things in the World are named by their id; everything else by its label. */
const THINGS = ["Ball", "Block", "Rocket", "Ground", "Ramp", "Wall", "Rope", "Spring"];

/**
 * What a follow-up changed, in a student's words: the difference between the program before and
 * after the patch was merged. `labels` names the parts to highlight ("World" for the world itself).
 */
export class ProgramDiff {
  readonly lines: string[] = [];
  readonly labels: string[] = [];

  constructor(before: string, after: string) {
    const old = statementsOf(before);
    const now = statementsOf(after);
    const value = (expression: string | undefined) => this.valueOf(expression, now);
    let rearranged = false;

    for (const [name, statement] of now) {
      const was = old.get(name);
      if (was?.source === statement.source) continue;
      const label = unquote(statement.args[0]);
      if (name === "root") rearranged = true;
      else if (name.startsWith("$")) {
        // A variable a new control introduces is described by that control; a changed one by its slider.
        if (!was) continue;
        const slider = [...now.values()].find((part) => part.type === "Slider" && part.args[1] === name);
        this.add(`${unquote(slider?.args[0]) ?? name.slice(1)} is now ${statement.source}${unquote(slider?.args[5]) ? ` ${unquote(slider?.args[5])}` : ""}`, unquote(slider?.args[0]));
      } else if (statement.type === "World") {
        const gravity = value(statement.args[1]);
        if (gravity !== value(was?.args[1]) && gravity !== undefined) this.add(`gravity is now ${gravity} m/s²`, "World");
        else this.labels.push("World");
      } else if (!was && statement.type === "Toggle") {
        const state = value(statement.args[1]);
        this.add(`new switch: ${label}${state === undefined ? "" : state ? " (on)" : " (off)"}`, label);
      } else if (!was && statement.type && THINGS.includes(statement.type)) this.add(`added: ${label ?? name}`, "World");
      else if (!was && statement.type && label) this.add(`new ${KIND[statement.type] ?? "part"}: ${label}`, label);
      else if (was && label) this.add(`changed: ${label}`, statement.type && THINGS.includes(statement.type) ? "World" : label);
    }
    if (this.lines.length === 0 && rearranged) this.lines.push("the experiment was rearranged");
  }

  /** True when the follow-up left the program exactly as it was. */
  get isEmpty(): boolean {
    return this.lines.length === 0;
  }

  /** One line for the student: "Remix applied: gravity is now 1.62 m/s² · new switch: On the Moon (on)". */
  get summary(): string {
    return this.isEmpty ? "Nothing changed. Try asking it another way, for example: make gravity 1.62." : `Remix applied: ${this.lines.join(" · ")}`;
  }

  private add(line: string, label?: string): void {
    this.lines.push(line);
    if (label) this.labels.push(label);
  }

  /** A number or boolean an argument stands for now: a literal, a $variable, or `$flag ? a : b`. */
  private valueOf(expression: string | undefined, now: Map<string, Statement>): number | boolean | undefined {
    if (expression === undefined) return undefined;
    if (expression === "true" || expression === "false") return expression === "true";
    if (expression !== "" && Number.isFinite(Number(expression))) return Number(expression);
    if (/^\$\w+$/.test(expression)) return this.valueOf(now.get(expression)?.source, now);
    const choice = /^(\$\w+) \? (\S+) : (\S+)$/.exec(expression);
    if (!choice) return undefined;
    const flag = this.valueOf(choice[1], now);
    return flag === undefined ? undefined : this.valueOf(flag ? choice[2] : choice[3], now);
  }
}
