import { Flow } from '@/constants/light';
import { loudAt } from './model';

/** Where the voice is, and how far everything drawn from it has come along. All times are seconds. */
export interface Moment {
  /** Where the page is in the reading. It glides after the voice when that is sent elsewhere. */
  shown: number;
  /** How loud the voice is: now, and as slow as a breath. */
  loud: number;
  slow: number;
  /** 1 while it speaks. */
  play: number;
  /** 1 once the last word has been said. */
  end: number;
  /** The scene coming in, 0 to 1. */
  come: number;
  /** The clock its lines move on. It rests when the voice does. */
  flows: number;
  /** Since the moment before this one. */
  passed: number;
}

export interface VoiceFacts {
  told: number;
  rate: number;
  speaks: boolean;
  /** When its last word has been said. */
  over: number;
  loudness: string;
  /** How long the light takes to go once it is over. */
  fades: number;
  /** Lines may move. The words are lit either way. */
  moves: boolean;
}

const TAKES = { jump: 0.22, loud: 0.07, slow: 0.55, play: 0.28, come: 1.7 } as const;
/** How much of the voice's light there is where nothing may move with it. */
const STILL = 0.35;

export const restingMoment = (shown: number, moves: boolean): Moment => ({
  shown, loud: 0, slow: moves ? 0 : STILL, play: 0, end: 0, come: moves ? 0 : 1, flows: Flow.still / 1000, passed: 0,
});

/** Some of the way from one to the other, as far as something that takes `over` seconds gets in `passed`. */
export const nearer = (from: number, to: number, passed: number, over: number): number => {
  'worklet';
  return from + (to - from) * (1 - Math.exp(-passed / over));
};

export const nextMoment = (was: Moment, passed: number, voice: VoiceFacts): Moment => {
  'worklet';
  const { moves, speaks, told } = voice;
  const on = was.shown + (speaks ? passed * voice.rate : 0);
  const now = moves && speaks ? loudAt(voice.loudness, told) : 0;
  const play = nearer(was.play, speaks ? 1 : 0, passed, TAKES.play);
  return {
    shown: nearer(on, told, passed, TAKES.jump),
    loud: nearer(was.loud, now, passed, TAKES.loud),
    slow: moves ? nearer(was.slow, now, passed, TAKES.slow) : STILL,
    play,
    end: nearer(was.end, told > voice.over ? 1 : 0, passed, voice.fades),
    come: moves ? Math.min(1, was.come + passed / TAKES.come) : 1,
    flows: was.flows + (moves ? passed * Flow.pace * play : 0),
    passed,
  };
};
