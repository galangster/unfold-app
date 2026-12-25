import { useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { Toggle } from '@/components/ui/Toggle';
import { useTheme } from '@/lib/theme';
import { getSoundEffectsEnabled, setSoundEffectsEnabled } from '@/lib/success-cues';
import { Spacing, Size } from '@/constants/spacing';
import { SpeakerHighIcon } from '@/components/icons';
import { SettingsIcon } from './SettingsRow';
import { Type } from '@/constants/typography';

/** The sound switch: one row for the end of a settings card. */
export function SoundEffectsRow() {
  const { colors } = useTheme();
  const [enabled, setEnabled] = useState(getSoundEffectsEnabled);
  return (
      <View style={styles.row}>
        <SettingsIcon icon={SpeakerHighIcon} />
        <View style={styles.copy}>
          <Text style={[styles.title, { color: colors.text }]}>Sound effects</Text>
          <Text style={[styles.detail, { color: colors.textMuted }]}>For the light, a new reading and a finished day</Text>
        </View>
        <Toggle
          accessibilityLabel="Sound effects"
          accessibilityHint="Plays gentle sounds as you move the light, when a reading appears and when you finish a day"
          value={enabled}
          onValueChange={(next) => {
            setSoundEffectsEnabled(next);
            setEnabled(next);
          }}
        />
      </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', padding: Spacing['4'], gap: Spacing['3.5'], minHeight: Size.rowLarge },
  copy: { flex: 1 },
  title: { ...Type.line.text.subhead },
  detail: { ...Type.block.text.footnote, marginTop: Spacing['0.5'] },
});
