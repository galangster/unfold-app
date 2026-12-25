/** Ambient music. Sound effects use a different owner. */
import { createAmbientPlayer, type AmbientPlayer, type AmbientPlaybackStatus } from './ambient-player';
import { AppState, type AppStateStatus } from 'react-native';
import {
  AMBIENT_TRACK_IDS,
  getAmbientTrack,
  isAmbientTrackId,
  takeNextAmbientTrack,
  type AmbientTrackId,
} from './ambient-audio-catalog';
import { isAmbientAudioEnabled } from './ambient-audio-feature';
import {
  cancelAmbientTimerNotification,
  scheduleAmbientTimerNotification,
  signalAmbientTimerFinished,
} from './ambient-timer-signal';
import { logger } from './logger';
import { acquireAudioSession, retryAudioAfterInterruption, type AudioSessionLease } from './audio-session-registry';
import {
  AMBIENT_AUDIO_RUNTIME_DEFAULTS,
  useAmbientAudioState,
  type AmbientTimerMinutes,
} from './ambient-audio-state';

export const AMBIENT_FADE_MS = 500;
export const AMBIENT_STOP_FADE_MS = 220;
export const AMBIENT_LOAD_WATCHDOG_MS = 8_000;
export const AMBIENT_TIMER_MINUTES = [0, 5, 15, 30] as const;

const FADE_STEP_MS = 50;
const TICK_MS = 250;
const GENERIC_LOAD_ERROR = 'Unable to start ambient sound.';

type PlaybackGuard = () => boolean;
type FadeTarget = number | (() => number);
type FadeOperation = {
  timer: ReturnType<typeof setTimeout> | null;
  resolve: (completed: boolean) => void;
};

let player: AmbientPlayer | null = null;
let sessionLease: AudioSessionLease | null = null;
let playerTrackId: AmbientTrackId | null = null;
let statusSubscription: { remove: () => void } | null = null;
let startGeneration = 0;
let playbackGuard: PlaybackGuard | null = null;
let sawNativePlaying = false;
let fadeOperation: FadeOperation | null = null;
let watchdogTimer: { generation: number; timer: ReturnType<typeof setTimeout> } | null = null;
let tickTimer: ReturnType<typeof setInterval> | null = null;
let appStateSubscription: { remove: () => void } | null = null;
let initCount = 0;
let shuffleQueue: AmbientTrackId[] = [];

function store() {
  return useAmbientAudioState.getState();
}

function isCurrent(generation: number): boolean {
  return generation === startGeneration;
}

function canStartPlayback(): boolean {
  if (!playbackGuard) return true;
  try {
    return playbackGuard() === true;
  } catch {
    return false;
  }
}

function shouldAbortStart(generation: number): boolean {
  if (!isCurrent(generation) || !isAmbientAudioEnabled()) return true;
  if (isDeadlineExpired()) {
    expireTimer();
    return true;
  }
  if (canStartPlayback()) return false;
  if (store().status === 'loading') {
    pauseAmbientSound('guard');
  }
  return true;
}

function clearFade(): void {
  const operation = fadeOperation;
  if (!operation) return;
  fadeOperation = null;
  if (operation.timer) clearTimeout(operation.timer);
  operation.resolve(false);
}

function clearWatchdog(generation?: number): void {
  if (!watchdogTimer || (generation !== undefined && watchdogTimer.generation !== generation)) return;
  clearTimeout(watchdogTimer.timer);
  watchdogTimer = null;
}

function clearTicker(): void {
  if (tickTimer) {
    clearInterval(tickTimer);
    tickTimer = null;
  }
}

function remainingFromDeadline(deadline: number, now: number): number {
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}

function isDeadlineExpired(now = Date.now()): boolean {
  const deadline = store().deadline;
  return deadline != null && now >= deadline;
}

function syncRemaining(now = Date.now()): void {
  const { deadline, timerStatus } = store();
  if (deadline == null) {
    clearTicker();
    if (store().remainingSeconds !== 0 && timerStatus !== 'ended') {
      store().patch({ remainingSeconds: 0 });
    }
    return;
  }
  if (now >= deadline) {
    expireTimer();
    return;
  }
  const remainingSeconds = remainingFromDeadline(deadline, now);
  if (remainingSeconds !== store().remainingSeconds) {
    store().patch({ remainingSeconds });
  }
}

function ensureTicker(): void {
  if (tickTimer || store().deadline == null) return;
  tickTimer = setInterval(() => {
    syncRemaining();
  }, TICK_MS);
}

