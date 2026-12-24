import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { LockSimpleIcon } from '@/components/icons';
import { LightPool } from '@/components/light/LightPool';
import { PressScale } from '@/components/ui/PressScale';
import { Move } from '@/constants/animations';
import { Glowing } from '@/constants/light';
import { Radius } from '@/constants/radius';
import { IconSize, IconWeight, Size, Spacing, Stroke } from '@/constants/spacing';
import { DEFAULT_ACCENT_THEME_ID } from '@/lib/accent-theme-policy';
import { ACCENT_THEMES, type AccentThemeId } from '@/lib/store';
import { useTheme } from '@/lib/theme';

const DOT = 26;
const RING = Size.compact;
const HALO = 88;

interface AccentRowProps {
  value: AccentThemeId;
  onChange: (value: AccentThemeId) => void;
  isPremium: boolean;
  onLockedPress: () => void;
}

/** The accent colors. The lit ring glides to the one that is chosen. */
export function AccentRow({ value, onChange, isPremium, onLockedPress }: AccentRowProps) {
  const { colors, isDark } = useTheme();
  const reducedMotion = useReducedMotion();
  const [width, setWidth] = useState(0);
  // Every color keeps a full touch target, so a narrow phone gets two rows.
  const all = ACCENT_THEMES.length;
  const perRow = width >= all * Size.touch ? all : Math.ceil(all / 2);
  const cell = Math.floor(width / perRow);
  const index = Math.max(0, ACCENT_THEMES.findIndex((theme) => theme.id === value));
  const chosen = ACCENT_THEMES[index];
  const column = index % perRow;
  const line = Math.floor(index / perRow);
  const x = useSharedValue(column);
  const y = useSharedValue(line);

  const placed = useRef(0);

  useEffect(() => {
    // It glides to a new choice. A row that has just been laid out finds it in place.
    const glides = !reducedMotion && placed.current === perRow && width > 0;
    placed.current = width > 0 ? perRow : 0;
    x.value = glides ? withTiming(column, Move.settle) : column;
    y.value = glides ? withTiming(line, Move.settle) : line;
  }, [column, line, perRow, reducedMotion, width, x, y]);

  const gliding = useAnimatedStyle(() => ({
    transform: [{ translateX: (x.value + 0.5) * cell - HALO / 2 }, { translateY: y.value * Size.touch }],
  }));

  return (
    <View
      testID="accent-row"
      accessibilityRole="radiogroup"
      accessibilityLabel="Accent color"
      style={styles.row}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    >
      {width > 0 && (
        <Animated.View pointerEvents="none" style={[styles.halo, gliding]}>
          <View style={StyleSheet.absoluteFill}>
            <LightPool width={HALO} color={chosen.dark} strength={Glowing.mark[isDark ? 'dark' : 'light']} />
          </View>
          <View style={[styles.ring, { borderColor: isDark ? chosen.dark : chosen.light }]} />
        </Animated.View>
      )}
      {ACCENT_THEMES.map((theme) => {
        const locked = !isPremium && theme.id !== DEFAULT_ACCENT_THEME_ID;
        return (
          <PressScale
            key={theme.id}
            onPress={() => (locked ? onLockedPress() : onChange(theme.id))}
            accessibilityRole="radio"
            accessibilityLabel={`${theme.name} accent${locked ? ', needs Premium' : ''}`}
            accessibilityState={{ checked: theme.id === value }}
            style={[styles.choice, width > 0 ? { width: cell } : styles.unmeasured]}
          >
            <View style={[styles.dot, { backgroundColor: isDark ? theme.dark : theme.light, borderColor: colors.border }]}>
              {locked && <LockSimpleIcon size={IconSize.xs} color={colors.background} weight={IconWeight.on} />}
            </View>
          </PressScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  // The outer dots line up with the words above them.
  row: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -Spacing['2'] },
  unmeasured: { flexGrow: 1 },
  choice: { height: Size.touch, alignItems: 'center', justifyContent: 'center' },
  dot: { width: DOT, height: DOT, borderRadius: Radius.full, borderWidth: Stroke.line, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', left: 0, top: (Size.touch - HALO) / 2, width: HALO, height: HALO, alignItems: 'center', justifyContent: 'center' },
  ring: { width: RING, height: RING, borderRadius: Radius.full, borderWidth: Stroke.ring },
});
