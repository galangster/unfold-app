import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { DAY, QUIET_WORDS } from '../content';
import { FADE, OUT, QUIET, REDUCED } from '../motion';
import type { Music } from '../music';
import { RADIUS, SPACE, TOUCH } from '../space';
import type { Theme } from '../theme';
import { face, LEADING, SIZE } from '../type';
import { Glass } from './Glass';
import { Size, Under, type LiftHandle } from './Lift';

/** While the reader is already quiet, only the music is left to change. */
export const QUIET_SHEET = { height: 226, playing: 132 };

/** What plays, and how long to stay. Both are ready before anyone opens this. */
export function QuietSheet({ lift, open, wide, inset, theme, still, music, minutes, onMinutes, veil, night }: { night: boolean; veil?: number; lift: LiftHandle; open: boolean; wide: boolean; inset: number; theme: Theme; still: boolean; music: Music; minutes: number | null; onMinutes: (n: number) => void }) {
  return (
    <Under night={night} lift={lift} open={open} wide={wide} theme={theme} height={minutes === null ? QUIET_SHEET.playing : QUIET_SHEET.height} veil={veil} label={DAY.music}>
      <View style={{ paddingRight: inset }}>
        <View style={styles.row}>
          <Animated.Text key={music.title} entering={still ? undefined : FadeIn.duration(FADE.short)} accessibilityLiveRegion="polite" numberOfLines={2} maxFontSizeMultiplier={1.2} style={[styles.title, { color: theme.ink }]}>{music.title}</Animated.Text>
          <Glass small label={DAY.next} onPress={music.next} theme={theme}><Next color={theme.ink} /></Glass>
          <Glass label={music.on ? DAY.pause : DAY.play} onPress={music.toggle} theme={theme}><Play on={music.on} still={still} color={theme.ink} /></Glass>
        </View>
        {minutes === null ? null : <>
        <Text accessible={false} maxFontSizeMultiplier={1.3} style={[styles.stay, { color: theme.ink }]}>{QUIET_WORDS.at(minutes)}</Text>
        <Size value={minutes} min={QUIET.min} max={QUIET.max} onChange={onMinutes} theme={theme} label="Minutes to stay" says={QUIET_WORDS.at(minutes)}
          ends={[QUIET.min, QUIET.max].map((n) => <Text key={n} accessible={false} maxFontSizeMultiplier={1.3} style={{ ...face('ui', SIZE.ui.label), color: theme.ink }}>{n}</Text>) as [React.ReactNode, React.ReactNode]} />
        </>}
      </View>
    </Under>
  );
}

const Point = ({ color, size }: { color: string; size: number }) => <View style={{ width: 0, height: 0, borderStyle: 'solid', borderTopWidth: size * 0.58, borderBottomWidth: size * 0.58, borderLeftWidth: size, borderTopColor: 'transparent', borderBottomColor: 'transparent', borderLeftColor: color }} />;

function Next({ color }: { color: string }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center' }}><Point color={color} size={11} /><Point color={color} size={11} /><View style={{ width: 2.5, height: 13, borderRadius: RADIUS.full, backgroundColor: color }} /></View>;
}

function Play({ on, still, color }: { on: boolean; still: boolean; color: string }) {
  const k = useSharedValue(on ? 1 : 0);
  useEffect(() => { k.value = withTiming(on ? 1 : 0, { duration: still ? REDUCED : FADE.quick, easing: OUT }); }, [k, on, still]);
  const play = useAnimatedStyle(() => ({ opacity: 1 - k.value, transform: [{ scale: still ? 1 : 1 - 0.4 * k.value }] }));
  const pause = useAnimatedStyle(() => ({ opacity: k.value, transform: [{ scale: still ? 1 : 0.6 + 0.4 * k.value }] }));
  return (
    <View style={styles.icon}>
      <Animated.View style={[styles.face, styles.optical, play]}><Point color={color} size={16} /></Animated.View>
      <Animated.View style={[styles.face, { gap: SPACE[1] }, pause]}>{[0, 1].map((i) => <View key={i} style={{ width: 5, height: 18, borderRadius: RADIUS.full, backgroundColor: color }} />)}</Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE[3], minHeight: TOUCH.tool },
  title: { ...face('title', SIZE.title.small, LEADING.verse), flex: 1 },
  stay: { ...face('uiMedium', SIZE.ui.label), marginTop: SPACE[5] },
  icon: { width: 24, height: 24 },
  /** A triangle's weight sits left of its middle. */
  optical: { transform: [{ translateX: 1.5 }] },
  face: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
});
