/**
 * CompanionPersonalityOptions
 * The three ways the companion can talk. A choice saves at once. Shared by
 * the settings section and the sheet in the chat, so the two never differ.
 */
import { View, StyleSheet } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { TouchableOpacity } from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';
import { FontFamily, FontSize } from '@/constants/fonts';
import { Spacing, PressOpacity } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { useUnfoldStore } from '@/lib/store';
import { COMPANION_PERSONALITIES, resolveCompanionPersonality } from '@/lib/companion-personality';
import { getSettingsCardStyle } from '@/components/settings/SettingsSectionHeader';
import { Radius } from '@/constants/radius';

/** `bare` leaves out the card, for a list that already sits in one. */
export function CompanionPersonalityOptions({ bare = false }: { bare?: boolean }) {
  const { colors } = useTheme();
  const user = useUnfoldStore((state) => state.user);
  const updateUser = useUnfoldStore((state) => state.updateUser);
  const stored = user?.companionPersonality;
  const selected = resolveCompanionPersonality(stored);

  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Companion personality" style={bare ? undefined : getSettingsCardStyle(colors)}>
      {COMPANION_PERSONALITIES.map((option, index) => (
        <TouchableOpacity
          key={option.value}
          accessibilityRole="radio"
          accessibilityLabel={option.label}
          accessibilityHint={option.description}
          accessibilityState={{ checked: selected === option.value, disabled: !user }}
          disabled={!user}
          activeOpacity={PressOpacity.default}
          onPress={() => {
            if (stored === option.value) return;
            void Haptics.selectionAsync();
            updateUser({ companionPersonality: option.value });
          }}
          style={[styles.row, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}
        >
          <View style={styles.copy}>
            <Text style={[styles.label, { color: colors.text }]}>{option.label}</Text>
            <Text style={[styles.optionDescription, { color: colors.textMuted }]}>{option.description}</Text>
          </View>
          <View accessible={false} style={[styles.radio, { borderColor: selected === option.value ? colors.accent : colors.textMuted }]}>
            {selected === option.value && <View style={[styles.dot, { backgroundColor: colors.accent }]} />}
          </View>
        </TouchableOpacity>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 60, padding: Spacing['4'], gap: Spacing['3'] },
  copy: { flex: 1, minWidth: 0 },
  label: { fontFamily: FontFamily.uiMedium, fontSize: FontSize.base },
  optionDescription: { fontFamily: FontFamily.ui, fontSize: FontSize.sm, marginTop: Spacing['1'] },
  radio: { width: 22, height: 22, borderRadius: Radius.full, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: Radius.full },
});
