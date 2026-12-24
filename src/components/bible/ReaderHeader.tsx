import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { alpha } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
import { Radius } from '@/constants/radius';
import { Layer, Reach, Size, Spacing, Stroke } from '@/constants/spacing';
import { Tint } from '@/constants/tint';
import { TextCap, Type } from '@/constants/typography';
import { useTheme } from '@/lib/theme';
import { labelReference } from '@/lib/bible-translations';

/** What the bar shrinks to: the chapter's name and how much of it has gone by. */
const SMALL_BAR = 30;
const PROGRESS = 36;
/** The bar has its ground after this much scroll, and the title starts to show at the second. */
const GROUND = 36;
const NAMED_FROM = 80;
/** The words fade out beneath the bar over this distance. */
const FADE = 28;

/**
 * The reader's bar. It draws back as the reader goes on, until only the chapter's
 * name is left with a thin line that fills as the chapter goes by.
 */
export function ReaderHeader({ title, translation, away, isAway, offset, progress, leading, trailing, insets, sideSpace, covered, onOpenNavigator, onHeight }: {
  /** "Psalm 23" */
  title: string;
  translation: string;
  /** 0 with the bar in place, 1 once it has drawn back. */
  away: SharedValue<number>;
  isAway: boolean;
  /** How far the page has gone up. */
  offset: SharedValue<number>;
  progress: SharedValue<number>;
  leading: ReactNode;
  trailing: ReactNode;
  insets: { top: number; left: number; right: number };
  sideSpace: number;
  /** Something else has the top of the screen. */
  covered: boolean;
  onOpenNavigator: () => void;
  onHeight: (height: number) => void;
}) {
  const { colors } = useTheme();
  const bar = useAnimatedStyle(() => ({
    opacity: 1 - away.value,
    transform: [{ translateY: -away.value * Spacing['4'] }],
  }));
  // At the top of the page the chapter's own opening says where the reader is, and its
  // light reaches the edge of the screen. The bar gets its ground and its title after that.
  const ground = useAnimatedStyle(() => ({
    opacity: interpolate(offset.value, [0, GROUND], [0, 1], 'clamp'),
    transform: [{ translateY: -away.value * (Size.touch + Spacing['3'] - SMALL_BAR) }],
  }));
  const named = useAnimatedStyle(() => ({ opacity: interpolate(offset.value, [NAMED_FROM, NAMED_FROM + GROUND], [0, 1], 'clamp') }));
  const small = useAnimatedStyle(() => ({
    opacity: away.value,
    transform: [{ translateY: (1 - away.value) * Spacing['4'] }],
  }));
  const filled = useAnimatedStyle(() => ({ transform: [{ scaleX: progress.value }] }));
  const clear = alpha(colors.background, 0);

  return (
    <View pointerEvents="box-none" style={[styles.header, covered && styles.covered]}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, ground]}>
        <View style={[styles.ground, { backgroundColor: colors.background }]} />
        <LinearGradient colors={[colors.background, clear]} style={styles.fade} />
      </Animated.View>
      <Animated.View
        pointerEvents={isAway ? 'none' : 'auto'}
        onLayout={(event) => onHeight(event.nativeEvent.layout.height)}
        style={[styles.bar, { paddingTop: insets.top + Spacing['1'], paddingLeft: insets.left + sideSpace, paddingRight: insets.right + sideSpace }, bar]}
      >
        <View style={styles.side} testID="reader-header-leading">{leading}</View>
        <Animated.View style={[styles.center, named]}>
        <PressFade
          onPress={onOpenNavigator}
          style={styles.title}
          testID="reader-chapter-title"
          accessibilityLabel={`${title} ${translation}. Tap to choose another chapter.`}
          accessibilityRole="button"
          hitSlop={Reach.close}
        >
          {/* The translation has its own line, so the longest names can't cut it off. */}
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={TextCap.control} style={[styles.titleText, { color: colors.text }]}>{title}</Text>
          <Text numberOfLines={1} maxFontSizeMultiplier={TextCap.control} style={[styles.smallTitle, { color: colors.textMuted }]}>{translation}</Text>
        </PressFade>
        </Animated.View>
        <View style={[styles.side, styles.trailing]} testID="reader-header-trailing">{trailing}</View>
      </Animated.View>
      <Animated.View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[styles.small, { top: insets.top }, small]}
      >
        <Text numberOfLines={1} maxFontSizeMultiplier={TextCap.display} style={[styles.smallTitle, { color: colors.textMuted }]}>{labelReference(title, translation)}</Text>
        <View style={[styles.track, { backgroundColor: alpha(colors.text, Tint.firm) }]}>
          <Animated.View style={[styles.fill, { backgroundColor: colors.accent }, filled]} />
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: Layer.bar },
  covered: { opacity: 0 },
  ground: { flex: 1 },
  fade: { height: FADE, marginBottom: -FADE },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: Spacing['2'] },
  // Both sides are as wide as each other, so the title stays in the middle.
  side: { flexDirection: 'row', alignItems: 'center', minWidth: Size.touch * 2 },
  trailing: { justifyContent: 'flex-end' },
  center: { flex: 1, minWidth: 0 },
  title: { minHeight: Size.touch, alignItems: 'center', justifyContent: 'center' },
  titleText: { ...Type.line.medium.body },
  small: { position: 'absolute', left: 0, right: 0, height: SMALL_BAR, alignItems: 'center', justifyContent: 'center', gap: Spacing['1'] },
  smallTitle: { ...Type.line.medium.xs },
  track: { width: PROGRESS, height: Stroke.strong, borderRadius: Radius.full, overflow: 'hidden' },
  fill: { flex: 1, transformOrigin: 'left' },
});
