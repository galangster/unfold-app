import { Pressable, StyleSheet, Text, View } from 'react-native';
import { DARK, LIGHT, type Theme } from '../theme';
import { face } from '../type';
import { Size, Under, type LiftHandle } from './Lift';

export const TEXT = { min: 18, max: 30, start: 22, height: 214 };

export function TextSheet({ lift, open, wide, inset, theme, size, onSize, onDark }: { lift: LiftHandle; open: boolean; wide: boolean; inset: number; theme: Theme; size: number; onSize: (v: number) => void; onDark: (v: boolean) => void }) {
  return (
    <Under lift={lift} open={open} wide={wide} theme={theme} height={TEXT.height} label="Text">
      <View style={{ paddingRight: inset }}>
      <Size value={size} min={TEXT.min} max={TEXT.max} onChange={onSize} theme={theme} />
      <View style={styles.row}>
        {[LIGHT, DARK].map((t) => {
          const on = t.dark === theme.dark;
          return (
            <Pressable key={String(t.dark)} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={t.dark ? 'Dark' : 'Light'} onPress={() => onDark(t.dark)}
              style={[styles.swatch, { backgroundColor: t.paper, borderColor: on ? theme.ink : theme.line, borderWidth: on ? 2 : 1 }]}>
              <Text maxFontSizeMultiplier={1.2} style={{ ...face('read', 24), color: t.ink }}>Aa</Text>
            </Pressable>
          );
        })}
      </View>
      </View>
    </Under>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', gap: 12, marginTop: 20 }, swatch: { flex: 1, height: 64, borderRadius: 20, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' } });
