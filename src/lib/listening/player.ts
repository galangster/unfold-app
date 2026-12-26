import { AppState } from 'react-native';
import { createAudioPlayer, type AudioStatus } from 'expo-audio';
import type { AudioPlayer } from 'expo-audio/build/AudioModule.types';
import { create } from 'zustand';
import { acquireAudioSession, getAudioSessionSnapshot, outranks, retryAudioAfterInterruption, watchAudioSession, type AudioSessionLease, type AudioSessionOwner } from '@/lib/audio-session-registry';
import { logger } from '@/lib/logger';
import { makeWayForVoice } from '@/lib/meditation/player';
import { useListeningChoices, type Pace } from './choices';
import { hopFrom, sentenceAt, sentencesOf, type PlacedSentence } from './model';
import { isSameDay, type Recording } from './source';

type Status = 'idle' | 'playing' | 'paused' | 'ended';

interface Listening {
  status: Status;
  recording: Recording | null;
  sentences: readonly PlacedSentence[];
  /** Where the voice was (seconds) when it last began to move or stood still. */
  from: number;
  /** When it began to move from there (ms), or null while it stands or is still loading. */
  since: number | null;
  /** How fast it goes. */
  rate: number;
}

const NOTHING: Listening = { status: 'idle', recording: null, sentences: [], from: 0, since: null, rate: 1 };

/** The reading being heard. It goes on wherever the reader is in the app. `placeOf` says where the voice is. */
export const useListening = create<Listening>()(() => NOTHING);

export const placeOf = ({ from, since, rate, recording }: Pick<Listening, 'from' | 'since' | 'rate' | 'recording'>, now = Date.now()): number =>
  Math.min(recording?.narration.seconds ?? 0, Math.max(0, from + (since === null ? 0 : ((now - since) / 1000) * rate)));

/** How often the player says where it is, and how far off the drawing may be before it is set right (ms, seconds). */
const TOLD_MS = 250;
const OFF = 0.12;
/** The music lies under the voice, comes up slowly, and goes out after the last word. */
const UNDER = { level: 0.5, step: 50, comes: 2400, rests: 900, ends: 6000 } as const;
/** A voice that still says it stands after this long was stopped from outside. Before that it may only be loading or on its way to another place (ms). */
const STOPPED = 350;
/** A sound that isn't there after this long won't come (ms). It is on the phone, so it takes a moment at most. */
const COMES_WITHIN = 10_000;
const LIGHT_LEVEL = 0.35;

const SOUND = {
  under: require('../../../assets/audio/listening/under.m4a') as number,
  /** One soft light for each new part of the reading. */
  lights: [
    require('../../../assets/audio/listening/light-1.m4a') as number,
    require('../../../assets/audio/listening/light-2.m4a') as number,
    require('../../../assets/audio/listening/light-3.m4a') as number,
    require('../../../assets/audio/listening/light-4.m4a') as number,
  ],
};

const get = useListening.getState;
const set = useListening.setState;

let lease: AudioSessionLease | null = null;
let voice: AudioPlayer | null = null;
let told: { remove(): void } | null = null;
let under: AudioPlayer | null = null;
let level = 0;
let fading: ReturnType<typeof setInterval> | null = null;
let light: AudioPlayer | null = null;
let part = 0;
let doubt: ReturnType<typeof setTimeout> | null = null;
/** It has said that it stopped since the last pause. Until then, `playing` is old news, not Play on the lock screen. */
let rested = false;
/** The voice has been sent on from where it was asked for. Until then it tells of a place it is leaving. */
let sent = false;
/** Goes up whenever what was asked for changes, so an answer that comes late is dropped. */
let ask = 0;
/** What waits for the voice to be loaded. */
let onLoaded: (() => void) | null = null;
/** What the music does once it has faded. */
let onFaded: (() => void) | null = null;
let fadesTo = 0;
let away: { remove(): void } | null = null;
let watching: (() => void) | null = null;
let late: ReturnType<typeof setTimeout> | null = null;

/** Android stops every timer once the app is out of sight, so nothing may wait for one there. */
const outOfSight = (): boolean => AppState.currentState === 'background';

/** A player that is gone or broken never stops the rest. */
const tell = (what: string, act: () => void): void => {
  try { act(); } catch (error) { logger.warn(`[Listening] could not ${what}`, error); }
};
const letPlayerGo = (player: AudioPlayer | null): void => {
  if (player) tell('let a sound go', () => { player.pause(); player.remove(); });
};

