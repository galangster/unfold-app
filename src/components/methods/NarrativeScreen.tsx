import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedReaction, useAnimatedStyle, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';
import { LightField } from '@/components/light/LightField';
import { useFlow } from '@/components/light/useFlow';
import { ArrowDownIcon } from '@/components/icons';
import { AppText as Text } from '@/components/ui/AppText';
import { Duration, Hold, Move, Narrative } from '@/constants/animations';
import { LightMove, Study } from '@/constants/light';
import { Radius } from '@/constants/radius';
import { Gap, IconSize, IconWeight, Size, Spacing, Stroke } from '@/constants/spacing';
import { TextCap, Type } from '@/constants/typography';
import { Arrive, Leave } from '@/lib/arrive';
import { labelReference } from '@/lib/bible-translations';
import { Touch } from '@/lib/haptics';
import { chapterOf, verseList, type NarrativeExperience } from '@/lib/method-experience';
import { useReadingFont } from '@/lib/useReadingFont';
import { useTheme } from '@/lib/theme';
import { MethodEnd, MethodTop, useStage, type MethodScreenProps } from './MethodChrome';
import { fieldEffect } from './method-shaders';

const KNOB = Size.action;
/** Drawn this far, the story is as tight as it goes and only letting go is left. */
const TIGHT = 0.88;
/** The step a string drawn this far has reached. It turns a little early, so the words are there when the hand is. */
const stepAt = (pull: number, last: number) => {
  'worklet';
  return Math.min(last, Math.floor((pull / TIGHT) * last + 0.3));
};
/** Longer than this, the words are set a size smaller. */
const LONG = { beat: 90, turn: 60 };
/** What the hand feels of the swell going down through the strings (ms). */
const ECHOES = [Duration.slow, Narrative.reveal];

/**
 * A story tightens until something gives. The reader draws a string down and
 * each step of the way is the next thing that happens. Letting go at the end is
 * the turn. It stays where it is left, so nobody has to hold it to read.
 */
