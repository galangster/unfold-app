import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { runOnJS, useAnimatedReaction, useAnimatedStyle, useDerivedValue, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { LightField, channels } from '@/components/light/LightField';
import { useFlow } from '@/components/light/useFlow';
import { CaretLeftIcon, CaretRightIcon } from '@/components/icons';
import { AppText as Text } from '@/components/ui/AppText';
import { Glowing, LightMove } from '@/constants/light';
import { LightPool } from '@/components/light/LightPool';
import { ACCENT_THEMES, LightColors } from '@/constants/colors';
import { beat } from '@/constants/animations';
import { Radius } from '@/constants/radius';
import { IconSize, IconWeight, Page, Size, Spacing } from '@/constants/spacing';
import { TextCap, Type } from '@/constants/typography';
import { Arrive, Leave } from '@/lib/arrive';
import { labelReference } from '@/lib/bible-translations';
import { Touch } from '@/lib/haptics';
import { chapterOf, verseList, type PoetryExperience } from '@/lib/method-experience';
import { FixedTheme, useTheme } from '@/lib/theme';
import { MethodEnd, MethodTop, useStage, type MethodScreenProps } from './MethodChrome';
import { AtNight } from './kit/MethodFrame';
import { fieldEffect } from './method-shaders';

/** Where the edge of morning waits for a finger, as a share of the width. */
const WAITS = 0.86;
/** Wider than any phone: the lines go up a size. */
const ROOMY = 440;
const KNOB = Size.action;
const KNOB_LIGHT = 200;
/** Less night than this is still morning, as a share of the width. */
const EDGE = 0.04;
/** A flick this fast carries on to the side it was going (points a second). */
const FLICK = 500;

type Props = MethodScreenProps & { experience: PoetryExperience; reference: string };

/**
 * A psalm's lines come in pairs, and the second answers the first. Here the
 * first lines are night and the second are morning, in the same places on the
 * page, and the reader draws one over the other.
 */
export function PoetryScreen(props: Props) {
  return (
    <AtNight>
      <Psalm {...props} />
    </AtNight>
  );
}

function Psalm({ experience, reference, ...screen }: Props) {
  const { colors } = useTheme();
  const { still } = screen;
  const stage = useStage();
  const { width, height } = stage;
  const { left, right } = useSafeAreaInsets();
  const whole = width + left + right;
  const seconds = useFlow(still);
  const { pairs, translation, after } = experience;
  /** Where night ends, as a share of the width. */
  const split = useSharedValue(still ? WAITS : (width + right) / width + 0.1);
  const from = useSharedValue(0);
  const [risen, setRisen] = useState(false);
  const [moved, setMoved] = useState(false);
  // Both halves give a pair the room its longer line needs, so the lines answer each other in place.
  const [tall, setTall] = useState<Record<number, number>>({});
  const measure = useCallback((index: number) => (event: LayoutChangeEvent) => {
    const h = Math.ceil(event.nativeEvent.layout.height);
    setTall((all) => ((all[index] ?? 0) >= h ? all : { ...all, [index]: h }));
  }, []);

  useEffect(() => {
    if (!still) split.value = withDelay(beat(3), withTiming(WAITS, LightMove.rise));
  }, [split, still]);

  const arrive = useCallback((morning: boolean) => {
    if (morning) Touch.success();
    setRisen(morning);
  }, []);
  const settle = useCallback((to: number) => {
    split.value = still ? to : withTiming(to, LightMove.gather);
    arrive(to === 0);
  }, [arrive, split, still]);

  // The morning's own words and buttons go as soon as night is drawn back over them.
  useAnimatedReaction(() => split.value > EDGE, (night, before) => {
    if (night && before === false) runOnJS(setRisen)(false);
  });

  const drag = useMemo(() => Gesture.Pan()
    .activeOffsetX([-6, 6])
    .failOffsetY([-16, 16])
    .onStart(() => {
      from.value = split.value;
      runOnJS(setMoved)(true);
      // Caught on its way across, it is not morning yet.
      if (split.value > EDGE) runOnJS(setRisen)(false);
    })
    .onUpdate((event) => {
      split.value = Math.min(1, Math.max(0, from.value + event.translationX / width));
    })
    .onEnd((event, done) => {
      // Taken away by the system, it stays where it was, unless morning was there already.
      const toNight = done && event.velocityX > FLICK;
      const on = !toNight && (split.value <= EDGE || (done && (event.velocityX < -FLICK || split.value < 0.4)));
      runOnJS(settle)(on ? 0 : toNight || split.value > WAITS ? WAITS : split.value);
    }), [from, settle, split, width]);
  // A tap does it too, for Voice Control, Switch Control and anyone who would rather not drag.
  const tap = useMemo(() => Gesture.Tap().onEnd((_event, done) => { if (done) runOnJS(settle)(0); }), [settle]);

  const inks = useMemo(() => {
    const pair = ACCENT_THEMES.find((theme) => theme.dark === colors.accent);
    return {
      u_paperTone: channels(LightColors.background),
      u_gold: channels(colors.accent),
      u_deep: channels(pair?.light ?? LightColors.accent),
    };
  }, [colors.accent]);
  const crest = height * 0.72;
  const uniforms = useDerivedValue(() => ({
    ...inks,
    // The strips beside the page belong to whichever side they are on.
    u_split: split.value * width + left * Math.min(1, split.value / EDGE),
    u_morning: 1 - Math.min(1, split.value),
    u_top: crest,
  }), [crest, inks, left, width]);

  // Two whole pages, each cut at the edge. Only transforms move, so nothing is laid out again.
  const nightCut = useAnimatedStyle(() => ({ transform: [{ translateX: (split.value - 1) * width }] }), [width]);
  const nightPage = useAnimatedStyle(() => ({ transform: [{ translateX: (1 - split.value) * width }] }), [width]);
  const dayCut = useAnimatedStyle(() => ({ transform: [{ translateX: split.value * width }] }), [width]);
  const dayPage = useAnimatedStyle(() => ({ transform: [{ translateX: -split.value * width }] }), [width]);
  const knob = useAnimatedStyle(() => ({
    opacity: Math.min(1, split.value * 12),
    transform: [{ translateX: split.value * width - KNOB / 2 }],
  }), [width]);

  const again = () => {
    setRisen(false);
    split.value = still ? WAITS : withTiming(WAITS, LightMove.travel);
  };

  const verses = labelReference(verseList(chapterOf(reference), pairs.map((pair) => pair.verse)), translation);
  const cue = risen ? after : moved ? 'Every dark line has an answer.' : 'Slide the morning across.';
  const half = (morning: boolean) => {
    const seen = risen === morning;
    return (
      <View style={{ width, height }} accessibilityElementsHidden={!seen} importantForAccessibility={seen ? 'auto' : 'no-hide-descendants'}>
        <Half pairs={pairs.map((pair) => (morning ? pair.morning : pair.night))} answers={morning && risen ? pairs.map((pair) => pair.night) : null} still={still} tall={tall} onMeasure={measure} reference={verses} top={stage.top + (stage.short ? Spacing['20'] : Spacing['24'])} gap={stage.short ? Spacing['10'] : Spacing['14']} column={stage.column} />
        <MethodTop {...screen} cue={cue} unseen={!seen} toEdges />
      </View>
    );
  };

  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]} testID="poetry-screen">
      <StatusBar style={risen ? 'dark' : 'light'} />
      <View pointerEvents="none" style={[styles.sky, { left: -left }]}><LightField effect={fieldEffect('horizon')} width={whole} height={height} seconds={seconds} uniforms={uniforms} /></View>
      <GestureDetector gesture={drag}>
        <View style={styles.fill} collapsable={false}>
          <Animated.View style={[styles.cut, { width, height }, nightCut]}>
            <Animated.View style={nightPage}>{half(false)}</Animated.View>
          </Animated.View>
          <Animated.View style={[styles.cut, { width, height }, dayCut]}>
            <Animated.View style={dayPage}><FixedTheme scheme="light">{half(true)}</FixedTheme></Animated.View>
          </Animated.View>
          <GestureDetector gesture={tap}>
            <Animated.View
              style={[styles.knob, { top: crest - KNOB / 2 }, knob]}
              pointerEvents={risen ? 'none' : 'auto'}
              accessible={!risen}
              accessibilityElementsHidden={risen}
              importantForAccessibility={risen ? 'no-hide-descendants' : 'yes'}
              accessibilityRole="button"
              accessibilityLabel="Morning"
              accessibilityHint="Draws the morning across, and shows the line that answers each one"
              accessibilityActions={[{ name: 'activate' }]}
              onAccessibilityAction={() => settle(0)}
              onAccessibilityTap={() => settle(0)}
              testID="poetry-knob"
            >
              <View style={styles.light} pointerEvents="none"><LightPool width={KNOB_LIGHT} color={colors.accent} strength={Glowing.sun.light} /></View>
              <View style={[styles.disc, { backgroundColor: LightColors.background }]}>
                <CaretLeftIcon size={IconSize.md} color={LightColors.text} weight={IconWeight.small} />
                <CaretRightIcon size={IconSize.md} color={LightColors.text} weight={IconWeight.small} />
              </View>
            </Animated.View>
          </GestureDetector>
        </View>
      </GestureDetector>
      {risen ? <FixedTheme scheme="light"><MethodEnd onGoOn={screen.onClose} onAgain={again} still={still} /></FixedTheme> : null}
    </View>
  );
}

