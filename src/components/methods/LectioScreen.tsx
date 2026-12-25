import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { ReduceMotion, cancelAnimation, interpolateColor, runOnJS, useAnimatedProps, useAnimatedStyle, useDerivedValue, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { LightField } from '@/components/light/LightField';
import { useFlow } from '@/components/light/useFlow';
import { useLightSeen } from '@/components/light/useLightSeen';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { PressFade } from '@/components/ui/PressFade';
import { PressScale } from '@/components/ui/PressScale';
import { Hold, Travel } from '@/constants/animations';
import { Flow, LightMove, Study } from '@/constants/light';
import { Radius } from '@/constants/radius';
import { Measure, Page, PressOpacity, Size, Spacing, Stroke } from '@/constants/spacing';
import { Tint } from '@/constants/tint';
import { TextCap, Type } from '@/constants/typography';
import { alpha } from '@/components/ui/utils';
import { useScreenReaderEnabled } from '@/hooks/useScreenReaderEnabled';
import { labelReference } from '@/lib/bible-translations';
import { Touch } from '@/lib/haptics';
import type { LectioExperience } from '@/lib/method-experience';
import { useReadingFont } from '@/lib/useReadingFont';
import { useTheme } from '@/lib/theme';
import { MethodEnd, MethodTop, useStage, type MethodScreenProps } from './MethodChrome';
import { useHum } from './kit/useHum';
import { fieldEffect } from './method-shaders';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const RING = 112;
const ROUND = Math.PI * (RING - Stroke.ring);
/** Where the chosen words come to rest, as a share of the screen. */
const CENTER = 0.4;
/** The chosen words grow by this much. */
const GROWN = 1.06;
/** The rings never come closer than this. */
const CLEAR = 120;
/** About as many letters as one line holds at the larger size. */
const LINE = 24;
/** The reading light goes over one phrase in about a second and a half, on the slow clock, and rests between passes. */
const PACE = 1.5 * Flow.pace;
/** Phrases of room before the first and after the last, so that the light comes in and goes out from nothing. */
const ROOM = 2;
/** Phrases outside the light keep this much of theirs, which large words can still be read in. */
const UNLIT = 0.6;
/** A press shorter than this is a tap (ms). */
const TAP = 350;

/** Which phrase the reading light is on, as a number that runs from well before the first one to well past the last. */
const lightAt = (seconds: number, count: number) => {
  'worklet';
  return ((seconds / PACE) % (count + ROOM * 2)) - ROOM;
};

/**
 * Lectio divina: read slowly, choose the words that stay, hold them, rest. The
 * passage falls away around the phrase, and holding still is what opens the light.
 */
export function LectioScreen({ experience, reference, ...screen }: MethodScreenProps & { experience: LectioExperience; reference: string }) {
  const { colors } = useTheme();
  const readingFont = useReadingFont();
  const { still } = screen;
  const stage = useStage();
  const screenReader = useScreenReaderEnabled();
  const seconds = useFlow(still);
  const moving = useLightSeen() && !still;
  const { phrases } = experience;

  const [chosen, setChosen] = useState<number | null>(null);
  const [resting, setResting] = useState(false);
  const [ended, setEnded] = useState(false);
  /** The button to hold has faded out, and stays out until other words are chosen. */
  const [spent, setSpent] = useState(false);
  const [slipped, setSlipped] = useState(false);
  /** A finger is on the button, and the light hasn't opened yet. */
  const [holding, setHolding] = useState(false);
  /** On the way back to the whole passage, when nothing can be pressed. */
  const [leaving, setLeaving] = useState(false);
  const travel = useSharedValue(0);
  const held = useSharedValue(0);
  useHum(held, holding);
  const rest = useSharedValue(0);
  /** When the rest began, on the lines' clock, or below zero. */
  const restedAt = useSharedValue(-1);
  /** 1 when the light is not moving, so that every phrase has all of it. */
  const allLit = useSharedValue(moving ? 0 : 1);
  const scrolled = useSharedValue(0);
  /** The middle of each phrase in the list. */
  const [middles, setMiddles] = useState<number[]>([]);
  /** How wide the chosen words are, so no ring crosses them. */
  const [wide, setWide] = useState(0);
  const pressed = useRef(false);
  const returning = useRef(false);
  const forgets = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** When the finger came down on the button. */
  const since = useRef(0);
  /** The light has opened, known before the screen has drawn it: the finger may lift in between. */
  const opened = useRef(false);

  // One size for the whole passage, so that its longest phrase stays on one line.
  const large = phrases.every((phrase) => phrase.text.length <= LINE);
  const center = stage.height * CENTER;
  const listTop = stage.top + Spacing['12'];

  useEffect(() => {
    const to = moving ? 0 : 1;
    allLit.value = still ? to : withTiming(to, LightMove.travel);
  }, [allLit, moving, still]);

  const choose = (index: number) => {
    Touch.press();
    setChosen(index);
    setSlipped(false);
    travel.value = still ? 1 : withTiming(1, LightMove.travel);
  };
  const letGo = useCallback(() => {
    returning.current = false;
    setChosen(null);
    setSlipped(false);
    setLeaving(false);
    setSpent(false);
    restedAt.value = -1;
  }, [restedAt]);
  const goBack = () => {
    returning.current = true;
    setHolding(false);
    pressed.current = false;
    if (still) {
      held.value = 0;
      travel.value = 0;
      letGo();
      return;
    }
    setLeaving(true);
    held.value = withTiming(0, LightMove.travel);
    travel.value = withTiming(0, LightMove.travel, (done) => { if (done) runOnJS(letGo)(); });
  };
  const back = () => {
    Touch.tap();
    goBack();
  };
  const settle = useCallback(() => {
    // Other words were asked for just as the hold filled.
    if (opened.current || returning.current) return;
    opened.current = true;
    Touch.blooms();
    setHolding(false);
    setResting(true);
    restedAt.value = seconds.value;
    rest.value = still ? 1 : withTiming(1, LightMove.rise);
  }, [rest, restedAt, seconds, still]);

  const restNow = () => {
    if (opened.current || leaving) return;
    held.value = still ? 1 : withTiming(1, LightMove.travel);
    settle();
  };

  const hold = () => {
    if (leaving) return;
    clearTimeout(forgets.current);
    pressed.current = true;
    since.current = Date.now();
    Touch.soft();
    setHolding(true);
    // The time is the point here, so it runs in full under Reduce Motion too. Only the ring on the button fills.
    held.value = withTiming(1, { ...Study.hold, duration: Study.hold.duration * (1 - held.value), reduceMotion: ReduceMotion.Never }, (done) => { if (done) runOnJS(settle)(); });
  };
  const lift = () => {
    setHolding(false);
    // A finger that slid off never presses, and the next press may come from a keyboard.
    forgets.current = setTimeout(() => { pressed.current = false; }, 0);
    if (opened.current) return;
    cancelAnimation(held);
    // Whoever cannot hold taps again. Voice Control and Switch Control tap this way too, and VoiceOver needs only one.
    if ((slipped || screenReader) && Date.now() - since.current < TAP) {
      restNow();
      return;
    }
    setSlipped(true);
    held.value = still ? 0 : withTiming(0, Study.slip);
  };
  // A keyboard presses without a finger, so there is nothing to hold.
  const press = () => {
    if (!pressed.current) restNow();
    pressed.current = false;
  };
  const again = () => {
    opened.current = false;
    setResting(false);
    setEnded(false);
    rest.value = still ? 0 : withTiming(0, LightMove.travel);
    goBack();
  };

  useEffect(() => {
    if (!resting) return;
    const timer = setTimeout(() => {
      setEnded(true);
      setSpent(true);
    }, Hold.pause);
    return () => clearTimeout(timer);
  }, [resting]);

  const place = (index: number) => (event: LayoutChangeEvent) => {
    const { y, height } = event.nativeEvent.layout;
    setMiddles((all) => {
      if (all[index] === y + height / 2) return all;
      const next = [...all];
      next[index] = y + height / 2;
      return next;
    });
  };

  const uniforms = useDerivedValue(() => {
    // The light goes down the page through the middle of the phrase it is on.
    const reading = lightAt(seconds.value, phrases.length);
    const at = Math.min(Math.max(reading, -1), phrases.length);
    const low = Math.floor(at);
    const first = middles[0] ?? 0;
    const last = middles[phrases.length - 1] ?? 0;
    const step = phrases.length > 1 ? (last - first) / (phrases.length - 1) : 0;
    const from = middles[low] ?? first + low * step;
    const to = middles[low + 1] ?? first + (low + 1) * step;
    const rested = restedAt.value < 0 ? 0 : Math.max(0, seconds.value - restedAt.value);
    return {
      u_at: [stage.width / 2, center],
      u_clear: Math.max(CLEAR, (wide * GROWN) / 2 + Spacing['5']),
      u_wave: listTop - scrolled.value + from + (to - from) * (at - low),
      u_reading: Math.min(1, Math.max(0, reading + ROOM)) * Math.min(1, Math.max(0, phrases.length + ROOM - 1 - reading)),
      u_chosen: travel.value,
      u_held: still ? 0 : held.value,
      u_rest: rest.value,
      // Rings a step apart, counted from when the rest began. They set off slowly.
      u_spread: (0.1 * rested * rested) / (rested + 2),
    };
  }, [center, listTop, middles, phrases.length, stage.width, still, wide]);

  const thought = useAnimatedStyle(() => ({
    opacity: Math.min(1, Math.max(0, travel.value * 2.6 - 1.6)) * Math.max(0, 1 - held.value * 1.5) * (1 - rest.value),
  }));
  const passage = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - travel.value * 2.6) }));
  const controls = useAnimatedStyle(() => ({ opacity: Math.max(0, travel.value * 2 - 1) * (1 - rest.value) }));
  const ring = useAnimatedProps(() => ({ strokeDashoffset: ROUND * (1 - held.value), strokeOpacity: held.value > 0 ? 1 : 0 }));

  const thoughtWidth = Math.min(stage.column, Measure.action);
  const cue = chosen === null || leaving
    ? 'Read slowly. Touch the words that stay.'
    : resting ? 'Rest here as long as you like.'
      : slipped ? 'Hold a little longer, or tap again to rest.' : 'Stay with these words.';

  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]} testID="lectio-screen">
      <LightField effect={fieldEffect('rings')} width={stage.width} height={stage.height} seconds={seconds} uniforms={uniforms} />
      <ScrollView
        style={[styles.fill, { marginTop: listTop }, chosen === null ? null : styles.over]}
        contentContainerStyle={[styles.list, { minHeight: stage.height - listTop - stage.bottom, paddingBottom: stage.bottom }]}
        showsVerticalScrollIndicator={false}
        scrollEnabled={chosen === null}
        scrollEventThrottle={16}
        onScroll={(event) => { scrolled.value = event.nativeEvent.contentOffset.y; }}
      >
        {phrases.map((phrase, index) => (
          <Phrase
            key={index}
            text={phrase.text}
            index={index}
            count={phrases.length}
            chosen={chosen}
            goesTo={center - listTop - (middles[index] ?? 0)}
            travel={travel}
            scrolled={scrolled}
            seconds={seconds}
            allLit={allLit}
            large={large}
            onPlaced={place(index)}
            onWide={setWide}
            onChoose={() => choose(index)}
          />
        ))}
        <Animated.View style={passage}>
          <Text style={[styles.reference, { color: colors.textMuted }]}>{labelReference(reference, experience.translation)}</Text>
        </Animated.View>
      </ScrollView>

      {chosen === null ? null : (
        <>
          <Animated.View pointerEvents="none" style={[styles.thought, { top: center + Spacing['14'], width: thoughtWidth, left: (stage.width - thoughtWidth) / 2 }, thought]}>
            <Text maxFontSizeMultiplier={TextCap.body} style={[styles.thoughtText, { fontFamily: readingFont.body, color: colors.text }]}>{phrases[chosen].thought}</Text>
          </Animated.View>
          {spent ? null : (
            <Animated.View pointerEvents={leaving || resting ? 'none' : 'auto'} accessibilityElementsHidden={leaving || resting} importantForAccessibility={leaving || resting ? 'no-hide-descendants' : 'auto'} style={[styles.controls, { bottom: stage.bottom }, controls]}>
              <PressScale
                accessibilityRole="button"
                accessibilityLabel="Hold to rest"
                accessibilityHint="Rests with these words"
                activeOpacity={PressOpacity.none}
                onPressIn={hold}
                onPressOut={lift}
                onPress={press}
                style={[styles.hold, { backgroundColor: alpha(colors.accent, Tint.soft) }]}
                testID="lectio-hold"
              >
                <Svg width={RING} height={RING} style={styles.ring} pointerEvents="none">
                  <Circle cx={RING / 2} cy={RING / 2} r={(RING - Stroke.ring) / 2} stroke={alpha(colors.accent, Tint.ring)} strokeWidth={Stroke.line} fill="none" />
                  <AnimatedCircle
                    cx={RING / 2}
                    cy={RING / 2}
                    r={(RING - Stroke.ring) / 2}
                    stroke={colors.accent}
                    strokeWidth={Stroke.ring}
                    strokeLinecap="round"
                    strokeDasharray={[ROUND, ROUND]}
                    transform={`rotate(-90 ${RING / 2} ${RING / 2})`}
                    fill="none"
                    animatedProps={ring}
                  />
                </Svg>
                <Text maxFontSizeMultiplier={TextCap.control} style={[styles.holdLabel, { color: colors.text }]}>Hold</Text>
              </PressScale>
              <Button variant="ghost" quiet label="Choose other words" onPress={back} haptic={false} testID="lectio-back" />
            </Animated.View>
          )}
        </>
      )}
      <MethodTop {...screen} cue={cue} />
      {ended ? <MethodEnd onGoOn={screen.onClose} onAgain={again} still={still} /> : null}
    </View>
  );
}

