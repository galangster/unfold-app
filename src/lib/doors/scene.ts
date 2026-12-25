/**
 * The tower with a door on each side, as it stands at any moment: which side
 * faces the reader, how far its door is open, and where the reader is. The
 * screen tells it what a finger does, `door-painter` draws what `frame` says,
 * and none of it knows about the other.
 *
 * "Behold, I have placed before you an open door" (Revelation 3:8).
 */
import { Flow, TowerMove } from '@/constants/light';
import { restingAt, type Land, type PathMoment, type PathPage } from '@/lib/path-land';
import type { DoorPlace } from './openings';
import { OPENINGS } from './openings';
import { calm, HALF, mix, within, type Lens } from './space';

export interface SceneDoor { place: DoorPlace; land: Land }

export interface TowerRoom {
  page: PathPage;
  /** Where the middle of the tower stands across the page. */
  middle: number;
  /** The space between the words above and below it. */
  top: number;
  bottom: number;
}

/** far: seen from Today. doors: before it. open: one door stands open. through: walking in. */
export type Stage = 'far' | 'doors' | 'open' | 'through';

export interface DoorFrame {
  place: DoorPlace;
  x: number; z: number;
  turn: number;
  /** It rises out of the wall as it comes round, and goes back into it on the far side. */
  deep: number;
  open: number;
  /** How far out of the dark, and how strong the light from behind it is. */
  dim: number;
  lit: number;
  lamp: [number, number, number];
  land: LandFrame;
  /** Across, so that it keeps looking at the middle of the land as it turns (points). */
  shift: number;
  gain: number;
  flood: number;
  gap: [number, number];
  glow: number;
  dust: number;
  floor: { gap: [number, number, number]; strong: number; bars: number };
}

export interface LandFrame { calm: number; peak: number; dawn: number; sky: number; rain: number; sun: number }

export interface SceneFrame {
  seconds: number;
  lens: Lens;
  /** Points to a unit where the front door stands, for the width of its lines. */
  unit: number;
  middle: number;
  horizon: number;
  tower: { turn: number; dim: number; windows: number };
  doors: DoorFrame[];
  sky: { open: number; stars: number };
  come: number;
  /** The picture of it in the floor can still be seen. */
  mirrored: boolean;
  /** The reader is through: only the land is left. */
  land: LandFrame | null;
}

const QUARTER = Math.PI / 2;
/** Where the reader stands: before a door, further back while it turns, and on Today. */
const STANDS = { near: 7.9, back: 4.6, far: 24, through: 0.075 };
/** How high the eye is, and how much it rises as the reader steps back. */
const EYE = { stands: 1.42, rises: 2.3 };
/** How tall a door is with the wall over it, in units. */
const TALL = 3.25;
/** How far a finger goes to bring the next side round (points). */
const REACH = 215;
/** On Today it stands a little turned, and comes round as the reader comes near. */
const TURNED = 0.36;
/** The land seen behind a shut door is in full morning. */
const MORNING = 0.8;
const LOW = 0.3;
/** A door is open enough to walk through, and the tower stands still enough. */
const PASSABLE = { open: 0.15, off: 0.02 };

type Name = 'near' | 'come' | 'ajar' | `open ${number}` | 'in' | 'said' | 'peak' | 'dawn' | 'sun';
interface Glide { from: number; to: number; begins: number; lasts: number }

export class TowerScene {
  stage: Stage = 'far';
  /** How many sides have gone by. The whole number nearest to it is the door in front. */
  at = 0;
  private speed = 0;
  private goal: number | null = 0;
  private held: { from: number; last: number } | null = null;
  private last = 0;
  /** The door that was opened last. It stays that one, also while the tower is still on its way to it. */
  private opened = 0;
  private stepped = { by: 0, speed: 0 };
  private clock = 0;
  private flowed = Flow.still / 1000;
  private glides = new Map<Name, Glide>();
  private later: { at: number; run: () => void }[] = [];
  /** What changes once the light is down, while it is on its way down. */
  private unlit: (() => void)[] | null = null;
  private room: TowerRoom;
  /** Called when there is something to draw again. */
  wakes = () => {};

  constructor(
    readonly doors: readonly SceneDoor[],
    room: TowerRoom,
    private readonly tells: { turned: (index: number) => void; through: () => void },
    /** Reduce Motion: nothing turns or travels. The light goes down, and comes up on what is next. */
    private calmly = false,
    /** The door in front to begin with. */
    first = 0,
  ) {
    this.room = room;
    this.at = first;
    this.goal = first;
    this.last = first;
    this.set('come', 0);
    this.glide('come', 1, TowerMove.comes, TowerMove.waits);
  }

  resize(room: TowerRoom) {
    this.room = room;
    this.wakes();
  }

