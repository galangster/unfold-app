import { useCallback, useEffect, useState } from 'react';
import { AccessibilityInfo, Alert, Platform, Share, StyleSheet, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SegmentTabs } from '@/components/ui/SegmentTabs';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { AppText as Text } from '@/components/ui/AppText';
import * as AppleAuthentication from 'expo-apple-authentication';
import { useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PAGE_FRAME } from '@/lib/adaptive-layout';
import type { PurchasesPackage } from 'react-native-purchases';
import { SettingsSectionHeader } from '@/components/settings/SettingsSectionHeader';
import { GiftCard } from '@/components/gift/GiftCard';
import { Kindled } from '@/components/light/Kindled';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Corner } from '@/constants/radius';
import { Gap, Spacing, Page, Size } from '@/constants/spacing';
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
    return 'Sign-in didn’t finish. Check your Apple Account in Settings.';
  }
  return error instanceof Error ? error.message : 'That didn’t work. Try again.';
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
      ? 'Claimed. If Premium isn’t on in a minute, tap Restore a gift.'
      : 'Found. If Premium isn’t on in a minute, tap Restore a gift.';
  }
  const date = new Date(gift.expiresAt).toLocaleDateString();
  return action === 'claim'
    ? `Gift claimed. Your access runs through ${date}.`
    : `Gift restored through ${date}.`;
}

/** The last day of a gift that is on now. A test gift, or one that has ended, unlocks nothing. */
function accessEnds(gift: GiftClaim): string | null {
  const end = new Date(gift.expiresAt);
  return gift.environment === 'PRODUCTION' && end.getTime() > Date.now() ? end.toLocaleDateString() : null;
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
  buy: 'Buying. Keep Unfold open.',
  claim: 'Claiming your gift…',
  restore: 'Looking for your gift…',
  refresh: 'Checking your gifts…',
  'delete-account': 'Deleting your gift account…',
};

