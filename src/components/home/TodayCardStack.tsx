import React from 'react';
import { LayoutChangeEvent, NativeSyntheticEvent, Platform, StyleSheet, TextLayoutEventData, TouchableOpacity, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Extrapolation,
  FadeIn,
  FadeOut,
  interpolate,
  runOnJS,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { ArrowRightIcon, XIcon } from '@/components/icons';
import { Duration, Ease } from '@/constants/animations';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { Shadow } from '@/constants/shadows';
import { Spacing, PressOpacity, IconSize } from '@/constants/spacing';
import { alpha } from '@/components/ui';
import { GLASS } from '@/constants/today-surfaces';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useTheme } from '@/lib/theme';
import { buildTodayCardStackModel, type TodayStackCardItem } from '@/lib/today-card-stack';
import {
  getTodayStackSwipeDismissal,
  TODAY_STACK_EXIT_DISTANCE_MULTIPLIER,
  TODAY_STACK_MAX_ROTATION_DEG,
} from '@/lib/today-card-stack-motion';
import type { ColorTheme } from '@/constants/colors';
import { smartQuotes } from '@/lib/smart-quotes';
import { type HighlightKey } from '@/lib/highlight-palette';
import { balanceHeadline } from '@/lib/balance-headline';
import { Typography } from '@/constants/typography';
import { HIGHLIGHT_INK, highlighterStrokeGradientFor, strokeFitFor } from '@/constants/bible-highlight-colors';
import { getBibleHighlightStrokeStyle, type BibleTextLine } from '@/lib/bible-reader-visuals';
import type { BibleHighlightColor } from '@/lib/store';

export interface TodayCardStackAction {
  label: string;
  onPress: () => void;
  accessibilityLabel: string;
  accessibilityHint?: string;
  tone?: 'primary' | 'secondary';
}

export interface TodayCardStackCard extends TodayStackCardItem {
  eyebrow?: string;
  title: string;
  body?: string;
  /**
   * Real-overflow clamp for genuinely variable body copy (e.g. a quoted user
   * highlight). Omit for authored copy so it wraps fully and is never cut
   * mid-clause (de-slop #15).
   */
  bodyNumberOfLines?: number;
  /** A saved highlight quoted above `body`, drawn with the reader's felt-tip stroke. */
  bodyQuote?: { text: string; color: HighlightKey | null };
  actionLabel?: string;
  actions?: TodayCardStackAction[];
  onPress?: () => void;
  onDismiss?: () => void;
  accessibilityLabel: string;
  accessibilityHint?: string;
  dismissAccessibilityLabel?: string;
  dismissAccessibilityHint?: string;
  testID?: string;
}

interface TodayCardStackProps {
  cards: readonly TodayCardStackCard[];
  colors?: ColorTheme;
  maxBackCards?: number;
  testID?: string;
  /** Test/preview override; production should rely on useAccessibleAnimation. */
  reducedMotionOverride?: boolean;
}

const ENTER_DURATION = Duration.normal;
const EXIT_DURATION = Duration.fast;
const SWIPE_EXIT_DURATION = Duration.normal;
const SWIPE_SETTLE_DURATION = Duration.normal;
const BODY_TEXT_MAX_SCALE = 1.26;
const LABEL_TEXT_MAX_SCALE = 1.14;

function StackDismissButton({ card, colors }: { card: TodayCardStackCard; colors: ColorTheme }) {
  if (!card.onDismiss) return null;

  return (
    <TouchableOpacity
      activeOpacity={PressOpacity.default}
      onPress={card.onDismiss}
      accessibilityRole="button"
      accessibilityLabel={card.dismissAccessibilityLabel ?? `Dismiss ${card.title}`}
      accessibilityHint={card.dismissAccessibilityHint ?? 'Hides this optional Today card without deleting its content'}
      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      style={styles.dismissButton}
    >
      <XIcon size={IconSize.md} color={colors.textSubtle} weight="regular" />
    </TouchableOpacity>
  );
}