  /** The door in front, or the one that was opened. */
  get index() {
    return this.stage === 'open' || this.stage === 'through' ? this.opened : this.doorAt(this.at);
  }

  /** Reduce Motion: nothing turns or travels. */
  get still() { return this.calmly; }

  /** It can be switched on or off at any moment. */
  setStill(still: boolean) {
    if (still === this.still) return;
    this.calmly = still;
    if (still) {
      this.goal ??= Math.round(this.at);
      this.at = this.goal;
      this.speed = 0;
    }
    // What waited for the dark happens now, before anything else is asked for.
    for (const change of this.unlit?.splice(0) ?? []) change();
    this.wakes();
  }

  // ── What the reader does ──

  /** Up to it, from where it stood on Today. */
  approach(from: 'far' | 'near' = 'far') {
    this.stage = 'doors';
    if (from === 'near' || this.still) this.set('near', 1);
    else this.glide('near', 1, TowerMove.nears);
    this.glide('ajar', 1, TowerMove.ajar, from === 'near' ? 0 : TowerMove.ajar);
    this.glide('said', 1, TowerMove.says, from === 'near' ? 0 : TowerMove.nears / 2);
  }

  take() {
    if (this.stage !== 'doors') return;
    this.speed = 0;
    this.goal = this.still ? this.goal : null;
    this.held = { from: this.at, last: this.at };
    this.wakes();
  }

  drag(by: number) {
    if (this.stage !== 'doors' || !this.held || this.still) return;
    this.at -= by / REACH;
  }

  /** `by` is how far it went across in all (points). */
  letGo(by: number) {
    if (!this.held) return;
    const from = Math.round(this.held.from);
    this.held = null;
    if (this.stage !== 'doors') return;
    if (this.still) {
      if (Math.abs(by) > REACH * 0.22) this.turn(by < 0 ? 1 : -1);
      return;
    }
    let to = Math.round(this.at + this.speed * 0.16);
    // A small pull is enough to mean it.
    if (to === from && Math.abs(this.at - from) > 0.22) to = from + Math.sign(this.at - from);
    this.goal = within(to, from - 2, from + 2);
  }

  turn(by: 1 | -1) {
    if (this.stage !== 'doors' || this.doors.length < 2) return;
    const to = (this.goal ?? Math.round(this.at)) + by;
    this.goal = to;
    this.wakes();
    if (this.still) this.unseen(() => { this.at = to; });
  }

  /** Opens the door in front, or the one that is on its way there, and says which. */
  open() {
    if (this.stage !== 'doors') return this.index;
    this.held = null;
    this.goal ??= Math.round(this.at);
    this.stage = 'open';
    this.last = this.goal;
    this.opened = this.doorAt(this.goal);
    const name = `open ${this.opened}` as const;
    if (this.still) this.unseen(() => this.set(name, 1));
    else this.glide(name, 1, TowerMove.opens);
    return this.opened;
  }

  shut() {
    if (this.stage !== 'open') return;
    this.stage = 'doors';
    const name = `open ${this.opened}` as const;
    if (this.still) this.unseen(() => this.set(name, 0));
    else this.glide(name, 0, TowerMove.shuts);
  }

  /** A second tap right after the one that opened it doesn't lead through yet. */
  get passable() {
    return this.stage === 'open' && Math.abs(this.at - (this.goal ?? this.at)) < PASSABLE.off && this.value(`open ${this.opened}`) > PASSABLE.open;
  }

  walk() {
    if (!this.passable) return;
    this.stage = 'through';
    this.glide('said', 0, TowerMove.shuts);
    if (this.still) {
      this.glide('come', 0, TowerMove.unseen);
      this.after(TowerMove.unseen, this.tells.through);
      return;
    }
    const { land } = this.doors[this.opened];
    const { peak, dawn, sun } = TowerMove.lands;
    this.set('peak', land.peak * LOW);
    this.set('dawn', Math.max(MORNING, land.dawn));
    this.set('sun', 1);
    this.glide('peak', land.peak, peak.lasts, peak.waits);
    this.glide('dawn', land.dawn, dawn.lasts, dawn.waits);
    this.glide('sun', 0, sun.lasts, sun.waits);
    this.glide('in', 1, TowerMove.walks);
    this.after(TowerMove.walks, this.tells.through);
  }

  // ── What happens by itself ──

