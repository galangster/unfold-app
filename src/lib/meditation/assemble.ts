import { minutesOf, PARTS, PRACTICES, type Guidance, type Length, type Line, type Meditation, type PartKind, type Voice } from './model';

/** Words in their place (seconds from the start). */
export interface Cue {
  /** The line they come from. A passage is several cues of one line. */
  id: string;
  text: string;
  passage: boolean;
  at: number;
  /** When it has been said. The words stay a little longer. */
  until: number;
  /** The recording that starts here. */
  clip?: number;
}

export interface Part {
  kind: PartKind;
  name: string;
  from: number;
  to: number;
}

export interface Session {
  meditationId: string;
  seconds: number;
  parts: readonly Part[];
  cues: readonly Cue[];
}

/** How the minutes are shared out. Silence is where they go, so the parts that are mostly silence get the most. */
const SHARE: Record<PartKind, number> = {
  arrive: 0.7, breath: 1.3, body: 1.8, word: 0.7, dwell: 2, imagine: 2, review: 2, speak: 1.4, listen: 1.7, declare: 0.8, sendOff: 0.5,
};

/** One breath, in and out (seconds). Longer out than in, which is what slows a body down. */
export const BREATH = { in: 4, out: 6 } as const;
const TURN = BREATH.in + BREATH.out;

/** Reading aloud, slowly. */
const WORDS_A_SECOND = 1.9;
const SHORTEST_LINE = 2.4;
/** The room before the first line and after the last. */
const LEAD = 2;
/** At least this much quiet after each line. */
const REST = 2.5;

const wordsIn = (text: string): number => text.trim().split(/\s+/).length;
export const secondsToSay = (text: string): number => Math.max(SHORTEST_LINE, wordsIn(text) / WORDS_A_SECOND);

/** The most of a passage that is read at each length, in words. A long story is told in full only when there is time. */
const PASSAGE_WORDS: Record<Length, number> = { short: 70, standard: 170, long: 420 };
/** About as much as can be held at once, on the page and in the mind. */
const VERSE_WORDS = 22;

