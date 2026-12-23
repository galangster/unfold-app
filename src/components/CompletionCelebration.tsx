import { useEffect, useMemo, useRef } from 'react';
import { AccessibilityInfo, AppState, View, TouchableOpacity, Modal, ScrollView } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withDelay,
  withSpring,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { useTheme } from '@/lib/theme';
import { FontFamily, FontSize, Leading, Tracking } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { Spacing, PressOpacity } from '@/constants/spacing';
import { Duration, Ease, Narrative, Spring, beat } from '@/constants/animations';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { EmberSystem } from '@/components/EmberSystem';
import { formatSeriesCompletionSummary } from '@/lib/series-completion-summary';
import { Button } from '@/components/ui/Button';
import { completionCopy, completionVariation } from '@/constants/daily-copy';
import { copySeed } from '@/lib/copy-variation';

// ─── Main component ─────────────────────────────────────────────────────────
interface CompletionCelebrationProps {
  visible: boolean;
  onDismiss: () => void;
  type: 'day' | 'series';
  /** Says plainly what was finished. The week moment still comes first. */
  title?: string;
  message?: string;
  detail?: string;
  /**
   * This completion's place: the readings finished before it, across every
   * series, and past the last overlay this device opened
   * (takeCompletionOrdinal). The reader and the onboarding overlay both take
   * it there. The title and line step once per completion, so two
   * completions in a row never share them, on one day, across midnight, or
   * with a series deleted between them.
   */
  ordinal?: number;
  seriesReflectionSummary?: string;
  /**
   * The restrained week-complete moment of a chaptered series (spec r2
   * section 7). It replaces the drawn day title and line, and keeps every
   * other part of Day Complete, its motion and its Reduce Motion path.
   */
  week?: { title: string; line: string; spokenLine: string } | null;
  /** One sun for each of the seven days around this one. */
  progress?: { first: number; done: boolean[] };
  nextStep?: {
    title?: string;
    detail?: string;
    primaryLabel: string;
    onPrimary: () => void;
    secondaryLabel: string;
    onSecondary: () => void;
  };
}