  /** This many milliseconds on. The lines flow only while `flows`. */
  step(passed: number, flows: boolean) {
    this.clock += passed;
    const dt = passed / 1000;
    if (flows && !this.still) this.flowed += dt * Flow.pace;
    const due = this.later.filter(({ at }) => at <= this.clock);
    this.later = this.later.filter(({ at }) => at > this.clock);
    for (const { run } of due) run();

    if (this.held && this.goal === null && dt > 0) {
      this.speed = mix(this.speed, (this.at - this.held.last) / dt, 1 - Math.exp(-dt / 0.05));
      this.held.last = this.at;
    } else if (this.goal !== null && !this.still) {
      [this.at, this.speed] = toward(this.at, this.speed, this.goal, 7.5, dt);
      if (Math.abs(this.at - this.goal) < 0.0004 && Math.abs(this.speed) < 0.002) {
        this.at = this.goal;
        this.speed = 0;
      }
    }
    // Taken in hand, it is seen from a little further off, so that the whole of it can be seen turning.
    const between = Math.abs(this.at - Math.round(this.at));
    const back = this.stage === 'doors' && !this.still ? within(Math.max(between * 3.2, Math.abs(this.speed) * 0.55)) : 0;
    [this.stepped.by, this.stepped.speed] = toward(this.stepped.by, this.stepped.speed, back, 3.6, dt);

    const front = Math.round(this.at);
    // The door it is on its way to may have been told already, by opening it.
    if (front !== this.last && this.last !== this.goal && this.stage === 'doors') {
      this.last = front;
      this.tells.turned(this.index);
    }
  }

  /** Nothing is on its way any more. */
  get rests() {
    return this.goal === this.at && !this.later.length && this.stepped.by < 0.001
      && [...this.glides.values()].every(({ begins, lasts }) => this.clock >= begins + lasts);
  }

  /** How much of its words a door has: none while the tower is between two. */
  get said() {
    return this.value('said') * (1 - within(Math.abs(this.at - Math.round(this.at)) * 3.2));
  }

  /** The land as it stands now, for the questions that go on in it. */
  leave(): PathMoment {
    const land = this.landNow(this.doors[this.index].land);
    const { page } = this.room;
    return restingAt({
      told: 1, ...land, quiet: 0, way: 1, kept: 0, lamp: 0, foot: 0, days: 0, day: -1, x: page.width / 2, y: page.height, warm: 0, pace: 1,
    }, (this.flowed / Flow.pace) * 1000);
  }

  // ── How it looks ──

  frame(): SceneFrame {
    const { page, middle } = this.room;
    const seconds = this.flowed;
    const [near, come, ajar, inside] = (['near', 'come', 'ajar', 'in'] as const).map((name) => this.value(name));
    const unit = this.unit;
    const focus = unit * STANDS.near;
    const count = this.doors.length;
    const front = this.doors[this.index];
    const opens = this.doors.map((_, index) => this.value(`open ${index}`));
    const open = Math.max(...opens);

    // ── Where the reader stands ──
    const out = this.stepped.by * (1 - inside);
    const threshold = (OPENINGS[front.place].floor ?? 0) + 1.25;
    const before = mix(STANDS.far, STANDS.near, near) + STANDS.back * out;
    const z = mix(before, STANDS.through, inside);
    const y = mix(EYE.stands * mix(1, before / STANDS.near, near) + out * EYE.rises, threshold, calm(inside * 1.5));
    // The eye rises and the horizon with it, so that the foot of the tower stays where it was.
    const horizon = page.horizon - out * EYE.rises * (focus / z);
    const closest = mix(1.2, 0.02, calm(inside * 1.3));
    const lens: Lens = {
      left: (-middle / focus) * closest,
      right: ((page.width - middle) / focus) * closest,
      top: (horizon / focus) * closest,
      bottom: (-(page.height - horizon) / focus) * closest,
      near: closest,
      far: 60,
      y,
      z,
    };

    // ── The tower, and the door that faces the reader ──
    const sway = 0.1 * Math.sin(seconds * 0.4 + 0.6) * (1 - open) * near * (1 - this.stepped.by) * (this.still ? 0 : 1);
    const at = this.at + TURNED * (1 - near);
    const doors: DoorFrame[] = [];
    let light = 0;
    this.doors.forEach((door, index) => {
      const away = count === 1 ? 0 : wrapped(index - at, count);
      if (Math.abs(away) >= 0.985) return;
      const facing = 1 - Math.abs(away);
      const dim = mix(0.5, 1, calm(facing * 1.5)) * come;
      if (dim < 0.01) return;
      const opening = OPENINGS[door.place];
      const turn = away * QUARTER + sway;
      const deep = mix(0.015, 1, calm(facing * 1.7));
      const [nx, nz] = [Math.sin(turn), Math.cos(turn)];
      const reach = HALF + 0.03 - opening.z * deep;
      const x = nx * reach;
      const back = nz * reach - HALF;
      const wide = opens[index];
      const crack = calm(facing * 1.3 - 0.3) * ajar * (0.8 + 0.2 * Math.sin(seconds)) * (1 - wide);
      const share = within(wide + crack * 0.075);
      const gain = opening.gain?.(wide) ?? 1;
      const lit = within((opening.leak ?? 0.24) * (0.35 + 0.65 * facing) * (0.6 + 0.4 * ajar) + wide * 1.1) * dim * gain;
      const [left, right, tall] = opening.gap(share);
      const beside = 0.22 * calm(facing * 2.4 - 1.2);
      const wall = middle + (nx * HALF * focus) / (z - (nz * HALF - HALF));
      const lampAt = opening.z * deep - 0.55;
      light = Math.max(light, facing * (0.15 * ajar + wide));
      doors.push({
        place: door.place,
        x,
        z: back,
        turn,
        deep,
        open: share,
        dim,
        lit,
        lamp: [nx * lampAt + x, 1.35 + (opening.floor ?? 0) * 0.5, nz * lampAt + back],
        land: inside > 0 ? this.landNow(door.land) : { ...door.land, peak: door.land.peak * LOW, dawn: Math.max(MORNING, door.land.dawn), sun: 1 },
        shift: (page.width / 2 - wall) * (1 - calm(inside * 1.2)),
        gain: dim * gain * mix(0.75, 1, Math.max(wide, facing * 0.5)),
        flood: (1 - calm(wide * 1.1)) * 0.75 * facing + wide * (1 - wide) * 0.8,
        gap: [left - beside, right + beside],
        glow: (wide * 0.85 + crack * 0.16 + (opening.gain ? 0 : facing * 0.05)) * dim * (1 - calm(inside * 1.6)),
        dust: this.still ? 0 : (wide * 0.75 + crack * 0.1) * dim * (1 - inside),
        floor: { gap: [left, right, tall], strong: lit, bars: opening.bars?.(share) ?? 0 },
      });
    });
    // The furthest round first, so the one in front is drawn over it.
    doors.sort((one, other) => Math.abs(other.turn) - Math.abs(one.turn));

    return {
      seconds,
      lens,
      unit: focus / z,
      middle,
      horizon,
      tower: { turn: -at * QUARTER + sway, dim: come, windows: come * (1 - 0.82 * open) * (0.62 + 0.1 * Math.sin(seconds * 0.7)) },
      doors,
      sky: { open: light * come, stars: mix(1.3, 1, near) * come },
      come,
      mirrored: inside < 0.4,
      land: inside >= 0.999 ? this.landNow(front.land) : null,
    };
  }