function TopCardBody({ card, colors }: { card: TodayCardStackCard; colors: ColorTheme }) {
  const { isDark } = useTheme();
  const quoteText = card.bodyQuote?.text;
  const [quoteLines, setQuoteLines] = React.useState<BibleTextLine[]>([]);

  React.useEffect(() => {
    setQuoteLines([]);
  }, [quoteText]);

  const handleQuoteTextLayout = React.useCallback((event: NativeSyntheticEvent<TextLayoutEventData>) => {
    const lines = event.nativeEvent.lines;
    if (!(lines?.length > 0)) return;
    const next = lines.map((line) => ({
      x: line.x,
      y: line.y,
      width: line.width,
      height: line.height,
    }));
    setQuoteLines((current) => {
      if (
        current.length === next.length
        && current.every((line, index) => {
          const other = next[index];
          return line.x === other.x
            && line.y === other.y
            && line.width === other.width
            && line.height === other.height;
        })
      ) {
        return current;
      }
      return next;
    });
  }, []);

  const quoteColor = card.bodyQuote?.color;
  const quoteStrokeKey: BibleHighlightColor = quoteColor && quoteColor in HIGHLIGHT_INK ? quoteColor : 'yellow';
  const quoteStroke = highlighterStrokeGradientFor(quoteStrokeKey, isDark);
  const quoteFontSize = FontSize.base;
  const quoteStrokeFit = strokeFitFor(FontFamily.bodyItalic);

  const body = (
    <View style={styles.content}>
      <Text style={[styles.title, card.onDismiss && styles.titleDismissible, { color: colors.text }]} maxFontSizeMultiplier={BODY_TEXT_MAX_SCALE} numberOfLines={2}>
        {balanceHeadline(smartQuotes(card.title))}
      </Text>

      {card.eyebrow ? (
        <Text style={[styles.cardMeta, { color: colors.textMuted }]} maxFontSizeMultiplier={LABEL_TEXT_MAX_SCALE}>
          {card.eyebrow}
        </Text>
      ) : null}

      {card.bodyQuote ? (
        <View style={{ position: 'relative' }}>
          {quoteLines.map((line, index) => (
            <LinearGradient
              key={index}
              colors={quoteStroke.colors}
              locations={quoteStroke.locations}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0.18 }}
              pointerEvents="none"
              testID="today-quote-stroke-line"
              style={getBibleHighlightStrokeStyle(line, quoteFontSize, quoteStrokeFit)}
            />
          ))}
          <Text
            style={[styles.body, styles.bodyQuote, { color: colors.text }]}
            maxFontSizeMultiplier={BODY_TEXT_MAX_SCALE}
            numberOfLines={card.bodyNumberOfLines}
            onTextLayout={handleQuoteTextLayout}
          >
            {smartQuotes(`“${card.bodyQuote.text}”`)}
          </Text>
        </View>
      ) : null}

      {card.body ? (
        <Text
          style={[styles.body, { color: colors.textMuted }]}
          maxFontSizeMultiplier={BODY_TEXT_MAX_SCALE}
          numberOfLines={card.bodyNumberOfLines}
        >
          {smartQuotes(card.body)}
        </Text>
      ) : null}

      {card.actionLabel ? (
        <View style={[styles.actionPill, { borderColor: alpha(colors.accent, 0.22), backgroundColor: alpha(colors.accent, 0.08) }]}>
          <Text style={[styles.actionText, { color: colors.text }]} maxFontSizeMultiplier={LABEL_TEXT_MAX_SCALE}>
            {card.actionLabel}
          </Text>
          <ArrowRightIcon size={IconSize.sm} color={colors.accent} weight="light" />
        </View>
      ) : null}

      {card.actions?.length ? (
        <View style={styles.actionList}>
          {card.actions.map((action, index) => {
            const isPrimary = (action.tone ?? (index === 0 ? 'primary' : 'secondary')) === 'primary';
            return (
              <TouchableOpacity
                key={`${action.label}-${index}`}
                activeOpacity={PressOpacity.default}
                onPress={action.onPress}
                accessibilityRole="button"
                accessibilityLabel={action.accessibilityLabel}
                accessibilityHint={action.accessibilityHint}
                style={[
                  styles.actionButton,
                  isPrimary ? styles.actionButtonPrimary : styles.actionButtonSecondary,
                  {
                    backgroundColor: isPrimary ? alpha(colors.accent, 0.1) : alpha(colors.text, 0.04),
                    borderColor: isPrimary ? alpha(colors.accent, 0.28) : alpha(colors.text, 0.08),
                  },
                ]}
              >
                <Text style={[styles.actionButtonText, { color: isPrimary ? colors.text : colors.textMuted }]} maxFontSizeMultiplier={LABEL_TEXT_MAX_SCALE}>
                  {action.label}
                </Text>
                {isPrimary ? <ArrowRightIcon size={IconSize.sm} color={colors.accent} weight="light" /> : null}
              </TouchableOpacity>
            );
          })}
        </View>
      ) : null}
    </View>
  );

  if (!card.onPress) {
    return (
      <View accessible accessibilityRole="text" accessibilityLabel={card.accessibilityLabel} accessibilityHint={card.accessibilityHint}>
        {body}
      </View>
    );
  }

  return (
    <TouchableOpacity
      activeOpacity={PressOpacity.default}
      onPress={card.onPress}
      accessibilityRole="button"
      accessibilityLabel={card.accessibilityLabel}
      accessibilityHint={card.accessibilityHint}
      style={styles.pressableBody}
    >
      {body}
    </TouchableOpacity>
  );
}

