import { DEVICE_WORD } from '@/lib/device-word';
import { JournalLockRow } from './JournalLockRow';
import { SoundEffectsRow } from './SoundEffectsSection';
import { showDialog } from '@/lib/dialog';
import { useCallback, useState, type ReactNode } from 'react';
import { View, Linking, StyleSheet } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { SETTINGS_SECTIONS, SETTINGS_TITLES, type SettingsSection } from '@/components/settings/settings-sections';
import { useRouter } from 'expo-router';
import * as Application from 'expo-application';
import { BookOpenTextIcon, CircleIcon, FireIcon, NoteIcon, ShieldCheckIcon, TrashIcon } from '@/components/icons';
import { Spacing, Page } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { YEAR_KEEP_WORDS, useYearChoice } from '@/lib/church-year-choice';
import { LEGAL_LINKS } from '@/lib/push-notification-helpers';
import { performFullLocalReset } from '@/lib/full-reset';
import { logger } from '@/lib/logger';
import { EraseEverythingSheet } from '@/components/settings/EraseEverythingSheet';
import { PremiumFeatureSheet } from '@/components/PremiumFeatureSheet';
import { AppearanceSection } from '@/components/settings/AppearanceSection';
import { NewsRow } from '@/components/settings/NewsRow';
import { AnnounceRow } from '@/components/settings/AnnounceRow';
import { RemindersSection } from '@/components/settings/RemindersSection';
import { WritingStyleRows } from '@/components/settings/WritingStyleSection';
import { SupportSection } from '@/components/settings/SupportSection';
import { QaToolsSection } from '@/components/settings/QaToolsSection';
import { PersonalContextSection } from '@/components/settings/PersonalContextSection';
import { CompanionPersonalitySection } from '@/components/settings/CompanionPersonalitySection';
import { PremiumSection } from '@/components/settings/PremiumSection';
import { SettingsRow } from '@/components/settings/SettingsRow';
import { GroupNamedByPage, SettingsSectionHeader, getSettingsCardStyle } from '@/components/settings/SettingsSectionHeader';
import { Touch } from '@/lib/haptics';
import { Type } from '@/constants/typography';

const SERVER_ERASE_NOT_CONFIRMED_TITLE = 'Not fully erased';
const SERVER_ERASE_NOT_CONFIRMED_MESSAGE =
  `This ${DEVICE_WORD} is clear, but the copy on Unfold’s servers may remain. Contact support to have it removed.`;

interface ProfileSettingsSectionsProps {
  /** One group by itself, for a page that carries its name. */
  only?: SettingsSection;
}

/**
 * Every setting, or one group of them.
 * Owns reset, premium-sheet, and section composition so those are not copied.
 * What shapes the reading comes first; help, legal and data come last.
 */