function armWatchdog(generation: number): void {
  clearWatchdog();
  const timer = setTimeout(() => {
    if (watchdogTimer?.generation !== generation) return;
    watchdogTimer = null;
    if (!isCurrent(generation)) return;
    // A background status event can arrive after this timer. Read native playback first.
    if (player?.playing) {
      sawNativePlaying = true;
      return;
    }
    recoverError(GENERIC_LOAD_ERROR);
  }, AMBIENT_LOAD_WATCHDOG_MS);
  watchdogTimer = { generation, timer };
}

function releaseSession(): void {
  sessionLease?.release();
  sessionLease = null;
}

function destroyPlayer(releaseOwnership = true): void {
  if (releaseOwnership) releaseSession();
  clearWatchdog();
  clearFade();
  if (statusSubscription) {
    try {
      statusSubscription.remove();
    } catch (error) {
      logger.warn('[AmbientAudio] status listener remove failed', error);
    }
    statusSubscription = null;
  }
  if (player) {
    const current = player;
    player = null;
    try {
      current.clearLockScreenControls();
      current.pause();
    } catch {
      // Player may already be invalid.
    }
    try {
      current.remove();
    } catch (error) {
      logger.warn('[AmbientAudio] player remove failed', error);
    }
  }
  playerTrackId = null;
  sawNativePlaying = false;
}

function fadeTo(targetPlayer: AmbientPlayer, targetVolume: FadeTarget, generation: number, duration = AMBIENT_FADE_MS): Promise<boolean> {
  clearFade();
  if (AppState.currentState !== 'active') {
    targetPlayer.volume = typeof targetVolume === 'function' ? targetVolume() : targetVolume;
    return Promise.resolve(true);
  }
  const startVolume = targetPlayer.volume;
  const startedAt = Date.now();

  return new Promise((resolve) => {
    const operation: FadeOperation = { timer: null, resolve };
    fadeOperation = operation;

    const finish = (completed: boolean) => {
      if (fadeOperation === operation) fadeOperation = null;
      operation.timer = null;
      resolve(completed);
    };

    const step = () => {
      if (fadeOperation !== operation) return;
      operation.timer = null;
      if (!isCurrent(generation) || player !== targetPlayer) {
        finish(false);
        return;
      }
      const progress = Math.min(1, (Date.now() - startedAt) / duration);
      try {
        const latestTarget = typeof targetVolume === 'function' ? targetVolume() : targetVolume;
        targetPlayer.volume = startVolume + (latestTarget - startVolume) * progress;
      } catch (error) {
        logger.warn('[AmbientAudio] volume fade failed', error);
        finish(false);
        return;
      }
      if (progress >= 1) {
        finish(true);
        return;
      }
      operation.timer = setTimeout(step, FADE_STEP_MS);
    };
    operation.timer = setTimeout(step, FADE_STEP_MS);
  });
}

async function configureAudioSession(): Promise<boolean> {
  if (!sessionLease?.isActive()) {
    sessionLease = acquireAudioSession({
      owner: 'ambient',
      mode: {
        playsInSilentMode: true,
        shouldPlayInBackground: true,
        allowsRecording: false,
        allowsBackgroundRecording: false,
        shouldRouteThroughEarpiece: false,
        interruptionMode: 'doNotMix',
      },
      onInvalidated: () => pauseAmbientSound('interruption'),
    });
  }
  const lease = sessionLease;
  if (!lease) {
    pauseAmbientSound('guard');
    return false;
  }
  return lease.configure();
}

function attachStatusListener(target: AmbientPlayer, generation: number): void {
  if (statusSubscription) {
    statusSubscription.remove();
    statusSubscription = null;
  }

  statusSubscription = target.addListener('playbackStatusUpdate', (status: AmbientPlaybackStatus) => {
    if (!isCurrent(generation) || player !== target) return;

    if (status.trackId && status.trackId !== playerTrackId) {
      playerTrackId = status.trackId;
      sawNativePlaying = false;
      store().patch({ selectedTrackId: status.trackId });
    }
    store().patch({ currentTime: Math.max(0, status.currentTime || 0), duration: Math.max(0, status.duration || 0) });

    if (status.error) {
      recoverError(GENERIC_LOAD_ERROR);
      return;
    }

    if (status.mediaServicesDidReset) {
      pauseAmbientSound('interruption');
      return;
    }

    if (status.playing) {
      sawNativePlaying = true;
      clearWatchdog(generation);
      if (store().status === 'paused') store().patch({ status: 'playing', pauseReason: null });
    }

    if (store().status === 'loading' && status.isLoaded) {
      if (isDeadlineExpired()) {
        expireTimer();
        return;
      }
      beginPlayback(target, generation);
      return;
    }

    if (status.didJustFinish && store().status === 'playing') {
      const { next, queue } = takeNextAmbientTrack(
        store().selectedTrackId,
        store().shuffle,
        shuffleQueue,
      );
      shuffleQueue = queue;
      playAmbientSound(next, false);
      return;
    }

    if (
      store().status === 'playing'
      && sawNativePlaying
      && status.isLoaded
      && !status.playing
      && !status.didJustFinish
      && status.timeControlStatus === 'paused'
    ) {
      sawNativePlaying = false;
      clearWatchdog();
      clearFade();
      target.volume = store().volume;
      store().patch({ status: 'paused', pauseReason: 'Paused' });
    }
  });
}

