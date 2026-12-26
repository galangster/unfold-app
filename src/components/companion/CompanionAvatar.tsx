/**
 * The companion. One small canvas, drawn once a frame on the UI thread.
 *
 * `mood` is how it feels and `form` is what it is. It moves from one to the
 * next by itself. With Reduce Motion on, or while it is off screen, it holds
 * still in the pose it was asked for.
 */
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, type AppStateStatus, PixelRatio, View } from 'react-native';
import { useFrameCallback, useSharedValue, type FrameInfo, type SharedValue } from 'react-native-reanimated';
import { Canvas, Fill, FilterMode, ImageShader, MipmapMode, Shader, Skia, type SkImage, type SkRuntimeEffect } from '@shopify/react-native-skia';
import { useLowPowerMode } from '@/hooks/useLowPowerMode';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { companionLayout, HEAD, type CompanionExpression } from '@/lib/companion-avatar-model';
import type { CompanionForm } from '@/lib/companion-forms';
import {
  createCompanionLife,
  FORM,
  isCompanionResting,
  MOOD,
  react,
  REACTION,
  stepCompanionLife,
  stillCompanionLife,
  type CompanionBetween,
  type CompanionLife,
  type CompanionMood,
  type CompanionReaction,
  type CompanionWish,
} from '@/lib/companion-life';
import { COMPANION_HALOS, COMPANION_TONE_NAMES, useCompanionLook, type CompanionHalo, type CompanionTone } from '@/lib/companion-look';
import { useCompanionSignal } from '@/lib/companion-signal';
import { useTheme } from '@/lib/theme';
import { COMPANION_REACH, COMPANION_SHADER, companionUniforms, SHAPES_PICTURE, type CompanionCanvas } from './companion-shader';
import { noShapes, useShapesPicture } from './useShapesPicture';

export type CompanionIdleStyle = 'calm' | 'joyful' | 'inviting' | 'listening' | 'off';

export interface CompanionAvatarProps {
  size: number;
  /** How it feels. `expression` is its resting face, and this wins over it. */
  mood?: CompanionMood;
  expression?: CompanionExpression;
  /** What it has become. Otherwise it has the shape its reader chose. */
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
  /**
   * Two shapes with a finger between them, set each frame, for choosing one.
   * Set to null it goes on into `form`, from where it is and at the speed it had.
   * Where it may not move (Reduce Motion, Low Power Mode, `animated={false}`) it
   * takes no notice of the finger, and stands in the new `form` once that is given.
   */
  between?: SharedValue<{ from: CompanionForm; to: CompanionForm; k: number } | null>;
  /** For choosing a look. Otherwise it wears the reader's own. */
  tone?: CompanionTone;
  halo?: CompanionHalo;
}

/** How long it stays what a signal made it. */
const HOLD_MS = 3400;
/** Sixty pictures a second while it does something, thirty while it only breathes or is small. */
const FRAME_SECONDS = 1 / 62;
const RESTING_FRAME_SECONDS = 1 / 32;
const SMALL = 48;

const PICTURE = { x: 0, y: 0, ...SHAPES_PICTURE };
const SAMPLING = { filter: FilterMode.Linear, mipmap: MipmapMode.None };

type Uniforms = ReturnType<typeof companionUniforms>;
type Simulation = { life: CompanionLife; waited: number; heard: number };
type Heard = { count: number; reaction: number; fromX: number };

function useIsAppActive(): boolean {
  const [appState, setAppState] = useState<AppStateStatus | null>(AppState.currentState ?? null);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', setAppState);
    return () => subscription.remove();
  }, []);
  return appState == null || appState === 'active';
}

let effect: SkRuntimeEffect | null = null;
/** Made when the first companion is drawn, and kept. */
const companionEffect = () => (effect ??= Skia.RuntimeEffect.Make(COMPANION_SHADER));

const ENERGY: Record<CompanionIdleStyle, number> = { calm: 0, joyful: 1, inviting: 1, listening: 0, off: -1 };

export const CompanionAvatar = memo(function CompanionAvatar(props: CompanionAvatarProps) {
  const { shapes, isLate } = useShapesPicture();
  const ownShape = useCompanionLook((look) => look.shape);
  const mustWait = !shapes && !isLate && (props.form ?? ownShape) !== 'pearl';
  // Its own shape comes a moment later rather than after a pearl it never was. One already there stays.
  const [waits, setWaits] = useState(mustWait);
  if (waits && !mustWait) setWaits(false);
  if (waits && mustWait) return <View pointerEvents="none" style={{ width: props.size, height: props.size }} />;
  return <CompanionBody {...props} shapes={shapes} />;
});

