import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Modal, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { PressFade } from '@/components/ui/PressFade';
import type { CompletionCelebrationProps } from '@/components/CompletionCelebration';
import { DayFinish } from '@/components/light/DayFinish';
import { calmly, share } from '@/components/light/sunrise';
import { useRipples } from '@/components/light/useRipples';
import { Unveil } from '@/components/light/Unveil';
import { Duration, Ease, Narrative } from '@/constants/animations';
import { completionCopy, completionVariation } from '@/constants/daily-copy';
import { Daybreak } from '@/constants/light';
import { Measure, Page, PressOpacity, Spacing } from '@/constants/spacing';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useFinishSound } from '@/hooks/useFinishSound';
import { copySeed } from '@/lib/copy-variation';
import { formatSeriesCompletionSummary } from '@/lib/series-completion-summary';
import { answersTouch, landFor } from '@/lib/day-lands';
import { skyFigureFor } from '@/lib/sky-figures';
import { useScreenReaderEnabled } from '@/hooks/useScreenReaderEnabled';
import { useTabBarContentHeight } from '@/hooks/useSideRail';
import { useTheme } from '@/lib/theme';
import { readSkyFrame, skyHeight } from '@/lib/today-sky-frame';
import { smartQuotes } from '@/lib/smart-quotes';
import { TextCap, Type, Typography } from '@/constants/typography';

export interface FinishSky {
  /** The series, which decides the picture. */
  seriesId: string;
  /** When it was made, which decides how many pictures there were to choose from. */
  begun?: string;
  /** The day just read, from 1. */
  day: number;
  /** One for each day of the series, with this one. */
  kept: readonly boolean[];
  /** Days in a row, with this one. */
  streak: number;
  /** What waits for the reader next: "Tomorrow", and the title of that day. */
  ahead?: { label: string; title: string } | null;
}

/** Today's header, where Today has not been seen yet. */
const HEADER = 62;
/** The sky keeps to this much of the page, so the words always have a place. */
const MOST_OF_PAGE = 0.62;
/** What a line, what waits next and the two ways on take under the sky. */
const WORDS_AND_WAYS = 340;
const WORDS_ARRIVE = 1200;
const ACTIONS_FROM = Daybreak.words + 1200;

/**
 * The end of a day. It opens on Today's own sky, so the sun that waited there
 * is the one that comes up, and the star it becomes is still in its place when
 * the reader is back on Today. A tap goes straight to the end of it.
 */
