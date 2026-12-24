import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { FIELD, OUT, REDUCED } from '../motion';
import { RADIUS, SPACE } from '../space';
import { lightOf, type Theme } from '../theme';
import { face, LEADING, SIZE } from '../type';

/** The line under the words shows the field is in use. Browsers draw a ring of their own that phones never do. */
export const NO_RING = process.env.EXPO_OS === 'web' ? ({ outlineStyle: 'none' } as object) : null;

/** A place to write. There is no box: the words sit on the sky, over a line of light that reaches out as they come. */
export function Field({ value, onChange, label, placeholder, theme, still, flush }: { /** Its words start at the page's own edge. */ flush?: boolean; value: string; onChange: (v: string) => void; label: string; placeholder: string; theme: Theme; still: boolean }) {
  const [tall, setTall] = useState(FIELD.least);
  const [on, setOn] = useState(false);
  const reach = useSharedValue(0);
  const glow = useSharedValue(0);
  useEffect(() => {
    const to = Math.min(1, FIELD.idle + (on ? FIELD.ready : 0) + value.length * FIELD.letter);
    reach.value = still ? withTiming(to, { duration: REDUCED }) : withSpring(to, FIELD.spring);
    glow.value = withTiming(on ? 1 : value ? 0.45 : 0, { duration: still ? REDUCED : FIELD.glow, easing: OUT });
  }, [glow, on, reach, still, value]);
  const line = useAnimatedStyle(() => ({ transform: [{ scaleX: reach.value }] }));
  const lit = useAnimatedStyle(() => ({ opacity: glow.value }));
  const none = lightOf(theme, 0);
  return (
    <View style={styles.all}>
      {/* The same words, unseen, tell the field how tall to be. A field's own report of its height differs between platforms. */}
      <Text accessible={false} aria-hidden importantForAccessibility="no" onLayout={(e) => setTall(Math.max(FIELD.least, Math.min(FIELD.most, Math.ceil(e.nativeEvent.layout.height))))} style={[styles.words, flush && styles.flush, styles.measure]}>{`${value} `}</Text>
      <TextInput multiline value={value} onChangeText={onChange} onFocus={() => setOn(true)} onBlur={() => setOn(false)} accessibilityLabel={label} placeholder={on ? '' : placeholder} placeholderTextColor={theme.prompt} selectionColor={theme.fill}
        style={[styles.words, flush && styles.flush, NO_RING, { height: tall, color: theme.ink }]} />
      <Animated.View pointerEvents="none" style={[styles.line, flush && styles.from, line]}>
        <LinearGradient colors={[flush ? theme.soft : theme.paper0, theme.soft, theme.paper0]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.rest} />
        <Animated.View style={[StyleSheet.absoluteFill, lit]}>
          <LinearGradient colors={[none, lightOf(theme, 0.55), none]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.halo} />
          <LinearGradient colors={[flush ? theme.lamp[0] : none, theme.lamp[1], theme.lamp[0], theme.lamp[1], none]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.bright} />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  all: { alignSelf: 'stretch' },
  words: { paddingHorizontal: SPACE[3], paddingTop: SPACE[3], paddingBottom: SPACE[3], ...face('read', SIZE.read.answer, LEADING.passage), textAlign: 'center', textAlignVertical: 'bottom' },
  flush: { textAlign: 'left', paddingHorizontal: 0 },
  from: { transformOrigin: 'left' },
  measure: { position: 'absolute', left: 0, right: 0, top: 0, opacity: 0, pointerEvents: 'none' },
  line: { height: 12, justifyContent: 'center' },
  rest: { height: 1.5 },
  bright: { position: 'absolute', left: 0, right: 0, top: 4.5, height: 3, borderRadius: RADIUS.full },
  halo: { position: 'absolute', left: '8%', right: '8%', top: 0, height: 12, borderRadius: RADIUS.full },
});
