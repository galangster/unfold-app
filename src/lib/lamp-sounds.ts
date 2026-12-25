import { createAudioPlayer } from 'expo-audio';
import type { AudioPlayer } from 'expo-audio/build/AudioModule.types';
import { AccessibilityInfo, AppState } from 'react-native';
import { acquireAudioSession, type AudioSessionLease } from './audio-session-registry';
import { logger } from './logger';
import { getSoundEffectsEnabled } from './success-cues';

/**
 * The lamp's own soft sounds: opening it, letting it go, and a note for each
 * place as the light comes near it and as it opens.
 *
 * They follow a finger, so every one is loaded before it is needed. They stay
 * out of the way: off with "Sound effects", on a silent phone, under a screen
 * reader, and while music or a recording has the audio session.
 * Music from another app plays on under them.
 */
const SOURCES = {
  open: require('../../assets/audio/lamp/open.m4a'),
  close: require('../../assets/audio/lamp/close.m4a'),
  near0: require('../../assets/audio/lamp/near-today.m4a'),
  near1: require('../../assets/audio/lamp/near-devotional.m4a'),
  near2: require('../../assets/audio/lamp/near-bible.m4a'),
  near3: require('../../assets/audio/lamp/near-companion.m4a'),
  near4: require('../../assets/audio/lamp/near-journal.m4a'),
  near5: require('../../assets/audio/lamp/near-you.m4a'),
  arrive0: require('../../assets/audio/lamp/arrive-today.m4a'),
  arrive1: require('../../assets/audio/lamp/arrive-devotional.m4a'),
  arrive2: require('../../assets/audio/lamp/arrive-bible.m4a'),
  arrive3: require('../../assets/audio/lamp/arrive-companion.m4a'),
  arrive4: require('../../assets/audio/lamp/arrive-journal.m4a'),
  arrive5: require('../../assets/audio/lamp/arrive-you.m4a'),
} as const;
/** The lamp's light on its way round Today, for the few minutes of the tour. */
const TOUR = {
  reading: require('../../assets/audio/tour/reading.m4a'),
  sky: require('../../assets/audio/tour/sky.m4a'),
  you: require('../../assets/audio/tour/you.m4a'),
  places: require('../../assets/audio/tour/home.m4a'),
  dawn: require('../../assets/audio/tour/dawn.m4a'),
} as const;
type Sound = keyof typeof SOURCES | keyof typeof TOUR;

/** The longest of the tour's sounds, and a little more (ms). */
const TOUR_FADES = 7000;

const players = new Map<Sound, AudioPlayer>();
/** How many lamps are on screen. A second set of tabs can lie over the first, and both use these players. */
let lamps = 0;
let tours = 0;
/** Lets the tour's sounds go once the last has faded. */
let fading: ReturnType<typeof setTimeout> | null = null;
/** Stops the tour before this one from listening, when that one is still fading. */
let leaveLast: (() => void) | null = null;
let screenReader = false;
/** The lamp's hold on the audio session, and whether that session is set. Anything else that plays or records takes it. */
let hold: AudioSessionLease | null = null;
let ready = false;

const heard = () => ready && hold !== null && hold.isActive() && AppState.currentState === 'active';

function load(sources: Partial<Record<Sound, number>> = SOURCES) {
  try {
    for (const [sound, source] of Object.entries(sources) as [Sound, number][]) {
      if (players.has(sound)) continue;
      players.set(sound, createAudioPlayer(source, {
        autoResumeOnInterruption: false,
        // Or the end of a note would close the session under a recording that has begun since.
        keepAudioSessionActive: true,
      }));
    }
  } catch (error) {
    logger.warn('[LampSounds] not loaded', error);
  }
}

function hush() {
  ready = false;
  players.forEach((player) => {
    try {
      player.pause();
    } catch (error) {
      logger.warn('[LampSounds] not paused', error);
    }
  });
}

function letGo() {
  const held = hold;
  hold = null;
  ready = false;
  held?.release();
}