export function NarrativeScreen({ experience, reference, ...screen }: MethodScreenProps & { experience: NarrativeExperience; reference: string }) {
  const { colors } = useTheme();
  const readingFont = useReadingFont();
  const { still } = screen;
  const stage = useStage();
  const seconds = useFlow(still);
  const { beats, turn, meaning, question, translation } = experience;
  const last = beats.length - 1;

  const [step, setStep] = useState(0);
  const [free, setFree] = useState(false);
  const [told, setTold] = useState(false);
  const [ended, setEnded] = useState(false);
  /** 0 to 1, how far down the string is drawn. */
  const pull = useSharedValue(0);
  const from = useSharedValue(0);
  const letGo = useSharedValue(false);
  const since = useSharedValue(-1);
  const gone = useSharedValue(0);
  /** Where the other strings come to lie, unless the last words need more room than that. */
  const water = stage.height * (stage.short ? 0.79 : 0.72);
  const under = useSharedValue(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  // One size for the whole story, a step down where its longest words would reach the line above.
  const large = !stage.short && turn.text.length <= LONG.turn && beats.every((beat) => beat.text.length <= LONG.beat);
  const lies = stage.height * 0.45;
  const lifted = stage.height * 0.4;
  const reach = Math.min(stage.height * 0.3, 260);

  const turned = useRef(false);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const release = useCallback(() => {
    // Two quick taps may both arrive before the screen has drawn the first.
    if (turned.current) return;
    turned.current = true;
    letGo.value = true;
    setFree(true);
    Touch.heavy();
    if (still) {
      pull.value = 0;
      gone.value = 1;
      setTold(true);
      setEnded(true);
      return;
    }
    // Nothing snaps back: the string comes up slowly and the swell goes down through the rest.
    pull.value = withTiming(0, Study.settles);
    since.value = 0;
    since.value = withTiming(Study.swell.duration / 1000, Study.swell);
    gone.value = withTiming(1, Study.settles);
    timers.current = [
      ...ECHOES.map((at) => setTimeout(() => Touch.soft(), at)),
      // The last words wait until the string is out of their way.
      setTimeout(() => setTold(true), Study.settles.duration),
      setTimeout(() => setEnded(true), Study.settles.duration + Hold.pause),
    ];
  }, [gone, letGo, pull, since, still]);

  const rests = useCallback((at: number) => (at / last) * TIGHT, [last]);
  const onStep = useCallback((next: number) => {
    setStep(next);
    Touch.notch(next / last);
  }, [last]);
  useAnimatedReaction(
    () => (letGo.value ? -1 : stepAt(pull.value, last)),
    (now, before) => {
      if (now < 0 || before === null || before < 0 || now === before) return;
      runOnJS(onStep)(now);
    },
    [last, onStep],
  );

  /** One step without a drag: a tap, or VoiceOver. */
  const next = useCallback(() => {
    if (step >= last) {
      release();
      return;
    }
    const to = rests(step + 1);
    pull.value = still ? to : withTiming(to, LightMove.gather);
  }, [last, pull, release, rests, step, still]);

  const drag = useMemo(() => Gesture.Pan()
    .enabled(!free)
    .activeOffsetY([-6, 6])
    .onStart(() => {
      from.value = pull.value;
    })
    .onUpdate((event) => {
      const to = from.value + event.translationY / reach;
      // Past the end it gives, but less and less.
      pull.value = Math.max(0, to <= 1 ? to : 1 + (1 - Math.exp(1 - to)) * 0.12);
    })
    .onEnd((_event, done) => {
      // The last step says to let go, so lifting there is the turn. A call or a system swipe is not.
      const at = stepAt(pull.value, last);
      if (done && at === last) {
        runOnJS(release)();
        return;
      }
      const to = (at / last) * TIGHT;
      pull.value = still ? to : withTiming(to, LightMove.gather);
    }), [free, from, last, pull, reach, release, still]);
  const tap = useMemo(() => Gesture.Tap().enabled(!free).onEnd((_event, done) => { if (done) runOnJS(next)(); }), [free, next]);

  const uniforms = useDerivedValue(() => ({
    u_rest: lies + (lifted - lies) * gone.value,
    u_pull: pull.value * reach,
    u_since: since.value,
    u_gone: gone.value,
    u_water: Math.max(water, under.value),
  }), [lies, lifted, reach, water]);
  const knob = useAnimatedStyle(() => ({
    opacity: 1 - gone.value,
    transform: [{ translateY: lies + (lifted - lies) * gone.value + pull.value * reach - KNOB / 2 }],
  }), [lies, lifted, reach]);

  const after = lifted + (stage.short ? Spacing['5'] : Spacing['10']);
  const clear = (event: LayoutChangeEvent) => {
    const needs = after + event.nativeEvent.layout.height + Spacing['5'];
    under.value = Math.max(water, under.value);
    under.value = still ? needs : withTiming(Math.max(water, needs), Move.settle);
  };

  const again = () => {
    timers.current.forEach(clearTimeout);
    turned.current = false;
    setFree(false);
    setTold(false);
    setEnded(false);
    setStep(0);
    letGo.value = false;
    since.value = -1;
    pull.value = 0;
    gone.value = still ? 0 : withTiming(0, LightMove.travel);
  };

  const chapter = chapterOf(reference);
  const spoken = free ? turn : beats[step];
  const shown = !free || told;
  const cue = free ? (told ? 'This is where it turns.' : ' ') : step >= last ? 'Now let go.' : step > 0 ? 'Keep pulling.' : 'Pull the string down.';
  const words = (stage.width - stage.column) / 2;

  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]} testID="narrative-screen">
      <LightField effect={fieldEffect('strings')} width={stage.width} height={stage.height} seconds={seconds} uniforms={uniforms} />
      <GestureDetector gesture={Gesture.Race(drag, tap)}>
        <View style={styles.fill} collapsable={false}>
          <View pointerEvents="none" style={[styles.beat, { left: words, right: words, top: stage.top + Spacing['12'], bottom: stage.height - (free ? lifted : lies) + Gap.between }]}>
            {shown ? (
              <Animated.View key={free ? 'turn' : step} entering={still ? undefined : free ? Arrive.tell() : Arrive.soft()} exiting={still ? undefined : Leave.quick()} style={styles.beatWords}>
                <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={TextCap.display} style={[large ? styles.beatText : styles.beatSmall, { color: colors.text }]} testID="narrative-words">{spoken.text}</Text>
                <Text style={[styles.reference, { color: colors.textMuted }]}>{labelReference(verseList(chapter, [spoken.verse]), translation)}</Text>
              </Animated.View>
            ) : null}
          </View>
          {free ? null : (
            <Animated.View
              exiting={still ? undefined : Leave.quick()}
              style={[styles.knob, { left: (stage.width - KNOB) / 2, backgroundColor: step >= last ? colors.accent : colors.background, borderColor: colors.accent }, knob]}
              accessible
              accessibilityRole="button"
              accessibilityLabel={step >= last ? 'Let go' : 'Pull the string'}
              accessibilityHint={step >= last ? 'Tells how the story turns' : 'Tells the next part of the story'}
              accessibilityValue={{ text: `Part ${step + 1} of ${beats.length}` }}
              accessibilityActions={[{ name: 'activate' }]}
              onAccessibilityAction={next}
              onAccessibilityTap={next}
              testID="narrative-knob"
            >
              {step >= last ? null : <ArrowDownIcon size={IconSize.xl} color={colors.accent} weight={IconWeight.firm} />}
            </Animated.View>
          )}
        </View>
      </GestureDetector>
      {told ? (
        <Animated.View entering={still ? undefined : Arrive.linger(Narrative.reveal)} exiting={still ? undefined : Leave.quick()} pointerEvents="none" onLayout={clear} style={[styles.after, { top: after, left: words, right: words }]}>
          <Text maxFontSizeMultiplier={TextCap.display} style={[styles.meaning, { fontFamily: readingFont.body, color: colors.text }]}>{meaning}</Text>
          <Text maxFontSizeMultiplier={TextCap.display} style={[styles.question, { color: colors.text }]}>{question}</Text>
        </Animated.View>
      ) : null}
      <MethodTop {...screen} cue={cue} says={shown ? `${spoken.text} ${cue}` : ''} />
      {ended ? <MethodEnd onGoOn={screen.onClose} onAgain={again} still={still} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  beat: { position: 'absolute', justifyContent: 'flex-end' },
  beatWords: { position: 'absolute', left: 0, right: 0, bottom: 0, gap: Gap.inside },
  beatSmall: { ...Type.block.title['2xl'], textAlign: 'center' },
  beatText: { ...Type.block.title.headline, textAlign: 'center' },
  reference: { ...Type.block.text.sm, textAlign: 'center' },
  knob: { position: 'absolute', top: 0, width: KNOB, height: KNOB, borderRadius: Radius.full, borderWidth: Stroke.line, alignItems: 'center', justifyContent: 'center' },
  after: { position: 'absolute', gap: Gap.between },
  meaning: { ...Type.read.text.lg, textAlign: 'center' },
  question: { ...Type.block.title['2xl'], textAlign: 'center' },
});