function stopFading(): void {
  if (fading) clearInterval(fading);
  fading = null;
  onFaded = null;
}

function setMusic(to: number): void {
  level = to;
  tell('set the music', () => { if (under) under.volume = level; });
}

/** The fade is over, by itself or because the app has gone out of sight. */
function endFade(): void {
  const then = onFaded;
  stopFading();
  setMusic(fadesTo);
  if (fadesTo === 0) tell('rest the music', () => under?.pause());
  then?.();
}

/** Brings the music to this loudness, and rests it there once it is silent. */
function fadeUnder(to: number, over: number, then?: () => void): void {
  stopFading();
  if (to > 0 && !under) {
    tell('start the music', () => {
      // The audio session belongs to the reading, so the music neither closes it nor comes back by itself after a call.
      under = createAudioPlayer(SOUND.under, { updateInterval: 5000, keepAudioSessionActive: true, autoResumeOnInterruption: false });
      under.loop = true;
      level = 0;
      under.volume = 0;
    });
  }
  if (to > 0) tell('go on with the music', () => under?.play());
  fadesTo = to;
  onFaded = then ?? null;
  if (outOfSight()) return endFade();
  const by = (Math.abs(to - level) * UNDER.step) / over;
  fading = setInterval(() => {
    setMusic(to > level ? Math.min(to, level + by) : Math.max(to, level - by));
    if (level === to) endFade();
  }, UNDER.step);
}

/** Resolves once the voice can be sent somewhere, or is gone. At its end, Android calls a voice loaded only in its status. */
const whenLoaded = (player: AudioPlayer): Promise<void> =>
  player.isLoaded || player.currentStatus.isLoaded ? Promise.resolve() : new Promise((resolve) => { onLoaded = resolve; });
function loaded(): void {
  onLoaded?.();
  onLoaded = null;
}

/** The voice alone. The music goes on, for the voice that comes next. */
function letVoiceGo(): void {
  noDoubt();
  notLate();
  loaded();
  told?.remove();
  told = null;
  const was = voice;
  voice = null;
  if (was) tell('let the lock screen go', () => was.clearLockScreenControls());
  letPlayerGo(was);
}

function letGo(): void {
  stopFading();
  letVoiceGo();
  away?.remove();
  away = null;
  watching?.();
  watching = null;
  [under, light].forEach(letPlayerGo);
  under = null;
  light = null;
  level = 0;
  lease?.release();
  lease = null;
}

/**
 * Something else takes the sound while this has no hold on it: while it stands,
 * or while its music goes out after the last word.
 */
function makeWay(owner: AudioSessionOwner): void {
  if (owner === 'narration' || lease) return;
  const { status } = get();
  if (status === 'ended') {
    if (outranks(owner, 'narration')) {
      ask++;
      letGo();
    } else if (owner === 'ambient') {
      const mine = ++ask;
      fadeUnder(0, UNDER.rests, () => { if (mine === ask) letGo(); });
    }
  } else if (status === 'paused' && owner !== 'system-interruption' && outranks(owner, 'narration')) {
    // Play on the lock screen would speak into a recording. It has them again once it goes on.
    tell('let the lock screen go', () => voice?.clearLockScreenControls());
  }
}

function strikeLight(at: number): void {
  if (!useListeningChoices.getState().music) return;
  letPlayerGo(light);
  light = null;
  tell('light a part', () => {
    light = createAudioPlayer(SOUND.lights[at % SOUND.lights.length]!, { keepAudioSessionActive: true, autoResumeOnInterruption: false });
    light.volume = LIGHT_LEVEL;
    light.play();
  });
}