function Phrase({ text, index, count, chosen, goesTo, travel, scrolled, seconds, allLit, large, onPlaced, onWide, onChoose }: {
  text: string;
  index: number;
  count: number;
  chosen: number | null;
  /** How far it is from its place in the passage to the middle of the page. */
  goesTo: number;
  travel: SharedValue<number>;
  scrolled: SharedValue<number>;
  seconds: SharedValue<number>;
  allLit: SharedValue<number>;
  large: boolean;
  onPlaced: (event: LayoutChangeEvent) => void;
  onWide: (width: number) => void;
  onChoose: () => void;
}) {
  const width = useRef(0);
  const { colors, isDark } = useTheme();
  const mine = chosen === index;
  const other = chosen !== null && !mine;
  const away = chosen !== null && index < chosen ? -1 : 1;

  const moved = useAnimatedStyle(() => {
    const share = Math.exp(-((lightAt(seconds.value, count) - index) ** 2) / 0.9);
    // When the light has gone over the page long enough, it stays on all of it.
    const stays = Math.min(1, Math.max(0, seconds.value - ((Flow.lasts / 1000) * Flow.pace - 3)) / 3);
    const reading = UNLIT + (1 - UNLIT) * Math.max(share, stays, allLit.value);
    // The rest are gone before the chosen words cross where they were.
    const left = Math.max(0, 1 - travel.value * 2.6);
    return {
      opacity: other ? reading * left : reading + (1 - reading) * travel.value,
      transform: [
        { translateY: mine ? (goesTo + scrolled.value) * travel.value : other ? away * Travel.place * travel.value : 0 },
        { scale: mine ? 1 + (GROWN - 1) * travel.value : 1 },
      ],
    };
  }, [away, count, goesTo, index, mine, other]);
  // On paper the accent is too close to the light behind it, so there the words stay ink.
  const ink = useAnimatedStyle(() => ({
    color: mine && isDark ? interpolateColor(travel.value, [0, 1], [colors.text, colors.accent]) : colors.text,
  }), [colors.accent, colors.text, isDark, mine]);

  return (
    <Animated.View onLayout={onPlaced} style={moved} pointerEvents={chosen === null ? 'auto' : 'none'} accessibilityElementsHidden={other} importantForAccessibility={other ? 'no-hide-descendants' : 'auto'}>
      <PressFade accessibilityRole="button" accessibilityState={{ selected: mine }} accessibilityHint="Stays with these words" onPress={() => { onWide(width.current); onChoose(); }} onLayout={(event) => { width.current = event.nativeEvent.layout.width; }} style={styles.phrase} testID={`lectio-phrase-${index}`}>
        <AnimatedWords maxFontSizeMultiplier={TextCap.body} style={[large ? styles.phraseLarge : styles.phraseText, ink]}>{text}</AnimatedWords>
      </PressFade>
    </Animated.View>
  );
}

const AnimatedWords = Animated.createAnimatedComponent(Text);

const styles = StyleSheet.create({
  fill: { flex: 1 },
  /** The chosen words leave the list's own bounds on their way. */
  over: { overflow: 'visible' },
  list: { justifyContent: 'center', alignItems: 'center', gap: Spacing['3'], paddingHorizontal: Page.gutter },
  phrase: { minHeight: Size.large, justifyContent: 'center' },
  phraseLarge: { ...Type.block.title.hero, textAlign: 'center' },
  phraseText: { ...Type.block.title.headline, textAlign: 'center' },
  reference: { ...Type.block.text.sm, textAlign: 'center', marginTop: Spacing['4'] },
  thought: { position: 'absolute' },
  thoughtText: { ...Type.read.text.lg, textAlign: 'center' },
  controls: { position: 'absolute', left: 0, right: 0, alignItems: 'center', gap: Spacing['3'] },
  hold: { width: RING, height: RING, borderRadius: Radius.full, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', left: 0, top: 0 },
  holdLabel: Type.line.medium.base,
});
