import { useCallback, useEffect, useState } from 'react';
import { AccessibilityInfo, Alert, Platform, Share, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SegmentTabs } from '@/components/ui/SegmentTabs';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { AppText as Text } from '@/components/ui/AppText';
import * as AppleAuthentication from 'expo-apple-authentication';
import { useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PAGE_FRAME } from '@/lib/adaptive-layout';
import type { PurchasesPackage } from 'react-native-purchases';
import { SettingsSectionHeader, getSettingsCardStyle } from '@/components/settings/SettingsSectionHeader';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Corner } from '@/constants/radius';
import { Spacing, Stroke, Page, Size } from '@/constants/spacing';
import {
  cancelGiftIntent,
  claimGiftCode,
  clearPendingGiftPurchase,
  deleteGiftAccount,
  GiftApiError,
  hasGiftSession,
  loadMyGifts,
  rememberGiftIntent,
  rememberGiftPurchase,
  resumePendingGiftPurchase,
  restoreMyGift,
  signInForGifts,
  startGiftIntent,
  type GiftClaim,
  type GiftPurchase,
} from '@/lib/gift-api';
import { confirmGiftPremiumAccess, getOfferings, purchaseGiftPackage } from '@/lib/revenuecatClient';
import { useTheme } from '@/lib/theme';
import { useGuardedBack } from '@/hooks/useGuardedBack';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

const GIFT_PRODUCT_ID = 'unfold_premium_gift_year';
/** Gifts are sold through the App Store only; Android readers can still claim one. */
const canBuyGifts = Platform.OS === 'ios';

type GiftTab = 'give' | 'claim';
const TABS = [{ id: 'give', label: 'Give' }, { id: 'claim', label: 'Claim' }] as const;

type GiftAction = 'signin' | 'buy' | 'claim' | 'restore' | 'refresh' | 'delete-account';
type GiftSection = 'signin' | 'buy' | 'gifts' | 'claim';

/** Where the answer to each action shows: beside the button that was pressed. */
const ACTION_SECTION: Record<GiftAction, GiftSection> = {
  signin: 'signin',
  buy: 'buy',
  refresh: 'gifts',
  'delete-account': 'signin',
  claim: 'claim',
  restore: 'claim',
};

function message(error: unknown): string {
  if (error instanceof Error && /AppleAuthentication|RequestUnknownException/.test(error.message)) {
    return 'Sign in with Apple could not finish. Check your Apple Account in Settings and try again.';
  }
  return error instanceof Error ? error.message : 'Something went wrong. Try again.';
}

function giftSessionExpired(error: unknown): boolean {
  return error instanceof GiftApiError && error.code === 'GIFT_SIGN_IN_REQUIRED';
}

async function giftAccessNotice(gift: GiftClaim, action: 'claim' | 'restore'): Promise<string> {
  if (gift.environment === 'SANDBOX') {
    return action === 'claim'
      ? 'Test gift claimed. Sandbox gifts do not unlock Premium.'
      : 'Test gift restored. Sandbox gifts do not unlock Premium.';
  }
  if (!await confirmGiftPremiumAccess()) {
    return action === 'claim'
      ? 'Gift claimed. Premium is still activating. Tap Restore a claimed gift in a moment.'
      : 'Gift found. Premium is still activating. Tap Restore a claimed gift in a moment.';
  }
  const date = new Date(gift.expiresAt).toLocaleDateString();
  return action === 'claim'
    ? `Gift claimed. Your access runs through ${date}.`
    : `Gift restored through ${date}.`;
}

async function loadGiftPackage(): Promise<PurchasesPackage | null> {
  try {
    const result = await getOfferings();
    if (!result.ok) return null;
    return result.data.all.gifts?.availablePackages.find(
      (item) => item.product.identifier === GIFT_PRODUCT_ID,
    ) ?? null;
  } catch {
    return null;
  }
}