function beginPlayback(target: AmbientPlayer, generation: number): void {
  if (player !== target || shouldAbortStart(generation)) return;

  try {
    target.setActiveForLockScreen(true, { title: getAmbientTrack(store().selectedTrackId).title, artist: 'Unfold' });
    target.play();
    store().patch({ status: 'playing', pauseReason: null, error: null });
    void fadeTo(target, () => store().volume, generation);
  } catch (error) {
    logger.warn('[AmbientAudio] play() failed', error);
    recoverError(GENERIC_LOAD_ERROR);
  }
}

function recoverError(message: string): void {
  startGeneration += 1;
  destroyPlayer();
  store().patch({
    status: 'error',
    error: message,
    pauseReason: null,
  });
}

async function haltPlayback(): Promise<void> {
  const generation = ++startGeneration;
  const current = player;
  store().patch({
    status: 'off',
    pauseReason: null,
    error: null,
  });

  if (!current) {
    destroyPlayer();
    return;
  }

  await fadeTo(current, 0, generation, AMBIENT_STOP_FADE_MS);
  if (isCurrent(generation) && player === current) {
    destroyPlayer();
  }
}

function expireTimer(): void {
  const { timerStatus, status } = store();
  if (endsQuietly) {
    setAmbientTimer(0);
    if (status !== 'off') void haltPlayback();
    return;
  }
  if (timerStatus !== 'running' && store().deadline == null) {
    if (store().remainingSeconds !== 0) {
      store().patch({ remainingSeconds: 0, deadline: null });
    }
    clearTicker();
    return;
  }
  store().patch({
    timerStatus: 'ended',
    deadline: null,
    remainingSeconds: 0,
  });
  clearTicker();
  const ending = status !== 'off' ? haltPlayback() : Promise.resolve();
  void ending.then(() => signalAmbientTimerFinished());
}

function onAppStateChange(next: AppStateStatus): void {
  if (next !== 'active' && player && fadeOperation) {
    player.volume = store().status === 'playing' ? store().volume : 0;
    clearFade();
  }
  if (isDeadlineExpired()) {
    expireTimer();
    return;
  }
  syncRemaining();
}

async function startNewPlayback(generation: number): Promise<void> {
  try {
    await Promise.resolve();
    if (shouldAbortStart(generation)) return;

    if (!(await configureAudioSession())) return;
    if (shouldAbortStart(generation)) return;

    const outgoing = player;
    if (outgoing) {
      if (outgoing.playing) await fadeTo(outgoing, 0, generation);
      if (!isCurrent(generation)) return;
      destroyPlayer(false);
      armWatchdog(generation);
    }

    const track = getAmbientTrack(store().selectedTrackId);
    const next = createAmbientPlayer(track.id, store().shuffle);
    player = next;
    playerTrackId = track.id;
    next.setStopDeadline?.(store().deadline);
    next.volume = 0;
    attachStatusListener(next, generation);

    if (!isCurrent(generation)) {
      if (player === next) destroyPlayer();
      return;
    }
    if (shouldAbortStart(generation)) return;

    if (next.isLoaded) {
      beginPlayback(next, generation);
    }
  } catch (error) {
    if (!isCurrent(generation)) return;
    logger.warn('[AmbientAudio] start failed', error);
    recoverError(GENERIC_LOAD_ERROR);
  }
}

async function resumeExisting(generation: number): Promise<void> {
  try {
    const current = player;
    if (!current || shouldAbortStart(generation)) return;

    attachStatusListener(current, generation);
    if (!(await configureAudioSession())) return;
    if (player !== current || shouldAbortStart(generation)) return;

    current.volume = 0;
    sawNativePlaying = false;
    current.setActiveForLockScreen(true, { title: getAmbientTrack(store().selectedTrackId).title, artist: 'Unfold' });
    current.play();
    store().patch({ status: 'playing', pauseReason: null, error: null });
    await fadeTo(current, () => store().volume, generation);
  } catch (error) {
    if (!isCurrent(generation)) return;
    logger.warn('[AmbientAudio] resume failed', error);
    recoverError(GENERIC_LOAD_ERROR);
  }
}

