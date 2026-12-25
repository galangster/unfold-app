import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { BellIcon, BookOpenTextIcon, ChatCircleIcon, CrownIcon, GiftIcon, InfoIcon, ShieldCheckIcon, TextAaIcon } from '@/components/icons';
import { THEME_PAGES } from '@/components/appearance/ThemePages';
import { Page } from '@/constants/spacing';
import { useNotificationPermission } from '@/hooks/useNotificationPermission';
import { usePremiumAccessPolicy } from '@/hooks/usePremiumAccessPolicy';
import { COMPANION_PERSONALITIES, resolveCompanionPersonality } from '@/lib/companion-personality';
import { resolveEffectiveAccentThemeId } from '@/lib/accent-theme-policy';
import { ACCENT_THEMES, useUnfoldStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { canGift } from './premium-group';
import { SettingsRow } from './SettingsRow';
import { SettingsSectionHeader, getSettingsCardStyle } from './SettingsSectionHeader';
import { DEPTH_OPTIONS, TONE_OPTIONS } from './WritingStyleSection';
import { SETTINGS_TITLES, type SettingsSection } from './settings-sections';
import { Touch } from '@/lib/haptics';

/** The reminders that are on, in the order the day meets them. */
export function remindersSummary(on: { daily: boolean; midday: boolean; evening: boolean }): string {
  const names = [on.daily && 'daily', on.midday && 'midday', on.evening && 'evening'].filter(Boolean).join(', ');
  return names ? names[0].toUpperCase() + names.slice(1) : 'Off';
}

/**
 * One row for each group of settings, with what is chosen now. Each opens a page
 * of its own, or lights up as the group beside it when `beside` says which that is.
 */
export function SettingsDoors({ beside }: { beside?: { shown: SettingsSection; onShow: (section: SettingsSection) => void } }) {
  const router = useRouter();
  const { colors } = useTheme();
  const user = useUnfoldStore((s) => s.user);
  const midday = useUnfoldStore((s) => s.middayCheckInEnabled);
  const evening = useUnfoldStore((s) => s.eveningWindDownEnabled);
  const policy = usePremiumAccessPolicy();
  const granted = policy === 'granted';
  const { permission } = useNotificationPermission();
  // Until the phone answers, the row says what the reader chose.
  const reachable = permission === null || permission === 'granted';
  const wantsDaily = Boolean(user?.reminderTime) && (user?.dailyReminderEnabled ?? true);

  const door = (section: SettingsSection) => ({ onPress: open(section), chosen: beside ? beside.shown === section : undefined });
  const open = (section: SettingsSection) => () => {
    void Touch.select();
    if (beside) beside.onShow(section);
    else router.push({ pathname: '/(tabs)/(you)/settings', params: { section } });
  };
  const tone = TONE_OPTIONS.find((option) => option.value === (user?.writingStyle?.tone ?? 'warm'))?.label;
  const depth = DEPTH_OPTIONS.find((option) => option.value === (user?.writingStyle?.depth ?? 'balanced'))?.label;
  const theme = THEME_PAGES.find((page) => page.value === (user?.themeMode ?? 'dark'))?.label;
  const accentId = resolveEffectiveAccentThemeId(user?.accentTheme, policy);
  const accent = ACCENT_THEMES.find((option) => option.id === accentId)?.name;
  const personality = resolveCompanionPersonality(user?.companionPersonality);

  return (
    <View style={styles.block}>
      <SettingsSectionHeader label="Settings" />
      <View style={[getSettingsCardStyle(colors), styles.card]}>
        <SettingsRow icon={BookOpenTextIcon} label={SETTINGS_TITLES.readings} detail={`${tone} · ${depth}`} {...door('readings')} />
        <SettingsRow
          icon={ChatCircleIcon}
          label={SETTINGS_TITLES.companion}
          detail={COMPANION_PERSONALITIES.find((option) => option.value === personality)?.label}
          {...door('companion')}
        />
        <SettingsRow
          icon={BellIcon}
          label={SETTINGS_TITLES.reminders}
          detail={remindersSummary({
            daily: reachable && wantsDaily,
            midday: reachable && granted && midday,
            evening: reachable && granted && evening,
          })}
          {...door('reminders')}
        />
        <SettingsRow icon={TextAaIcon} label={SETTINGS_TITLES.appearance} detail={`${theme} · ${accent}`} {...door('appearance')} />
      </View>
      <View style={[getSettingsCardStyle(colors), styles.card]}>
        {/* The offer above is called Premium for a reader who has none, so this row says what else is there. */}
        {policy === 'denied' ? (
          <SettingsRow icon={GiftIcon} label={canGift ? 'Gifts and purchases' : 'Purchases'} detail={canGift ? 'Give, claim, or restore Premium' : 'Restore Premium'} {...door('premium')} />
        ) : (
          <SettingsRow icon={CrownIcon} label={SETTINGS_TITLES.premium} detail={canGift ? 'Your subscription, and gifts' : 'Your subscription'} {...door('premium')} />
        )}
        <SettingsRow icon={InfoIcon} label={SETTINGS_TITLES.support} detail="How Unfold works, feedback, a bug" {...door('support')} />
        <SettingsRow icon={ShieldCheckIcon} label={SETTINGS_TITLES.data} detail="Journal lock, privacy, erase everything" last {...door('data')} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { paddingHorizontal: Page.gutter },
  // The lit row ends where the card's corners do.
  card: { overflow: 'hidden' },
});