/** A passage in pieces that end where a sentence or a clause does. */
export function inPieces(passage: string): string[] {
  const clauses = passage.replace(/\s+/g, ' ').trim().match(/[^.!?;:,]*[.!?;:,]*["”’)]*\s*/g)?.filter(Boolean) ?? [];
  const pieces: string[] = [];
  for (const clause of clauses) {
    const last = pieces[pieces.length - 1];
    const whole = last === undefined || /[.!?]["”’)]*\s*$/.test(last);
    if (last === undefined || (whole && wordsIn(last) >= VERSE_WORDS / 2) || wordsIn(last + clause) > VERSE_WORDS) pieces.push(clause);
    else pieces[pieces.length - 1] = last + clause;
  }
  return pieces.map((piece) => piece.trim());
}

function readPassage(line: Line, passage: string | undefined, reference: string, length: Length): string[] {
  const pieces = passage ? inPieces(passage) : [];
  // Without its words, on a phone with no Bible yet, it is still named.
  if (!pieces.length) return [reference];
  if (line.passage === 'opening') return pieces.slice(0, 1);
  let left = PASSAGE_WORDS[length];
  return pieces.filter((piece, index) => {
    left -= wordsIn(piece);
    return index === 0 || left >= 0;
  });
}

const kept = (lines: readonly Line[], guidance: Guidance): readonly Line[] => {
  if (guidance === 'full') return lines;
  const needed = lines.filter((line) => !line.extra);
  // Even the quietest says what a part is for, and always reads the passage.
  if (guidance === 'quiet') return needed.filter((line, index) => index === 0 || line.passage);
  return needed;
};

export interface Choices {
  length: Length;
  guidance: Guidance;
  voice: Voice;
}

/**
 * A meditation in the order and at the length it will be played. The recordings
 * never change speed: a longer session has longer silences, and more breaths.
 */
export function assemble(
  meditation: Meditation,
  { length, guidance, voice }: Choices,
  shared: Record<PartKind, readonly Line[]>,
  passage?: string,
): Session {
  const { flow } = PRACTICES[meditation.practice];
  const seen: Partial<Record<PartKind, number>> = {};
  const parts = flow.map((kind) => {
    const time = seen[kind] ?? 0;
    seen[kind] = time + 1;
    const own = meditation.says?.[kind];
    const lines = kept(own?.[Math.min(time, own.length - 1)] ?? shared[kind], guidance).map((line) => {
      const clip = line.clips?.[voice];
      const texts = line.passage ? readPassage(line, passage, meditation.reference, length) : [line.text];
      return { line, clip, texts, says: clip?.seconds ?? texts.reduce((sum, text) => sum + secondsToSay(text), 0) };
    });
    // The least it can take: everything said, with a breath between.
    const least = LEAD + lines.reduce((sum, { says }) => sum + says + REST, 0);
    return { kind, lines, least };
  });

  const wanted = minutesOf(meditation.practice, length) * 60;
  const least = parts.reduce((sum, part) => sum + part.least, 0);
  const spare = Math.max(0, wanted - least);
  const shares = parts.reduce((sum, part) => sum + SHARE[part.kind], 0);

  let at = 0;
  const cues: Cue[] = [];
  const placed = parts.map(({ kind, lines, least: needs }): Part => {
    const from = at;
    let long = needs + (spare * SHARE[kind]) / shares;
    // Breathing ends when a breath does.
    if (kind === 'breath') long = Math.max(Math.ceil(needs / TURN), Math.round(long / TURN)) * TURN;
    const quiet = (long - LEAD - lines.reduce((sum, { says }) => sum + says, 0)) / Math.max(1, lines.length);
    let next = from + LEAD;
    for (const { line, clip, texts, says } of lines) {
      // Words shown a piece at a time share out the time they take to say.
      const letters = texts.reduce((sum, text) => sum + text.length, 0);
      let shown = next;
      texts.forEach((text, index) => {
        const until = index === texts.length - 1 ? next + says : shown + (says * text.length) / letters;
        cues.push({ id: line.id, text, passage: line.passage !== undefined, at: shown, until, clip: index === 0 ? clip?.source : undefined });
        shown = until;
      });
      next += says + quiet;
    }
    at = from + long;
    return { kind, name: PARTS[kind], from, to: at };
  });
  return { meditationId: meditation.id, seconds: at, parts: placed, cues };
}

const lastFrom = <T>(items: readonly T[], place: number, from: (item: T) => number): number => {
  let found = -1;
  for (let i = 0; i < items.length && from(items[i]!) <= place; i++) found = i;
  return found;
};

export const partAt = ({ parts }: Session, place: number): number => Math.max(0, lastFrom(parts, place, (part) => part.from));

/** The line being said or just said, or -1 before the first. */
export const cueAt = ({ cues }: Session, place: number): number => lastFrom(cues, place, (cue) => cue.at);

/** Seconds into the breathing that the words lead at this place, or -1 where they lead none. */
export const breathingAt = (session: Session, place: number): number => {
  const part = session.parts[partAt(session, place)];
  if (part?.kind !== 'breath') return -1;
  const first = session.cues.find(({ at }) => at >= part.from)?.at ?? part.from;
  return Math.max(-1, place - first);
};
/** Which half of which breath that is, counted from 0: even ones go in. -1 outside of breathing. */
export const breathTurnAt = (session: Session, place: number): number => {
  const into = breathingAt(session, place);
  return into < 0 ? -1 : Math.floor(into / TURN) * 2 + (into % TURN < BREATH.in ? 0 : 1);
};

/** The least a clock at `at` has to be moved, from where it is `moved` already, to breathe as one at `other` does. */
export const breathesWith = (at: number, other: number, moved: number): number => {
  const off = (((other - at - moved) % TURN) + TURN) % TURN;
  return moved + (off > TURN / 2 ? off - TURN : off);
};

/** How full a breath is, 0 to 1, this many seconds into a part, easing at both ends. */
export const fullness = (seconds: number): number => {
  'worklet';
  const into = ((seconds % TURN) + TURN) % TURN;
  const share = into < BREATH.in ? into / BREATH.in : 1 - (into - BREATH.in) / BREATH.out;
  return share * share * (3 - 2 * share);
};