function hear(player: AudioPlayer, status: AudioStatus): void {
  if (voice !== player) return;
  const state = get();
  if (status.error) {
    logger.warn('[Listening] the voice broke off', status.error);
    return stand(true);
  }
  if (status.isLoaded) loaded();
  if (status.didJustFinish) {
    // The end it was sent away from in the same moment is not the end.
    if (state.status === 'playing' && sent) finish();
    return;
  }
  if (status.playing) {
    noDoubt();
    notLate();
    // Play, on the lock screen.
    if (state.status === 'paused' && rested) return resumeListening();
    if (state.status !== 'playing' || !sent) return;
    // It moves once the sound does, and is set right when the two have come apart.
    if (state.since === null || Math.abs(placeOf(state) - status.currentTime) > OFF) set({ from: status.currentTime, since: Date.now() });
    const now = state.sentences[sentenceAt(state.sentences, status.currentTime)]?.part ?? 0;
    if (now === part) return;
    // Only where the voice came to it by itself.
    if (now === part + 1) strikeLight(now);
    part = now;
    return;
  }
  if (!status.isLoaded || status.timeControlStatus !== 'paused') return;
  // Pause, on the lock screen.
  if (state.status === 'playing') {
    if (state.since === null) return;
    if (outOfSight()) stopIfStill(player);
    else doubt ??= setTimeout(() => stopIfStill(player), STOPPED);
  } else rested = state.status === 'paused';
}

const notLate = (): void => {
  if (late) clearTimeout(late);
  late = null;
};
const noDoubt = (): void => {
  if (doubt) clearTimeout(doubt);
  doubt = null;
};

function stopIfStill(player: AudioPlayer): void {
  noDoubt();
  if (voice !== player || player.playing || get().status !== 'playing') return;
  // The page has gone on without it since.
  set({ from: player.currentTime, since: null });
  stand(false);
  rested = true;
}

function finish(): void {
  const { recording } = get();
  const mine = ++ask;
  set({ status: 'ended', from: recording?.narration.seconds ?? 0, since: null });
  // What is started now needn't wait for the music to be gone.
  lease?.release();
  lease = null;
  fadeUnder(0, UNDER.ends, () => { if (mine === ask) letGo(); });
}

async function play(from: number): Promise<void> {
  const { recording, sentences } = get();
  if (!recording) return;
  const mine = ++ask;
  sent = false;
  noDoubt();
  set({ status: 'playing', from, since: null });
  if (!lease?.isActive()) {
    // A meditation holds the sound while it stands or goes out, and the reader has just asked for this.
    if (getAudioSessionSnapshot().owner === 'meditation') makeWayForVoice();
    lease = acquireAudioSession({
      owner: 'narration',
      mode: {
        playsInSilentMode: true,
        shouldPlayInBackground: true,
        allowsRecording: false,
        allowsBackgroundRecording: false,
        shouldRouteThroughEarpiece: false,
        interruptionMode: 'doNotMix',
      },
      onInvalidated: () => stand(true),
    });
  }
  watching ??= watchAudioSession(makeWay);
  away ??= AppState.addEventListener('change', () => {
    if (!outOfSight()) return;
    if (fading) endFade();
    if (doubt && voice) stopIfStill(voice);
  });
  let ready = false;
  try { ready = (await lease?.configure()) ?? false; } catch (error) { logger.warn('[Listening] no audio session', error); }
  if (mine !== ask) return;
  if (!ready) return stand(true);
  part = sentences[sentenceAt(sentences, from)]?.part ?? 0;
  rested = false;
  try {
    if (!voice) {
      const player = createAudioPlayer(recording.sound, { updateInterval: TOLD_MS, keepAudioSessionActive: true, autoResumeOnInterruption: false });
      voice = player;
      told = player.addListener('playbackStatusUpdate', (status) => hear(player, status));
    }
    voice.shouldCorrectPitch = true;
    voice.setPlaybackRate(get().rate, 'high');
    voice.setActiveForLockScreen(true, { title: recording.title, artist: 'Unfold' });
    notLate();
    late = setTimeout(() => {
      if (mine !== ask || get().since !== null) return;
      logger.warn('[Listening] the voice never came');
      stand(true);
    }, COMES_WITHIN);
    await whenLoaded(voice);
    if (mine !== ask || !voice) return;
    // Exactly there: a word lit before it is said is worse than a moment's wait.
    if (Math.abs(voice.currentTime - from) > 0.02) await voice.seekTo(from, 0, 0);
    if (mine !== ask) return;
    sent = true;
    voice.play();
  } catch (error) {
    logger.warn('[Listening] the voice would not start', error);
    if (mine === ask) stand(true);
    return;
  }
  if (useListeningChoices.getState().music) fadeUnder(UNDER.level, UNDER.comes);
  else if (under) fadeUnder(0, UNDER.rests);
}

