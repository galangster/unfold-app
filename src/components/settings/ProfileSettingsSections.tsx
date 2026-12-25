import { SoundEffectsRow } from './SoundEffectsSection';
import { showDialog } from '@/lib/dialog';
import { useCallback, useState } from 'react';
import { View, Linking, StyleSheet, type LayoutChangeEvent } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import type { SettingsSection } from '@/components/settings/settings-section-scroll';
import { useRouter } from 'expo-router';
import * as Application from 'expo-application';
import { BookOpenTextIcon, CreditCardIcon, NoteIcon, GiftIcon, ShieldCheckIcon, TrashIcon } from '@/components/icons';
import { Spacing, Page } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { LEGAL_LINKS } from '@/lib/push-notification-helpers';
import { performFullLocalReset } from '@/lib/full-reset';
import { logger } from '@/lib/logger';
import { EraseEverythingSheet } from '@/components/settings/EraseEverythingSheet';
import { PremiumFeatureSheet } from '@/components/PremiumFeatureSheet';
import { AppearanceSection } from '@/components/settings/AppearanceSection';
import { RemindersSection } from '@/components/settings/RemindersSection';
import { WritingStyleRows } from '@/components/settings/WritingStyleSection';
import { SupportSection } from '@/components/settings/SupportSection';
import { QaToolsSection } from '@/components/settings/QaToolsSection';
import { PersonalContextSection } from '@/components/settings/PersonalContextSection';
import { CompanionPersonalitySection } from '@/components/settings/CompanionPersonalitySection';
import { canGift, hasPremiumGroup } from '@/components/settings/premium-group';
import { SettingsRow } from '@/components/settings/SettingsRow';
import { usePremiumAccessPolicy } from '@/hooks/usePremiumAccessPolicy';
import { SettingsSectionHeader, getSettingsCardStyle } from '@/components/settings/SettingsSectionHeader';
import { Touch } from '@/lib/haptics';
import { Type } from '@/constants/typography';

const SERVER_ERASE_NOT_CONFIRMED_TITLE = 'Not fully erased';
const SERVER_ERASE_NOT_CONFIRMED_MESSAGE =
  "This phone is clear, but the copy on Unfold’s servers may remain. Contact support to have it removed.";

export type { SettingsSection } from '@/components/settings/settings-section-scroll';
export { useSettingsSectionScroll } from '@/components/settings/settings-section-scroll';

interface ProfileSettingsSectionsProps {
  onSectionLayout?: (target: SettingsSection) => (e: LayoutChangeEvent) => void;
}

/**
 * Every setting, on the Settings page. On an open folding display it sits beside the profile instead.
 * Owns reset, premium-sheet, and section composition so those are not copied.
 * What shapes the reading comes first; help, legal and data come last.
 */
export function ProfileSettingsSections({ onSectionLayout }: ProfileSettingsSectionsProps) {
  const router = useRouter();
  const { colors } = useTheme();
  const [premiumFeature, setPremiumFeature] = useState<'voice' | 'theme' | 'font' | 'general' | null>(null);
  const policy = usePremiumAccessPolicy();
  const isPremium = policy === 'granted';
  const [isErasing, setIsErasing] = useState(false);
  const [askingToErase, setAskingToErase] = useState(false);

  const eraseEverything = useCallback(async () => {
    setIsErasing(true);
    Touch.press();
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

  return (
    <>
      <View style={styles.sectionBlock}>
        <PersonalContextSection>
          <WritingStyleRows />
        </PersonalContextSection>
      </View>

      <View style={styles.sectionBlock} onLayout={onSectionLayout?.('companion')}>
        <CompanionPersonalitySection />
      </View>

      <View style={styles.sectionBlock} onLayout={onSectionLayout?.('reminders')}>
        <RemindersSection />
      </View>

      <View style={styles.sectionBlock} onLayout={onSectionLayout?.('appearance')}>
        <AppearanceSection onPremiumFeature={setPremiumFeature}>
          <SoundEffectsRow />
        </AppearanceSection>
      </View>

      {hasPremiumGroup(policy) && (
        <View style={styles.sectionBlock} onLayout={onSectionLayout?.('premium')}>
          <SettingsSectionHeader label="Premium" />
          <View style={getSettingsCardStyle(colors)}>
            {isPremium && (
              <SettingsRow
                icon={CreditCardIcon}
                label="Manage subscription"
                detail="Change or cancel it in the App Store"
                opensLink
                last={!canGift}
                onPress={() => { void Linking.openURL('https://apps.apple.com/account/subscriptions'); }}
              />
            )}
            {canGift && (
              <SettingsRow
                icon={GiftIcon}
                label="Gifts"
                detail="Give Premium, or claim a gift"
                last
                onPress={() => router.push('/(tabs)/(you)/gifts')}
              />
            )}
          </View>
        </View>
      )}

      <View style={styles.sectionBlock} onLayout={onSectionLayout?.('support')}>
        <SupportSection />
      </View>

      <View style={styles.sectionBlock}>
        <QaToolsSection />
      </View>

      <View style={styles.sectionBlock} onLayout={onSectionLayout?.('data')}>
        <SettingsSectionHeader label="Your data" />
        <View style={getSettingsCardStyle(colors)}>
          <SettingsRow icon={BookOpenTextIcon} label="Bible translations" onPress={() => router.push('/(tabs)/(you)/bible-translations')} />
          <SettingsRow icon={ShieldCheckIcon} label="Privacy Policy" opensLink onPress={() => { void Linking.openURL(LEGAL_LINKS.privacy); }} />
          <SettingsRow icon={NoteIcon} label="Terms of Use" opensLink onPress={() => { void Linking.openURL(LEGAL_LINKS.terms); }} />
          <SettingsRow
            icon={TrashIcon}
            label="Erase everything"
            detail={isErasing ? 'Erasing. Keep Unfold open' : 'From this phone and Unfold’s servers'}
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

        <View style={{ marginTop: Spacing['6'], alignItems: 'center', marginBottom: Spacing['6'] }}>
          <Text
            style={{
              ...Type.line.title.xl,
              color: colors.textMuted,
            }}
          >
            Unfold
          </Text>
          <Text
            style={{
              ...Type.line.text.xs,
              color: colors.textMuted,
              marginTop: Spacing['1'],
            }}
          >
            Version {Application.nativeApplicationVersion ?? '1.0.0'}
          </Text>
        </View>
      </View>

      <EraseEverythingSheet visible={askingToErase} onClose={() => setAskingToErase(false)} onErase={askOnceMore} />

      <PremiumFeatureSheet
        visible={!!premiumFeature}
        onClose={() => {
          setPremiumFeature(null);
        }}
        feature={premiumFeature ?? 'general'}
      />
    </>
  );
}

const styles = StyleSheet.create({
  sectionBlock: {
    paddingHorizontal: Page.gutter,
  },
});
