/**
 * CompanionPersonalityOptions
 * The three ways the companion can talk. A choice saves at once. Shared by
 * the settings section and the sheet in the chat, so the two never differ.
 */
import { View, StyleSheet } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Spacing } from '@/constants/spacing';
import { useUnfoldStore } from '@/lib/store';
import { COMPANION_PERSONALITIES, resolveCompanionPersonality } from '@/lib/companion-personality';
import { OptionCard } from '@/components/ui/OptionCard';

/** `bare` leaves out the card, for a list that already sits in one. */
export function CompanionPersonalityOptions({ bare = false }: { bare?: boolean }) {
  const user = useUnfoldStore((state) => state.user);
  const updateUser = useUnfoldStore((state) => state.updateUser);
  const stored = user?.companionPersonality;
  const selected = resolveCompanionPersonality(stored);

  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Companion personality" style={[styles.options, bare && styles.bare]}>
      {COMPANION_PERSONALITIES.map((option) => (
        <OptionCard
          key={option.value}
          label={option.label}
          description={option.description}
          selected={selected === option.value}
          disabled={!user}
          haptic={false}
          onPress={() => {
            if (stored === option.value) return;
            void Haptics.selectionAsync();
            updateUser({ companionPersonality: option.value });
          }}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ options: { gap: Spacing['2'] }, bare: { padding: Spacing['3'] } });