export function ProfileSettingsSections({ only }: ProfileSettingsSectionsProps) {
  const router = useRouter();
  const { colors } = useTheme();
  const yearKeep = useYearChoice((s) => s.keep);
  const [premiumFeature, setPremiumFeature] = useState<'voice' | 'theme' | 'font' | 'general' | null>(null);
  const [isErasing, setIsErasing] = useState(false);
  const [askingToErase, setAskingToErase] = useState(false);

  const eraseEverything = useCallback(async () => {
    setIsErasing(true);
    try {
      const { serverErase } = await performFullLocalReset();
      router.dismissAll();
      setTimeout(() => router.replace('/'), 50);
      if (!serverErase.ok) {
        setTimeout(() => {
          showDialog(SERVER_ERASE_NOT_CONFIRMED_TITLE, SERVER_ERASE_NOT_CONFIRMED_MESSAGE);
        }, 600);
      }
    } catch (error) {
      logger.warn('[settings] Erase did not finish', error);
      Touch.error();
      showDialog('That didn’t finish', 'Try again.');
    } finally {
      setIsErasing(false);
    }
  }, [router]);

  // The sheet has said what goes and what stays. This is the last step back.
  const askOnceMore = useCallback(() => {
    Touch.warning();
    showDialog('This can’t be undone', undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Erase everything', style: 'destructive', onPress: () => { void eraseEverything(); } },
    ]);
  }, [eraseEverything]);

  const groups: Record<SettingsSection, ReactNode> = {
    readings: (
      <>
        <PersonalContextSection>
          <WritingStyleRows />
        </PersonalContextSection>
        <View style={getSettingsCardStyle(colors)}>
          <SettingsRow icon={CircleIcon} label="The church year" detail={YEAR_KEEP_WORDS[yearKeep].label} last onPress={() => router.push({ pathname: '/year', params: { ask: '1' } })} />
        </View>
      </>
    ),
    companion: <CompanionPersonalitySection />,
    reminders: (
      <>
        <RemindersSection />
        <NewsRow />
        <View style={getSettingsCardStyle(colors)}>
          <SettingsRow icon={FireIcon} label="Your streak" detail="Freezes, and weekends off" last onPress={() => router.push('/streak-settings')} />
        </View>
      </>
    ),
    appearance: (
      <AppearanceSection onPremiumFeature={setPremiumFeature}>
        <SoundEffectsRow />
      </AppearanceSection>
    ),
    premium: <PremiumSection />,
    support: (
      <>
        <SupportSection />
        <AnnounceRow />
        {/* A group of its own under Help and feedback, so it keeps its name on that page. */}
        <GroupNamedByPage.Provider value={false}>
          <QaToolsSection />
        </GroupNamedByPage.Provider>
      </>
    ),
    data: (
      <>
        <SettingsSectionHeader label={SETTINGS_TITLES.data} />
        <View style={getSettingsCardStyle(colors)}>
          <JournalLockRow />
          <SettingsRow icon={ShieldCheckIcon} label="Privacy Policy" opensLink onPress={() => { void Linking.openURL(LEGAL_LINKS.privacy); }} />
          <SettingsRow icon={NoteIcon} label="Terms of Use" opensLink onPress={() => { void Linking.openURL(LEGAL_LINKS.terms); }} />
          <SettingsRow icon={BookOpenTextIcon} label="Bible copyright" onPress={() => router.push('/(tabs)/(you)/bible-translations')} />
          <SettingsRow
            icon={TrashIcon}
            label="Erase everything"
            detail={isErasing ? 'Erasing. Keep Unfold open' : `From this ${DEVICE_WORD} and Unfold’s servers`}
            destructive
            busy={isErasing}
            last
            testID="erase-everything"
            onPress={() => {
              Touch.warning();
              setAskingToErase(true);
            }}
          />
        </View>
      </>
    ),
  };
  const shown = only ? [only] : SETTINGS_SECTIONS;

  return (
    <GroupNamedByPage.Provider value={only !== undefined}>
      {shown.map((name) => (
        <View key={name} style={styles.sectionBlock}>
          {groups[name]}
        </View>
      ))}

      {/* The version is what a reader is asked for when something is wrong. */}
      {!only || only === 'support' || only === 'data' ? (
        <View style={styles.foot}>
          <Text style={[styles.app, { color: colors.textMuted }]}>Unfold</Text>
          <Text style={[styles.version, { color: colors.textMuted }]}>
            Version {Application.nativeApplicationVersion ?? '1.0.0'}
          </Text>
        </View>
      ) : null}

      <EraseEverythingSheet visible={askingToErase} onClose={() => setAskingToErase(false)} onErase={askOnceMore} />

      <PremiumFeatureSheet
        visible={!!premiumFeature}
        onClose={() => {
          setPremiumFeature(null);
        }}
        feature={premiumFeature ?? 'general'}
      />
    </GroupNamedByPage.Provider>
  );
}

const styles = StyleSheet.create({
  sectionBlock: {
    paddingHorizontal: Page.gutter,
  },
  foot: { alignItems: 'center', marginTop: Spacing['6'], marginBottom: Spacing['6'] },
  app: { ...Type.line.title.xl },
  version: { ...Type.line.text.xs, marginTop: Spacing['1'] },
});
