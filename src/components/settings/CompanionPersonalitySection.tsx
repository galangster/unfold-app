import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppText as Text } from '@/components/ui/AppText';
import { ChatCircleIcon, HeartIcon, PencilSimpleIcon, SparkleIcon } from '@/components/icons';
import { CompanionLookOptions } from '@/components/companion/CompanionLookOptions';
import { CompanionPersonalityOptions } from '@/components/companion/CompanionPersonalityOptions';
import { Spacing } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { useUnfoldStore } from '@/lib/store';
import { resolveCompanionMemory } from '@/lib/companion-notes';
import { COMPANION_PERSONALITIES, resolveCompanionPersonality } from '@/lib/companion-personality';
import { resolveCompanionDisplayName } from '@/lib/support-clarity';
import { CompanionNameField } from './CompanionNameField';
import { SettingsReveal, SettingsRow } from './SettingsRow';
import { SettingsSectionHeader, getSettingsCardStyle } from './SettingsSectionHeader';
import { SETTINGS_TITLES } from './settings-sections';
import { Touch } from '@/lib/haptics';
import { Type } from '@/constants/typography';

const LOOK_INSET = Spacing['2.5'];

type Part = 'name' | 'look' | 'talk';

/** Everything that makes the companion the reader's own: its name, how it looks and how it talks. */
export function CompanionPersonalitySection() {
  const { colors } = useTheme();
  const companionName = useUnfoldStore((state) => resolveCompanionDisplayName(state.user?.companionName, state.companionName));
  const selected = useUnfoldStore((state) => resolveCompanionPersonality(state.user?.companionPersonality));
  const memory = useUnfoldStore((state) => {
    const { on, notes } = resolveCompanionMemory(state.user?.companionMemory);
    return on ? notes.length === 0 ? 'Nothing yet' : `${notes.length} ${notes.length === 1 ? 'thing' : 'things'}` : 'Off';
  });
  const router = useRouter();
  const [open, setOpen] = useState<Part | null>(null);
  const row = (part: Part) => ({
    expanded: open === part,
    onPress: () => {
      void Touch.select();
      setOpen(open === part ? null : part);
    },
  });

  return (
    <>
      <SettingsSectionHeader label={SETTINGS_TITLES.companion} />
      <View style={getSettingsCardStyle(colors)}>
        <SettingsRow {...row('name')} icon={PencilSimpleIcon} label="Name" detail={companionName ?? 'Give your Companion a name'} />
        {open === 'name' && (
          <SettingsReveal>
            <View style={styles.reveal}>
              <CompanionNameField onDone={() => setOpen(null)} />
            </View>
          </SettingsReveal>
        )}
        <SettingsRow {...row('look')} icon={SparkleIcon} label={`How ${companionName ?? 'your Companion'} looks`} detail="Shape, color and halo" />
        {open === 'look' && (
          <SettingsReveal>
            <View style={styles.look}>
              <CompanionLookOptions inset={LOOK_INSET} />
            </View>
          </SettingsReveal>
        )}
        <SettingsRow
          {...row('talk')}
          icon={ChatCircleIcon}
          label={`How ${companionName ?? 'your Companion'} talks`}
          detail={COMPANION_PERSONALITIES.find((option) => option.value === selected)?.label}
        />
        {open === 'talk' && (
          <SettingsReveal>
            <Text style={[styles.description, { color: colors.textMuted }]}>
              Choose how {companionName ?? 'your Companion'} talks with you. Change it anytime. Your devotional writing stays the same.
            </Text>
            <CompanionPersonalityOptions bare />
          </SettingsReveal>
        )}
        <SettingsRow
          testID="settings-companion-memory"
          last
          icon={HeartIcon}
          label={`What ${companionName ?? 'your Companion'} remembers`}
          detail={memory}
          onPress={() => {
            Touch.tap();
            router.push('/companion-memory');
          }}
        />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  reveal: { padding: Spacing['4'] },
  // Narrow at the sides, so that all six colors stay on one line of a phone 390 points wide.
  look: { paddingVertical: Spacing['3'], paddingHorizontal: LOOK_INSET },
  description: { ...Type.read.text.footnote, paddingHorizontal: Spacing['4'], paddingTop: Spacing['4'] },
});
