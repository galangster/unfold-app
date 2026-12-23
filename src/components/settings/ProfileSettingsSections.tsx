import { SoundEffectsRow } from './SoundEffectsSection';
import { useCallback, useState } from 'react';
import { View, Alert, ActivityIndicator, Linking, Platform, StyleSheet, type LayoutChangeEvent } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import type { SettingsSection } from '@/components/settings/settings-section-scroll';
import { TouchableOpacity } from 'react-native-gesture-handler';
import { useRouter } from 'expo-router';
import * as Application from 'expo-application';
import * as Haptics from 'expo-haptics';
import { CreditCardIcon, GiftIcon, TrashIcon } from '@/components/icons';
import { FontFamily, FontSize } from '@/constants/fonts';
import { Spacing, PressOpacity, IconSize } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { LEGAL_LINKS } from '@/lib/push-notification-helpers';
import { performFullLocalReset } from '@/lib/full-reset';
import { PremiumFeatureSheet } from '@/components/PremiumFeatureSheet';
import { AppearanceSection } from '@/components/settings/AppearanceSection';
import { RemindersSection } from '@/components/settings/RemindersSection';
import { WritingStyleRows } from '@/components/settings/WritingStyleSection';
import { SupportSection } from '@/components/settings/SupportSection';
import { QaToolsSection } from '@/components/settings/QaToolsSection';
import { PersonalContextSection } from '@/components/settings/PersonalContextSection';
import { CompanionPersonalitySection } from '@/components/settings/CompanionPersonalitySection';
import { SettingsRow } from '@/components/settings/SettingsRow';
import { usePremiumAccessPolicy } from '@/hooks/usePremiumAccessPolicy';
import { SettingsSectionHeader, getSettingsCardStyle } from '@/components/settings/SettingsSectionHeader';

const SERVER_ERASE_NOT_CONFIRMED_TITLE = 'Server data not confirmed deleted';
const SERVER_ERASE_NOT_CONFIRMED_MESSAGE =
  "Your data was deleted from this device, but we couldn't confirm that your synced data was deleted from Unfold's servers. This device is no longer linked to it. If you'd like it removed, contact us from the Support section in Settings.";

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
  const isPremium = usePremiumAccessPolicy() === 'granted';
  const canGift = Platform.OS === 'ios';
  const showPremium = isPremium || canGift;
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);

  const handleResetData = useCallback(async () => {
    if (isDeletingAccount) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    Alert.alert(
      'Reset app data?',
      'This will permanently delete all your devotionals, journal entries, and settings.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Continue',
          onPress: () => {
            Alert.alert(
              'Are you absolutely sure?',
              "This deletes app data and asks Unfold to erase synced content. Gift records remain unless you first use Gift a year of Unfold > Delete gift account. This cannot be undone.",
              [
                { text: 'Go back', style: 'cancel' },
                {
                  text: 'Reset app data',
                  style: 'destructive',
                  onPress: async () => {
                    setIsDeletingAccount(true);
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                    try {
                      const { serverErase } = await performFullLocalReset();
                      router.dismissAll();
                      setTimeout(() => router.replace('/'), 50);
                      if (!serverErase.ok) {
                        setTimeout(() => {
                          Alert.alert(SERVER_ERASE_NOT_CONFIRMED_TITLE, SERVER_ERASE_NOT_CONFIRMED_MESSAGE);
                        }, 600);
                      }
                    } finally {
                      setIsDeletingAccount(false);
                    }
                  },
                },
              ],
            );
          },
        },
      ],
    );
  }, [isDeletingAccount, router]);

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

      {showPremium && (
        <View style={styles.sectionBlock} onLayout={onSectionLayout?.('premium')}>
          <SettingsSectionHeader label="Premium" />
          <View style={getSettingsCardStyle(colors)}>
            {isPremium && (
              <SettingsRow
                icon={CreditCardIcon}
                label="Manage subscription"
                opensLink
                last={!canGift}
                onPress={() => { void Linking.openURL('https://apps.apple.com/account/subscriptions'); }}
              />
            )}
            {canGift && (
              <SettingsRow
                icon={GiftIcon}
                label="Gift a year of Unfold"
                detail="Give one, or claim one you were sent"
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

      <View style={styles.sectionBlock}>
        <SettingsSectionHeader label="Data" />

        <View style={getSettingsCardStyle(colors)}>
          <TouchableOpacity
            activeOpacity={PressOpacity.default}
            onPress={handleResetData}
            disabled={isDeletingAccount}
            accessibilityState={{ disabled: isDeletingAccount }}
            accessibilityRole="button"
            accessibilityLabel="Reset app data"
          >
            <View
              style={{
                paddingVertical: Spacing['3.5'],
                paddingHorizontal: Spacing['4'],
                flexDirection: 'row',
                alignItems: 'center',
                opacity: isDeletingAccount ? 0.6 : 1,
              }}
            >
              {isDeletingAccount ? (
                <ActivityIndicator size="small" color={colors.error} />
              ) : (
                <TrashIcon size={IconSize.xl} color={colors.error} weight="light" />
              )}
              <Text
                style={{
                  fontFamily: FontFamily.ui,
                  fontSize: FontSize.subhead,
                  color: colors.error,
                  marginLeft: Spacing['3'],
                  flex: 1,
                  flexShrink: 1,
                }}
              >
                {isDeletingAccount ? 'Resetting...' : 'Reset app data'}
              </Text>
            </View>
          </TouchableOpacity>
        </View>

        <View style={{ marginTop: Spacing['6'], alignItems: 'center', marginBottom: Spacing['6'] }}>
          <Text
            style={{
              fontFamily: FontFamily.display,
              fontSize: FontSize.title,
              color: colors.textMuted,
            }}
          >
            Unfold
          </Text>
          <Text
            style={{
              fontFamily: FontFamily.ui,
              fontSize: FontSize.xs,
              color: colors.textMuted,
              marginTop: Spacing['1'],
            }}
          >
            Version {Application.nativeApplicationVersion ?? '1.0.0'}
          </Text>
          <View style={styles.legal}>
            {([['Privacy Policy', LEGAL_LINKS.privacy], ['Terms of Use', LEGAL_LINKS.terms]] as const).map(([label, url]) => (
              <TouchableOpacity
                key={label}
                activeOpacity={PressOpacity.default}
                accessibilityRole="link"
                accessibilityLabel={label}
                onPress={() => { void Linking.openURL(url); }}
                style={styles.legalLink}
              >
                <Text style={[styles.legalText, { color: colors.textMuted }]}>{label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </View>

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
    paddingHorizontal: Spacing['6'],
  },
  legal: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: Spacing['5'], marginTop: Spacing['2'] },
  legalLink: { minHeight: 44, justifyContent: 'center' },
  legalText: { fontFamily: FontFamily.ui, fontSize: FontSize.footnote },
});
