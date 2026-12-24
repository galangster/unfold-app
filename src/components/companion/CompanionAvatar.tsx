/**
 * The companion. One small canvas, drawn once a frame on the UI thread.
 *
 * `mood` is how it feels and `form` is what it is. It moves from one to the
 * next by itself. With Reduce Motion on, or while it is off screen, it holds
 * still in the pose it was asked for.
 */
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, type AppStateStatus, View } from 'react-native';
import { useFrameCallback, useSharedValue, type FrameInfo } from 'react-native-reanimated';
import { Canvas, Picture, Skia, type SkPicture } from '@shopify/react-native-skia';
import { useLowPowerMode } from '@/hooks/useLowPowerMode';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { companionLayout, HEAD, VIEWBOX, type CompanionExpression } from '@/lib/companion-avatar-model';
import type { CompanionForm } from '@/lib/companion-forms';
import {
  createCompanionLife,
  FORM,
  MOOD,
  react,
  REACTION,
  stepCompanionLife,
  stillCompanionLife,
  type CompanionLife,
  type CompanionMood,
  type CompanionReaction,
  type CompanionWish,
} from '@/lib/companion-life';
import { COMPANION_HALOS, COMPANION_TONE_NAMES, useCompanionLook, type CompanionHalo, type CompanionTone } from '@/lib/companion-look';
import { useCompanionSignal } from '@/lib/companion-signal';
import { createCompanionPaintKit, paintCompanion, type CompanionPaintKit, type CompanionPaintLook } from './companion-paint';

export type CompanionIdleStyle = 'calm' | 'joyful' | 'inviting' | 'listening' | 'off';

export interface CompanionAvatarProps {
  size: number;
  /** How it feels. `expression` is its resting face, and this wins over it. */
  mood?: CompanionMood;
  expression?: CompanionExpression;
  /** What it has become. */
  form?: CompanionForm;
  /** Three pearls, while it finds its words. */
  thinking?: boolean;
  /** Its words are arriving. */
  talking?: boolean;
  /** Where to look, -1 to 1 from left to right and from top to bottom. */
  gaze?: { x: number; y: number } | null;
  idleStyle?: CompanionIdleStyle;
  animated?: boolean;
  active?: boolean;
  listeningLevel?: number;
  /** Answers `signalCompanion`: a touch, something saved, something finished. */
  responds?: boolean;
  /** Says hello when it first appears. */
  greets?: boolean;
  /** Its own light on the page. Leave out where the page is already lit for it. */
  glow?: number;
  /** For choosing a look. Otherwise it wears the reader's own. */
  tone?: CompanionTone;
  halo?: CompanionHalo;
}

/** Room around the head for its light, in model units. */
const MARGIN = 26;
/** How long it stays what a signal made it. */
const HOLD_MS = 3400;
/** Sixty pictures a second at most, thirty when it is small. */
const FRAME_SECONDS = 1 / 62;
const SMALL_FRAME_SECONDS = 1 / 32;
const SMALL = 48;

type Simulation = {
  life: CompanionLife; kit: CompanionPaintKit; waited: number; heard: number;
  /** The last pictures handed to the canvas, oldest first. */
  shown: [SkPicture | null, SkPicture | null, SkPicture | null];
};
type Heard = { count: number; reaction: number; fromX: number };

function useIsAppActive(): boolean {
  const [appState, setAppState] = useState<AppStateStatus | null>(AppState.currentState ?? null);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', setAppState);
    return () => subscription.remove();
  }, []);
  return appState == null || appState === 'active';
}

function draw(life: CompanionLife, look: CompanionPaintLook, kit: CompanionPaintKit, unit: number, x: number, y: number, side: number): SkPicture {
  'worklet';
  const recorder = Skia.PictureRecorder();
  const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, side, side));
  canvas.translate(x, y);
  canvas.scale(unit, unit);
  paintCompanion(canvas, life, look, kit);
  return recorder.finishRecordingAsPicture();
}

const ENERGY: Record<CompanionIdleStyle, number> = { calm: 0, joyful: 1, inviting: 1, listening: 0, off: -1 };