export function CompletionCelebration({
  visible,
  onDismiss,
  type,
  title: plainTitle,
  message,
  detail,
  ordinal = 0,
  seriesReflectionSummary,
  week,
  progress,
  nextStep,
}: CompletionCelebrationProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { reducedMotion } = useAccessibleAnimation();
  const handledAction = useRef(false);
  useEffect(() => { handledAction.current = false; }, [visible]);
  const runAction = (action: () => void) => {
    if (handledAction.current) return;
    handledAction.current = true;
    action();
  };

  // Drawn for this completion, so every render of one overlay shows the same words.
  const copy = useMemo(() => completionCopy(type, completionVariation(copySeed(), ordinal)), [type, ordinal]);

  // The week moment moves VoiceOver focus to its title once the modal is up.
  const weekTitleRef = useRef<Text>(null);
  const hasWeek = Boolean(week);
  useEffect(() => {
    if (!visible || !hasWeek) return;
    const timer = setTimeout(() => {
      if (weekTitleRef.current) AccessibilityInfo.sendAccessibilityEvent(weekTitleRef.current, 'focus');
    }, 50);
    return () => clearTimeout(timer);
  }, [visible, hasWeek]);

  // Overlay + content animation values
  const overlayOpacity = useSharedValue(0);
  const titleOpacity = useSharedValue(0);
  const titleTranslateY = useSharedValue(18);
  const subtitleOpacity = useSharedValue(0);
  const subtitleTranslateY = useSharedValue(14);
  const hintOpacity = useSharedValue(0);

  useEffect(() => {
    if (!visible || AppState.currentState !== 'active') return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft);
    const secondTap = setTimeout(() => {
      if (AppState.currentState === 'active') {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
    }, 100);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') clearTimeout(secondTap);
    });
    return () => {
      clearTimeout(secondTap);
      subscription.remove();
    };
  }, [visible]);

  useEffect(() => {
    if (visible) {
      if (reducedMotion) {
        overlayOpacity.value = 1;
        titleOpacity.value = 1;
        titleTranslateY.value = 0;
        subtitleOpacity.value = 1;
        subtitleTranslateY.value = 0;
        hintOpacity.value = 1;
        return;
      }

      // Background overlay fade in
      overlayOpacity.value = withTiming(1, { duration: Narrative.settle, easing: Ease.drift });

      // Title rises into view
      titleOpacity.value = withDelay(beat(3), withTiming(1, { duration: Narrative.settle, easing: Ease.drift }));
      titleTranslateY.value = withDelay(beat(3), withSpring(0, Spring.gentle));

      // Subtitle follows
      subtitleOpacity.value = withDelay(beat(4), withTiming(1, { duration: Narrative.settle, easing: Ease.drift }));
      subtitleTranslateY.value = withDelay(beat(4), withSpring(0, Spring.gentle));

      // Dismiss hint appears last
      hintOpacity.value = withDelay(beat(6), withTiming(1, { duration: Narrative.linger, easing: Ease.out }));
    } else {
      overlayOpacity.value = withTiming(0, { duration: Duration.slow, easing: Ease.out });
      titleOpacity.value = withTiming(0, { duration: Duration.normal, easing: Ease.out });
      subtitleOpacity.value = withTiming(0, { duration: Duration.normal, easing: Ease.out });
      hintOpacity.value = 0;
      titleTranslateY.value = 18;
      subtitleTranslateY.value = 14;
    }
  }, [visible, overlayOpacity, titleOpacity, titleTranslateY, subtitleOpacity, subtitleTranslateY, hintOpacity, reducedMotion]);

  const overlayStyle = useAnimatedStyle(() => ({
    opacity: overlayOpacity.value,
    backgroundColor: colors.background,
  }));

  const titleStyle = useAnimatedStyle(() => ({
    opacity: titleOpacity.value,
    transform: [{ translateY: titleTranslateY.value }],
  }));

  const subtitleStyle = useAnimatedStyle(() => ({
    opacity: subtitleOpacity.value,
    transform: [{ translateY: subtitleTranslateY.value }],
  }));

  const hintStyle = useAnimatedStyle(() => ({
    opacity: hintOpacity.value,
  }));

  if (!visible) return null;

  const title = week?.title ?? plainTitle ?? copy.title;
  const subtitle = week?.line ?? (message || copy.message);
  const spokenSubtitle = week?.spokenLine ?? subtitle;
  const seriesSummaryExcerpt = formatSeriesCompletionSummary(seriesReflectionSummary);

  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent onRequestClose={() => runAction(onDismiss)}>
      <Animated.View style={[{ flex: 1 }, overlayStyle]} accessibilityViewIsModal={hasWeek || undefined} onAccessibilityEscape={hasWeek ? () => runAction(onDismiss) : undefined}>
        <EmberSystem variant="celebration" motes active />
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{
          flexGrow: 1,
          paddingTop: Math.max(insets.top, Spacing['8']),
          paddingLeft: insets.left,
          paddingRight: insets.right,
          paddingBottom: Math.max(insets.bottom, Spacing['8']),
        }}>
      <TouchableOpacity
        disabled={!!nextStep}
        accessible={!nextStep && !hasWeek}
        activeOpacity={PressOpacity.none}
        style={{ flexGrow: 1 }}
        onPress={() => runAction(onDismiss)}
        accessibilityRole="button"
        accessibilityLabel={[title, spokenSubtitle, detail, seriesSummaryExcerpt, 'Continue'].filter(Boolean).join('. ')}
        accessibilityHint="Tap anywhere to continue"
      >
          {/* Content — left aligned */}
          <View
            style={{
              flexGrow: 1,
              justifyContent: 'center',
              alignItems: 'flex-start',
              paddingHorizontal: Spacing['8'],
            }}
          >
            {/* Title */}
            <Animated.View style={titleStyle}>
              <Text
                ref={weekTitleRef}
                accessible={week ? true : undefined}
                accessibilityRole={week ? 'header' : undefined}
                style={{
                  fontFamily: FontFamily.display,
                  fontSize: type === 'series' ? FontSize.display : FontSize.display,
                  color: colors.text,
                  textAlign: 'left',
                  lineHeight: type === 'series' ? Leading[48] : Leading[48],
                  letterSpacing: Tracking.display,
                }}
              >
                {title}
              </Text>
            </Animated.View>

            {/* Subtitle */}
            <Animated.View style={[{ marginTop: Spacing['5'] }, subtitleStyle]}>
              <Text
                accessibilityLabel={week?.spokenLine}
                style={{
                  fontFamily: FontFamily.body,
                  fontSize: FontSize.body,
                  color: colors.textMuted,
                  textAlign: 'left',
                  lineHeight: Leading[28],
                }}
              >
                {subtitle}
              </Text>
            </Animated.View>

            {detail ? (
              <Animated.View style={[{ marginTop: Spacing['4'], alignSelf: 'stretch' }, subtitleStyle]}>
                <Text
                  style={{
                    fontFamily: FontFamily.body,
                    fontSize: FontSize.body,
                    color: colors.textMuted,
                    textAlign: 'left',
                    lineHeight: Leading[28],
                  }}
                >
                  {detail}
                </Text>
              </Animated.View>
            ) : null}

            {progress ? (
              <Animated.View
                testID="completion-progress"
                accessible
                accessibilityRole="image"
                accessibilityLabel={`Days ${progress.first} to ${progress.first + progress.done.length - 1}: ${progress.done.filter(Boolean).length} of ${progress.done.length} finished`}
                style={[{ marginTop: Spacing['8'], flexDirection: 'row', gap: Spacing['3'] }, subtitleStyle]}
              >
                {progress.done.map((done, index) => (
                  <View
                    key={index}
                    style={{
                      width: Spacing['4'],
                      height: Spacing['4'],
                      borderRadius: Radius.full,
                      borderWidth: 1.5,
                      borderColor: colors.accent,
                      backgroundColor: done ? colors.accent : undefined,
                    }}
                  />
                ))}
              </Animated.View>
            ) : null}

            {/* Series reflection summary */}
            {type === 'series' && seriesSummaryExcerpt && (
              <Animated.View style={[{ marginTop: Spacing['4'], alignSelf: 'stretch' }, subtitleStyle]}>
                {/* No line clamp. Four lines holds ~170 characters at iPhone
                    widths, but formatSeriesCompletionSummary allows 220, so the
                    clamp re-truncated the reflection mid-word. The overlay is
                    already inside a ScrollView, so long text scrolls instead. */}
                <Text
                  style={{
                    fontFamily: FontFamily.body,
                    fontSize: FontSize.base,
                    lineHeight: Leading[24],
                    color: colors.textMuted,
                    textAlign: 'left',
                  }}
                >
                  {seriesSummaryExcerpt}
                </Text>
              </Animated.View>
            )}
          </View>

          {!nextStep && <Animated.View
            style={[
              {
                paddingTop: Spacing['8'],
                paddingHorizontal: Spacing['6'],
                alignSelf: 'center',
              },
              hintStyle,
            ]}
          >
            {/* The week moment keeps its children reachable, so Continue is its own button. */}
            <Text
              accessibilityRole={hasWeek ? 'button' : undefined}
              accessibilityLabel={hasWeek ? 'Continue' : undefined}
              onPress={hasWeek ? () => runAction(onDismiss) : undefined}
              style={{
                fontFamily: FontFamily.ui,
                fontSize: FontSize.footnote,
                color: colors.textMuted,
              }}
            >
              Tap anywhere to continue
            </Text>
          </Animated.View>}
      </TouchableOpacity>
          {nextStep && (
            <Animated.View style={[{ padding: Spacing['8'], gap: Spacing['4'] }, hintStyle]}>
              {nextStep.title ? <Text accessibilityRole="header" style={{ fontFamily: FontFamily.display, fontSize: FontSize['2xl'], lineHeight: Leading[30], color: colors.text }}>
                {nextStep.title}
              </Text> : null}
              {nextStep.detail ? <Text style={{ fontFamily: FontFamily.body, fontSize: FontSize.base, lineHeight: Leading[26], color: colors.textMuted }}>
                {nextStep.detail}
              </Text> : null}
              <Button fullWidth size="lg" label={nextStep.primaryLabel} onPress={() => runAction(nextStep.onPrimary)} />
              <Button fullWidth variant="ghost" quiet label={nextStep.secondaryLabel} onPress={() => runAction(nextStep.onSecondary)} />
            </Animated.View>
          )}
        </ScrollView>
      </Animated.View>
    </Modal>
  );
}