/** What VoiceOver says when a wait begins. The button that was pressed shows it. */
const BUSY_COPY: Record<GiftAction, string> = {
  signin: 'Signing in…',
  buy: 'Buying your gift. Keep Unfold open.',
  claim: 'Claiming your gift…',
  restore: 'Looking for your gift…',
  refresh: 'Checking your gifts…',
  'delete-account': 'Deleting your gift account…',
};

export default function GiftsScreen() {
  const goBack = useGuardedBack();
  const { colors, isDark } = useTheme();
  const params = useLocalSearchParams<{ code?: string | string[] }>();
  const linkCode = Array.isArray(params.code) ? params.code[0] : params.code;
  // A gift link brings its reader here to claim.
  const [tab, setTab] = useState<GiftTab>(linkCode ? 'claim' : 'give');
  const [code, setCode] = useState(linkCode ?? '');
  const [signedIn, setSignedIn] = useState(false);
  const [gifts, setGifts] = useState<GiftPurchase[]>([]);
  const [giftPackage, setGiftPackage] = useState<PurchasesPackage | null>(null);
  const [giftLoading, setGiftLoading] = useState(true);
  const [pendingPurchase, setPendingPurchase] = useState(false);
  const [busy, setBusy] = useState<GiftAction | null>(null);
  const [feedbackSection, setFeedbackSection] = useState<GiftSection>('signin');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refreshGifts = useCallback(async () => {
    let pending: 'ready' | 'pending' | 'refunded' | 'expired' | null;
    try { pending = await resumePendingGiftPurchase(); }
    catch (caught) {
      setPendingPurchase(true);
      throw caught;
    }
    setPendingPurchase(pending === 'pending');
    setGifts(await loadMyGifts());
    return pending;
  }, []);

  useEffect(() => {
    let active = true;
    void loadGiftPackage().then((available) => {
      if (!active) return;
      setGiftPackage(available);
      setGiftLoading(false);
    });
    void hasGiftSession().then((present) => {
      if (!active) return;
      setSignedIn(present);
      if (present) void refreshGifts().then((pending) => {
        if (active && pending === 'pending') setNotice('Your purchase is still being confirmed. Do not buy again.');
        if (active && pending === 'expired') setNotice('Your pending purchase request expired. You can try again.');
      }).catch((caught) => {
        if (giftSessionExpired(caught)) setSignedIn(false);
        setError(message(caught));
      });
    });
    return () => { active = false; };
  }, [refreshGifts]);

  const run = async (name: GiftAction, action: () => Promise<void>) => {
    if (busy) return;
    setBusy(name);
    AccessibilityInfo.announceForAccessibility(BUSY_COPY[name]);
    setFeedbackSection(ACTION_SECTION[name]);
    setError(null);
    setNotice(null);
    try { await action(); }
    catch (caught) {
      if (giftSessionExpired(caught)) setSignedIn(false);
      setError(message(caught));
    }
    finally { setBusy(null); }
  };

  const signIn = () => run('signin', async () => {
    await signInForGifts();
    setSignedIn(true);
    const pending = await refreshGifts();
    const restored = await restoreMyGift();
    if (restored) {
      setNotice(await giftAccessNotice(restored, 'restore'));
    } else if (pending === 'pending') {
      setNotice('Your purchase is still being confirmed. Do not buy again.');
    } else if (pending === 'expired') {
      setNotice('Your pending purchase request expired. You can try again.');
    }
  });

  const retryGiftPackage = async () => {
    setGiftLoading(true);
    setGiftPackage(await loadGiftPackage());
    setGiftLoading(false);
  };

  const buy = () => run('buy', async () => {
    if (!giftPackage) return;
    const intentId = await startGiftIntent();
    await rememberGiftIntent(intentId);
    setPendingPurchase(true);
    const purchase = await purchaseGiftPackage(giftPackage);
    if (!purchase.ok) {
      if (purchase.reason === 'user_cancelled') {
        try { await cancelGiftIntent(); }
        finally {
          await clearPendingGiftPurchase();
          setPendingPurchase(false);
        }
        return;
      }
      setNotice('We could not confirm this purchase. Refresh your gifts before you buy again.');
      return;
    }
    try {
      if (purchase.data.transactionId) {
        await rememberGiftPurchase(intentId, purchase.data.transactionId);
      }
      const pending = await refreshGifts();
      if (pending === null) setPendingPurchase(true);
      setNotice(pending === 'ready'
        ? 'Purchase received. Your gift code is ready to share.'
        : pending === 'refunded'
          ? 'This purchase was refunded. Check your App Store purchase history before buying again.'
          : pending === 'expired'
            ? 'The pending purchase request expired. Check your App Store purchase history before trying again.'
        : 'Purchase received. Refresh your gifts after confirmation. Do not buy again.');
    } catch (caught) {
      setPendingPurchase(true);
      if (giftSessionExpired(caught)) setSignedIn(false);
      setNotice('App Store purchase received. Sign in and refresh your gifts before you buy again.');
    }
  });

  const claim = () => run('claim', async () => {
    if (!code.trim()) throw new Error('Enter the code you received.');
    const claimed = await claimGiftCode(code);
    setCode('');
    setNotice(await giftAccessNotice(claimed, 'claim'));
  });

  const restore = () => run('restore', async () => {
    const restored = await restoreMyGift();
    if (!restored) {
      setNotice('No active claimed gift was found for this Apple account.');
      return;
    }
    setNotice(await giftAccessNotice(restored, 'restore'));
  });

  const refresh = () => run('refresh', async () => {
    const pending = await refreshGifts();
    setNotice(pending === 'pending'
      ? 'Your purchase is still being confirmed. Do not buy again.'
      : pending === 'refunded' ? 'This purchase was refunded.'
        : pending === 'expired' ? 'Your pending purchase request expired. You can try again.'
          : 'Your gifts are up to date.');
  });

  const share = (gift: GiftPurchase) => {
    void Share.share({
      message: gift.environment === 'SANDBOX'
        ? `Test gift code ${gift.code}. Open Unfold to try claiming it. Sandbox gifts do not unlock Premium.`
        : `A year of Unfold is yours. Open Unfold and enter gift code ${gift.code}. Your year begins when you claim it.`,
    }).catch(() => Alert.alert('Could not share gift', 'Please try again.'));
  };

  const confirmDeleteAccount = () => {
    Alert.alert(
      'Delete gift account?',
      'You will lose gift purchase history, any unshared codes, and any claimed gift access. Codes you shared remain usable, and gifts already claimed by others stay active. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete gift account', style: 'destructive', onPress: () => {
          void run('delete-account', async () => {
            await deleteGiftAccount();
            setSignedIn(false);
            setGifts([]);
            setPendingPurchase(false);
            setCode('');
            setNotice('Gift account deleted. To remove Apple authorization, open Settings > your name > Sign in with Apple > Unfold > Delete.');
          });
        } },
      ],
    );
  };

  const button = (
    label: string,
    action: GiftAction | null,
    onPress: () => void,
    { disabled = false, variant = 'primary', quiet = false }: { disabled?: boolean; variant?: 'primary' | 'ghost'; quiet?: boolean } = {},
  ) => (
    <Button
      size="lg"
      variant={variant}
      quiet={quiet}
      haptic={false}
      label={label}
      loading={action !== null && busy === action}
      onPress={onPress}
      disabled={disabled || Boolean(busy)}
    />
  );

  const smallText = { fontFamily: FontFamily.ui, fontSize: FontSize.sm, lineHeight: Leading[22] };

  // A reader who has just signed in, or out, no longer sees the section that asked.
  const shownSection = feedbackSection === 'signin' && signedIn ? (tab === 'claim' ? 'claim' : 'gifts') : feedbackSection === 'gifts' && !signedIn ? 'signin' : feedbackSection;
  const feedback = (section: GiftSection) => section !== shownSection || !(error || notice) ? null : (
    <Text
      accessibilityRole={error ? 'alert' : 'text'}
      accessibilityLiveRegion="polite"
      style={[smallText, { color: error ? colors.error : colors.text }]}
    >
      {error ?? notice}
    </Text>
  );

  // Signing in is the first step of buying or claiming, so it stands where that
  // button will be. Each tab has one filled button, for the next thing to do.
  const signInStep = (reason: string) => (
    <>
      <Text style={[smallText, { color: colors.textMuted }]}>{reason}</Text>
      <AppleAuthentication.AppleAuthenticationButton
        buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
        buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle[isDark ? 'WHITE' : 'BLACK']}
        cornerRadius={Corner.button}
        style={{ width: '100%', height: Size.field }}
        onPress={signIn}
      />
      {feedback('signin')}
    </>
  );

  // A code already here, from a gift link or typed, is never hidden.
  const showCode = signedIn || Boolean(linkCode) || code.length > 0;

  const claimSection = (
    <>
      <View style={getSettingsCardStyle(colors)}>
        <View style={{ padding: Spacing['4'], gap: Spacing['3'] }}>
          {showCode ? (
            <>
              <Text style={[smallText, { color: colors.textMuted }]}>
                {linkCode ? '' : 'Enter the code you received. '}If you have Premium access, claim it after that access ends.
              </Text>
              <Input
                accessibilityLabel="Gift code"
                autoCapitalize="characters"
                autoCorrect={false}
                value={code}
                onChangeText={setCode}
                placeholder="UNFOLD-…"
              />
              {signedIn ? button('Claim gift', 'claim', claim) : null}
            </>
          ) : null}
          {signedIn ? null : Platform.OS !== 'ios' ? (
            <Text style={[smallText, { color: colors.textMuted }]}>Gifts can be claimed on iPhone.</Text>
          ) : signInStep(showCode
            ? 'Sign in with Apple to claim it. That keeps your gift on a new device.'
            : 'Have a code? Sign in with Apple, then enter it here. That keeps your gift on a new device.')}
          {feedback('claim')}
          {signedIn && button('Restore a claimed gift', 'restore', restore, { variant: 'ghost', quiet: true })}
        </View>
      </View>
    </>
  );

  const giftToShare = gifts.some((gift) => gift.status === 'available');

  // Nothing bought and nothing pending leaves nothing to show or refresh.
  const giftsFeedback = feedback('gifts');
  const giftsSection = signedIn && (gifts.length > 0 || pendingPurchase || giftsFeedback) ? (
    <>
      <SettingsSectionHeader label="Your gifts" />
      <View style={getSettingsCardStyle(colors)}>
        <View style={{ padding: Spacing['4'], gap: Spacing['3'] }}>
          {gifts.length === 0 && <Text style={[smallText, { color: colors.textMuted }]}>No confirmed gifts yet.</Text>}
          {gifts.map((gift) => (
            <View key={gift.transactionId} style={{ gap: Spacing['3'], paddingBottom: Spacing['4'], borderBottomWidth: Stroke.line, borderBottomColor: colors.border }}>
              <Text style={{ color: colors.text, fontFamily: FontFamily.uiMedium, fontSize: FontSize.body }}>
                {gift.status === 'available'
                  ? `${gift.environment === 'SANDBOX' ? 'Test code · ' : ''}${gift.code}`
                  : gift.status === 'claimed'
                    ? gift.environment === 'SANDBOX' ? 'Test gift claimed' : 'Gift claimed'
                    : 'Gift refunded'}
              </Text>
              {gift.expiresAt && gift.environment === 'PRODUCTION' && <Text style={[smallText, { color: colors.textMuted }]}>Access ends {new Date(gift.expiresAt).toLocaleDateString()}</Text>}
              {gift.status === 'available' && button('Share gift code', null, () => share(gift))}
            </View>
          ))}
          {button('Refresh gifts', 'refresh', refresh, pendingPurchase && !giftToShare ? {} : { variant: 'ghost', quiet: true })}
          {giftsFeedback}
        </View>
      </View>
    </>
  ) : null;

  const buyStep = !giftPackage ? (
    <>
      {!giftLoading && (
        <Text style={[smallText, { color: colors.text }]}>
          Gifts can’t be bought right now. Try again in a moment.
        </Text>
      )}
      <Button
        size="lg"
        variant="secondary"
        label="Try again"
        loading={giftLoading}
        loadingLabel="Getting the price"
        onPress={retryGiftPackage}
      />
    </>
  ) : signedIn ? (
    // A gift already waiting to be shared comes first, so this one steps back.
    button(`Buy ${giftToShare ? 'another' : 'gift'} · ${giftPackage.product.priceString}`, 'buy', buy, {
      disabled: pendingPurchase,
      variant: giftToShare ? 'ghost' : 'primary',
    })
  ) : null;

  const buySection = (
    <>
      {/* Alone on the tab, the card needs no heading. */}
      {giftsSection ? <SettingsSectionHeader label={giftToShare ? 'Give another' : 'Buy a gift'} /> : null}
      <View style={getSettingsCardStyle(colors)}>
        <View style={{ padding: Spacing['4'], gap: Spacing['3'] }}>
          <Text style={{ color: colors.text, fontFamily: FontFamily.uiMedium, fontSize: FontSize.body }}>
            {signedIn || !giftPackage ? 'One year of Premium' : `One year of Premium · ${giftPackage.product.priceString}`}
          </Text>
          <Text style={[smallText, { color: colors.textMuted }]}>
            You receive a code to share after the App Store confirms your purchase.
          </Text>
          {buyStep}
          {signedIn ? null : signInStep('Sign in with Apple first. That keeps your gift on a new device.')}
          {feedback('buy')}
        </View>
      </View>
    </>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }} testID="gifts-screen">
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right']}>
        <ScreenHeader title="Gift Unfold" onBack={goBack} />
        <KeyboardAwareScrollView bottomOffset={Spacing[24]} keyboardShouldPersistTaps="handled" contentContainerStyle={[PAGE_FRAME, { paddingHorizontal: Page.gutter, paddingBottom: Spacing[24] }]}>
          {/* Giving and claiming are two visits, rarely made by the same reader. */}
          <SegmentTabs tabs={TABS} value={tab} onChange={setTab} inset={false} style={{ marginTop: Spacing['2'] }} />
          {tab === 'claim' && linkCode ? (
            <Text accessibilityRole="header" style={{ color: colors.text, fontFamily: FontFamily.display, fontSize: FontSize.headline, marginTop: Spacing['5'] }}>
              A year of Unfold is yours.
            </Text>
          ) : null}
          <Text style={{ color: colors.textMuted, fontFamily: FontFamily.ui, fontSize: FontSize.subhead, lineHeight: Leading[24], marginTop: Spacing['5'], marginBottom: Spacing['6'] }}>
            {tab === 'claim'
              ? 'Twelve months of Premium from the day you claim it. No renewal and no payment details.'
              : 'Give them a year of Premium, from the day they claim it. One purchase, with no renewal and no payment details for them.'}
          </Text>

          {tab === 'claim' ? claimSection : (
            <>
              {giftsSection}
              {canBuyGifts ? buySection : (
                <Text style={[smallText, { color: colors.textMuted }]}>Annual gifts are available on iPhone.</Text>
              )}
            </>
          )}

          {signedIn && (
            <Button
              variant="destructive"
              destructiveStyle="ghost"
              label="Delete gift account"
              loading={busy === 'delete-account'}
              disabled={Boolean(busy)}
              onPress={confirmDeleteAccount}
            />
          )}
        </KeyboardAwareScrollView>
      </SafeAreaView>
    </View>
  );
}
