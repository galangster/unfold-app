import React from 'react';
import { useIsFocused } from 'expo-router';
import {
  Platform,
  StyleProp,
  StyleSheet,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import Svg, { Path } from 'react-native-svg';
import { ArrowRightIcon, XIcon } from '@/components/icons';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Spacing, PressOpacity, IconSize, IconWeight, Page, Size, Stroke } from '@/constants/spacing';
import { Corner } from '@/constants/radius';
import { CompanionOrb } from '@/components/CompanionOrb';
import { GlassSurface } from '@/components/ui/GlassSurface';
import { alpha } from '@/components/ui/utils/alpha';
import { PressScale } from '@/components/ui/PressScale';
import { animateCardDismiss } from '@/lib/card-dismiss-animation';
import { useTheme } from '@/lib/theme';
import { useUnfoldStore } from '@/lib/store';
import { resolveCompanionLabel } from '@/lib/support-clarity';
import { resolveCompanionPersonality } from '@/lib/companion-personality';
import type { ColorTheme } from '@/constants/colors';
import { GLASS } from '@/constants/today-surfaces';
import { Typography } from '@/constants/typography';
import { Touch } from '@/lib/haptics';

interface Props {
  colors: ColorTheme;
  text: string;
  children?: React.ReactNode;
  label?: string;
  actionLabel?: string;
  onPress?: () => void;
  icon?: React.ReactNode;
  accentColor?: string;
  wrapperStyle?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  onDismiss?: () => void;
  dismissAccessibilityLabel?: string;
  dismissAccessibilityHint?: string;
  active?: boolean;
}

const BODY_TEXT_MAX_SCALE = 1.28;
const LABEL_TEXT_MAX_SCALE = 1.14;
const BUBBLE_TAIL_WIDTH = 6;
const BUBBLE_TAIL_HEIGHT = 14;
const BUBBLE_TAIL_CENTER_Y = 18;

function buildLeftTailPath(width: number, height: number): string {
  const half = height / 2;
  return [
    `M ${width} ${height}`,
    `C ${width - width * 0.42} ${half + half * 0.74} 0 ${half + half * 0.32} 0 ${half}`,
    `C 0 ${half - half * 0.32} ${width - width * 0.42} ${half - half * 0.74} ${width} 0`,
    'Z',
  ].join(' ');
}

const BUBBLE_TAIL_PATH = buildLeftTailPath(BUBBLE_TAIL_WIDTH, BUBBLE_TAIL_HEIGHT);

