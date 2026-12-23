/**
 * PremiumFeatureSheet — Contextual upsell bottom sheet (Strava pattern)
 *
 * Shows a small, contextual bottom sheet when a free user taps a premium feature.
 * Less disruptive than a full-screen paywall. Higher trust, better conversion.
 *
 * Uses a plain Modal + Animated.View instead of @gorhom/bottom-sheet to avoid
 * Reanimated v4 worklet freeze on simulator and device.
 */

import { useRef, useEffect, useCallback } from 'react';
import { View, TouchableOpacity, StyleSheet, Modal, Pressable, ScrollView, type StyleProp, type TextStyle } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { useChapteredSeriesEnabled } from '@/hooks/useChapteredSeriesEnabled';
import { FREE_COMPANION_DAILY_LIMIT } from '@/lib/premium-gating';
import { premiumLengthDescription } from '@/lib/series-length-copy';
import { adaptiveFrameStyle, adaptiveSafeGutterStyle, adaptiveViewportMaxHeight } from '@/lib/adaptive-layout';
import Animated, {
  FadeIn,
  SlideInDown,
  SlideOutDown,
  FadeOut,
  useReducedMotion,
} from 'react-native-reanimated';
import { GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import {
  PaletteIcon,
  BookOpenTextIcon,
  CrownIcon,
  ShieldCheckIcon,
  FireIcon,
  TextAaIcon,
  ImageIcon,
  ChatCircleIcon,
  HighlighterCircleIcon,
  CalendarIcon,
  HourglassIcon,
} from '@/components/icons';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { useTheme } from '@/lib/theme';
import { SheetHandle } from '@/components/ui/SheetHandle';
import { Radius } from '@/constants/radius';
import { Spacing, PressOpacity, IconSize } from '@/constants/spacing';
import { Duration, Ease } from '@/constants/animations';
import { Fixed } from '@/constants/colors';
import { alpha } from '@/components/ui/utils/alpha';
import { Button } from '@/components/ui/Button';
import { useSheetDrag, useSheetMotion } from '@/components/ui/useSheetMotion';

// ---------------------------------------------------------------------------
// Feature definitions — each gate point maps to contextual copy + icon
// ---------------------------------------------------------------------------

type IconWeight = 'thin' | 'light' | 'regular' | 'bold' | 'fill' | 'duotone';

interface FeatureConfig {
  icon: React.ComponentType<{ size: number; color: string; weight: IconWeight }>;
  headline: string;
  /** Absent only for the length sheet, which reads the chapters switch. */
  description?: string;
  cta: string;
}

const FEATURES: Record<string, FeatureConfig> = {
  voice: {
    icon: CrownIcon,
    headline: 'Unlock the full experience',
    description: 'Get unlimited devotionals, custom themes, and more.',
    cta: 'Unlock Premium',
  },
  series: {
    icon: BookOpenTextIcon,
    headline: 'Keep going deeper',
    description: 'Unlock unlimited devotional series, each one personalized to where you are right now.',
    cta: 'Unlock Premium',
  },
  theme: {
    icon: PaletteIcon,
    headline: 'Make it yours',
    description: 'Custom themes and accent colors to match your style. Your quiet place, your way.',
    cta: 'Unlock Premium',
  },
  font: {
    icon: TextAaIcon,
    headline: 'Premium reading fonts',
    description: 'Beautiful typefaces designed for long, comfortable reading sessions.',
    cta: 'Unlock Premium',
  },
  wallpaper: {
    icon: ImageIcon,
    headline: 'More wallpaper styles',
    description: 'Unlock every wallpaper style for your favorite verses and share them beautifully.',
    cta: 'Unlock Premium',
  },
  streak: {
    icon: FireIcon,
    headline: 'Protect your streak',
    description: 'Unlimited streak freezes so life never gets in the way of your daily practice.',
    cta: 'Unlock Premium',
  },
  journal: {
    icon: BookOpenTextIcon,
    headline: 'Go deeper',
    description: 'AI-powered reflection prompts that help you process what you just read.',
    cta: 'Unlock Premium',
  },
  audio: {
    icon: CrownIcon,
    headline: 'Unlock the full experience',
    description: 'Get unlimited devotionals, custom themes, and more.',
    cta: 'Unlock Premium',
  },
  translation: {
    icon: BookOpenTextIcon,
    headline: 'More translations',
    description: 'Access premium Bible translations for richer study and deeper understanding.',
    cta: 'Unlock Premium',
  },
  companion: {
    icon: ChatCircleIcon,
    headline: 'Unlimited conversations',
    description: `You've used today's ${FREE_COMPANION_DAILY_LIMIT} free messages. You get ${FREE_COMPANION_DAILY_LIMIT} more tomorrow, and anything you've typed stays here. With Premium you can keep going now.`,
    cta: 'Unlock Premium',
  },
  highlight: {
    icon: HighlighterCircleIcon,
    headline: 'More highlight colors',
    description: 'Unlock green, blue, purple, and red highlights. Color-code your Bible study.',
    cta: 'Unlock Premium',
  },
  devotionalLength: {
    icon: CalendarIcon,
    headline: 'Longer devotional series',
    cta: 'Unlock Premium',
  },
  readingDuration: {
    icon: HourglassIcon,
    headline: 'Longer daily readings',
    description: 'Unlock 30-minute devotionals for a deeper daily experience. Free users get up to 15 minutes.',
    cta: 'Unlock Premium',
  },
  general: {
    icon: CrownIcon,
    headline: 'Unlock the full experience',
    description: 'Get unlimited devotionals, custom themes, and more.',
    cta: 'Unlock Premium',
  },
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface PremiumFeatureSheetProps {
  visible: boolean;
  onClose: () => void;
  feature: keyof typeof FEATURES;
}

// Dismiss threshold — drag down this many points to close
// Rubber-band factor for drag up (0–1, lower = more resistance)

/** The length row reads the chapters switch, so only this sheet asks for it (rows 3, 4). */
function SeriesLengthDescription({ style }: { style: StyleProp<TextStyle> }) {
  const chapteredSeriesEnabled = useChapteredSeriesEnabled();
  return <Text style={style}>{premiumLengthDescription(chapteredSeriesEnabled)}</Text>;
}

export function PremiumFeatureSheet({ visible, onClose, feature }: PremiumFeatureSheetProps) {
  const { colors } = useTheme();
  const router = useRouter();
  const reducedMotion = useReducedMotion();
  const adaptiveLayout = useAdaptiveLayout();
  const sheetFrameStyle = adaptiveFrameStyle(adaptiveLayout.sheetMaxWidth);
  const sheetMaxHeight = adaptiveViewportMaxHeight(adaptiveLayout.height, 0.85);

  const config = FEATURES[feature] ?? FEATURES.general;
  const IconComponent = config.icon as React.ComponentType<{ size: number; color: string; weight: IconWeight }>;

  const paywallTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // The surface plays its own entrance; this adds drag-to-dismiss.
  const sheetMotion = useSheetMotion({ visible, reducedMotion: Boolean(reducedMotion), enterFrom: 0 });
  const { sheetMotionStyle } = sheetMotion;

  useEffect(() => {
    return () => {
      if (paywallTimerRef.current) clearTimeout(paywallTimerRef.current);
    };
  }, [visible]);

  const handleStartTrial = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    // Navigate immediately, then close the sheet.
    // Previous approach (close → delayed navigate) failed because the
    // useEffect cleanup cleared the timer when visible changed to false.
    router.push('/paywall');
    onClose();
  };

  const handleMaybeLater = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onClose();
  };

  const dismissSheet = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onClose();
  }, [onClose]);

  const panGesture = useSheetDrag(sheetMotion, dismissSheet);

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <GestureHandlerRootView style={pfStyles.gestureRoot}>
        {/* Backdrop — tap to dismiss */}
        <Animated.View
          entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)}
          exiting={reducedMotion ? undefined : FadeOut.duration(Duration.fast).easing(Ease.out)}
          style={pfStyles.backdrop}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessible={false} />
        </Animated.View>

        {/* The handle owns dismissal so the body can scroll. */}
        <View
          pointerEvents="box-none"
          style={[
              pfStyles.sheetGutter,
              adaptiveSafeGutterStyle(adaptiveLayout.insetLeft, adaptiveLayout.insetRight),
            ]}
          >
          <Animated.View
            entering={reducedMotion ? undefined : SlideInDown.duration(Duration.normal).easing(Ease.out)}
            exiting={reducedMotion ? undefined : SlideOutDown.duration(Duration.fast).easing(Ease.out)}
            style={[
              pfStyles.sheet,
              sheetFrameStyle,
              {
                backgroundColor: colors.backgroundElevated,
                maxHeight: sheetMaxHeight,
                paddingBottom: Math.max(adaptiveLayout.insetBottom, 34),
              },
              sheetMotionStyle,
            ]}
            accessibilityViewIsModal
            onAccessibilityEscape={dismissSheet}
          >
            <GestureDetector gesture={panGesture}>
              <SheetHandle />
            </GestureDetector>

            <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={pfStyles.content}>
              {/* Icon + headline */}
              <View style={pfStyles.centerContent}>
                <View style={[pfStyles.iconContainer, { backgroundColor: alpha(colors.accent, 0.08) }]}>
                  <IconComponent size={28} color={colors.accent} weight="light" />
                </View>

                <Text accessibilityRole="header" style={[pfStyles.headline, { color: colors.text }]}>
                  {config.headline}
                </Text>

                {feature === 'devotionalLength' ? (
                  <SeriesLengthDescription style={[pfStyles.description, { color: colors.textMuted }]} />
                ) : (
                  <Text style={[pfStyles.description, { color: colors.textMuted }]}>
                    {config.description}
                  </Text>
                )}
              </View>

              {/* CTA button */}
              <Button size="lg" haptic={false} label={config.cta} onPress={handleStartTrial} />

              {/* Trial reassurance */}
              <View style={pfStyles.reassuranceRow}>
                <ShieldCheckIcon size={IconSize.sm} color={colors.textSubtle} weight="light" style={pfStyles.shieldIcon} />
                <Text style={[pfStyles.reassuranceText, { color: colors.textMuted }]}>
                  Cancel anytime. No commitment.
                </Text>
              </View>

              {/* Maybe later */}
              <TouchableOpacity activeOpacity={PressOpacity.default}
                onPress={handleMaybeLater}
                accessibilityRole="button"
                accessibilityLabel="Maybe later"
                style={pfStyles.maybeLaterButton}
              >
                <Text style={[pfStyles.maybeLaterText, { color: colors.textMuted ?? colors.textMuted }]}>
                  Maybe later
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </Animated.View>
          </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const pfStyles = StyleSheet.create({
  gestureRoot: {
    flex: 1,
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: Fixed.scrim,
  },
  sheetGutter: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    width: '100%',
  },
  sheet: {
    borderTopLeftRadius: Radius['2xl'],
    borderTopRightRadius: Radius['2xl'],
  },
  content: {
    paddingHorizontal: Spacing['7'],
    paddingTop: Spacing['2'],
  },
  centerContent: {
    alignItems: 'center',
  },
  iconContainer: {
    width: 56,
    height: 56,
    borderRadius: Radius.lg,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Spacing['4'],
  },
  headline: {
    fontFamily: FontFamily.display,
    fontSize: FontSize.title,
    textAlign: 'center',
    marginBottom: Spacing['2'],
  },
  description: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.subhead,
    textAlign: 'center',
    lineHeight: Leading[22],
    marginBottom: Spacing['6'],
    paddingHorizontal: Spacing['2'],
  },
  reassuranceRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: Spacing['3'],
  },
  shieldIcon: {
    marginRight: Spacing['1.5'],
  },
  reassuranceText: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.xs,
  },
  maybeLaterButton: {
    alignItems: 'center',
    marginTop: Spacing['3'],
    paddingVertical: Spacing['2'],
  },
  maybeLaterText: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.footnote,
  },
});