/** Stands still where it is. `taken` is when something else took the sound: then all of it goes at once. */
function stand(taken: boolean): void {
  const state = get();
  if (state.status === 'idle' || state.status === 'ended') {
    // Its music is still going out.
    if (taken) { ask++; letGo(); }
    return;
  }
  if (state.status === 'paused' && !taken) return;
  noDoubt();
  notLate();
  ask++;
  set({ status: 'paused', from: placeOf(state), since: null });
  // A voice that never began has nothing to say about stopping. One on its way to a sentence still says that it plays.
  rested = !voice?.currentStatus.playing;
  if (taken) return letGo();
  tell('pause', () => voice?.pause());
  // A reading may stand for hours. Meanwhile the app's own music and small sounds may be heard.
  const mine = ask;
  fadeUnder(0, UNDER.rests, () => {
    if (mine !== ask) return;
    lease?.release();
    lease = null;
  });
}

/** Whether something else has the sound that a reading may not take unasked, or nobody is here to hear it. */
function isTaken(): boolean {
  const { owner } = getAudioSessionSnapshot();
  return outOfSight() || (owner !== null && outranks(owner, 'narration'));
}

/**
 * Begins a reading. One that is already being heard goes on as it is, and one that was stopped stays so.
 * One that its reader had to wait for (`waited`) comes by itself, so it stands and waits in turn when a call has the sound.
 */
export function beginListening(recording: Recording, waited = false): void {
  const state = get();
  if (state.recording?.id === recording.id && state.status !== 'idle') {
    if (state.status === 'ended') resumeListening();
    return;
  }
  // The same day in another voice.
  if (isSameDay(state.recording?.day, recording.day) && state.status !== 'idle') return changeVoice(recording);
  const stands = waited && isTaken();
  leaveListening();
  if (!stands) retryAudioAfterInterruption();
  if (recording.day) useListeningChoices.setState({ heardAt: Date.now() });
  set({ ...NOTHING, recording, sentences: sentencesOf(recording.narration), rate: useListeningChoices.getState().pace, status: stands ? 'paused' : 'playing' });
  if (!stands) void play(0);
}

/** Another voice takes over at the start of the same sentence, and stands if the last one stood. */
function changeVoice(recording: Recording): void {
  const state = get();
  const sentences = sentencesOf(recording.narration);
  const from = sentences[Math.min(sentences.length - 1, sentenceAt(state.sentences, placeOf(state)))]?.from ?? 0;
  if (state.status === 'ended') {
    // It was heard to the end, so this one waits until it is asked for.
    letVoiceGo();
    return set({ recording, sentences, from: recording.narration.seconds });
  }
  ask++;
  letVoiceGo();
  set({ recording, sentences, from, since: null });
  if (state.status === 'playing') return void play(from);
  // It may still have been on its way to letting go.
  lease?.release();
  lease = null;
}

export const pauseListening = (): void => stand(false);

export function resumeListening(): void {
  const { status, from } = get();
  if (status !== 'paused' && status !== 'ended') return;
  retryAudioAfterInterruption();
  void play(status === 'ended' ? 0 : from);
}

export function toggleListening(): void {
  if (get().status === 'playing') pauseListening();
  else resumeListening();
}

/** Goes there and reads on from it, also when it stood still: a sentence is touched to be heard. */
export function listenFrom(seconds: number): void {
  const { status, recording } = get();
  if (status === 'idle' || !recording) return;
  retryAudioAfterInterruption();
  void play(Math.min(recording.narration.seconds, Math.max(0, seconds)));
}

export function hopSentence(by: 1 | -1): void {
  const state = get();
  if (state.sentences.length) listenFrom(hopFrom(state.sentences, placeOf(state), by));
}

export function paceListening(pace: Pace): void {
  useListeningChoices.setState({ pace });
  const state = get();
  if (state.status === 'idle') return;
  set({ rate: pace, from: placeOf(state), since: state.since === null ? null : Date.now() });
  tell('change the pace', () => voice?.setPlaybackRate(pace, 'high'));
}

export function musicWhileListening(music: boolean): void {
  useListeningChoices.setState({ music });
  // Before that, it begins with the voice.
  if (get().status !== 'playing' || !sent) return;
  if (music) fadeUnder(UNDER.level, UNDER.comes);
  else fadeUnder(0, UNDER.rests);
}

/** Ends it and lets go of the sound. */
export function leaveListening(): void {
  if (get().status === 'idle') return;
  ask++;
  set(NOTHING);
  letGo();
}
