import { useCallback, useEffect, useState } from 'react';
import { AccessibilityInfo, Alert, Platform, Share, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { AppText as Text } from '@/components/ui/AppText';
import * as AppleAuthentication from 'expo-apple-authentication';
import { useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PAGE_FRAME } from '@/lib/adaptive-layout';
import type { PurchasesPackage } from 'react-native-purchases';
import { SettingsSectionHeader, getSettingsCardStyle } from '@/components/settings/SettingsSectionHeader';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { Spacing } from '@/constants/spacing';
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
    { disabled = false, secondary = false } = {},
  ) => (
    <Button
      size="lg"
      variant={secondary ? 'secondary' : 'primary'}
      haptic={false}
      label={label}
      loading={action !== null && busy === action}
      onPress={onPress}
      disabled={disabled || Boolean(busy)}
    />
  );

  const smallText = { fontFamily: FontFamily.ui, fontSize: FontSize.sm, lineHeight: Leading[22] };

  // A reader who has just signed in, or out, no longer sees the section that asked.
  const shownSection = feedbackSection === 'signin' && signedIn ? 'gifts' : feedbackSection === 'gifts' && !signedIn ? 'signin' : feedbackSection;
  const feedback = (section: GiftSection) => section !== shownSection || !(error || notice) ? null : (
    <Text
      accessibilityRole={error ? 'alert' : 'text'}
      accessibilityLiveRegion="polite"
      style={[smallText, { color: error ? colors.error : colors.text }]}
    >
      {error ?? notice}
    </Text>
  );

  // Before signing in a code can't be claimed, so the way in leads and this stays
  // one line. A code already here, from a gift link or typed, is never hidden.
  const showCode = signedIn || Boolean(linkCode) || code.length > 0;

  const claimSection = (
    <>
      <SettingsSectionHeader label="Claim a gift" />
      <View style={getSettingsCardStyle(colors)}>
        <View style={{ padding: Spacing['4'], gap: Spacing['3'] }}>
          {showCode ? (
            <>
              <Text style={[smallText, { color: colors.textMuted }]}>
                Enter the code you received. If you have Premium access, claim it after that access ends.
              </Text>
              <Input
                accessibilityLabel="Gift code"
                autoCapitalize="characters"
                autoCorrect={false}
                value={code}
                onChangeText={setCode}
                placeholder="UNFOLD-…"
              />
              {button('Claim gift', 'claim', claim, { disabled: !signedIn || !code.trim() })}
            </>
          ) : null}
          {!signedIn && (
            <Text style={[smallText, { color: colors.textMuted }]}>
              {Platform.OS !== 'ios'
                ? 'Gifts can be claimed on iPhone.'
                : showCode ? 'Sign in with Apple above to claim.' : 'Have a code? Sign in with Apple above, then enter it here.'}
            </Text>
          )}
          {feedback('claim')}
          {signedIn && button('Restore a claimed gift', 'restore', restore, { secondary: true })}
        </View>
      </View>
    </>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }} testID="gifts-screen">
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right']}>
        <ScreenHeader title="Gift Unfold" onBack={goBack} />
        <KeyboardAwareScrollView bottomOffset={Spacing[24]} keyboardShouldPersistTaps="handled" contentContainerStyle={[PAGE_FRAME, { paddingHorizontal: Spacing['6'], paddingBottom: Spacing[24] }]}>
          {/* The page is already titled, so the invitation is a line, not a second title. A gift link's news is one. */}
          <Text
            accessibilityRole={linkCode ? 'header' : 'text'}
            style={{ color: colors.text, fontFamily: linkCode ? FontFamily.display : FontFamily.uiMedium, fontSize: linkCode ? FontSize.headline : FontSize.lg, marginTop: Spacing['5'] }}
          >
            {linkCode ? 'A year of Unfold is yours.' : 'Give them a year to unfold.'}
          </Text>
          <Text style={{ color: colors.textMuted, fontFamily: FontFamily.ui, fontSize: FontSize.subhead, lineHeight: Leading[24], marginTop: Spacing['3'], marginBottom: Spacing['8'] }}>
            {linkCode
              ? 'Twelve months of Premium from the day you claim it. No renewal and no payment details.'
              : 'One purchase. Twelve months of Premium from the day they claim it. No renewal and no payment details for them.'}
          </Text>

          {!signedIn && (
            <View style={getSettingsCardStyle(colors)}>
              <View style={{ padding: Spacing['4'], gap: Spacing['3'] }}>
                <Text style={{ color: colors.text, fontFamily: FontFamily.ui, fontSize: FontSize.subhead, lineHeight: Leading[22] }}>
                  Sign in with Apple to keep your gift on a new device.
                </Text>
                {Platform.OS === 'ios' ? (
                  <AppleAuthentication.AppleAuthenticationButton
                    buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
                    buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle[isDark ? 'WHITE' : 'BLACK']}
                    cornerRadius={Radius.md}
                    style={{ width: '100%', height: 48 }}
                    onPress={signIn}
                  />
                ) : (
                  <Text style={{ color: colors.textMuted, fontFamily: FontFamily.ui }}>
                    Annual gifts are available on iPhone.
                  </Text>
                )}
                {feedback('signin')}
              </View>
            </View>
          )}

          {/* A gift link brings its reader here to claim, so that comes first. */}
          {linkCode ? claimSection : null}

          {canBuyGifts && (
            <>
              <SettingsSectionHeader label="Buy a gift" />
              <View style={getSettingsCardStyle(colors)}>
                <View style={{ padding: Spacing['4'], gap: Spacing['3'] }}>
                  <Text style={{ color: colors.text, fontFamily: FontFamily.uiMedium, fontSize: FontSize.body }}>One year of Premium</Text>
                  <Text style={{ color: colors.textMuted, fontFamily: FontFamily.ui, fontSize: FontSize.sm, lineHeight: Leading[22] }}>
                    You receive a code to share after the App Store confirms your purchase.
                  </Text>
                  {giftPackage ? (
                    <>
                      {button(`Buy gift · ${giftPackage.product.priceString}`, 'buy', buy, { disabled: !signedIn || pendingPurchase })}
                      {!signedIn && (
                        <Text style={{ color: colors.textMuted, fontFamily: FontFamily.ui, fontSize: FontSize.sm, lineHeight: Leading[22] }}>
                          Sign in with Apple above to buy.
                        </Text>
                      )}
                    </>
                  ) : (
                    <>
                      {!giftLoading && (
                        <Text style={{ color: colors.text, fontFamily: FontFamily.ui, fontSize: FontSize.sm, lineHeight: Leading[22] }}>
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
                  )}
                  {feedback('buy')}
                </View>
              </View>
            </>
          )}

          {signedIn && (
            <>
              <SettingsSectionHeader label="Your gifts" />
              <View style={getSettingsCardStyle(colors)}>
                <View style={{ padding: Spacing['4'], gap: Spacing['3'] }}>
                  {gifts.length === 0 && <Text style={{ color: colors.textMuted, fontFamily: FontFamily.ui }}>No confirmed gifts yet.</Text>}
                  {gifts.map((gift) => (
                    <View key={gift.transactionId} style={{ gap: Spacing['2'], paddingBottom: Spacing['3'], borderBottomWidth: 1, borderBottomColor: colors.border }}>
                      <Text style={{ color: colors.text, fontFamily: FontFamily.uiMedium }}>
                        {gift.status === 'available'
                          ? `${gift.environment === 'SANDBOX' ? 'Test code · ' : ''}${gift.code}`
                          : gift.status === 'claimed'
                            ? gift.environment === 'SANDBOX' ? 'Test gift claimed' : 'Gift claimed'
                            : 'Gift refunded'}
                      </Text>
                      {gift.expiresAt && gift.environment === 'PRODUCTION' && <Text style={{ color: colors.textMuted, fontFamily: FontFamily.ui }}>Access ends {new Date(gift.expiresAt).toLocaleDateString()}</Text>}
                      {gift.status === 'available' && button('Share gift code', null, () => share(gift))}
                    </View>
                  ))}
                  {button('Refresh gifts', 'refresh', refresh, { secondary: true })}
                  {feedback('gifts')}
                </View>
              </View>
            </>
          )}

          {linkCode ? null : claimSection}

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