export const CompanionAvatar = memo(function CompanionAvatar({
  size,
  mood,
  expression = 'gentle',
  form = 'pearl',
  thinking = false,
  talking = false,
  gaze = null,
  idleStyle = 'calm',
  animated = true,
  active = true,
  listeningLevel = 0,
  responds = false,
  greets = false,
  glow = 0,
  tone,
  halo,
}: CompanionAvatarProps) {
  const { reducedMotion } = useAccessibleAnimation();
  const isAppActive = useIsAppActive();
  // Light that never stops moving rests while the phone saves power.
  const isSavingPower = useLowPowerMode() === true;
  const mayAnimate = animated && !reducedMotion && !isSavingPower;
  const live = mayAnimate && active && isAppActive;

  const own = useCompanionLook();
  const layout = useMemo(() => companionLayout(size), [size]);
  const unit = layout.viewScale;
  const side = size + MARGIN * 2 * unit;
  const headX = layout.stageLeft + (HEAD.cx - VIEWBOX.x + MARGIN) * unit;
  const headY = (HEAD.cy - VIEWBOX.y + MARGIN) * unit;

  // What a signal has made of it, until it lets go.
  const [moment, setMoment] = useState<{ form?: CompanionForm; mood?: CompanionMood } | null>(null);
  const momentTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(momentTimer.current), []);

  const wishedForm = moment?.form ?? form;
  const wishedMood = moment?.mood ?? mood ?? (idleStyle === 'listening' ? 'listening' : expression);
  const voice = Number.isFinite(listeningLevel) ? Math.max(0, Math.min(1, listeningLevel)) : 0;
  const gazeX = gaze?.x ?? null;
  const gazeY = gaze?.y ?? null;
  const wish = useMemo<CompanionWish>(
    () => ({ form: FORM[wishedForm], mood: MOOD[wishedMood], thinking, talking, energy: ENERGY[idleStyle], gazeX, gazeY, voice }),
    [wishedForm, wishedMood, thinking, talking, idleStyle, gazeX, gazeY, voice],
  );
  const look = useMemo<CompanionPaintLook>(
    () => ({ tone: COMPANION_TONE_NAMES.indexOf(tone ?? own.tone), halo: COMPANION_HALOS.indexOf(halo ?? own.halo), talking, glow }),
    [tone, halo, own.tone, own.halo, talking, glow],
  );

  const still = useCallback(
    () => draw(stillCompanionLife(wish), look, createCompanionPaintKit(), unit, headX, headY, side),
    [wish, look, unit, headX, headY, side],
  );
  const [first] = useState(still);
  const picture = useSharedValue<SkPicture>(first);
  const simulation = useSharedValue<Simulation | null>(null);
  const wished = useSharedValue(wish);
  const looked = useSharedValue(look);
  const heard = useSharedValue<Heard>({ count: 0, reaction: 0, fromX: 0 });
  const seed = useRef(1 + Math.floor(Math.random() * 100000)).current;

  useEffect(() => { wished.value = wish; }, [wish, wished]);
  useEffect(() => { looked.value = look; }, [look, looked]);

  const pause = size <= SMALL ? SMALL_FRAME_SECONDS : FRAME_SECONDS;
  const onFrame = useCallback((frame: FrameInfo) => {
    'worklet';
    const now = wished.value;
    if (simulation.value === null) {
      simulation.value = { life: createCompanionLife(now.form, now.mood, now.thinking, seed), kit: createCompanionPaintKit(), waited: 0, heard: 0, shown: [null, null, null] };
    }
    const running = simulation.value;
    running.waited += (frame.timeSincePreviousFrame ?? 16) / 1000;
    if (running.waited < pause) return;
    // After time away it carries on, rather than catching up.
    const dt = Math.min(0.05, running.waited);
    running.waited = 0;
    if (heard.value.count !== running.heard) {
      running.heard = heard.value.count;
      react(running.life, heard.value.reaction, heard.value.fromX);
    }
    stepCompanionLife(running.life, now, dt);
    // The canvas may still hold the last one, so the one before it is let go.
    running.shown[0]?.dispose();
    running.shown[0] = running.shown[1];
    running.shown[1] = running.shown[2];
    const next = draw(running.life, looked.value, running.kit, unit, headX, headY, side);
    running.shown[2] = next;
    picture.value = next;
  }, [headX, headY, heard, looked, pause, picture, seed, side, simulation, unit, wished]);
  const frames = useFrameCallback(onFrame, false);

  useEffect(() => {
    frames.setActive(live);
    return () => frames.setActive(false);
  }, [frames, live]);

  // Off screen it keeps the picture it had, unless it has become something else.
  const drawn = useRef<typeof still | null>(null);
  useEffect(() => {
    if (!live && (drawn.current !== still || !mayAnimate)) picture.value = still();
    drawn.current = still;
  }, [live, mayAnimate, picture, still]);

  const say = useCallback((reaction: CompanionReaction, fromX = 0) => {
    heard.value = { count: heard.value.count + 1, reaction: REACTION[reaction], fromX };
  }, [heard]);
  useCompanionSignal(responds, (signal) => {
    if (signal.reaction) say(signal.reaction, signal.fromX);
    if (signal.form || signal.mood) {
      setMoment({ form: signal.form, mood: signal.mood });
      clearTimeout(momentTimer.current);
      momentTimer.current = setTimeout(() => setMoment(null), signal.holdMs ?? HOLD_MS);
    }
  });
  const greeted = useRef(false);
  useEffect(() => {
    if (!greets || !live || greeted.current) return;
    greeted.current = true;
    say('greet');
  }, [greets, live, say]);

  return (
    <View pointerEvents="none" style={{ width: size, height: size, overflow: 'visible' }}>
      <Canvas style={{ position: 'absolute', left: -MARGIN * unit, top: -MARGIN * unit, width: side, height: side }}>
        <Picture picture={picture} />
      </Canvas>
    </View>
  );
});