export function TodayCompanionBubble({
  colors,
  text,
  children,
  label,
  actionLabel,
  onPress,
  icon,
  accentColor = colors.accent,
  wrapperStyle,
  accessibilityLabel,
  accessibilityHint,
  onDismiss,
  dismissAccessibilityLabel,
  dismissAccessibilityHint,
  active = true,
}: Props) {
  const { isDark } = useTheme();
  const isFocused = useIsFocused();
  const companionLabel = useUnfoldStore((s) => resolveCompanionLabel(s.user?.companionName, s.companionName));
  const companionPersonality = useUnfoldStore((state) => resolveCompanionPersonality(state.user?.companionPersonality));
  const mode = isDark ? 'dark' : 'light';
  const tailFill = alpha(
    colors.backgroundElevated,
    Platform.OS === 'ios' ? GLASS.tintAlpha[mode] : GLASS.androidTintAlpha,
  );
  const tailStroke = alpha(colors.text, GLASS.borderAlpha[mode]);

  const handleDismiss = React.useCallback(() => {
    Touch.tap();
    animateCardDismiss();
    onDismiss?.();
  }, [onDismiss]);

  const dismissButton = onDismiss ? (
    <PressScale
      activeOpacity={PressOpacity.default}
      onPress={handleDismiss}
      hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
      accessibilityRole="button"
      accessibilityLabel={dismissAccessibilityLabel ?? 'Dismiss Companion card'}
      accessibilityHint={dismissAccessibilityHint ?? 'Hides this optional Companion card'}
      style={styles.dismissButton}
    >
      <XIcon size={IconSize.sm} color={colors.textSubtle} weight={IconWeight.firm} />
    </PressScale>
  ) : null;

  const bubbleContent = (
    <View style={styles.bubbleHost}>
      <GlassSurface
        radius={Corner.cardPanel}
        blurTestID="today-companion-glass-blur"
        style={[styles.bubble, onDismiss && styles.bubbleWithDismiss]}
      >
        {children ?? (
          <Text style={[styles.text, { color: colors.text }]} maxFontSizeMultiplier={BODY_TEXT_MAX_SCALE}>
            {text}
          </Text>
        )}

        {label ? (
          <Text style={[styles.label, { color: colors.textMuted }]} maxFontSizeMultiplier={LABEL_TEXT_MAX_SCALE}>
            {label}
          </Text>
        ) : null}

        {actionLabel ? (
          <View style={styles.actionLink}>
            <Text style={[styles.actionText, { color: colors.textMuted }]} maxFontSizeMultiplier={LABEL_TEXT_MAX_SCALE}>
              {actionLabel}
            </Text>
            <ArrowRightIcon size={IconSize.sm} color={accentColor} weight={IconWeight.base} />
          </View>
        ) : null}
      </GlassSurface>
      <Svg
        width={BUBBLE_TAIL_WIDTH}
        height={BUBBLE_TAIL_HEIGHT}
        viewBox={`0 0 ${BUBBLE_TAIL_WIDTH} ${BUBBLE_TAIL_HEIGHT}`}
        style={styles.tail}
        pointerEvents="none"
        testID="today-companion-tail"
      >
        <Path
          d={BUBBLE_TAIL_PATH}
          fill={tailFill}
          stroke={tailStroke}
          strokeWidth={Stroke.hair}
        />
      </Svg>
    </View>
  );

  const content = (
    <>
      <View style={styles.orbWrap}>
        {icon ?? <CompanionOrb accentColor={accentColor} size={32} expression={companionPersonality} active={active && isFocused} />}
      </View>

      <View style={styles.bubbleWrap}>
        {onPress ? (
          <TouchableOpacity
            activeOpacity={PressOpacity.default}
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel ?? `${label ? `${label}: ` : ''}${text}`}
            accessibilityHint={accessibilityHint}
          >
            {bubbleContent}
          </TouchableOpacity>
        ) : (
          <View
            accessible
            accessibilityRole="text"
            accessibilityLabel={accessibilityLabel ?? `${companionLabel} says: ${text}`}
          >
            {bubbleContent}
          </View>
        )}
        {dismissButton}
      </View>
    </>
  );

  if (onPress) {
    return (
      <View style={[styles.wrapper, wrapperStyle]}>
        <View style={styles.row}>
          {content}
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.wrapper, wrapperStyle]}>
      <View style={styles.row}>
        {content}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'relative',
    paddingHorizontal: Page.gutter,
    marginTop: Spacing['3'],
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing['2.5'],
  },
  dismissButton: {
    alignItems: 'center',
    height: Size.small,
    justifyContent: 'center',
    position: 'absolute',
    top: -4,
    right: -4,
    width: Size.small,
    zIndex: 4,
  },
  orbWrap: {
    marginTop: Spacing['2'],
  },
  bubbleWrap: {
    flex: 1,
    minWidth: 0,
    position: 'relative',
    alignItems: 'flex-start',
  },
  bubbleHost: {
    position: 'relative',
  },
  tail: {
    position: 'absolute',
    left: -BUBBLE_TAIL_WIDTH,
    top: BUBBLE_TAIL_CENTER_Y - BUBBLE_TAIL_HEIGHT / 2,
  },
  bubble: {
    position: 'relative',
    alignSelf: 'flex-start',
    maxWidth: '100%',
    paddingVertical: Spacing['3'],
    paddingHorizontal: Spacing['3.5'],
  },
  bubbleWithDismiss: {
    paddingRight: Spacing['10'],
  },
  label: {
    ...Typography.cardMeta,
    marginTop: Spacing['2'],
  },
  text: {
    position: 'relative',
    fontFamily: FontFamily.body,
    fontSize: FontSize.sm,
    lineHeight: Leading[22],
  },
  actionLink: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['1.5'],
    alignSelf: 'flex-start',
    marginTop: Spacing['3'],
  },
  actionText: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.xs,
    lineHeight: Leading[16],
  },
});
