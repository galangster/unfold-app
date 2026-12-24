import { useEffect, useId, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { interpolate, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';
import { MoonIcon } from '@/components/icons';
import { Glowing, LightMove } from '@/constants/light';
import { IconSize, IconWeight, Size, Stroke } from '@/constants/spacing';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { DAY_MINUTES, DRAG_STEP, minutesAcross, skyHeight } from '@/lib/hour-sky';
import { useTheme } from '@/lib/theme';
import { LightPool } from './LightPool';
import { SunMark } from './SunMark';
import { useLight } from './useLight';

const HEIGHT = 192;
/** The line the sun crosses, and how far the path goes above and below it. */
const LINE = 108;
const REACH = 52;
const MARK = Size.touch;
const GLOW = 132;
const POINTS = 48;

const pathAcross = (width: number) => Array.from({ length: POINTS + 1 }, (_, index) => {
  const share = index / POINTS;
  return `${index === 0 ? 'M' : 'L'}${share * width} ${LINE - skyHeight(share * DAY_MINUTES) * REACH}`;
}).join(' ');

/**
 * A day as the path the sun takes, with the chosen hour on it: a sun above the
 * line, a moon below it. A finger can carry it to another hour. VoiceOver
 * reaches the same thing by swiping up or down. It moves in quarter hours, so a
 * page that needs a minute keeps a wheel beside it.
 */
export function HourSky({ minutes, label, valueText, onChange, onCommit }: {
  /** Minutes after midnight. */
  minutes: number;
  label?: string;
  /** The hour as words, such as "7:15 AM". */
  valueText?: string;
  /** The hour under the finger, while it is being carried. */
  onChange?: (minutes: number) => void;
  /** The hour was let go, or stepped by VoiceOver. Save this one. Without it the sky only shows the hour. */
  onCommit?: (minutes: number) => void;
}) {
  const { colors } = useTheme();
  const { light, mode } = useLight();
  const { reducedMotion } = useAccessibleAnimation();
  const [width, setWidth] = useState(0);
  const id = `path-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  // The sun, and a moon before dawn, starts at six in the morning; an evening moon at six in the evening.
  const at = useSharedValue(reducedMotion ? minutes : (DAY_MINUTES * (minutes < DAY_MINUTES * 0.75 ? 1 : 3)) / 4);
  const held = useSharedValue(false);
  /** The last hour this drew for itself. An hour that comes back unchanged is already on its way. */
  const sent = useSharedValue(-1);

  useEffect(() => {
    if (held.value || sent.value === minutes) return;
    sent.value = minutes;
    at.value = reducedMotion ? minutes : withTiming(minutes, LightMove.travel);
  }, [at, held, minutes, reducedMotion, sent]);

  const drag = Gesture.Pan()
    .enabled(onCommit !== undefined)
    .activeOffsetX([-8, 8])
    .failOffsetY([-12, 12])
    .onStart(() => {
      held.value = true;
    })
    .onUpdate((event) => {
      if (width === 0) return;
      const share = Math.min(Math.max(event.x / width, 0), 1);
      at.value = share * DAY_MINUTES;
      const next = minutesAcross(share);
      if (next === sent.value) return;
      sent.value = next;
      if (onChange) runOnJS(onChange)(next);
    })
    .onFinalize(() => {
      if (!held.value) return;
      held.value = false;
      at.value = reducedMotion ? sent.value : withTiming(sent.value, LightMove.gather);
      if (onCommit) runOnJS(onCommit)(sent.value);
    });

  const placed = useAnimatedStyle(() => ({
    transform: [
      { translateX: (at.value / DAY_MINUTES) * width - MARK / 2 },
      { translateY: LINE - skyHeight(at.value) * REACH - MARK / 2 },
    ],
  }));
  const sun = useAnimatedStyle(() => ({ opacity: interpolate(skyHeight(at.value), [-0.14, 0.04], [0, 1], 'clamp') }));
  const moon = useAnimatedStyle(() => ({ opacity: interpolate(skyHeight(at.value), [-0.14, 0.04], [1, 0], 'clamp') }));
  const glow = useAnimatedStyle(() => ({ opacity: interpolate(skyHeight(at.value), [-1, 0, 1], [0.45, 0.75, 1]) }));

  const step = (by: number) => onCommit?.((minutes + by + DAY_MINUTES) % DAY_MINUTES);

  return (
    <GestureDetector gesture={drag}>
      <View
        testID="hour-sky"
        style={styles.sky}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        accessible={onCommit !== undefined}
        accessibilityElementsHidden={onCommit === undefined}
        importantForAccessibility={onCommit ? 'auto' : 'no-hide-descendants'}
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: valueText }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === 'increment') step(DRAG_STEP);
          if (event.nativeEvent.actionName === 'decrement') step(-DRAG_STEP);
        }}
      >
        {width > 0 ? (
          <>
            <Svg width={width} height={HEIGHT} style={StyleSheet.absoluteFill}>
              <Defs>
                <LinearGradient id={id} gradientUnits="userSpaceOnUse" x1={0} y1={LINE - REACH} x2={0} y2={LINE + REACH}>
                  <Stop offset={0} stopColor={colors.accent} stopOpacity={0.9} />
                  <Stop offset={0.5} stopColor={colors.accent} stopOpacity={0.45} />
                  <Stop offset={1} stopColor={colors.accent} stopOpacity={0.16} />
                </LinearGradient>
              </Defs>
              <Line x1={0} y1={LINE} x2={width} y2={LINE} stroke={colors.border} strokeWidth={Stroke.line} />
              <Path d={pathAcross(width)} stroke={`url(#${id})`} strokeWidth={Stroke.line} fill="none" />
            </Svg>
            <Animated.View pointerEvents="none" style={[styles.mark, placed]}>
              <Animated.View style={[styles.glow, glow]}>
                <LightPool width={GLOW} color={light} strength={Glowing.mark[mode]} />
              </Animated.View>
              <Animated.View style={[styles.over, sun]}>
                <SunMark size={MARK} color={colors.accent} lit />
              </Animated.View>
              <Animated.View style={[styles.over, moon]}>
                <MoonIcon size={IconSize['2xl']} color={colors.accent} weight={IconWeight.on} />
              </Animated.View>
            </Animated.View>
          </>
        ) : null}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  sky: { alignSelf: 'stretch', height: HEIGHT },
  mark: { position: 'absolute', left: 0, top: 0, width: MARK, height: MARK },
  glow: { position: 'absolute', left: (MARK - GLOW) / 2, top: (MARK - GLOW) / 2 },
  over: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