function CompanionBody({
  shapes,
  size,
  mood,
  expression = 'gentle',
  form,
  thinking = false,
  talking = false,
  gaze = null,
  idleStyle = 'calm',
  animated = true,
  active = true,
  listeningLevel = 0,
  responds = false,
  greets = false,
  between,
  tone,
  halo,
}: CompanionAvatarProps & { shapes: SkImage | null }) {
  const { reducedMotion } = useAccessibleAnimation();
  const isAppActive = useIsAppActive();
  // Light that never stops moving rests while the phone saves power.
  const isSavingPower = useLowPowerMode() === true;
  const mayAnimate = animated && !reducedMotion && !isSavingPower;
  const live = mayAnimate && active && isAppActive;

  const own = useCompanionLook();
  const { isDark } = useTheme();
  // The body stands where it always has in its frame. Its light reaches past it.
  const { unit, side, left, top, middleX, middleY } = useMemo(() => {
    const { viewScale, stageLeft, headCenterX, headCenterY } = companionLayout(size);
    const radius = HEAD.r * viewScale;
    const reach = Math.ceil(radius * COMPANION_REACH);
    const x = stageLeft + headCenterX;
    const fromLeft = Math.floor(x - reach);
    const fromTop = Math.floor(headCenterY - reach);
    return { unit: radius, side: reach * 2 + 1, left: fromLeft, top: fromTop, middleX: x - fromLeft, middleY: headCenterY - fromTop };
  }, [size]);

  // What a signal has made of it, until it lets go.
  const [moment, setMoment] = useState<{ form?: CompanionForm; mood?: CompanionMood } | null>(null);
  const momentTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(momentTimer.current), []);

  // Without the picture of the shapes there is only the pearl.
  const wishedForm = shapes ? moment?.form ?? form ?? own.shape : 'pearl';
  const wishedMood = moment?.mood ?? mood ?? (idleStyle === 'listening' ? 'listening' : expression);
  const voice = Number.isFinite(listeningLevel) ? Math.max(0, Math.min(1, listeningLevel)) : 0;
  const gazeX = gaze?.x ?? null;
  const gazeY = gaze?.y ?? null;
  const wish = useMemo<CompanionWish>(
    () => ({ form: FORM[wishedForm], mood: MOOD[wishedMood], thinking, talking, energy: ENERGY[idleStyle], gazeX, gazeY, voice }),
    [wishedForm, wishedMood, thinking, talking, idleStyle, gazeX, gazeY, voice],
  );
  const canvas = useMemo<CompanionCanvas>(
    () => ({ x: middleX, y: middleY, unit, dots: unit * PixelRatio.get(), isPaper: !isDark, tone: COMPANION_TONE_NAMES.indexOf(tone ?? own.tone), halo: COMPANION_HALOS.indexOf(halo ?? own.halo) }),
    [middleX, middleY, unit, isDark, tone, halo, own.tone, own.halo],
  );

  const still = useCallback(() => companionUniforms(stillCompanionLife(wish), canvas), [wish, canvas]);
  const [first] = useState(still);
  const uniforms = useSharedValue<Uniforms>(first);
  const simulation = useSharedValue<Simulation | null>(null);
  const wished = useSharedValue(wish);
  const drawnOn = useSharedValue(canvas);
  const heard = useSharedValue<Heard>({ count: 0, reaction: 0, fromX: 0 });
  const seed = useRef(1 + Math.floor(Math.random() * 100000)).current;

  useEffect(() => { wished.value = wish; }, [wish, wished]);
  useEffect(() => { drawnOn.value = canvas; }, [canvas, drawnOn]);

  const isSmall = size <= SMALL;
  const hasShapes = shapes !== null;
  const onFrame = useCallback((frame: FrameInfo) => {
    'worklet';
    const now = wished.value;
    if (simulation.value === null) {
      simulation.value = { life: createCompanionLife(now.form, now.mood, now.thinking, seed), waited: 0, heard: 0 };
    }
    const running = simulation.value;
    const finger = hasShapes ? between?.value ?? null : null;
    const isNew = heard.value.count !== running.heard;
    running.waited += (frame.timeSincePreviousFrame ?? 16) / 1000;
    const isSlow = isSmall || (finger === null && !isNew && isCompanionResting(running.life, now));
    if (running.waited < (isSlow ? RESTING_FRAME_SECONDS : FRAME_SECONDS)) return;
    // After time away it carries on, rather than catching up.
    const dt = Math.min(0.05, running.waited);
    running.waited = 0;
    if (isNew) {
      running.heard = heard.value.count;
      react(running.life, heard.value.reaction, heard.value.fromX);
    }
    const held: CompanionBetween | null = finger === null ? null : { from: FORM[finger.from], to: FORM[finger.to], k: finger.k };
    stepCompanionLife(running.life, now, dt, held);
    uniforms.value = companionUniforms(running.life, drawnOn.value);
  }, [between, drawnOn, hasShapes, heard, isSmall, seed, simulation, uniforms, wished]);
  const frames = useFrameCallback(onFrame, false);

  useEffect(() => {
    frames.setActive(live);
    return () => frames.setActive(false);
  }, [frames, live]);

  // Off screen it keeps the pose it had, unless it has become something else.
  const drawn = useRef<typeof still | null>(null);
  useEffect(() => {
    if (!live && (drawn.current !== still || !mayAnimate)) {
      uniforms.value = still();
      // When it moves again it goes on from this pose, not from what it did before.
      simulation.value = null;
      heard.value = { count: 0, reaction: 0, fromX: 0 };
    }
    drawn.current = still;
  }, [heard, live, mayAnimate, simulation, still, uniforms]);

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

  const picture = shapes ?? noShapes();
  const source = companionEffect();
  return (
    <View pointerEvents="none" style={{ width: size, height: size, overflow: 'visible' }}>
      {source && picture ? (
        // In plain sRGB, or the phone would convert the shapes' picture, which holds distances and not colors.
        <Canvas colorSpace="srgb" style={{ position: 'absolute', left, top, width: side, height: side }}>
          <Fill>
            <Shader source={source} uniforms={uniforms}>
              <ImageShader image={picture} fit="none" rect={PICTURE} sampling={SAMPLING} />
            </Shader>
          </Fill>
        </Canvas>
      ) : null}
    </View>
  );
}