  /** How many points one unit is where the front door stands: as large as fits between the words. */
  get unit() {
    const { page, top, bottom } = this.room;
    return within(Math.min((bottom - page.horizon) / EYE.stands, (page.horizon - top) / TALL), 48, 170);
  }

  private doorAt(side: number) {
    const { length } = this.doors;
    return ((Math.round(side) % length) + length) % length;
  }

  private landNow(land: Land): LandFrame {
    return this.glides.has('sun')
      ? { ...land, peak: this.value('peak'), dawn: this.value('dawn'), sun: this.value('sun') }
      : { ...land, sun: 0 };
  }

  // ── Everything that glides leaves at rest and arrives at rest ──

  private value(name: Name) {
    const glide = this.glides.get(name);
    return glide ? mix(glide.from, glide.to, calm((this.clock - glide.begins) / glide.lasts)) : 0;
  }
  private set(name: Name, to: number) { this.glides.set(name, { from: to, to, begins: this.clock, lasts: 0.001 }); }
  private glide(name: Name, to: number, lasts: number, waits = 0) {
    const quick = this.still ? { lasts: Math.min(lasts, TowerMove.unseen), waits: 0 } : { lasts, waits };
    this.glides.set(name, { from: this.value(name), to, begins: this.clock + quick.waits, lasts: quick.lasts });
    this.wakes();
  }
  private after(waits: number, run: () => void) { this.later.push({ at: this.clock + waits, run }); }

  /** Changes something while the light is down. What is asked for meanwhile changes with it. */
  private unseen(change: () => void) {
    if (this.unlit) {
      this.unlit.push(change);
      return;
    }
    this.unlit = [change];
    this.glide('come', 0, TowerMove.unseen);
    this.after(TowerMove.unseen, () => {
      const changes = this.unlit ?? [];
      this.unlit = null;
      for (const each of changes) each();
      this.glide('come', 1, TowerMove.unseen);
    });
  }
}

/** The short way round. */
const wrapped = (away: number, count: number) => {
  const left = ((away % count) + count) % count;
  return left > count / 2 ? left - count : left;
};

/** A spring that never swings past its end, worked out exactly, so a slow frame can't upset it. */
function toward(at: number, speed: number, goal: number, rate: number, dt: number): [number, number] {
  const off = at - goal;
  const push = (speed + rate * off) * dt;
  const fade = Math.exp(-rate * dt);
  return [goal + (off + push) * fade, (speed - rate * push) * fade];
}
