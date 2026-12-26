import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { OptionRow } from '@/components/ui/OptionRow';
import { SegmentButton } from '@/components/ui/SegmentButton';
import { Sheet } from '@/components/ui/Sheet';
import { Toggle } from '@/components/ui/Toggle';
import { Gap, Size, Spacing } from '@/constants/spacing';
import { Type, Typography } from '@/constants/typography';
import { Touch } from '@/lib/haptics';
import { PACES, useListeningChoices, WAYS } from '@/lib/listening/choices';
import { musicWhileListening, paceListening } from '@/lib/listening/player';
import { useTheme } from '@/lib/theme';

/** How it looks, how fast it goes, and the music. The voice reads on meanwhile, so each is heard and seen at once. */
export function ListeningSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { colors } = useTheme();
  const { way, pace, music } = useListeningChoices();
  return (
    <Sheet visible={visible} onClose={onClose} bottomPadding={Spacing['6']}>
      {(dismiss) => (
        <>
          <Text accessibilityRole="header" style={[Typography.sheetTitle, { color: colors.text }]}>Ways to listen</Text>
          <View accessibilityRole="radiogroup">
            {WAYS.map(({ id, name, line }, i) => (
              <OptionRow
                key={id}
                inset={false}
                label={name}
                description={line}
                selected={way === id}
                last={i === WAYS.length - 1}
                onPress={() => { Touch.select(); useListeningChoices.setState({ way: id }); dismiss(); }}
              />
            ))}
          </View>
          <Text accessibilityRole="header" style={[styles.name, { color: colors.text }]}>Pace</Text>
          <View style={styles.paces}>
            {PACES.map(({ rate, name }) => (
              <SegmentButton key={rate} label={name} selected={pace === rate} accessibilityLabel={`${name} pace`} onPress={() => { Touch.select(); paceListening(rate); }} style={styles.pace} />
            ))}
          </View>
          <View style={styles.music}>
            <Text style={[styles.label, { color: colors.text }]}>Music under the voice</Text>
            <Toggle accessibilityLabel="Music under the voice" value={music} onValueChange={musicWhileListening} />
          </View>
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  name: { ...Type.block.text.base, marginTop: Spacing['5'], marginBottom: Gap.inside },
  paces: { flexDirection: 'row', gap: Spacing['2'] },
  pace: { flex: 1 },
  music: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing['3'], minHeight: Size.field, marginTop: Spacing['4'] },
  label: { ...Type.block.text.base, flex: 1 },
});
