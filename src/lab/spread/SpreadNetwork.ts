/** A place on the map, in map units (km by default) from the bottom-left corner. */
export interface PlaceSpec {
  id: string;
  name: string;
  x: number;
  y: number;
}

/** A two-way road between two places. Its length is the straight-line distance between them. */
export interface RoadSpec {
  from: string;
  to: string;
}

export interface SpreadSpec {
  places: PlaceSpec[];
  roads: RoadSpec[];
  start: string;
  /** Map units per time unit (km per day by default). */
  speed: number;
  /** How many roads each place sends a messenger down, nearest first (never back to the sender). Null: every road. */
  messengers: number | null;
  /** Optional time limit for the challenge, in time units. */
  deadline: number | null;
}

/** One messenger on one road: sets off when `from` hears the news, arrives `length / speed` later. */
export interface Trip {
  from: string;
  to: string;
  length: number;
  depart: number;
  arrive: number;
  /** True when this trip is the one that brings the news to `to` first. */
  delivers: boolean;
}

/** What instruments read from a spread at one moment. */
export interface SpreadSample {
  reached: number;
  total: number;
  /** When the last place heard, once every place knows; null before that (or if some never will). */
  allReachedAt: number | null;
  /** Places that had heard by the deadline (by now, when there is no deadline). */
  reachedByDeadline: number;
}

export const roadLength = (a: PlaceSpec, b: PlaceSpec) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * When news reaches each place. Every place that hears passes it on down its nearest roads (all of
 * them unless `messengers` limits it, never back to whoever told it), so a place's arrival time is
 * the shortest road distance from the start divided by the speed (Dijkstra).
 */
export class SpreadNetwork {
  /** Time each place hears; Infinity for a place the news never reaches. */
  readonly arrivals = new Map<string, number>();
  readonly trips: Trip[] = [];
  readonly places: ReadonlyMap<string, PlaceSpec>;
  /** When the last messenger arrives: after this nothing changes. */
  readonly endTime: number;

  constructor(readonly spec: SpreadSpec) {
    this.places = new Map(spec.places.map((place) => [place.id, place]));
    const speed = Math.max(spec.speed, 1e-9);
    const neighbours = this.neighbours();
    const sender = new Map<string, string>();
    for (const place of spec.places) this.arrivals.set(place.id, Infinity);
    if (!this.places.has(spec.start)) {
      this.endTime = 0;
      return;
    }
    this.arrivals.set(spec.start, 0);
    const settled = new Set<string>();
    // ponytail: linear scan for the next place, fine for maps of a few dozen places.
    for (;;) {
      let next: string | null = null;
      for (const [id, time] of this.arrivals) {
        if (!settled.has(id) && time < Infinity && (next === null || time < this.arrivals.get(next)!)) next = id;
      }
      if (next === null) break;
      settled.add(next);
      const heard = this.arrivals.get(next)!;
      const roads = (neighbours.get(next) ?? []).filter((road) => road.to !== sender.get(next));
      for (const road of roads.slice(0, spec.messengers ?? roads.length)) {
        const arrive = heard + road.length / speed;
        const delivers = arrive < this.arrivals.get(road.to)!;
        if (delivers) {
          this.arrivals.set(road.to, arrive);
          sender.set(road.to, next);
        }
        this.trips.push({ from: next, to: road.to, length: road.length, depart: heard, arrive, delivers: false });
      }
    }
    // A trip delivers if it is the one that set the place's arrival time.
    for (const trip of this.trips) trip.delivers = sender.get(trip.to) === trip.from && this.arrivals.get(trip.to) === trip.arrive;
    // The story ends when the last place hears, or, if some never will, when the last messenger arrives.
    const last = Math.max(...this.arrivals.values());
    this.endTime = last < Infinity ? last : this.trips.reduce((latest, trip) => Math.max(latest, trip.arrive), 0);
  }

  sample(time: number): SpreadSample {
    const times = [...this.arrivals.values()];
    const reachedBy = (moment: number) => times.filter((arrival) => arrival <= moment + 1e-9).length;
    const last = Math.max(...times);
    return {
      reached: reachedBy(time),
      total: times.length,
      allReachedAt: last <= time + 1e-9 ? last : null,
      reachedByDeadline: reachedBy(this.spec.deadline === null ? time : Math.min(time, this.spec.deadline)),
    };
  }

  /** Each place's roads, nearest first. */
  private neighbours(): Map<string, { to: string; length: number }[]> {
    const map = new Map<string, { to: string; length: number }[]>();
    for (const road of this.spec.roads) {
      const a = this.places.get(road.from);
      const b = this.places.get(road.to);
      if (!a || !b || a === b) continue;
      const length = roadLength(a, b);
      map.set(a.id, [...(map.get(a.id) ?? []), { to: b.id, length }]);
      map.set(b.id, [...(map.get(b.id) ?? []), { to: a.id, length }]);
    }
    for (const roads of map.values()) roads.sort((p, q) => p.length - q.length);
    return map;
  }
}

/** A spread running in time, readable by the LabBench like the physics engine. */
export class SpreadRun {
  private elapsed = 0;

  constructor(
    readonly id: string,
    private current: SpreadNetwork,
  ) {}

  get network(): SpreadNetwork {
    return this.current;
  }

  /** A new map or speed: the news sets off again from the start. */
  load(network: SpreadNetwork): void {
    this.current = network;
    this.elapsed = 0;
  }

  /** Time units since the news set off. */
  get time(): number {
    return this.elapsed;
  }

  get currentGravity(): number {
    return 0;
  }

  get finished(): boolean {
    return this.elapsed >= this.network.endTime;
  }

  advance(units: number): void {
    this.elapsed = Math.min(this.elapsed + Math.max(units, 0), this.network.endTime);
  }

  reset(): void {
    this.elapsed = 0;
  }

  /** A spread has no physical bodies. */
  sample(): null {
    return null;
  }

  spread(id: string): SpreadSample | null {
    return id === this.id ? this.network.sample(this.elapsed) : null;
  }
}
