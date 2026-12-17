import type { BodySample } from "../physics/things";
import type { ReactionStats } from "./ReactionTimer";
import type { SpreadSample } from "../spread/SpreadNetwork";
import { QUANTITIES, type Quantity, type QuantityName, type Reading } from "./quantities";

/** One instrument's view of one body: which quantity it measures and the latest value. */
export class Instrument {
  value: number | null = null;

  constructor(
    readonly body: string,
    private readonly quantity: Quantity,
  ) {}

  take(reading: Reading): void {
    this.value = this.quantity.measure(reading);
  }

  forget(): void {
    this.quantity.reset();
    this.value = null;
  }
}

/** What a bench reads from: a World's physics engine, or a ReactionTest. */
export interface BenchSource {
  time: number;
  currentGravity: number;
  sample(id: string): BodySample | null;
  reaction?(id: string): ReactionStats | null;
  spread?(id: string): SpreadSample | null;
}

/** "sample": fresh values are ready. "restart": the experiment went back to its start state. */
export type BenchEvent = "sample" | "restart";

/**
 * Where the World and the instruments of one experiment meet. The World connects its engine and
 * calls sample() every frame; meters, graphs and challenges add instruments and listen.
 */
export class LabBench {
  private engine: BenchSource | null = null;
  private readonly instruments = new Set<Instrument>();
  private readonly listeners = new Set<(event: BenchEvent) => void>();

  /** Simulated seconds since the experiment (re)started. */
  get time(): number {
    return this.engine?.time ?? 0;
  }

  connect(engine: BenchSource): void {
    this.engine = engine;
  }

  disconnect(engine: BenchSource): void {
    if (this.engine === engine) this.engine = null;
  }

  add(body: string, quantity: QuantityName): Instrument {
    const instrument = new Instrument(body, QUANTITIES[quantity].create());
    this.instruments.add(instrument);
    return instrument;
  }

  remove(instrument: Instrument): void {
    this.instruments.delete(instrument);
  }

  subscribe(listener: (event: BenchEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Let every instrument read the simulation. Call once per frame so nothing is missed. */
  sample(): void {
    const engine = this.engine;
    if (!engine) return;
    for (const instrument of this.instruments) {
      instrument.take({
        time: engine.time,
        gravity: engine.currentGravity,
        body: engine.sample(instrument.body),
        reaction: engine.reaction?.(instrument.body) ?? null,
        spread: engine.spread?.(instrument.body) ?? null,
      });
    }
  }

  /** Tell listeners that fresh values are ready to show. */
  publish(): void {
    this.emit("sample");
  }

  /** A setting changed mid-run: measurements built up over time (the period) start over. */
  forget(): void {
    for (const instrument of this.instruments) instrument.forget();
  }

  /** The experiment went back to its start state. */
  restart(): void {
    this.forget();
    this.emit("restart");
  }

  private emit(event: BenchEvent): void {
    for (const listener of this.listeners) listener(event);
  }
}
