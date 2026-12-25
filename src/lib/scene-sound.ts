import { createAudioPlayer } from 'expo-audio';
import type { AudioPlayer } from 'expo-audio/build/AudioModule.types';
import { AccessibilityInfo, AppState } from 'react-native';
import { audioSessionRegistry } from '@/lib/audio-session-registry';
import { logger } from '@/lib/logger';
import { getSoundEffectsEnabled } from '@/lib/success-cues';

export interface SceneSound {
  /** Plays a note from its start. */
  strike(source: number | undefined): void;
  /** Loads one more note ahead of its touch. */
  ready(source: number): void;
  /** How loud each of the two loops is to be, 0 to 1. They get there gently. */
  bed(quiet: number, full: number): void;
  /** Stops after this long (ms), or at once if nothing was ever heard. */
  leave(after: number): void;
  /** Ends it now. */
  stop(): void;
  /** It has stopped, or something else took the sound. It can't be started again. */
  readonly over: boolean;
}

/** How often a loop's loudness moves toward where it is going, and how far each time (ms, share). */
const EASING = { every: 40, by: 0.16 } as const;
/** Closer than this is the same loudness, and quieter than this is silence. */
const NOTHING = 0.002;
/** Long enough for a loop to go quiet (ms). */
export const SCENE_FADES = 900;

/** The one that can be heard. Folding or turning the phone starts another before this has gone quiet. */
let sounding: (() => void) | null = null;

/**
 * The sound of one scene: two loops under it and notes over them. It keeps to
 * the reader's "Sound effects" setting and the phone's silent switch, stays out
 * while a screen reader talks, gives way to the app's own music,
 * and plays along with whatever another app has on. It never throws: a scene
 * goes on without it too.
 */
export function startSceneSound({ quiet, full, first, ready }: {
  quiet: number | null;
  full: number | null;
  /** Heard as soon as anything can be. */
  first?: number;
  /** Loaded before they are asked for, so a note comes with its touch. */
  ready: readonly number[];
}): SceneSound {
  sounding?.();
  const players = new Map<number, AudioPlayer>();
  const loops: { player: AudioPlayer; level: number; to: number }[] = [];
  let levels = [0, 0];
  let live = false;
  let over = false;
  let easing: ReturnType<typeof setInterval> | null = null;
  let ending: ReturnType<typeof setTimeout> | null = null;

  const stop = () => {
    if (over) return;
    over = true;
    if (sounding === stop) sounding = null;
    live = false;
    if (easing) clearInterval(easing);
    if (ending) clearTimeout(ending);
    background.remove();
    talking.remove();
    for (const player of players.values()) {
      try {
        player.pause();
        player.remove();
      } catch (error) {
        logger.warn('[SceneSound] player remove failed', error);
      }
    }
    players.clear();
    loops.length = 0;
    lease?.release();
  };
  sounding = stop;
  const background = AppState.addEventListener('change', (state) => { if (state !== 'active') stop(); });
  const talking = AccessibilityInfo.addEventListener('screenReaderChanged', (on) => { if (on) stop(); });
  const lease = getSoundEffectsEnabled() && AppState.currentState !== 'background' ? audioSessionRegistry.acquire({
    owner: 'success-cue',
    mode: {
      playsInSilentMode: false,
      shouldPlayInBackground: false,
      interruptionMode: 'mixWithOthers',
      allowsRecording: false,
      allowsBackgroundRecording: false,
      shouldRouteThroughEarpiece: false,
    },
    onInvalidated: stop,
  }) : null;

  const load = (source: number) => {
    const known = players.get(source);
    if (known) return known;
    // One that ends must not close the audio session under the others.
    const player = createAudioPlayer(source, { downloadFirst: true, keepAudioSessionActive: true });
    players.set(source, player);
    return player;
  };
  /** Notes to load as soon as anything can be heard. */
  const awaited = [...ready];
  const strike = (source: number | undefined) => {
    if (!live || source === undefined) return;
    try {
      const player = load(source);
      // It may have been heard before: back to its start.
      if (player.currentTime > 0) void player.seekTo(0);
      player.play();
    } catch (error) {
      logger.warn('[SceneSound] note skipped', error);
    }
  };
  /** Brings the loops to their loudness, and rests once they are there. */
  const ease = () => {
    if (easing || over) return;
    easing = setInterval(() => {
      const moving = loops.filter((loop) => Math.abs(loop.to - loop.level) >= NOTHING);
      for (const loop of moving) {
        loop.level += (loop.to - loop.level) * EASING.by;
        loop.player.volume = loop.level;
        // One that has gone quiet stands still until it is wanted again.
        if (loop.to < NOTHING && loop.level < NOTHING) loop.player.pause();
      }
      if (!moving.length && easing) {
        clearInterval(easing);
        easing = null;
      }
    }, EASING.every);
  };
  const aim = () => {
    loops.forEach((loop, index) => {
      loop.to = levels[index];
      if (loop.to < NOTHING || loop.player.playing) return;
      try {
        loop.player.play();
      } catch (error) {
        logger.warn('[SceneSound] loop did not go on', error);
      }
    });
    if (loops.length) ease();
  };

  void (async () => {
    try {
      if (!lease || await AccessibilityInfo.isScreenReaderEnabled() || !await lease.configure() || over) {
        stop();
        return;
      }
      live = true;
      if (quiet !== null && full !== null) {
        for (const source of [quiet, full]) {
          const player = load(source);
          player.loop = true;
          player.volume = 0;
          loops.push({ player, level: 0, to: 0 });
        }
      }
      aim();
      strike(first);
      awaited.forEach(load);
    } catch (error) {
      logger.warn('[SceneSound] playback skipped', error);
      stop();
    }
  })();

  return {
    strike,
    ready(source) {
      if (over) return;
      if (!live) {
        awaited.push(source);
        return;
      }
      try {
        load(source);
      } catch (error) {
        logger.warn('[SceneSound] note not loaded', error);
      }
    },
    bed(...next) {
      levels = next;
      aim();
    },
    leave(after) {
      if (over || ending) return;
      if (live) ending = setTimeout(stop, after);
      else stop();
    },
    stop,
    get over() { return over; },
  };
}