function play(sound: Sound) {
  const player = players.get(sound);
  if (!player || !heard()) return;
  // A sound that has played stands at its end, so it goes back to its start first.
  void Promise.resolve(player.seekTo(0))
    .then(() => { if (heard()) player.play(); })
    .catch((error: unknown) => logger.warn('[LampSounds] skipped', error));
}

/** The lamp, or its light, begins to move. This is where it is decided whether it may be heard at all. */
function begin(sound: Sound) {
  if (screenReader || !getSoundEffectsEnabled()) return letGo();
  // It still has the session from a moment ago, and what is fading goes on under this.
  // Turned on since the lamp came on screen, "Sound effects" finds nothing loaded, and the tour loads only its own.
  const sources = sound in TOUR ? TOUR : SOURCES;
  if (heard()) {
    load(sources);
    return play(sound);
  }
  letGo();
  // Every other owner comes before the lamp, so this is null while one of them has the session.
  const lease = acquireAudioSession({
    owner: 'lamp',
    mode: {
      playsInSilentMode: false,
      shouldPlayInBackground: false,
      allowsRecording: false,
      shouldRouteThroughEarpiece: false,
      interruptionMode: 'mixWithOthers',
    },
    onInvalidated: hush,
  });
  if (!lease) return;
  hold = lease;
  load(sources);
  lease.configure()
    .then((set) => {
      if (hold !== lease) return;
      ready = set;
      play(sound);
    })
    .catch((error: unknown) => {
      if (hold === lease) letGo();
      logger.warn('[LampSounds] skipped', error);
    });
}

/** Knows of a screen reader and of the app going away. `quiet` is told once there is no screen reader. */
function attend(quiet: () => void): () => void {
  AccessibilityInfo.isScreenReaderEnabled()
    .then((on) => {
      screenReader = on;
      if (!on && getSoundEffectsEnabled()) quiet();
    })
    .catch(() => undefined);
  const reader = AccessibilityInfo.addEventListener('screenReaderChanged', (on) => {
    screenReader = on;
    if (on) hush();
  });
  // Nothing is held while the app is away, where a call may come.
  const away = AppState.addEventListener('change', (state) => { if (state === 'background') letGo(); });
  return () => {
    reader.remove();
    away.remove();
  };
}

function unloadAll(sources: Partial<Record<Sound, number>>) {
  for (const sound of Object.keys(sources) as Sound[]) {
    players.get(sound)?.remove();
    players.delete(sound);
  }
}

/** Loads the sounds, and lets them go again with the last lamp. Call it once the lamp is on screen. */
export function loadLampSounds(): () => void {
  lamps += 1;
  const leave = attend(() => { if (lamps > 0) load(); });
  return () => {
    leave();
    lamps -= 1;
    if (lamps > 0) return;
    letGo();
    // The tour goes on beside the side rail when the lamp goes on folding.
    unloadAll(SOURCES);
    if (tours === 0 && !fading) unloadAll(TOUR);
  };
}

/**
 * The tour of Today is about to begin. Its sounds are let go once it is over
 * and the last has faded. Beside the side rail there is no lamp, so the tour
 * looks after them by itself.
 */
export function loadTourSounds(): () => void {
  tours += 1;
  if (fading) clearTimeout(fading);
  fading = null;
  leaveLast?.();
  leaveLast = null;
  const leave = attend(() => { if (tours > 0) load(TOUR); });
  return () => {
    tours -= 1;
    if (tours > 0) return leave();
    leaveLast = leave;
    fading = setTimeout(() => {
      fading = null;
      leaveLast = null;
      leave();
      if (lamps === 0) letGo();
      unloadAll(TOUR);
    }, TOUR_FADES);
  };
}

export const LampSound = {
  open: () => begin('open'),
  close: () => play('close'),
  near: (index: number) => play(`near${index}` as Sound),
  arrive: (index: number) => play(`arrive${index}` as Sound),
  /** The tour's light sets out for one thing on Today, or at the end goes out over the page. */
  tour: (to: keyof typeof TOUR) => begin(to),
};
