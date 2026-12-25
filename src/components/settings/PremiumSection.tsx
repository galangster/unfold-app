import { useState } from 'react';
import { Linking, View } from 'react-native';
import { showDialog } from '@/lib/dialog';
import { useRouter } from 'expo-router';
import { ArrowCounterClockwiseIcon, CreditCardIcon, GiftIcon } from '@/components/icons';
import { usePremiumAccessPolicy } from '@/hooks/usePremiumAccessPolicy';
import { Touch } from '@/lib/haptics';
import { logger } from '@/lib/logger';
import { resolveRestoreOutcome } from '@/lib/paywall-guardrails';
import { restorePurchases } from '@/lib/revenuecatClient';
import { useUnfoldStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { canGift } from './premium-group';
import { SettingsRow } from './SettingsRow';
import { SettingsSectionHeader, getSettingsCardStyle } from './SettingsSectionHeader';
import { SETTINGS_TITLES } from './settings-section-scroll';

/** The subscription and gifts, and the way back to a subscription this device has lost. */
export function PremiumSection() {
  const router = useRouter();
  const { colors } = useTheme();
  // Not known yet, as offline, may be either, so both rows are there.
  const policy = usePremiumAccessPolicy();
  const updateUser = useUnfoldStore((state) => state.updateUser);
  const [isRestoring, setIsRestoring] = useState(false);

  const restore = async () => {
    Touch.press();
    setIsRestoring(true);
    try {
      const outcome = resolveRestoreOutcome(await restorePurchases());
      if (outcome.kind === 'success') {
        // The app also hears of it by itself, but that takes one more answer from the App Store.
        updateUser({ isPremium: true });
        Touch.success();
        showDialog('Premium is back');
      } else {
        Touch.warning();
        showDialog(outcome.kind === 'error' ? outcome.message : 'Restore didn’t work. Try again.');
      }
    } catch (error) {
      logger.warn('[settings] Restore did not finish', error);
      Touch.error();
      showDialog('Restore didn’t work. Try again.');
    } finally {
      setIsRestoring(false);
    }
  };

  return (
    <>
      <SettingsSectionHeader label={SETTINGS_TITLES.premium} />
      <View style={getSettingsCardStyle(colors)}>
        {policy !== 'denied' && (
          <SettingsRow
            icon={CreditCardIcon}
            label="Manage subscription"
            detail="Change or cancel it in the App Store"
            opensLink
            last={!canGift && policy === 'granted'}
            onPress={() => { void Linking.openURL('https://apps.apple.com/account/subscriptions'); }}
          />
        )}
        {policy !== 'granted' && (
          <SettingsRow
            icon={ArrowCounterClockwiseIcon}
            label="Restore purchases"
            detail={isRestoring ? 'Looking for your subscription' : 'If you already have Premium'}
            busy={isRestoring}
            last={!canGift}
            testID="restore-purchases"
            onPress={() => { void restore(); }}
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
    </>
  );
}