async function refreshPlayingSession(target: AmbientPlayer, generation: number): Promise<void> {
  try {
    attachStatusListener(target, generation);
    if (!(await configureAudioSession())) return;
    if (!isCurrent(generation) || player !== target) return;
    clearWatchdog(generation);
  } catch (error) {
    if (!isCurrent(generation)) return;
    logger.warn('[AmbientAudio] audio session refresh failed', error);
    recoverError(GENERIC_LOAD_ERROR);
  }
}

export function setAmbientPlaybackGuard(guard: PlaybackGuard | null): void {
  playbackGuard = guard;
}

export function initializeAmbientAudio(): () => void {
  if (!isAmbientAudioEnabled()) {
    return () => {};
  }

  initCount += 1;
  if (initCount === 1) {
    appStateSubscription?.remove();
    appStateSubscription = AppState.addEventListener('change', onAppStateChange);
  }

  if (isDeadlineExpired()) {
    expireTimer();
  } else {
    syncRemaining();
  }

  let cleaned = false;
  return () => {
    if (cleaned) return;
    cleaned = true;
    initCount = Math.max(0, initCount - 1);
    if (initCount === 0) {
      disposeAmbientAudio();
    }
  };
}

export function disposeAmbientAudio(): void {
  startGeneration += 1;
  initCount = 0;
  playbackGuard = null;
  shuffleQueue = [];
  clearTicker();
  endsQuietly = false;
  void cancelAmbientTimerNotification();
  destroyPlayer();
  appStateSubscription?.remove();
  appStateSubscription = null;
  store().patch({ ...AMBIENT_AUDIO_RUNTIME_DEFAULTS });
}

export function playAmbientSound(trackId?: AmbientTrackId, userInitiated = true): void {
  if (!isAmbientAudioEnabled()) return;
  if (!canStartPlayback()) return;
  if (userInitiated) retryAudioAfterInterruption();
  // Someone who puts music on again is awake.
  if (userInitiated && endsQuietly) setAmbientTimer(0);

  if (trackId !== undefined) {
    if (!isAmbientTrackId(trackId)) return;
    if (userInitiated && trackId !== store().selectedTrackId) shuffleQueue = [];
    store().patch({ selectedTrackId: trackId });
  }

  let current = store();
  if (current.deadline != null && Date.now() >= current.deadline) {
    expireTimer();
    current = store();
  }

  const currentPlayer = player;
  const selectedId = current.selectedTrackId;
  if (currentPlayer && playerTrackId === selectedId && current.status === 'playing') {
    const generation = ++startGeneration;
    armWatchdog(generation);
    void refreshPlayingSession(currentPlayer, generation);
    return;
  }
  if (currentPlayer && playerTrackId === selectedId && current.status === 'paused') {
    const generation = ++startGeneration;
    armWatchdog(generation);
    void resumeExisting(generation);
    return;
  }

  const generation = ++startGeneration;
  store().patch({
    status: 'loading',
    pauseReason: null,
    error: null,
    hasUsed: true,
    // Nothing of the last song's place is true of this one.
    currentTime: 0,
    duration: 0,
  });
  armWatchdog(generation);
  void startNewPlayback(generation);
}

function readablePauseReason(reason: string): string {
  if (reason.startsWith('Paused')) return reason;
  if (reason === 'user') return 'Paused';
  return 'Paused by another audio source';
}

export function pauseAmbientSound(reason = 'user'): void {
  if (!isAmbientAudioEnabled() && !player) return;
  const generation = ++startGeneration;
  // Stopped while the next song is on its way: the last one's player has nothing left to do, and must not answer the lock screen.
  if (player && playerTrackId !== store().selectedTrackId) destroyPlayer();
  if (reason === 'user' && player) attachStatusListener(player, generation);
  if (reason !== 'user') {
    releaseSession();
    player?.clearLockScreenControls();
  }
  clearWatchdog();
  clearFade();
  sawNativePlaying = false;
  if (player) {
    try {
      player.pause();
      player.volume = store().volume;
    } catch (error) {
      logger.warn('[AmbientAudio] pause failed', error);
    }
  }
  const { status } = store();
  if (status === 'off') {
    destroyPlayer();
    return;
  }
  store().patch({ status: 'paused', pauseReason: readablePauseReason(reason), error: null });
}