function commitSwipeDismiss(card: TodayCardStackCard, dismissInFlight: React.MutableRefObject<boolean>) {
  if (!card.onDismiss || dismissInFlight.current) return;

  dismissInFlight.current = true;
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
  card.onDismiss();
}

function BackCardSilhouette({
  index,
  totalCount,
  colors,
  isDark,
  reducedMotion,
  swipeX,
  cardWidth,
}: {
  index: number;
  totalCount: number;
  colors: ColorTheme;
  isDark: boolean;
  reducedMotion: boolean;
  swipeX: SharedValue<number>;
  cardWidth: SharedValue<number>;
}) {
  const depth = index + 1;
  const translateY = reducedMotion ? 0 : depth * 10;
  const scale = reducedMotion ? 1 : 1 - depth * 0.035;
  const opacity = Math.max(0.42, 0.72 - depth * 0.16);
  const fillOpacity = Math.max(isDark ? 0.1 : 0.065, (isDark ? 0.18 : 0.12) - index * 0.035);
  const borderOpacity = Math.max(isDark ? 0.18 : 0.14, (isDark ? 0.34 : 0.26) - index * 0.05);
  const promotedStyle = useAnimatedStyle(() => {
    const width = Math.max(1, cardWidth.value);
    const progress = depth === 1
      ? interpolate(Math.abs(swipeX.value), [0, width * 0.28], [0, 1], Extrapolation.CLAMP)
      : 0;

    return {
      opacity: opacity + (0.9 - opacity) * progress,
      transform: [
        { translateY: translateY - translateY * progress },
        { scale: scale + (1 - scale) * progress },
      ],
    };
  });
  const cardStyle = reducedMotion
    ? { opacity, transform: [{ translateY }, { scale }] }
    : promotedStyle;

  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID={`today-card-stack-back-card-${depth}`}
      style={[
        styles.backCard,
        {
          backgroundColor: alpha(colors.accent, fillOpacity),
          borderColor: alpha(colors.accent, borderOpacity),
          zIndex: totalCount - depth,
        },
        cardStyle,
      ]}
    />
  );
}

