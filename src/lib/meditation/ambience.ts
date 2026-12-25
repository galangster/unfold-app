import { createAudioPlayer } from 'expo-audio';
import { logger } from '@/lib/logger';
import { layerGain, LAYERS, soundOf, type Layer, type Mix } from './mix';

/** The part of a player this needs. */
export interface Loop {
  volume: number;
  loop: boolean;
  play(): void;
  pause(): void;
  remove(): void;
}

/** One sound turning into another in its layer (ms). */
export const CROSSFADE_MS = 4000;
/** Life joins a moment after the rest when all three change at once. */
const LIFE_WAITS_MS = 1500;
const STEP_MS = 50;

interface Playing {
  sound: string;
  player: Loop;
  /** 0 to 1 on top of the layer's level, and where it is going. */
  share: number;
  toward: 0 | 1;
  waits: number;
}

/** A player that is gone or broken never stops the rest. */
export const tell = (what: string, act: () => void): void => {
  try { act(); } catch (error) { logger.warn(`[Meditation] could not ${what}`, error); }
};

export const makeLoop = (source: number): Loop => {
  // The audio session belongs to the meditation, so a loop neither closes it nor comes back by itself after a call.
  const player = createAudioPlayer(source, { updateInterval: 5000, keepAudioSessionActive: true, autoResumeOnInterruption: false });
  player.loop = true;
  return player;
};

/**
 * Three layers of looping sound. Changing one crossfades that layer and leaves
 * the others alone; `to` fades all of it, for a pause or the end of a night.
 */
export function createAmbience(make: (source: number) => Loop = makeLoop) {
  const layers: Record<Layer, Playing[]> = { music: [], setting: [], life: [] };
  let mix: Mix | null = null;
  let master = 0;
  let goal = 0;
  /** How much of the master a step moves (share a millisecond). */
  let pace = 0;
  let onQuiet: (() => void) | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;

  const every = (act: (one: Playing, layer: Layer) => void) => LAYERS.forEach((layer) => layers[layer].forEach((one) => act(one, layer)));
  const level = () => {
    if (!mix) return;
    const now = mix;
    // Equal power, so a crossfade doesn't dip in the middle.
    every((one, layer) => tell('set a level', () => { one.player.volume = layerGain(now, layer) * Math.sin((one.share * Math.PI) / 2) * master; }));
  };
  const rest = () => {
    if (timer) clearInterval(timer);
    timer = null;
  };
  const step = () => {
    let moving = false;
    if (master !== goal) {
      master = master < goal ? Math.min(goal, master + pace * STEP_MS) : Math.max(goal, master - pace * STEP_MS);
      moving = true;
    }
    for (const layer of LAYERS) {
      layers[layer] = layers[layer].filter((one) => {
        if (one.waits > 0) {
          one.waits -= STEP_MS;
          moving = true;
          return true;
        }
        if (one.share !== one.toward) {
          const by = STEP_MS / CROSSFADE_MS;
          one.share = one.toward ? Math.min(1, one.share + by) : Math.max(0, one.share - by);
          moving = true;
        }
        if (one.share > 0 || one.toward) return true;
        tell('let a sound go', () => { one.player.pause(); one.player.remove(); });
        return false;
      });
    }
    level();
    if (master === 0 && goal === 0 && onQuiet) {
      const then = onQuiet;
      onQuiet = null;
      then();
    }
    if (!moving) rest();
  };
  const move = () => { timer ??= setInterval(step, STEP_MS); };

  const choose = (layer: Layer, id: string | null, waits: number) => {
    const on = layers[layer].find((one) => one.toward === 1);
    if (on?.sound === id || (!on && id === null)) return;
    if (on) {
      on.toward = 0;
      on.waits = 0;
    }
    if (id === null) return;
    // Back to a sound that is still going out: it turns round.
    const leaving = layers[layer].find((one) => one.sound === id);
    if (leaving) {
      leaving.toward = 1;
      return;
    }
    const sound = soundOf(layer, id);
    if (!sound) return;
    tell('start a sound', () => {
      const player = make(sound.source);
      player.loop = true;
      player.volume = 0;
      if (goal > 0) player.play();
      layers[layer].push({ sound: id, player, share: 0, toward: 1, waits });
    });
  };

  return {
    /** What to play and how loud. Before `to(1)` nothing is heard. */
    set(next: Mix) {
      const changed = LAYERS.filter((layer) => mix?.[layer].sound !== next[layer].sound).length;
      mix = next;
      for (const layer of LAYERS) choose(layer, next[layer].sound, layer === 'life' && changed > 1 ? LIFE_WAITS_MS : 0);
      level();
      move();
    },
    /** All of it up (1) or down (0), over this long. */
    to(next: 0 | 1, over: number): Promise<void> {
      goal = next;
      pace = 1 / Math.max(STEP_MS, over);
      if (next > 0) every((one) => tell('go on', () => one.player.play()));
      move();
      onQuiet?.();
      onQuiet = null;
      return next > 0 ? Promise.resolve() : new Promise((resolve) => { onQuiet = resolve; });
    },
    /** Where it stands, with nothing heard. `to(1)` goes on from there. */
    hold() {
      goal = 0;
      master = 0;
      every((one) => tell('hold', () => { one.player.volume = 0; one.player.pause(); }));
      onQuiet?.();
      onQuiet = null;
    },
    end() {
      rest();
      every((one) => tell('end a sound', () => { one.player.pause(); one.player.remove(); }));
      LAYERS.forEach((layer) => { layers[layer] = []; });
      onQuiet?.();
      onQuiet = null;
      mix = null;
      master = 0;
      goal = 0;
    },
  };
}
