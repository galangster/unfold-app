import { createAudioPlayer } from 'expo-audio';
import type { AudioPlayer } from 'expo-audio/build/AudioModule.types';
import { AccessibilityInfo, AppState } from 'react-native';
import { audioSessionRegistry } from '@/lib/audio-session-registry';
import { logger } from '@/lib/logger';
import { REVEAL_SCORES, REVEAL_SOUNDS } from '@/lib/reveal-sound-assets';
import type { Reveal } from '@/lib/reveal-variant';
import { getSoundEffectsEnabled } from '@/lib/success-cues';

/** What can be heard on the way. `at` counts the steps from 1. */
export type RevealNote = 'touch' | 'drop' | 'back' | 'knock' | 'step' | 'open';

export interface RevealSound {
  play(note: RevealNote, at: number): void;
  /** The light has come this far: 0 to 1. More of the chord comes in with it. */
  follow(share: number): void;
  /** The screen is going. A day that has begun to open is heard to its end. */
  leave(): void;
}

/** How often a loop's loudness moves toward where it is going, and how far each time (ms, share). */
const EASING = { every: 40, by: 0.16 } as const;
/** The openings are ten and a half seconds long, with their room (ms). */
const OPENING_LASTS = 11000;
/** Long enough for a loop to go quiet (ms). */
const FADES = 900;

/** The one that can be heard. Folding or turning the phone starts another before this has gone quiet. */
let sounding: (() => void) | null = null;

/**
 * The sound of one day opening. It keeps to the reader's "Sound effects"
 * setting and the phone's silent switch, stays out while a screen reader
 * talks, gives way to narration and the app's own music, and plays along with
 * whatever another app has on. It never throws: a day opens without it too.
 */
export function startRevealSound(name: Reveal): RevealSound {
  sounding?.();
  const score = REVEAL_SCORES[name];
  const players = new Map<number, AudioPlayer>();
  const loops: { player: AudioPlayer; level: number; to: number }[] = [];
  let share = 0;
  let live = false;
  let over = false;
  let opened = false;
  let drops = 0;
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
        logger.warn('[RevealSound] player remove failed', error);
      }
    }
    players.clear();
    lease?.release();
  };
  sounding = stop;
  const background = AppState.addEventListener('change', (state) => { if (state !== 'active') stop(); });
  const talking = AccessibilityInfo.addEventListener('screenReaderChanged', (on) => { if (on) stop(); });
  const lease = getSoundEffectsEnabled() ? audioSessionRegistry.acquire({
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
  const strike = (source: number | undefined) => {
    if (!live || source === undefined) return;
    try {
      const player = load(source);
      // It may have been heard before: back to its start.
      if (player.currentTime > 0) void player.seekTo(0);
      player.play();
    } catch (error) {
      logger.warn('[RevealSound] note skipped', error);
    }
  };
  /** Brings the loops to their loudness, and rests once they are there. */
  const ease = () => {
    if (easing || over) return;
    easing = setInterval(() => {
      const moving = loops.filter((loop) => Math.abs(loop.to - loop.level) >= 0.002);
      for (const loop of moving) {
        loop.level += (loop.to - loop.level) * EASING.by;
        loop.player.volume = loop.level;
      }
      if (!moving.length && easing) {
        clearInterval(easing);
        easing = null;
      }
    }, EASING.every);
  };
  const aim = () => {
    const [quiet, full] = loops;
    if (!quiet || !full) return;
    quiet.to = opened ? 0 : 1 - share;
    full.to = opened ? 0 : share;
    ease();
  };

  void (async () => {
    try {
      if (!lease || await AccessibilityInfo.isScreenReaderEnabled() || !await lease.configure() || over) {
        stop();
        return;
      }
      live = true;
      for (const source of [score.quiet, score.full]) {
        if (source === null) continue;
        const player = load(source);
        player.loop = true;
        player.volume = 0;
        player.play();
        loops.push({ player, level: 0, to: 0 });
      }
      aim();
      if (name !== 'word') strike(REVEAL_SOUNDS.arrive);
      // Ready before they are asked for, so a note comes with its touch.
      for (const source of [score.open, REVEAL_SOUNDS.touch, ...score.steps]) load(source);
      if (name === 'door') load(REVEAL_SOUNDS.knock);
      if (name === 'still') REVEAL_SOUNDS.drops.forEach(load);
    } catch (error) {
      logger.warn('[RevealSound] playback skipped', error);
      stop();
    }
  })();

  return {
    play(note, at) {
      if (over) return;
      if (note === 'step') strike(score.steps[Math.min(at, score.steps.length) - 1]);
      else if (note === 'drop') {
        drops += 1;
        strike(REVEAL_SOUNDS.drops[drops % REVEAL_SOUNDS.drops.length]);
      } else if (note === 'open') {
        opened = true;
        aim();
        strike(score.open);
      } else strike(REVEAL_SOUNDS[note]);
    },
    follow(next) {
      share = next;
      aim();
    },
    leave() {
      if (over || ending) return;
      if (!live) {
        stop();
        return;
      }
      if (!opened) {
        for (const loop of loops) loop.to = 0;
        ease();
      }
      ending = setTimeout(stop, opened ? OPENING_LASTS : FADES);
    },
  };
}
