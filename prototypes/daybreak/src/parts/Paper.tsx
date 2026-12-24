import { LinearGradient } from 'expo-linear-gradient';
import type { ComponentProps, ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { ramp } from '../motion';
import type { Theme } from '../theme';

/**
 * The page of a reading that begins at night and ends in the morning. `morning` is 0 to 1, and all of its paper and ink turn together:
 * night paper goes while the sky is still dark, the page is the dawn sky itself, and the day's paper comes in from that light.
 */
export type Turn = { night: Theme; day: Theme; morning: SharedValue<number> };

/** How much of each paper there is. Every piece uses the same two, so they turn as one. */
function useLayers(morning: SharedValue<number>) {
  const night = useAnimatedStyle(() => ({ opacity: 1 - ramp(0, 0.07, morning.value) }));
  const day = useAnimatedStyle(() => ({ opacity: ramp(0.2, 1, morning.value) }));
  return { night, day };
}

/** The least a view can show and still be reached by a screen reader. */
export const LEAST = 0.02;

/** Paper thinning into the sky, at a page's top or foot. */
export function Fade({ night, day, morning, bare, up, locations, style }: Turn & { /** Only its room, where the light behind is the paper. */ bare?: boolean; /** The paper is at the top and thins downward. */ up?: boolean; locations?: readonly [number, number]; style?: StyleProp<ViewStyle> }) {
  const l = useLayers(morning);
  const layer = (t: { paper: string; paper0: string }, s?: ComponentProps<typeof Animated.View>['style']) => (
    <Animated.View style={[StyleSheet.absoluteFill, s]}><LinearGradient colors={up ? [t.paper, t.paper0] : [t.paper0, t.paper]} locations={locations} style={StyleSheet.absoluteFill} /></Animated.View>
  );
  if (bare) return <View style={style} />;
  return <View style={style}>{night === day ? layer(day) : <>{layer(night, l.night)}{layer(day, l.day)}</>}</View>;
}

export function Paper({ night, day, morning, bare, style, children }: Turn & { bare?: boolean; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const l = useLayers(morning);
  return (
    <View style={[style, night === day && !bare ? { backgroundColor: day.paper } : null]}>
      {bare || night === day ? null : <><Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: night.paper }, l.night]} /><Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: day.paper }, l.day]} /></>}
      {children}
    </View>
  );
}

export function Ink({ night, day, morning, tone = 'ink', hidden, comes = [0, 1], spoken, style, ...rest }: Turn & TextProps & { tone?: 'ink' | 'accent'; /** Unseen until this is told. */ hidden?: SharedValue<number>; /** When in that it comes, from 0 to 1. */ comes?: readonly [number, number]; /** A screen reader is on. It passes over what can't be seen at all. */ spoken?: boolean; style?: StyleProp<TextStyle> }) {
  // The ink turns while the page is sky, all but at once, so the words are never lost in it.
  const s = useAnimatedStyle(() => ({ color: interpolateColor(morning.value, [0.035, 0.045], [night[tone], day[tone]]), opacity: hidden ? Math.max(spoken ? LEAST : 0, ramp(comes[0], comes[1], hidden.value)) : 1 }), [night, day, tone, hidden, spoken]);
  return <Animated.Text {...rest} style={[style, s]} />;
}
