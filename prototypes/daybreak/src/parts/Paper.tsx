import { LinearGradient } from 'expo-linear-gradient';
import type { ComponentProps, ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { ramp } from '../motion';
import { FIRST_LIGHT, type Theme } from '../theme';

/**
 * The page of a reading that begins at night and ends in the morning. `morning` is 0 to 1, and all of its paper and ink turn together:
 * night paper, then the color of first light, then the day's own.
 */
export type Turn = { night: Theme; day: Theme; morning: SharedValue<number> };

/** How much of the first light, and of the day, lies over the night. Every piece of paper uses the same two, so no seam shows between them. */
function useLayers(morning: SharedValue<number>) {
  const layers = useDerivedValue(() => ({ glow: ramp(0, 0.3, morning.value), day: ramp(0.26, 1, morning.value) }));
  // Each holds on until the next has all but covered it. Any longer, and it would darken the thin end of a fade.
  const night = useAnimatedStyle(() => ({ opacity: 1 - Math.pow(layers.value.glow, 4) }));
  const glow = useAnimatedStyle(() => ({ opacity: layers.value.glow * (1 - Math.pow(layers.value.day, 4)) }));
  const day = useAnimatedStyle(() => ({ opacity: layers.value.day }));
  return { night, glow, day };
}

/** The least a view can show and still be reached by a screen reader. */
export const LEAST = 0.02;

/** Paper thinning into the sky, at a page's top or foot. */
export function Fade({ night, day, morning, up, locations, style }: Turn & { /** The paper is at the top and thins downward. */ up?: boolean; locations?: readonly [number, number]; style?: StyleProp<ViewStyle> }) {
  const l = useLayers(morning);
  const layer = (t: { paper: string; paper0: string }, s?: ComponentProps<typeof Animated.View>['style']) => (
    <Animated.View style={[StyleSheet.absoluteFill, s]}><LinearGradient colors={up ? [t.paper, t.paper0] : [t.paper0, t.paper]} locations={locations} style={StyleSheet.absoluteFill} /></Animated.View>
  );
  return <View style={style}>{night === day ? layer(day) : <>{layer(night, l.night)}{layer(FIRST_LIGHT, l.glow)}{layer(day, l.day)}</>}</View>;
}

export function Paper({ night, day, morning, style, children }: Turn & { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const l = useLayers(morning);
  return (
    <View style={[style, { backgroundColor: night.paper }]}>
      {night === day ? null : <><Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: FIRST_LIGHT.paper }, l.glow]} /><Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: day.paper }, l.day]} /></>}
      {children}
    </View>
  );
}

export function Ink({ night, day, morning, tone = 'ink', hidden, spoken, style, ...rest }: Turn & TextProps & { tone?: 'ink' | 'accent'; /** Unseen until the morning. */ hidden?: boolean; /** A screen reader is on. It passes over what can't be seen at all. */ spoken?: boolean; style?: StyleProp<TextStyle> }) {
  // The ink turns while the first light is on the paper, quickly, so the two are close for only a moment.
  const s = useAnimatedStyle(() => ({ color: interpolateColor(morning.value, [0.12, 0.19], [night[tone], day[tone]]), opacity: hidden ? Math.max(spoken ? LEAST : 0, ramp(0.4, 1, morning.value)) : 1 }), [night, day, tone, hidden, spoken]);
  return <Animated.Text {...rest} style={[style, s]} />;
}
