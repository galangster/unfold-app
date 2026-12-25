import { createAudioPlayer } from 'expo-audio';
import type { AudioPlayer } from 'expo-audio/build/AudioModule.types';
import { AccessibilityInfo, AppState } from 'react-native';
import { acquireAudioSession, type AudioSessionLease } from '@/lib/audio-session-registry';
import { logger } from '@/lib/logger';
import { getSoundEffectsEnabled } from '@/lib/success-cues';

/**
 * The sound of the first run: one soft swell for each way the field of verses
 * is seen, as long as its move, and a small bloom when a verse lights. The
 * pages of questions take turns with three quiet ones.
 */
const SOUNDS = {
  welcome: require('../../assets/audio/first-run/welcome.m4a'),
  hook: require('../../assets/audio/first-run/field.m4a'),
  solution: require('../../assets/audio/first-run/among.m4a'),
  unfoldIntro: require('../../assets/audio/first-run/near.m4a'),
  name: require('../../assets/audio/first-run/ask-1.m4a'),
  aboutMe: require('../../assets/audio/first-run/ask-2.m4a'),
  stylePreferences1: require('../../assets/audio/first-run/ask-3.m4a'),
  lifeStage: require('../../assets/audio/first-run/ask-1.m4a'),
  obstacles: require('../../assets/audio/first-run/ask-2.m4a'),
  aspiration: require('../../assets/audio/first-run/ask-3.m4a'),
  mirrorBack: require('../../assets/audio/first-run/heard.m4a'),
  featureSummary: require('../../assets/audio/first-run/companion.m4a'),
  devotionalSegue: require('../../assets/audio/first-run/writing.m4a'),
  ready: require('../../assets/audio/first-run/reading.m4a'),
  threeStepPaywall: require('../../assets/audio/first-run/offer.m4a'),
  purchaseConfirmation: require('../../assets/audio/first-run/thanks.m4a'),
  leaving: require('../../assets/audio/first-run/last.m4a'),
} as const;
const ANSWERS = [
  require('../../assets/audio/first-run/answer-1.m4a'),
  require('../../assets/audio/first-run/answer-2.m4a'),
  require('../../assets/audio/first-run/answer-3.m4a'),
  require('../../assets/audio/first-run/answer-4.m4a'),
] as const;
const VERSE = require('../../assets/audio/first-run/verse.m4a');

/** Longer than the longest of them, with its room (ms), should one never say that it has ended. */
const LASTS = 16500;
/** A page's sound goes this quietly under the next one: how often its loudness steps, and by which share. */
const GOES = { every: 50, by: 0.055 } as const;
/** The last one goes slower, under Today. */
const RINGS_OUT_BY = 0.017;

interface Heard { player: AudioPlayer; ofPage: boolean; going: ReturnType<typeof setInterval> | null }
const heard = new Set<Heard>();
let lease: AudioSessionLease | null = null;
let resting: ReturnType<typeof setTimeout> | null = null;
/** Sounds asked for that are not playing yet. */
let coming = 0;
let answers = 0;
/** The last page asked for. One that was slow to load doesn't start over a later one. */
let asked = 0;

function drop(one: Heard) {
  if (one.going) clearInterval(one.going);
  heard.delete(one);
  try {
    one.player.pause();
    one.player.remove();
  } catch (error) {
    logger.warn('[FirstRunSound] player remove failed', error);
  }
  if (heard.size === 0 && coming === 0) release();
}

/** Gives the session back, so what sounds next has it. */
function release() {
  if (resting) clearTimeout(resting);
  resting = null;
  const held = lease;
  lease = null;
  held?.release();
}

function stop() {
  asked += 1;
  [...heard].forEach(drop);
  release();
}

function fade(one: Heard, by: number = GOES.by) {
  if (one.going) return;
  one.going = setInterval(() => {
    const next = one.player.volume - by;
    if (next <= 0) drop(one);
    else one.player.volume = next;
  }, GOES.every);
}

/** The session is held only while something sounds, so a recording or music that begins has it to itself. */
async function hold(): Promise<boolean> {
  // One that comes while the session is still being set waits for it too.
  if (lease?.isActive()) return lease.configure();
  if (!getSoundEffectsEnabled() || AppState.currentState !== 'active' || await AccessibilityInfo.isScreenReaderEnabled()) return false;
  if (lease?.isActive()) return lease.configure();
  const mine = acquireAudioSession({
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
  });
  if (!mine) return false;
  lease = mine;
  return await mine.configure() && mine.isActive();
}

async function play(source: number, ofPage: boolean) {
  const turn = ofPage ? (asked += 1) : asked;
  coming += 1;
  try {
    if (!await hold() || (ofPage && turn !== asked)) return;
    if (ofPage) for (const one of heard) if (one.ofPage) fade(one);
    // One that ends must not close the audio session under the others.
    const player = createAudioPlayer(source, { keepAudioSessionActive: true });
    const one: Heard = { player, ofPage, going: null };
    heard.add(one);
    player.addListener('playbackStatusUpdate', ({ didJustFinish }) => { if (didJustFinish && heard.has(one)) drop(one); });
    player.play();
    if (resting) clearTimeout(resting);
    resting = setTimeout(stop, LASTS);
  } catch (error) {
    logger.warn('[FirstRunSound] skipped', error);
    stop();
  } finally {
    coming -= 1;
    if (heard.size === 0 && coming === 0) release();
  }
}

AppState.addEventListener('change', (state) => { if (state !== 'active') stop(); });
AccessibilityInfo.addEventListener('screenReaderChanged', (on) => { if (on) stop(); });

/** A page of the first run opens. A page without a sound of its own lets the last one go. */
export function soundPage(page: string) {
  const source = (SOUNDS as Record<string, number | undefined>)[page];
  if (source !== undefined) {
    void play(source, true);
    return;
  }
  asked += 1;
  heard.forEach((one) => fade(one));
}

/** An answer has lit its verse. No two in a row sound the same. */
export function soundAnswer() {
  answers += 1;
  void play(ANSWERS[answers % ANSWERS.length], false);
}

/** A finger has found a verse. */
export function soundVerse() {
  void play(VERSE, false);
}

/**
 * Setup is over. What still sounds rings out under the next screen, which has
 * the session from here on: the first sound of Today or of a new series would
 * be refused while this one held it.
 */
export function ringOutFirstRun() {
  asked += 1;
  heard.forEach((one) => fade(one, RINGS_OUT_BY));
  release();
}
