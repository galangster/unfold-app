import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, BackHandler, StyleSheet, View, useWindowDimensions } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useIsFocused } from 'expo-router/react-navigation';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Unveil } from '@/components/light/Unveil';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
import { Narrative } from '@/constants/animations';
import { Layer, Measure, Page, Reach, Size, Spacing } from '@/constants/spacing';
import { TextCap, Type } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useAppForegrounded } from '@/hooks/useAppForegrounded';
import { useLowPowerMode } from '@/hooks/useLowPowerMode';
import { useScreenReaderEnabled } from '@/hooks/useScreenReaderEnabled';
import { Touch } from '@/lib/haptics';
import { useUnfoldStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { endWelcome, noteHere, useWelcomeBack, WELCOMES, type WelcomeShown } from '@/lib/welcome-back';
import { startWelcomeSound, type WelcomeSound } from '@/lib/welcome-sound';
import { calm, coverOf, greetingOf, toldOf, verseOf, type WelcomeAnswer, type WelcomePlace } from './welcome-touch';
import { useWelcomeScene } from './useWelcomeScene';
import { WelcomeScene } from './WelcomeScene';

/** What the greeting and the first lines of the verse may use, from the top. A short page has them beside Skip, so its sky stays free. */
const WORDS = { roomy: { from: Spacing['16'], to: 190 }, short: { from: Spacing['3'], to: 124 } } as const;
const SHORT = 700;
const SKIP_WIDTH = Size.touch;

/**
 * The welcome after days away. It lies over Today and the lamp, and ends on
 * Today's own horizon and stars, so what the reader brought home is still there.
 * Today says when it may begin (`useWelcomeOnToday`).
 */
export function WelcomeBack() {
  const shown = useWelcomeBack((state) => state.shown);
  // Android may keep a second set of tabs under this one.
  const focused = useIsFocused();
  useEffect(() => {
    const here = () => noteHere(useUnfoldStore.getState().streakLastReadDate);
    // The system may start the app where nobody sees it. That is no visit.
    let front = AppState.currentState !== 'background';
    if (front) here();
    const subscription = AppState.addEventListener('change', (state) => {
      // Leaving counts too: it may be past midnight by then.
      if (front || state === 'active') here();
      front = state === 'active';
    });
    return () => subscription.remove();
  }, []);
  return shown && focused ? <Scene {...shown} /> : null;
}

/** The sound of one welcome, while the app is in front. */
function useWelcomeSound(welcome: WelcomeShown['welcome'], active: boolean) {
  const sound = useRef<WelcomeSound | null>(null);
  const opened = useRef(false);
  const skipped = useRef(false);
  useEffect(() => {
    // Back from another app after it has opened: that sound has been heard.
    if (!active || opened.current) return;
    const started = startWelcomeSound(welcome);
    sound.current = started;
    return () => {
      sound.current = null;
      started.leave(skipped.current);
    };
  }, [active, welcome]);
  return { sound, opened, skipped };
}

function Scene({ welcome, gone, name, place: at }: WelcomeShown) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const { width, height } = at;
  const { reducedMotion } = useAccessibleAnimation();
  const screenReader = useScreenReaderEnabled();
  const active = useAppForegrounded();
  const saving = useLowPowerMode();
  const [still] = useState(reducedMotion);
  const [leaving, setLeaving] = useState(false);
  const [met, setMet] = useState(false);
  const { sound, opened, skipped } = useWelcomeSound(welcome, active);
  const { ask, verse, from } = WELCOMES[welcome];

  // Folded or turned, Today stands elsewhere. With a screen reader, or motion switched off meanwhile, Today says it all in words.
  const moved = window.width !== width || window.height !== height;
  const unwanted = moved || screenReader || (reducedMotion && !still);
  useEffect(() => { if (unwanted) endWelcome(); }, [unwanted]);

  const holding = useRef(false);
  const letGo = useCallback(() => {
    if (holding.current) Touch.letGo();
    holding.current = false;
  }, []);
  useEffect(() => {
    if (!active) letGo();
    return letGo;
  }, [active, letGo]);

  const onAnswers = useCallback((answers: WelcomeAnswer[]) => {
    for (const answer of answers) {
      if ('felt' in answer) {
        if (answer.felt === 'tick') Touch.notch(answer.share);
        else if (answer.felt === 'soft') Touch.soft();
        else Touch.blooms();
      } else if ('heard' in answer) {
        if (answer.heard === 'open') opened.current = true;
        sound.current?.play(answer.heard, answer.at);
      } else if ('share' in answer) {
        sound.current?.follow(answer.share);
        if (answer.held) {
          holding.current = true;
          Touch.hold(answer.share);
        } else letGo();
      } else if (answer.phase === 'met') {
        letGo();
        setMet(true);
      } else if (answer.phase === 'home') {
        letGo();
        setLeaving(true);
      } else endWelcome();
    }
  }, [letGo, opened, sound]);

  const place = useSharedValue<WelcomePlace>(at);
  const { state, flow, gesture, skip } = useWelcomeScene({ welcome, gone, place, still, active, flows: !still && saving !== true, onAnswers });
  const onSkip = useCallback(() => {
    // After the verse there is nothing left to cut short, its sound included.
    skipped.current = !met;
    Touch.tap();
    skip();
  }, [met, skip, skipped]);
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => { onSkip(); return true; });
    return () => back.remove();
  }, [onSkip]);

  const cover = useAnimatedStyle(() => ({ opacity: coverOf(state.value) }));
  const greeting = useAnimatedStyle(() => ({ opacity: greetingOf(state.value) }));
  const asking = useAnimatedStyle(() => {
    const s = state.value;
    return { opacity: s.still ? 0 : calm(toldOf(s) * 2 - 0.9) * (1 - calm(s.shown * 4)) };
  });
  const said = useAnimatedStyle(() => ({ opacity: verseOf(state.value) }));

  const short = height < SHORT;
  const room = short ? WORDS.short : WORDS.roomy;
  const words = [styles.words, { top: insets.top + room.from, paddingLeft: insets.left + Page.gutter, paddingRight: insets.right + Page.gutter + (short ? SKIP_WIDTH : 0) }];
  return (
    <Animated.View
      testID="welcome-back"
      pointerEvents={leaving ? 'none' : 'auto'}
      accessibilityViewIsModal
      onAccessibilityEscape={onSkip}
      style={[StyleSheet.absoluteFill, styles.page, { backgroundColor: colors.background }, cover]}
    >
      <GestureDetector gesture={gesture}>
        <View collapsable={false} style={StyleSheet.absoluteFill} testID="welcome-scene">
          <WelcomeScene welcome={welcome} width={width} height={height} state={state} flow={flow} place={place} words={insets.top + room.to} />
        </View>
      </GestureDetector>
      <Animated.View pointerEvents="none" style={[words, greeting]}>
        <Unveil
          text={name ? `Welcome back, ${name}.` : 'Welcome back.'}
          after={Narrative.settle}
          style={[styles.greeting, { color: colors.text }]}
          containerStyle={styles.start}
          maxFontSizeMultiplier={TextCap.display}
        />
        <Animated.View style={asking}>
          <Text style={[styles.small, { color: colors.textMuted }]}>{ask}</Text>
        </Animated.View>
      </Animated.View>
      {met ? (
        <Animated.View pointerEvents="none" style={[words, said]}>
          <Text style={[styles.verse, { color: colors.text }]} maxFontSizeMultiplier={TextCap.display}>{verse}</Text>
          <Text style={[styles.small, { color: colors.textMuted }]}>{from}</Text>
        </Animated.View>
      ) : null}
      <Animated.View style={[styles.skip, { top: insets.top + Spacing['1'], right: insets.right + Spacing['3'] }, greeting]}>
        <PressFade onPress={onSkip} disabled={met || leaving} hitSlop={Reach.close} accessibilityRole="button" accessibilityLabel="Skip to Today" style={styles.skipTouch}>
          <Text style={[styles.skipWord, { color: colors.textMuted }]}>Skip</Text>
        </PressFade>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  page: { zIndex: Layer.float },
  words: { position: 'absolute', left: 0, right: 0, maxWidth: Measure.card + Page.gutter * 2 },
  start: { justifyContent: 'flex-start' },
  greeting: { ...Type.block.title['4xl'], textAlign: 'left' },
  verse: { ...Type.read.title['2xl'] },
  small: { ...Type.block.text.base, marginTop: Spacing['2'] },
  skip: { position: 'absolute' },
  skipTouch: { minHeight: Size.touch, minWidth: Size.touch, paddingHorizontal: Spacing['3'], alignItems: 'center', justifyContent: 'center' },
  skipWord: { ...Type.line.medium.subhead },
});