export default function GiftsScreen() {
  const goBack = useGuardedBack();
  // Gifts are sold through the App Store only; Android readers can still claim one.
  const canBuyGifts = Platform.OS === 'ios';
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
  // The day this reader's own gift ends, once it is claimed or found again.
  const [heldUntil, setHeldUntil] = useState<string | null>(null);
  const [justClaimed, setJustClaimed] = useState(false);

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
        if (active && pending === 'pending') setNotice('Still confirming. Don’t buy again.');
        if (active && pending === 'expired') setNotice('That purchase expired. You can try again.');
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
      setHeldUntil(accessEnds(restored));
      setNotice(await giftAccessNotice(restored, 'restore'));
    } else if (pending === 'pending') {
      setNotice('Still confirming. Don’t buy again.');
    } else if (pending === 'expired') {
      setNotice('That purchase expired. You can try again.');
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
      setNotice('Not confirmed yet. Refresh before you buy again.');
      return;
    }
    try {
      if (purchase.data.transactionId) {
        await rememberGiftPurchase(intentId, purchase.data.transactionId);
      }
      const pending = await refreshGifts();
      if (pending === null) setPendingPurchase(true);
      setNotice(pending === 'ready'
        ? 'Your code is ready.'
        : pending === 'refunded'
          ? 'Refunded. Check your App Store purchases before you buy again.'
          : pending === 'expired'
            ? 'That purchase expired. Check your App Store purchases first.'
        : 'Paid. Refresh to see it. Don’t buy again.');
    } catch (caught) {
      setPendingPurchase(true);
      if (giftSessionExpired(caught)) setSignedIn(false);
      setNotice('Paid. Sign in and refresh. Don’t buy again.');
    }
  });

  const claim = () => run('claim', async () => {
    if (!code.trim()) throw new Error('Enter the code you received.');
    const claimed = await claimGiftCode(code);
    setCode('');
    setHeldUntil(accessEnds(claimed));
    setJustClaimed(claimed.environment === 'PRODUCTION');
    setNotice(await giftAccessNotice(claimed, 'claim'));
  });

  const restore = () => run('restore', async () => {
    setJustClaimed(false);
    const restored = await restoreMyGift();
    if (!restored) {
      setNotice('No gift found on this Apple Account.');
      return;
    }
    setHeldUntil(accessEnds(restored));
    setNotice(await giftAccessNotice(restored, 'restore'));
  });

  const refresh = () => run('refresh', async () => {
    const pending = await refreshGifts();
    setNotice(pending === 'pending'
      ? 'Still confirming. Don’t buy again.'
      : pending === 'refunded' ? 'This purchase was refunded.'
        : pending === 'expired' ? 'That purchase expired. You can try again.'
          : 'Up to date');
  });

  const share = (gift: GiftPurchase) => {
    void Share.share({
      message: gift.environment === 'SANDBOX'
        ? `Test gift code ${gift.code}. Open Unfold to try claiming it. Sandbox gifts do not unlock Premium.`
        : `A year of Premium is yours. Open Unfold and enter gift code ${gift.code}. Your year begins when you claim it.`,
    }).catch(() => Alert.alert('That didn’t share', 'Try again.'));
  };

  const confirmDeleteAccount = () => {
    Alert.alert(
      'Delete gift account?',
      'You lose your gift history, any code you haven’t shared, and any gift you claimed. Gifts others claimed keep working. This can’t be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete gift account', style: 'destructive', onPress: () => {
          void run('delete-account', async () => {
            await deleteGiftAccount();
            setSignedIn(false);
            setGifts([]);
            setPendingPurchase(false);
            setCode('');
            setHeldUntil(null);
            setJustClaimed(false);
            setNotice('Deleted. To remove the Apple sign-in too, open Settings, your name, Sign in with Apple, Unfold.');
          });
        } },
      ],
    );
  };

  const button = (
    label: string,
    action: GiftAction | null,
    onPress: () => void,
    { disabled = false, variant = 'primary', quiet = false, lit = false }: { disabled?: boolean; variant?: 'primary' | 'ghost'; quiet?: boolean; lit?: boolean } = {},
  ) => (
    <Button
      size="lg"
      variant={variant}
      quiet={quiet}
      lit={lit}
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
    <View style={styles.section}>
      <GiftCard title={linkCode || heldUntil ? 'A year of Premium is\u00a0yours.' : undefined} lit={heldUntil !== null} line={heldUntil ? `Through ${heldUntil}` : undefined} />
      <View style={styles.step}>
        {justClaimed ? null : (
          <Text style={[smallText, { color: colors.textMuted }]}>
            12 months from the day you claim it. Never renews. Already Premium? Claim it when that ends.
          </Text>
        )}
        {showCode && !justClaimed ? (
          <Input
            accessibilityLabel="Gift code"
            autoCapitalize="characters"
            autoCorrect={false}
            value={code}
            onChangeText={setCode}
            placeholder="UNFOLD-…"
          />
        ) : null}
        {signedIn && !justClaimed ? button('Claim gift', 'claim', claim, { lit: code.trim().length > 0 }) : null}
        {signedIn ? null : Platform.OS !== 'ios' ? (
          <Text style={[smallText, { color: colors.textMuted }]}>Claim it on an iPhone.</Text>
        ) : signInStep(showCode
          ? 'Sign in with Apple to claim it. It stays yours if you change phones.'
          : 'Have a code? Sign in with Apple, then enter it here.')}
        {justClaimed && shownSection === 'claim' && notice ? (
          <View style={styles.kept}>
            <Kindled visible />
            <View style={styles.keptWords}>{feedback('claim')}</View>
          </View>
        ) : feedback('claim')}
        {signedIn && button('Restore a gift', 'restore', restore, { variant: 'ghost', quiet: true })}
      </View>
    </View>
  );

  const giftToShare = gifts.some((gift) => gift.status === 'available');

  // Nothing bought and nothing pending leaves nothing to show or refresh.
  const giftsFeedback = feedback('gifts');
  // A reader who may have paid already reads about that before any Buy button.
  const giftsFirst = giftToShare || pendingPurchase || Boolean(giftsFeedback) || !canBuyGifts;
  const ready = gifts.filter((gift) => gift.status === 'available');
  const given = gifts.filter((gift) => gift.status !== 'available');
  const giftsSection = signedIn && (gifts.length > 0 || pendingPurchase || giftsFeedback) ? (
    <View style={styles.section}>
      {ready.map((gift, index) => (
        <View key={gift.transactionId} style={styles.step}>
          <GiftCard lit code line={`${gift.environment === 'SANDBOX' ? 'Test code · ' : ''}${gift.code}`} />
          {button('Share code', null, () => share(gift), { lit: index === 0 })}
        </View>
      ))}
      <View>
        {given.length > 0 || ready.length === 0 ? <SettingsSectionHeader label="Your gifts" /> : null}
        {gifts.length === 0 && <Text style={[smallText, { color: colors.textMuted }]}>None yet</Text>}
        {given.map((gift) => (
          <View key={gift.transactionId} style={styles.given}>
            <Text style={[smallText, { color: colors.text }]}>
              {gift.status === 'claimed'
                ? gift.environment === 'SANDBOX' ? 'Test gift claimed' : 'Gift claimed'
                : 'Gift refunded'}
            </Text>
            {gift.expiresAt && gift.environment === 'PRODUCTION' && <Text style={[smallText, { color: colors.textMuted }]}>Access ends {new Date(gift.expiresAt).toLocaleDateString()}</Text>}
          </View>
        ))}
        {button('Refresh', 'refresh', refresh, pendingPurchase && !giftToShare ? {} : { variant: 'ghost', quiet: true })}
        {giftsFeedback}
      </View>
    </View>
  ) : null;

  const buyStep = !giftPackage ? (
    <>
      {!giftLoading && (
        <Text style={[smallText, { color: colors.text }]}>
          Gifts can’t be bought right now.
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
    <View style={giftToShare ? null : styles.section}>
      {/* With a gift ready, its own card is the one on the page. */}
      {giftToShare ? <SettingsSectionHeader label="Give another" /> : <GiftCard lit={false} />}
      <View style={styles.step}>
        <View>
          {signedIn || !giftPackage ? null : (
            <Text style={{ color: colors.text, fontFamily: FontFamily.uiMedium, fontSize: FontSize.body, lineHeight: Leading[28] }}>
              One year · {giftPackage.product.priceString}
            </Text>
          )}
          <Text style={[smallText, { color: colors.textMuted }]}>
            12 months from the day they claim it. Never renews. You get a code to share.
          </Text>
        </View>
        {buyStep}
        {signedIn ? null : signInStep('Sign in with Apple first. It stays yours if you change phones.')}
        {feedback('buy')}
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }} testID="gifts-screen">
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right']}>
        <ScreenHeader title="Gift Unfold" onBack={goBack} />
        <KeyboardAwareScrollView bottomOffset={Spacing[24]} keyboardShouldPersistTaps="handled" contentContainerStyle={[PAGE_FRAME, { paddingHorizontal: Page.gutter, paddingBottom: Spacing[24], flexGrow: 1 }]}>
          {/* Giving and claiming are two visits, rarely made by the same reader. */}
          <SegmentTabs tabs={TABS} value={tab} onChange={setTab} inset={false} style={{ marginTop: Spacing['2'] }} />
          <View style={styles.page}>
            {tab === 'claim' ? claimSection : giftsFirst ? (
              <>
                {giftsSection}
                {canBuyGifts ? buySection : (
                  <View style={styles.section}>
                    {giftToShare ? null : <GiftCard lit={false} />}
                    <Text style={[smallText, { color: colors.textMuted }]}>Buy one on an iPhone.</Text>
                  </View>
                )}
              </>
            ) : (
              <>
                {buySection}
                {giftsSection}
              </>
            )}
          </View>

          {/* Far from what the page is for, and never beside its button. */}
          {signedIn && (
            <View style={styles.account}>
              <Button
                variant="destructive"
                destructiveStyle="ghost"
                label="Delete gift account"
                loading={busy === 'delete-account'}
                disabled={Boolean(busy)}
                onPress={confirmDeleteAccount}
              />
            </View>
          )}
        </KeyboardAwareScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: Gap.between, paddingTop: Spacing['6'] },
  section: { gap: Spacing['5'] },
  step: { gap: Spacing['4'] },
  given: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: Gap.inside, paddingVertical: Spacing['2'] },
  kept: { flexDirection: 'row', alignItems: 'center', gap: Spacing['4'] },
  keptWords: { flex: 1 },
  account: { marginTop: 'auto', paddingTop: Spacing['16'] },
});