export function TodayCardStack({
  cards,
  colors: colorsOverride,
  maxBackCards,
  testID = 'today-card-stack',
  reducedMotionOverride,
}: TodayCardStackProps) {
  const { colors: themeColors, isDark } = useTheme();
  const colors = colorsOverride ?? themeColors;
  const { entering, exiting, reducedMotion: systemReducedMotion } = useAccessibleAnimation();
  const reducedMotion = reducedMotionOverride ?? systemReducedMotion;
  const model = buildTodayCardStackModel(cards, maxBackCards);
  const topCard = model.topCard;
  const swipeX = useSharedValue(0);
  const cardWidth = useSharedValue(320);
  const dismissInFlight = React.useRef(false);

  React.useEffect(() => {
    dismissInFlight.current = false;
    swipeX.value = 0;
  }, [swipeX, topCard?.id]);

  const commitDismiss = React.useCallback(() => {
    if (!topCard) return;
    commitSwipeDismiss(topCard, dismissInFlight);
  }, [topCard]);

  const topCardAnimatedStyle = useAnimatedStyle(() => {
    const width = Math.max(1, cardWidth.value);
    const absX = Math.abs(swipeX.value);
    const rotation = interpolate(
      swipeX.value,
      [-width, 0, width],
      [-TODAY_STACK_MAX_ROTATION_DEG, 0, TODAY_STACK_MAX_ROTATION_DEG],
      Extrapolation.CLAMP,
    );

    return {
      opacity: interpolate(absX, [0, width * 0.28, width * 0.72], [1, 0.96, 0], Extrapolation.CLAMP),
      transform: [
        { translateX: swipeX.value },
        { rotateZ: `${rotation}deg` },
      ],
    };
  });

  const handleTopCardLayout = React.useCallback((event: LayoutChangeEvent) => {
    cardWidth.value = Math.max(1, event.nativeEvent.layout.width);
  }, [cardWidth]);

  const swipeGesture = React.useMemo(
    () => Gesture.Pan()
      .enabled(!reducedMotion && Boolean(topCard?.onDismiss))
      .activeOffsetX([-14, 14])
      .failOffsetY([-12, 12])
      .onBegin(() => {
        swipeX.value = 0;
      })
      .onUpdate((event) => {
        swipeX.value = event.translationX;
      })
      .onEnd((event) => {
        const decision = getTodayStackSwipeDismissal(
          event.translationX,
          event.translationY,
          event.velocityX,
          cardWidth.value,
          reducedMotion,
        );

        if (decision.shouldDismiss) {
          const exitX = decision.direction * cardWidth.value * TODAY_STACK_EXIT_DISTANCE_MULTIPLIER;
          swipeX.value = withTiming(exitX, { duration: SWIPE_EXIT_DURATION, easing: Ease.out }, (finished) => {
            if (finished) {
              runOnJS(commitDismiss)();
            }
          });
          return;
        }

        swipeX.value = withTiming(0, { duration: SWIPE_SETTLE_DURATION, easing: Ease.out });
      })
      .onFinalize((_event, success) => {
        if (!success) {
          swipeX.value = withTiming(0, { duration: SWIPE_SETTLE_DURATION, easing: Ease.out });
        }
      }),
    [cardWidth, commitDismiss, reducedMotion, swipeX, topCard?.onDismiss],
  );

  if (!topCard) return null;

  const enteringAnimation = reducedMotion ? undefined : entering(FadeIn.duration(ENTER_DURATION).easing(Ease.out));
  const exitingAnimation = reducedMotion ? undefined : exiting(FadeOut.duration(EXIT_DURATION).easing(Ease.out));
  const glassMode = isDark ? 'dark' : 'light';
  const topCardContent = (
    <Animated.View
      onLayout={handleTopCardLayout}
      testID={topCard.testID ?? 'today-card-stack-top-card'}
      style={[
        styles.topCard,
        {
          backgroundColor: Platform.OS === 'ios'
            ? alpha(colors.backgroundElevated, GLASS.tintAlpha[glassMode])
            : alpha(colors.backgroundElevated, GLASS.androidTintAlpha),
          borderColor: alpha(colors.text, GLASS.borderAlpha[glassMode]),
          shadowColor: colors.accent,
          zIndex: model.totalCount + 1,
        },
        reducedMotion ? null : topCardAnimatedStyle,
      ]}
    >
      {Platform.OS === 'ios' ? (
        // Own glass markup: this top card is an Animated.View driven by
        // gestures, shadow, and z-index, so it cannot use GlassSurface.
        <BlurView
          pointerEvents="none"
          intensity={GLASS.blurIntensity[glassMode]}
          tint={glassMode}
          style={[StyleSheet.absoluteFill, styles.cardBlur]}
          testID="today-card-stack-glass-blur"
        />
      ) : null}

      <TopCardBody card={topCard} colors={colors} />
      <StackDismissButton card={topCard} colors={colors} />
    </Animated.View>
  );

  return (
    <Animated.View
      entering={enteringAnimation}
      exiting={exitingAnimation}
      style={styles.outer}
      testID={testID}
      accessibilityLabel="Today card stack"
    >
      <View style={styles.stackStage} testID="today-card-stack-stage">
        {model.backCards.map((card, index) => (
          <BackCardSilhouette
            key={card.id}
            index={index}
            totalCount={model.totalCount}
            colors={colors}
            isDark={isDark}
            reducedMotion={reducedMotion}
            swipeX={swipeX}
            cardWidth={cardWidth}
          />
        ))}

        {reducedMotion || !topCard.onDismiss ? topCardContent : (
          <GestureDetector gesture={swipeGesture}>{topCardContent}</GestureDetector>
        )}

        {model.totalCount > 1 ? (
          <Text
            style={[styles.moreCountLabel, { color: colors.textMuted }]}
            maxFontSizeMultiplier={LABEL_TEXT_MAX_SCALE}
            accessibilityElementsHidden
            importantForAccessibility="no"
          >
            +{model.totalCount - 1} more
          </Text>
        ) : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  outer: {
    paddingHorizontal: Spacing['6'],
  },
  stackStage: {
    minHeight: 176,
    paddingBottom: Spacing['5'],
    position: 'relative',
  },
  topCard: {
    borderRadius: Radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
    minHeight: 150,
    overflow: 'hidden',
    paddingHorizontal: Spacing['4'],
    paddingVertical: Spacing['4'],
    position: 'relative',
    ...Shadow.md,
  },
  cardBlur: {
    borderRadius: Radius.xl,
    overflow: 'hidden',
  },
  backCard: {
    ...StyleSheet.absoluteFill,
    borderRadius: Radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
    minHeight: 150,
    top: Spacing['3'],
  },
  pressableBody: {
    borderRadius: Radius.lg,
  },
  content: {
    gap: Spacing['2.5'],
    paddingTop: Spacing['2'],
  },
  titleDismissible: {
    paddingRight: Spacing['10'],
  },
  cardMeta: {
    ...Typography.cardMeta,
    marginTop: Spacing['0.5'],
  },
  title: {
    fontFamily: FontFamily.display,
    fontSize: FontSize.lg,
    lineHeight: Leading[24],
  },
  body: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.sm,
    lineHeight: Leading[20],
  },
  bodyQuote: {
    fontFamily: FontFamily.bodyItalic,
    fontSize: FontSize.base,
    lineHeight: Leading[24],
    marginBottom: Spacing['1'],
  },
  actionPill: {
    alignItems: 'center',
    alignSelf: 'stretch',
    justifyContent: 'center',
    minHeight: 44,
    borderRadius: Radius.full,
    borderWidth: 1,
    flexDirection: 'row',
    gap: Spacing['1.5'],
    marginTop: Spacing['1'],
    paddingHorizontal: Spacing['3'],
    paddingVertical: Spacing['2'],
  },
  actionText: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.xs,
    lineHeight: Leading[16],
  },
  actionList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing['2'],
    marginTop: Spacing['1'],
  },
  actionButton: {
    alignItems: 'center',
    borderRadius: Radius.full,
    borderWidth: 1,
    flexDirection: 'row',
    gap: Spacing['1.5'],
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: Spacing['3'],
    paddingVertical: Spacing['2'],
  },
  actionButtonPrimary: {
    flexBasis: '100%',
  },
  actionButtonSecondary: {
    flexGrow: 1,
  },
  actionButtonText: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.xs,
    lineHeight: Leading[16],
  },
  dismissButton: {
    alignItems: 'center',
    height: 32,
    justifyContent: 'center',
    position: 'absolute',
    right: Spacing['2'],
    top: Spacing['2'],
    width: 32,
    zIndex: 4,
  },
  moreCountLabel: {
    ...Typography.caption,
    position: 'absolute',
    bottom: 0,
    right: Spacing['4'],
  },
});