export function SkyFinish({
  onDismiss, type, title, message, detail, ordinal = 0, seriesReflectionSummary, week, nextStep, sky,
}: CompletionCelebrationProps & { sky: FinishSky }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { reducedMotion } = useAccessibleAnimation();
  const { width, height } = useWindowDimensions();
  const tabs = useTabBarContentHeight();
  const screenReader = useScreenReaderEnabled();
  const clock = useSharedValue(0);
  const cover = useSharedValue(reducedMotion ? 1 : 0);
  /** After a tap to the end, everything still to come comes up together. */
  const here = useSharedValue(reducedMotion ? 1 : 0);
  const [spoken, setSpoken] = useState(reducedMotion);
  // The buttons can be pressed from the moment they can be seen.
  const [ready, setReady] = useState(reducedMotion);
  const [settled, setSettled] = useState(reducedMotion);
  const [skipped, setSkipped] = useState(reducedMotion);
  // VoiceOver can't read a page that has not come up yet, so it opens on the end of the scene.
  // Once there it stays there, also when the screen reader or Reduce Motion is turned off.
  if (screenReader && !skipped && !settled) setSkipped(true);
  // Reduce Motion can also be turned on, or found out about, once the page is open.
  if (reducedMotion && !(skipped && ready && spoken && settled)) {
    setSkipped(true);
    setReady(true);
    setSpoken(true);
    setSettled(true);
  }
  const land = landFor(sky.seriesId, sky.day);
  useFinishSound(land, skipped);
  const { touches, listen } = useRipples();
  const leaving = useRef(false);
  const run = (action: () => void) => {
    if (leaving.current) return;
    leaving.current = true;
    action();
  };
  const last = type === 'series';
  // A series can end with an earlier day still unread. Its picture is told only when it is whole,
  // and a day that syncs in during the scene does not start it again.
  const [whole] = useState(() => last && sky.kept.every(Boolean));
  const figure = skyFigureFor(sky.seriesId, sky.begun);

  const seen = readSkyFrame({ width, height });
  const sceneHeight = Math.min(
    seen?.height ?? skyHeight(height - insets.top - insets.bottom - HEADER - tabs),
    height * MOST_OF_PAGE,
  );
  // Today may have been scrolled when it was last measured.
  const top = seen ? Math.max(insets.top, Math.min(seen.y, insets.top + HEADER * 2)) : insets.top + HEADER;
  // Where a rail takes one side, Today's sky stands over the words and not over the middle of
  // the window. The scene does too, and is wide enough to still reach both edges.
  const aside = insets.left - insets.right;
  const frame = { x: Math.min(aside, 0), y: top, width: width + Math.abs(aside), height: sceneHeight };
  const column = width - insets.left - insets.right;
  // On a short page, such as the closed Duo or a small iPhone, the main button still has to come up whole.
  const snug = height - top - sceneHeight < WORDS_AND_WAYS;

  useEffect(() => {
    if (!reducedMotion) cover.value = withTiming(1, { duration: Narrative.linger, easing: Ease.loop });
  }, [cover, reducedMotion]);

  useEffect(() => {
    if (skipped) here.value = reducedMotion ? 1 : withTiming(1, { duration: Narrative.linger, easing: Ease.loop });
  }, [here, reducedMotion, skipped]);

  const skip = () => { if (!settled) setSkipped(true); };

  useEffect(() => {
    if (ready) return;
    const timer = setTimeout(() => setReady(true), skipped ? Duration.slow : ACTIONS_FROM);
    return () => clearTimeout(timer);
  }, [skipped, ready]);

  // The words are lit one after another from the moment they come up.
  useEffect(() => {
    if (spoken) return;
    const timer = setTimeout(() => setSpoken(true), skipped ? 0 : Daybreak.words);
    return () => clearTimeout(timer);
  }, [skipped, spoken]);

  // The sky holds still once the sun has reached its place, or the whole picture is lit.
  useEffect(() => {
    if (settled) return;
    const timer = setTimeout(() => setSettled(true), skipped ? Duration.slow : whole ? Daybreak.pictured : Daybreak.lands);
    return () => clearTimeout(timer);
  }, [skipped, settled, whole]);

  // VoiceOver starts on the headline, once it is there to be read.
  const headline = useRef<View>(null);
  useEffect(() => {
    if (!screenReader || !settled) return;
    const timer = setTimeout(() => {
      if (headline.current) AccessibilityInfo.sendAccessibilityEvent(headline.current, 'focus');
    }, Duration.fast);
    return () => clearTimeout(timer);
  }, [screenReader, settled]);

  const copy = useMemo(() => completionCopy(type, completionVariation(copySeed(), ordinal)), [type, ordinal]);
  const finished = title ?? copy.title;
  const carried = last || week ? '' : message?.trim() ?? '';
  const line = smartQuotes(week?.title ?? (carried || finished));
  const tally = sky.streak > 1 ? `${sky.streak} days in a row.` : null;
  const under = last
    ? null
    : week?.line ?? [carried ? finished : null, tally].filter(Boolean).join(' ');
  const summary = last ? formatSeriesCompletionSummary(seriesReflectionSummary) : null;

  const coverStyle = useAnimatedStyle(() => ({ opacity: cover.value, backgroundColor: colors.background }));
  const wordsStyle = useAnimatedStyle(() => ({
    opacity: Math.max(here.value, calmly(share(clock.value, Daybreak.words, Daybreak.words + WORDS_ARRIVE))),
  }));
  const actionsStyle = useAnimatedStyle(() => ({
    opacity: Math.max(here.value, calmly(share(clock.value, ACTIONS_FROM, ACTIONS_FROM + WORDS_ARRIVE))),
  }));
  // What comes next waits until the star is in its place.
  const nextStyle = useAnimatedStyle(() => ({
    opacity: Math.max(here.value, calmly(share(clock.value, Daybreak.lands, Daybreak.over))),
  }));
  const small = [styles.small, { color: colors.textMuted }];

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={() => run(onDismiss)}>
      <Animated.View style={[styles.page, coverStyle]} accessibilityViewIsModal onAccessibilityEscape={() => run(onDismiss)}>
        <ScrollView style={styles.page} contentContainerStyle={styles.content} alwaysBounceVertical={false}>
          <PressFade surface activeOpacity={PressOpacity.none} testID="finish-page" accessible={false} style={styles.page} onPress={skip}>
            <DayFinish frame={frame} column={column} figure={figure} land={land} kept={sky.kept} day={sky.day - 1} last={whole} clock={clock} hurried={skipped} settled={settled} touches={touches} />
            <View style={[styles.words, { paddingTop: frame.y + frame.height, paddingLeft: insets.left + Page.gutter, paddingRight: insets.right + Page.gutter }]}>
              <Animated.View style={[styles.lane, wordsStyle]}>
                <View ref={headline} collapsable={false} accessible accessibilityRole="header" accessibilityLabel={line}>
                  <Unveil text={line} playKey={spoken ? 'lit' : 'waiting'} style={[styles.line, { color: colors.text }]} containerStyle={styles.lineLane} numberOfLines={5} maxFontSizeMultiplier={TextCap.display} />
                </View>
                {under ? <Text style={small} accessibilityLabel={week?.spokenLine}>{under}</Text> : null}
                {detail ? <Text style={small}>{detail}</Text> : null}
              </Animated.View>
              <Animated.View style={[styles.lane, nextStyle]}>
                {whole ? (
                  <View accessible style={[styles.next, snug && styles.nextSnug]}>
                    <Text style={small}>{sky.kept.length === 1 ? 'Your day drew' : 'Your days drew'}</Text>
                    <Text style={[styles.nextTitle, { color: colors.text }]}>{`${figure.name}.`}</Text>
                    <Text style={small}>{figure.reference}</Text>
                  </View>
                ) : nextStep?.title ? (
                  <View style={[styles.next, snug && styles.nextSnug]}>
                    <Text style={[styles.nextTitle, { color: colors.text }]}>{nextStep.title}</Text>
                  </View>
                ) : sky.ahead ? (
                  <View accessible style={[styles.next, snug && styles.nextSnug]}>
                    <Text style={small}>{sky.ahead.label}</Text>
                    <Text style={[styles.nextTitle, { color: colors.text }]}>{smartQuotes(sky.ahead.title)}</Text>
                  </View>
                ) : null}
                {summary ? <Text style={[styles.summary, { color: colors.textMuted }]}>{summary}</Text> : null}
              </Animated.View>
            </View>
            {/* Once the scene is over the land answers a finger. Before that a tap goes to the end of it. It lies over the empty room above the words. */}
            {settled && answersTouch(land) ? <View testID="finish-touch" style={[styles.touch, { left: frame.x, width: frame.width, height: frame.y + frame.height }]} {...listen} /> : null}
          </PressFade>
          {/* Until the buttons are there, a tap where they will be is still a tap on the page. */}
          <PressFade
            surface
            activeOpacity={PressOpacity.none}
            testID="finish-actions"
            accessible={false}
            disabled={ready}
            onPress={skip}
            style={[styles.actions, snug && styles.actionsSnug, { paddingLeft: insets.left + Page.gutter, paddingRight: insets.right + Page.gutter, paddingBottom: Math.max(insets.bottom, snug ? Spacing['3'] : Spacing['6']) }]}
          >
            <Animated.View pointerEvents={ready ? 'auto' : 'none'} style={[styles.lane, actionsStyle]}>
              {nextStep ? (
                <>
                  <Button fullWidth size="lg" label={nextStep.primaryLabel} onPress={() => run(nextStep.onPrimary)} />
                  <Button fullWidth variant="ghost" quiet label={nextStep.secondaryLabel} onPress={() => run(nextStep.onSecondary)} />
                </>
              ) : (
                <Button fullWidth size="lg" label="Continue" onPress={() => run(onDismiss)} />
              )}
            </Animated.View>
          </PressFade>
        </ScrollView>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: { flexGrow: 1 },
  touch: { position: 'absolute', top: 0 },
  words: { alignItems: 'center' },
  lane: { width: '100%', maxWidth: Measure.card, alignSelf: 'center' },
  // The same sizes Today keeps this line in, so it does not move when the reader is back there.
  line: { ...Type.block.title['2xl'], textAlign: 'center' },
  lineLane: { paddingHorizontal: Spacing['4'] },
  small: { ...Type.block.text.sm, textAlign: 'center', marginTop: Spacing['3'] },
  next: { marginTop: Spacing['5'], alignItems: 'center' },
  nextTitle: { ...Type.block.title.lg, textAlign: 'center', marginTop: Spacing['1'] },
  summary: { ...Typography.bodyMd, textAlign: 'center', marginTop: Spacing['5'] },
  actions: { paddingTop: Spacing['8'] },
  nextSnug: { marginTop: Spacing['3'] },
  actionsSnug: { paddingTop: Spacing['3'] },
});
