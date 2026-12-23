import { useState } from 'react';
import { View, Switch, StyleSheet } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { useTheme } from '@/lib/theme';
import { getSoundEffectsEnabled, setSoundEffectsEnabled } from '@/lib/success-cues';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Spacing } from '@/constants/spacing';
import { SpeakerHighIcon } from '@/components/icons';
import { SettingsIcon } from './SettingsRow';

/** The sound switch: one row for the end of a settings card. */
export function SoundEffectsRow() {
  const { colors } = useTheme();
  const [enabled, setEnabled] = useState(getSoundEffectsEnabled);
  return (
      <View style={styles.row}>
        <SettingsIcon icon={SpeakerHighIcon} />
        <View style={styles.copy}>
          <Text style={[styles.title, { color: colors.text }]}>Sound effects</Text>
          <Text style={[styles.description, { color: colors.textMuted }]}>
            For new readings and finished days. Quiet in Silent mode.
          </Text>
        </View>
        <Switch
          accessibilityLabel="Sound effects"
          accessibilityHint="Plays gentle sounds when a reading appears or you complete a day"
          value={enabled}
          trackColor={{ true: colors.accent }}
          onValueChange={(next) => {
            setSoundEffectsEnabled(next);
            setEnabled(next);
          }}
        />
      </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', padding: Spacing['4'], gap: Spacing['3.5'], minHeight: 64 },
  copy: { flex: 1 },
  title: { fontFamily: FontFamily.ui, fontSize: FontSize.subhead },
  description: { fontFamily: FontFamily.ui, fontSize: FontSize.footnote, lineHeight: Leading[18], marginTop: Spacing['0.5'] },
});