export function interruptAmbientSound(reason = 'interruption'): void {
  pauseAmbientSound(reason);
}

export function stopAmbientSound(): Promise<void> {
  if (endsQuietly) setAmbientTimer(0);
  return haltPlayback();
}

export function toggleAmbientSound(): void {
  if (!isAmbientAudioEnabled()) return;
  const { status } = store();
  if (status === 'playing' || status === 'loading') {
    pauseAmbientSound('user');
    return;
  }
  playAmbientSound();
}

export function setAmbientVolume(volume: number): void {
  if (!Number.isFinite(volume)) return;
  const next = Math.min(1, Math.max(0, volume));
  store().patch({ volume: next });
  if (player && store().status === 'playing' && fadeOperation == null) {
    try {
      player.volume = next;
    } catch (error) {
      logger.warn('[AmbientAudio] set volume failed', error);
    }
  }
}

/** Live audible preview only. Never persist, resume, allocate, or start a fade. */
export function previewAmbientVolume(volume: number): void {
  if (!Number.isFinite(volume)) return;
  const next = Math.min(1, Math.max(0, volume));
  if (!player || store().status !== 'playing' || fadeOperation != null) return;
  try {
    player.volume = next;
  } catch (error) {
    logger.warn('[AmbientAudio] preview volume failed', error);
  }
}

export function setAmbientShuffle(enabled: boolean): void {
  if (store().shuffle === enabled) return;
  store().patch({ shuffle: enabled });
  shuffleQueue = [];
  player?.setShuffle?.(enabled);
}

/** The running timer was set by goodnight: it ends without a chime, a notification or a notice. */
let endsQuietly = false;

/** Music that is on ends by itself after this long, without a word. A timer the reader set stands. */
export function letAmbientSoundSleep(minutes: number): void {
  const { status, timerStatus } = store();
  if ((status === 'playing' || status === 'loading') && timerStatus !== 'running') startTimer(minutes, true);
}

export function setAmbientTimer(minutes: number): void {
  startTimer(minutes, false);
}

function startTimer(minutes: number, quietly: boolean): void {
  if (!(AMBIENT_TIMER_MINUTES as readonly number[]).includes(minutes)) return;
  endsQuietly = quietly;
  const timerMinutes = minutes as AmbientTimerMinutes;
  if (timerMinutes === 0) {
    store().patch({
      timerMinutes,
      timerStatus: 'idle',
      deadline: null,
      remainingSeconds: 0,
    });
    clearTicker();
    player?.setStopDeadline?.(null);
    void cancelAmbientTimerNotification();
    return;
  }

  const deadline = Date.now() + timerMinutes * 60_000;
  store().patch({
    timerMinutes,
    timerStatus: 'running',
    deadline,
    remainingSeconds: timerMinutes * 60,
  });
  player?.setStopDeadline?.(deadline);
  ensureTicker();
  if (!quietly) void scheduleAmbientTimerNotification(deadline);
}

export async function seekAmbientSound(seconds: number): Promise<void> {
  const current = player;
  const trackId = playerTrackId;
  /** The player is still in this song, and it is still the chosen one. */
  const isStill = () => player === current && playerTrackId === trackId && trackId === store().selectedTrackId;
  if (!current?.isLoaded || !isStill() || !Number.isFinite(seconds)) return;
  const position = Math.min(store().duration, Math.max(0, seconds));
  try {
    await current.seekTo(position);
    if (isStill()) store().patch({ currentTime: position });
  } catch (error) {
    logger.warn('[AmbientAudio] seek failed', error);
  }
}

export function skipAmbientSound(direction: 'next' | 'previous'): void {
  if (store().status === 'off' || !canStartPlayback()) return;
  // The player's own list goes on from the song it is in, so it is asked only when that is the chosen one.
  if (player?.[direction] && playerTrackId === store().selectedTrackId) {
    player[direction]();
    return;
  }
  retryAudioAfterInterruption();
  if (direction === 'previous') {
    const index = AMBIENT_TRACK_IDS.indexOf(store().selectedTrackId);
    playAmbientSound(AMBIENT_TRACK_IDS[(index - 1 + AMBIENT_TRACK_IDS.length) % AMBIENT_TRACK_IDS.length]);
  } else {
    const { next, queue } = takeNextAmbientTrack(store().selectedTrackId, store().shuffle, shuffleQueue);
    shuffleQueue = queue;
    playAmbientSound(next, false);
  }
}