/** One side of the psalm. */
function Half({ pairs, answers, still, tall, onMeasure, reference, top, gap, column }: {
  pairs: string[];
  /** Once the morning is here, the night line each of these answers, small above it. */
  answers: string[] | null;
  still: boolean;
  tall: Record<number, number>;
  onMeasure: (index: number) => (event: LayoutChangeEvent) => void;
  reference: string;
  top: number;
  gap: number;
  column: number;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.lines, { paddingTop: top }]} pointerEvents="none">
      <View style={{ width: column }}>
        {pairs.map((line, index) => (
          <View key={index} style={{ minHeight: tall[index], marginBottom: gap }}>
            {answers ? (
              <Animated.View entering={still ? undefined : Arrive.linger(beat(2 + index))} exiting={still ? undefined : Leave.quick()} style={styles.answered}>
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={TextCap.label} style={[styles.answeredLine, { color: colors.textMuted }]}>{answers[index]}</Text>
              </Animated.View>
            ) : null}
            <Text onLayout={onMeasure(index)} maxFontSizeMultiplier={TextCap.display} style={[column > ROOMY ? styles.lineRoomy : styles.line, { color: colors.text }]}>{line}</Text>
          </View>
        ))}
        <Text style={[styles.reference, { color: colors.textMuted }]}>{reference}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sky: { position: 'absolute', top: 0 },
  fill: { flex: 1 },
  cut: { position: 'absolute', left: 0, top: 0, overflow: 'hidden' },
  lines: { alignItems: 'center', paddingHorizontal: Page.gutter },
  line: Type.block.title.headline,
  lineRoomy: Type.block.title.hero,
  answered: { position: 'absolute', left: 0, right: 0, bottom: '100%' },
  answeredLine: Type.block.title.xl,
  reference: Type.block.text.sm,
  knob: { position: 'absolute', left: 0, width: KNOB, height: KNOB },
  light: { position: 'absolute', left: (KNOB - KNOB_LIGHT) / 2, top: (KNOB - KNOB_LIGHT) / 2 },
  disc: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing['1'], borderRadius: Radius.full },
});
