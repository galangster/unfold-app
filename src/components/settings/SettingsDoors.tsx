import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { BellIcon, BookOpenTextIcon, ChatCircleIcon, CreditCardIcon, TextAaIcon } from '@/components/icons';
import { Spacing } from '@/constants/spacing';
import { usePremiumAccessPolicy } from '@/hooks/usePremiumAccessPolicy';
import { COMPANION_PERSONALITIES, resolveCompanionPersonality } from '@/lib/companion-personality';
import { areNotificationsEnabled } from '@/lib/notifications';
import { useUnfoldStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { SettingsRow } from './SettingsRow';
import { SettingsSectionHeader, getSettingsCardStyle } from './SettingsSectionHeader';
import { DEPTH_OPTIONS, TONE_OPTIONS } from './WritingStyleSection';
import type { SettingsSection } from './settings-section-scroll';

/** The reminders that are on, in the order the day meets them. */
export function remindersSummary(on: { daily: boolean; midday: boolean; evening: boolean }): string {
  const names = [on.daily && 'daily', on.midday && 'midday', on.evening && 'evening'].filter(Boolean).join(', ');
  return names ? names[0].toUpperCase() + names.slice(1) : 'Off';
}

/** One row for each group on the Settings page, with what is chosen now. */
export function SettingsDoors() {
  const router = useRouter();
  const { colors } = useTheme();
  const user = useUnfoldStore((s) => s.user);
  const midday = useUnfoldStore((s) => s.middayCheckInEnabled);
  const evening = useUnfoldStore((s) => s.eveningWindDownEnabled);
  const granted = usePremiumAccessPolicy() === 'granted';
  const hasPremiumGroup = granted || Platform.OS === 'ios';
  const [notificationsAllowed, setNotificationsAllowed] = useState(false);
  const wantsDaily = Boolean(user?.reminderTime) && (user?.dailyReminderEnabled ?? true);

  // Asked again when the choice changes, because that is when permission can change too.
  useEffect(() => {
    let current = true;
    void areNotificationsEnabled().then((allowed) => { if (current) setNotificationsAllowed(allowed); });
    return () => { current = false; };
  }, [wantsDaily]);

  const open = (section?: SettingsSection) => () => {
    void Haptics.selectionAsync();
    router.push({ pathname: '/(tabs)/(you)/settings', params: section ? { section } : {} });
  };
  const tone = TONE_OPTIONS.find((option) => option.value === (user?.writingStyle?.tone ?? 'warm'))?.label;
  const depth = DEPTH_OPTIONS.find((option) => option.value === (user?.writingStyle?.depth ?? 'balanced'))?.label;
  const personality = resolveCompanionPersonality(user?.companionPersonality);

  return (
    <View style={styles.block}>
      <SettingsSectionHeader label="Settings" />
      <View style={getSettingsCardStyle(colors)}>
        <SettingsRow icon={BookOpenTextIcon} label="Your readings" detail={`${tone} · ${depth}`} onPress={open()} />
        <SettingsRow
          icon={ChatCircleIcon}
          label="Companion"
          detail={COMPANION_PERSONALITIES.find((option) => option.value === personality)?.label}
          onPress={open('companion')}
        />
        <SettingsRow
          icon={BellIcon}
          label="Reminders"
          detail={remindersSummary({ daily: wantsDaily && notificationsAllowed, midday: granted && midday, evening: granted && evening })}
          onPress={open('reminders')}
        />
        <SettingsRow icon={TextAaIcon} label="Preferences" detail="Theme, font and text size" onPress={open('appearance')} />
        <SettingsRow
          icon={CreditCardIcon}
          label={hasPremiumGroup ? 'Premium, help and data' : 'Help and data'}
          last
          onPress={open(hasPremiumGroup ? 'premium' : 'support')}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { paddingHorizontal: Spacing['6'] },
});
