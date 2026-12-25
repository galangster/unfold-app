import { createAudioPlayer } from 'expo-audio';
import type { AudioPlayer } from 'expo-audio/build/AudioModule.types';
import { AccessibilityInfo, AppState } from 'react-native';
import { acquireAudioSession, getAudioSessionSnapshot } from './audio-session-registry';
import { logger } from './logger';
import { getSoundEffectsEnabled } from './success-cues';

/**
 * The lamp's own soft sounds: opening it, letting it go, and a note for each
 * place as the light comes near it and as it opens.
 *
 * They follow a finger, so every one is loaded before it is needed. They stay
 * out of the way: off with "Sound effects", on a silent phone, under a screen
 * reader, and while narration, music or a recording has the audio session.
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
  arrive0: require('../../assets/audio/lamp/arrive-today.m4a'),
  arrive1: require('../../assets/audio/lamp/arrive-devotional.m4a'),
  arrive2: require('../../assets/audio/lamp/arrive-bible.m4a'),
  arrive3: require('../../assets/audio/lamp/arrive-companion.m4a'),
  arrive4: require('../../assets/audio/lamp/arrive-journal.m4a'),
} as const;
type Sound = keyof typeof SOURCES;

const players = new Map<Sound, AudioPlayer>();
/** Whether this opening of the lamp may be heard. */
let heard = false;
let screenReader = false;

const free = () => getAudioSessionSnapshot().owner === null;

function play(sound: Sound) {
  if (!heard || !free() || AppState.currentState !== 'active') return;
  const player = players.get(sound);
  if (!player) return;
  // A sound that has played stands at its end, so it goes back to its start first.
  void Promise.resolve(player.seekTo(0))
    .then(() => { if (heard && free()) player.play(); })
    .catch((error: unknown) => logger.warn('[LampSounds] skipped', error));
}

/** Loads the sounds, and lets them go again. Call it once the lamp is on screen. */
export function loadLampSounds(): () => void {
  try {
    for (const sound of Object.keys(SOURCES) as Sound[]) {
      if (!players.has(sound)) players.set(sound, createAudioPlayer(SOURCES[sound], { autoResumeOnInterruption: false }));
    }
  } catch (error) {
    logger.warn('[LampSounds] not loaded', error);
  }
  AccessibilityInfo.isScreenReaderEnabled().then((on) => { screenReader = on; }).catch(() => undefined);
  const reader = AccessibilityInfo.addEventListener('screenReaderChanged', (on) => { screenReader = on; if (on) heard = false; });
  return () => {
    heard = false;
    reader.remove();
    players.forEach((player) => player.remove());
    players.clear();
  };
}

export const LampSound = {
  /** The lamp opens. This is where it is decided whether it may be heard at all. */
  open() {
    heard = false;
    if (screenReader || !free() || !getSoundEffectsEnabled()) return;
    const lease = acquireAudioSession({
      owner: 'success-cue',
      mode: {
        playsInSilentMode: false,
        shouldPlayInBackground: false,
        allowsRecording: false,
        shouldRouteThroughEarpiece: false,
        interruptionMode: 'mixWithOthers',
      },
    });
    if (!lease) return;
    // The session is set and handed straight back, so nothing ever waits for the lamp.
    lease.configure()
      .then((ready) => { lease.release(); heard = ready; play('open'); })
      .catch((error: unknown) => { lease.release(); logger.warn('[LampSounds] skipped', error); });
  },
  close: () => play('close'),
  near: (index: number) => play(`near${index}` as Sound),
  arrive: (index: number) => play(`arrive${index}` as Sound),
};
