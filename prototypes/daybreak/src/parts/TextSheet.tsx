import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { DARK, LIGHT, type Theme } from '../theme';
import { around, RADIUS, SPACE } from '../space';
import { face, SIZE } from '../type';
import { Size, Under, type LiftHandle } from './Lift';

export const TEXT = { min: SIZE.reader.least, max: SIZE.reader.most, start: SIZE.reader.start as number, height: 214 };

export function TextSheet({ lift, open, wide, inset, theme, night, dark, size, onSize, onDark }: { night: boolean; /** Which of the two the reader has, whatever hour the page is at. */ dark: boolean; lift: LiftHandle; open: boolean; wide: boolean; inset: number; theme: Theme; size: number; onSize: (v: number) => void; onDark: (v: boolean) => void }) {
  return (
    <Under night={night} lift={lift} open={open} wide={wide} theme={theme} height={TEXT.height} label="Text">
      <View style={{ paddingRight: inset }}>
      <Size value={size} min={TEXT.min} max={TEXT.max} onChange={onSize} theme={theme} label="Text size"
        ends={[<Text key="a" accessible={false} style={{ ...face('read', SIZE.reader.least), color: theme.ink }}>A</Text>, <Text key="b" accessible={false} style={{ ...face('read', SIZE.reader.most), color: theme.ink }}>A</Text>]} />
      <View style={styles.row}>
        {[LIGHT, DARK].map((t) => {
          const on = t.dark === dark;
          return (
            <Pressable key={String(t.dark)} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={t.dark ? 'Dark' : 'Light'} onPress={() => onDark(t.dark)}
              style={[styles.ring, { borderColor: on ? theme.accent : 'transparent' }]}>
              <View style={[styles.page, { backgroundColor: t.paper }]}>
                <LinearGradient colors={[...t.sky, t.paper]} locations={[0, 0.24, 0.46]} style={StyleSheet.absoluteFill} />
                <Text maxFontSizeMultiplier={1.2} style={{ ...face('read', SIZE.read.tool), color: t.ink }}>Aa</Text>
              </View>
            </Pressable>
          );
        })}
      </View>
      </View>
    </Under>
  );
}

/** The ring around the choice, and how far it stands off. */
const RING = { line: 2, out: 5 };
const styles = StyleSheet.create({ row: { flexDirection: 'row', gap: SPACE[2], marginTop: SPACE[4], marginHorizontal: -RING.out }, ring: { flex: 1, height: 76, padding: RING.out - RING.line, borderWidth: RING.line, borderRadius: around(RADIUS.swatch, RING.out), borderCurve: 'continuous' }, page: { flex: 1, borderRadius: RADIUS.swatch, borderCurve: 'continuous', overflow: 'hidden', alignItems: 'center', justifyContent: 'flex-end', paddingBottom: SPACE[1] } });
