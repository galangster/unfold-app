import { createAudioPlayer } from 'expo-audio';
import type { AudioPlayer } from 'expo-audio/build/AudioModule.types';
import { create } from 'zustand';
import { acquireAudioSession, retryAudioAfterInterruption, type AudioSessionLease } from '@/lib/audio-session-registry';
import { logger } from '@/lib/logger';
import { createAmbience, makeLoop, tell } from './ambience';
import { assemble, cueAt, type Session } from './assemble';
import { SHARED } from './library';
import { CALM_MIX, SOUNDS, voiceGain, type Mix } from './mix';
import { lengthsOf, type Meditation } from './model';
import { useMeditationChoices, type Visit } from './state';

type Status = 'idle' | 'playing' | 'paused' | 'ended';

interface Running {
  status: Status;
  meditation: Meditation | null;
  session: Session | null;
  /** The length and the words it was put together with. */
  made: Pick<Visit, 'length' | 'guidance'> | null;
  /** The sound around this one. It is the reader's own, except in one for right now. */
  mix: Mix;
  /** Where it was (seconds) when it last began to move or stood still. */
  from: number;
  /** When it began to move from there (ms), or null while it stands. */
  since: number | null;
}

const NOTHING: Running = { status: 'idle', meditation: null, session: null, made: null, mix: CALM_MIX, from: 0, since: null };

/** The session being played. `placeIn` says where it is. */
export const useMeditationPlayer = create<Running>()(() => NOTHING);

export const placeIn = ({ from, since, session }: Pick<Running, 'from' | 'since' | 'session'>, now = Date.now()): number =>
  Math.min(session?.seconds ?? 0, Math.max(0, from + (since === null ? 0 : (now - since) / 1000)));

const TICK_MS = 200;
const FADE = { start: 3000, pause: 700, resume: 1200, leave: 900, end: 9000, sleep: 90_000 } as const;
/** This close to either end there is nothing to pick up again (seconds). */
const WORTH_KEEPING = 20;
export const SKIP_SECONDS = 15;

const get = useMeditationPlayer.getState;
const set = useMeditationPlayer.setState;

const ambience = createAmbience();
let lease: AudioSessionLease | null = null;
let ticking: ReturnType<typeof setInterval> | null = null;
let voice: { player: AudioPlayer; cue: number } | null = null;
let said = -1;
/** Goes up whenever what was asked for changes, so an answer that comes late is dropped. */
let ask = 0;

/**
 * Plays without a sound for as long as the session does. It keeps the app awake
 * in a pocket through the silences, and it is what the lock screen speaks to.
 */
let keeper: AudioPlayer | null = null;
let keeperListener: { remove(): void } | null = null;
let keeperPlayed = false;
/** It has said that it stopped since the last pause. Until then, `playing` is old news, not Play on the lock screen. */
let keeperRested = false;

function silenceVoice(): void {
  const was = voice;
  voice = null;
  if (was) tell('stop the voice', () => { was.player.pause(); was.player.remove(); });
}

function letGo(): void {
  if (ticking) clearInterval(ticking);
  ticking = null;
  silenceVoice();
  ambience.end();
  keeperListener?.remove();
  keeperListener = null;
  const was = keeper;
  keeper = null;
  if (was) tell('let the lock screen go', () => { was.clearLockScreenControls(); was.pause(); was.remove(); });
  lease?.release();
  lease = null;
}

function keep(meditation: Meditation): void {
  if (!keeper) {
    const player = makeLoop(SOUNDS.setting[0]!.source) as AudioPlayer;
    keeper = player;
    keeperListener = player.addListener('playbackStatusUpdate', (status) => {
      if (keeper !== player) return;
      const { status: now } = get();
      if (status.playing) {
        // Play, on the lock screen.
        if (now === 'paused' && keeperRested) resumeMeditation();
        keeperPlayed = true;
      } else if (status.isLoaded && status.timeControlStatus === 'paused') {
        const stopped = keeperPlayed;
        keeperPlayed = false;
        if (now === 'playing' && stopped) pauseMeditation();
        // Pause on the lock screen while the last sound goes out.
        if (now === 'ended' && stopped) stand(true);
        keeperRested = get().status === 'paused';
      }
    });
  }
  const player = keeper;
  tell('reach the lock screen', () => {
    player.volume = 0;
    player.setActiveForLockScreen(true, { title: meditation.title, artist: 'Unfold' }, { isLiveStream: true });
    player.play();
  });
}

function speak(place: number): void {
  const { session, mix } = get();
  if (!session) return;
  const now = cueAt(session, place);
  if (now === said) return;
  said = now;
  // A recording runs on under the pieces of words that belong to it.
  let started = now;
  while (started > 0 && !session.cues[started]?.clip && session.cues[started - 1]?.id === session.cues[started]?.id) started--;
  if (voice?.cue === started) return;
  silenceVoice();
  const cue = session.cues[started];
  if (!cue?.clip) return;
  const into = place - cue.at;
  tell('say a line', () => {
    const player = createAudioPlayer(cue.clip, { keepAudioSessionActive: true, autoResumeOnInterruption: false });
    voice = { player, cue: started };
    player.volume = voiceGain(mix);
    if (into > 0.5) void player.seekTo(into).catch(() => undefined);
    player.play();
  });
}

function tick(): void {
  const state = get();
  if (state.status !== 'playing' || !state.session) return;
  const place = placeIn(state);
  if (place >= state.session.seconds) finish();
  else speak(place);
}

/** Left this soon, it was never begun. This near the end, it was heard. */
function remember(): void {
  const state = get();
  const { meditation, made, session } = state;
  const place = placeIn(state);
  if (!meditation || !made || !session || place < WORTH_KEEPING) return;
  const heard = place > session.seconds - WORTH_KEEPING;
  useMeditationChoices.getState().visit({ id: meditation.id, when: Date.now(), place: heard ? null : place, ...made });
}

function finish(): void {
  const { session, meditation } = get();
  if (!session) return;
  if (ticking) clearInterval(ticking);
  ticking = null;
  silenceVoice();
  set({ status: 'ended', from: session.seconds, since: null });
  remember();
  const mine = ++ask;
  // The sound stays with someone who is falling asleep, and goes out by itself.
  void ambience.to(0, meditation?.practice === 'sleep' ? FADE.sleep : FADE.end).then(() => { if (mine === ask) letGo(); });
}

async function play(fade: number): Promise<void> {
  const mine = ++ask;
  if (!lease?.isActive()) {
    lease = acquireAudioSession({
      owner: 'meditation',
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
  let ready = false;
  try { ready = (await lease?.configure()) ?? false; } catch (error) { logger.warn('[Meditation] no audio session', error); }
  if (mine !== ask) return;
  const { meditation, from, session, mix } = get();
  if (!meditation || !session) return;
  if (!ready) {
    stand(true);
    return;
  }
  set({ status: 'playing', from, since: Date.now() });
  keep(meditation);
  ambience.set(mix);
  void ambience.to(1, fade);
  said = -1;
  ticking ??= setInterval(tick, TICK_MS);
  tick();
}

/** Stands still where it is. `taken` is when something else took the sound: then all of it goes at once. */
function stand(taken: boolean): void {
  const state = get();
  // Over, or left, with its sound still going out.
  if (state.status === 'ended' || (taken && state.status === 'idle')) {
    ask++;
    letGo();
    return;
  }
  if (!state.session || (state.status === 'paused' && !taken)) return;
  const mine = ++ask;
  set({ status: 'paused', from: placeIn(state), since: null });
  if (ticking) clearInterval(ticking);
  ticking = null;
  silenceVoice();
  said = -1;
  remember();
  keeperPlayed = false;
  keeperRested = false;
  tell('stand still', () => keeper?.pause());
  if (taken) {
    tell('let the lock screen go', () => keeper?.clearLockScreenControls());
    ambience.hold();
    lease?.release();
    lease = null;
    return;
  }
  void ambience.to(0, FADE.pause).then(() => {
    if (mine === ask) ambience.hold();
  });
}

export interface Start {
  meditation: Meditation;
  /** The passage in the reader's own Bible, if the phone has it. */
  passage?: string;
  /** To pick up where a visit was left. */
  visit?: Visit;
}

export function beginMeditation({ meditation, passage, visit }: Start): void {
  leaveMeditation();
  const { length: wants, guidance: some, voice: who, mix } = useMeditationChoices.getState();
  const lengths = lengthsOf(meditation.practice);
  const chosen = visit?.length ?? wants;
  const length = lengths.includes(chosen) ? chosen : lengths[0]!;
  const guidance = visit?.guidance ?? some;
  const session = assemble(meditation, { length, guidance, voice: who }, SHARED, passage);
  retryAudioAfterInterruption();
  set({
    status: 'playing',
    meditation,
    session,
    made: { length, guidance },
    mix: meditation.practice === 'now' ? CALM_MIX : mix,
    from: Math.min(visit?.place ?? 0, session.seconds),
    // It moves once the sound does.
    since: null,
  });
  void play(FADE.start);
}

export function pauseMeditation(): void {
  stand(false);
}

export function resumeMeditation(): void {
  if (get().status !== 'paused') return;
  retryAudioAfterInterruption();
  void play(FADE.resume);
}

export function toggleMeditation(): void {
  if (get().status === 'playing') pauseMeditation();
  else resumeMeditation();
}

export function seekMeditation(to: number): void {
  const { session, status, since } = get();
  if (!session || status === 'ended' || status === 'idle') return;
  const place = Math.min(session.seconds - 1, Math.max(0, to));
  silenceVoice();
  said = -1;
  set({ from: place, since: since === null ? null : Date.now() });
  tick();
}

export const skipMeditation = (seconds: number): void => seekMeditation(placeIn(get()) + seconds);

/** What the reader hears around it, from now on. One for right now keeps its own. */
export function mixMeditation(mix: Mix): void {
  const { status, meditation } = get();
  if (meditation?.practice !== 'now') useMeditationChoices.getState().set({ mix });
  if (status === 'idle') return;
  set({ mix });
  if (status === 'playing') ambience.set(mix);
  if (voice) voice.player.volume = voiceGain(mix);
}

/** Ends it, keeping the place if there is one to keep. The sound goes out softly behind the page. */
export function leaveMeditation(): void {
  const state = get();
  if (state.status === 'idle') return;
  const mine = ++ask;
  if (state.status !== 'ended') remember();
  if (ticking) clearInterval(ticking);
  ticking = null;
  silenceVoice();
  said = -1;
  set(NOTHING);
  void ambience.to(0, FADE.leave).then(() => { if (mine === ask) letGo(); });
}

/** Ends it at once, also while it is still fading: the sound is wanted for something else. */
export function makeWayForVoice(): void {
  leaveMeditation();
  ask++;
  letGo();
}
