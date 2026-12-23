import { useState, useSyncExternalStore } from 'react';
import { View, Alert, Linking, Platform, ActivityIndicator, Share } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { TouchableOpacity } from 'react-native-gesture-handler';
import Animated, { FadeIn, FadeOut, useReducedMotion } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import {
  CreditCardIcon,
  ChatDotsIcon,
  StarIcon,
  CopyIcon,
  FingerprintIcon,
  LockIcon,
  BookIcon,
  CaretRightIcon,
  ShareNetworkIcon,
} from '@/components/icons';
import * as Sharing from 'expo-sharing';
import * as Clipboard from 'expo-clipboard';
import Constants from 'expo-constants';
import { LEGAL_LINKS } from '@/lib/push-notification-helpers';
import { Duration, Ease } from '@/constants/animations';
import { FontFamily, FontSize, Leading, Tracking } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { elevated } from '@/constants/shadows';
import { Spacing, PressOpacity, IconSize } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { COPIED_MESSAGE, useCopyConfirmation } from '@/hooks/useCopyConfirmation';
import { usePremiumAccessPolicy } from '@/hooks/usePremiumAccessPolicy';
import { exportBugReportBundleToFile, logBugEvent } from '@/lib/bug-logger';
import { analyzeNetworkError } from '@/lib/network-error-handler';
import { PRIMARY_BACKEND_URL, getAuthHeaders } from '@/lib/api-config';
import { authenticatedFetch } from '@/lib/device-credential';
import { getRevenueCatSupportId, subscribeRevenueCatIdentityState } from '@/lib/revenuecatClient';
import { SettingsSectionHeader, getSettingsCardStyle } from './SettingsSectionHeader';
import { AppFeedbackSheet } from '@/components/AppFeedbackSheet';
import { PressScale } from '@/components/ui/PressScale';
import { Fixed } from '@/constants/colors';

/** Enough of a long Support ID to recognize it. The clipboard always gets the full ID. */
function shortenSupportId(id: string): string {
  return id.length <= 20 ? id : `${id.slice(0, 10)}…${id.slice(-6)}`;
}

export function SupportSection() {
  const { colors, isDark } = useTheme();
  const isPremium = usePremiumAccessPolicy() === 'granted';
  const reducedMotion = useReducedMotion();
  const { copied: supportIdCopied, copy: copySupportId } = useCopyConfirmation();
  // The ID can verify, fail, or reset while Settings is open. The row reads it again each time.
  const supportId = useSyncExternalStore(subscribeRevenueCatIdentityState, getRevenueCatSupportId);

  const [isExportingData, setIsExportingData] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);

  const handleShareApp = async () => {
    try {
      await Share.share({
        title: 'Unfold',
        message: 'A little space for Scripture, every day. Try Unfold: https://unfoldapp.co',
      });
    } catch {
      Alert.alert('Couldn’t open sharing', 'Please try again.');
    }
  };

  const handleRateApp = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (Platform.OS === 'ios') {
      try {
        await Linking.openURL('https://apps.apple.com/app/id6760814444?action=write-review');
      } catch {
        Alert.alert('Couldn’t open the store', 'Please try again.');
      }
    } else if (Platform.OS === 'android') {
      const bundleId = Constants.expoConfig?.android?.package ?? 'com.unfold.app';
      try {
        await Linking.openURL(`https://play.google.com/store/apps/details?id=${bundleId}`);
      } catch {
        Alert.alert('Couldn’t open the store', 'Please try again.');
      }
    }
  };

  const handleCopySupportId = async () => {
    const supportId = getRevenueCatSupportId();

    if (!supportId) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert('Support ID unavailable', 'Unlock your device, restart Unfold, and try again.');
      return;
    }

    // The full ID goes to the clipboard. A small "Copied" toast confirms it.
    if (await copySupportId(supportId)) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    Alert.alert("Couldn't copy Support ID", 'Please try again.');
  };

  const promptForBugReportNote = (): Promise<string | undefined | null> =>
    new Promise((resolve) => {
      if (Platform.OS !== 'ios') {
        Alert.alert('Send bug report?', 'Send diagnostics from this device to Unfold support.', [
          { text: 'Cancel', style: 'cancel', onPress: () => resolve(null) },
          { text: 'Send', onPress: () => resolve(undefined) },
        ], { cancelable: true, onDismiss: () => resolve(null) });
        return;
      }
      Alert.prompt(
        'Report a bug',
        'Send diagnostics to Unfold support. You can add a note about what happened.',
        [
          { text: 'Cancel', style: 'cancel', onPress: () => resolve(null) },
          { text: 'Send', onPress: (value?: string) => resolve(value?.trim() || undefined) },
        ],
        'plain-text',
      );
    });

  const sendBugReportEmail = async (payload: {
    source: string;
    label?: string;
    userNote?: string;
    report: Record<string, unknown>;
  }) => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);
    try {
      const response = await authenticatedFetch(`${PRIMARY_BACKEND_URL}/api/bug-report/email`, {
        method: 'POST',
        headers: await getAuthHeaders(),
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      if (!response.ok) {
        let detail = '';
        try {
          const data = await response.json();
          detail = typeof data?.error === 'string' ? data.error : JSON.stringify(data);
        } catch {
          detail = `HTTP ${response.status}`;
        }
        throw new Error(detail || `HTTP ${response.status}`);
      }
    } catch (error) {
      clearTimeout(timeoutId);
      throw error;
    }
  };

  const sendBugReport = async () => {
    if (isExportingData) return;
    setIsExportingData(true);
    try {
      const note = await promptForBugReportNote();
      if (note === null) return;
      void logBugEvent('profile', 'bug-report-export-requested', { hasNote: !!note });
      const { path, bundle, triageSummary } = await exportBugReportBundleToFile({ source: 'profile', note, label: note });
      const reportPayload = { triageSummary, ...bundle } as Record<string, unknown>;
      try {
        await sendBugReportEmail({ source: 'profile', label: note, userNote: note, report: reportPayload });
        void logBugEvent('profile', 'bug-report-email-succeeded', {
          events: bundle.events.length,
          triageHeadline: triageSummary.headline,
          hasNote: !!note,
        });
        Alert.alert('Bug report sent', 'Thanks — your report was sent automatically.');
        return;
      } catch (emailError) {
        void logBugEvent('profile', 'bug-report-email-failed', {
          error: emailError instanceof Error ? emailError.message : String(emailError),
        }, 'error');
        const analyzed = analyzeNetworkError(emailError);
        if (analyzed.type !== 'unknown') {
          Alert.alert('Unable to Send Report', analyzed.userFriendlyMessage);
        }
      }
      const sharingAvailable = await Sharing.isAvailableAsync();
      if (sharingAvailable) {
        await Sharing.shareAsync(path, { mimeType: 'application/json', dialogTitle: 'Share Unfold bug report' });
        Alert.alert("Couldn't auto-send", 'We opened the share sheet so you can send this report manually.');
      } else {
        const text = JSON.stringify(reportPayload, null, 2);
        await Clipboard.setStringAsync(text);
        Alert.alert('Bug report copied', 'Auto-send and sharing are unavailable. The bug report JSON has been copied to your clipboard.');
      }
      void logBugEvent('profile', 'bug-report-fallback-used', { hasNote: !!note }, 'warn');
    } catch (error) {
      void logBugEvent('profile', 'bug-report-export-failed', {
        error: error instanceof Error ? error.message : String(error),
      }, 'error');
      Alert.alert("Couldn't create bug report", 'Please try again in a moment. If this keeps happening, restart the app and retry.');
    } finally {
      setIsExportingData(false);
    }
  };

  const handleReportBug = () => {
    if (isExportingData) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    return sendBugReport();
  };

  return (
    <>
      <SettingsSectionHeader label="Support" />

      <View style={getSettingsCardStyle(colors)}>
        {[
          { label: 'Share feedback', detail: 'Help shape what comes next', icon: ChatDotsIcon, onPress: () => setShowFeedback(true) },
          { label: 'Share Unfold', detail: 'Invite someone to read with you', icon: ShareNetworkIcon, onPress: () => { void handleShareApp(); } },
        ].map(({ label, detail, icon: Icon, onPress }) => (
          <TouchableOpacity
            key={label}
            activeOpacity={PressOpacity.default}
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={label}
            style={{ flexDirection: 'row', alignItems: 'center', padding: Spacing['4'], borderBottomWidth: 1, borderBottomColor: colors.border }}
          >
            <View style={{ width: 36, height: 36, borderRadius: Radius.chip, backgroundColor: colors.buttonBackground, justifyContent: 'center', alignItems: 'center' }}>
              <Icon size={IconSize.lg} color={colors.text} weight="light" />
            </View>
            <View style={{ marginLeft: Spacing['3.5'], flex: 1, minWidth: 0 }}>
              <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.subhead, color: colors.text }}>{label}</Text>
              <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.xs, lineHeight: Leading[16], color: colors.textMuted, marginTop: Spacing['0.5'] }}>{detail}</Text>
            </View>
            <CaretRightIcon size={IconSize.md} color={colors.textMuted} weight="light" />
          </TouchableOpacity>
        ))}
        <View
          testID="support-id-row"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            padding: Spacing['4'],
            borderBottomWidth: 1,
            borderBottomColor: colors.border,
          }}
        >
          <View
            style={{
              width: 36, height: 36, borderRadius: Radius.chip,
              backgroundColor: colors.buttonBackground,
              justifyContent: 'center', alignItems: 'center',
            }}
          >
            <FingerprintIcon size={IconSize.lg} color={colors.text} weight="light" />
          </View>
          <View style={{ marginLeft: Spacing['3.5'], flex: 1, minWidth: 0 }}>
            <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.subhead, lineHeight: Leading[22], color: colors.text }}>
              Support ID
            </Text>
            <Text
              numberOfLines={1}
              style={{ fontFamily: FontFamily.ui, fontSize: FontSize.xs, lineHeight: Leading[18], color: colors.textMuted, marginTop: Spacing['0.5'], fontVariant: ['tabular-nums'] }}
            >
              {supportId ? shortenSupportId(supportId) : 'For help with your account'}
            </Text>
          </View>
          <PressScale
            activeOpacity={PressOpacity.default}
            onPress={handleCopySupportId}
            accessibilityRole="button"
            testID="copy-support-id"
            accessibilityLabel="Copy Support ID"
            accessibilityHint="Copies the identifier used to find your subscription account."
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: Spacing['1.5'],
              minHeight: 36,
              marginLeft: Spacing['3'],
              paddingHorizontal: Spacing['3'],
              borderRadius: Radius.full,
              backgroundColor: colors.buttonBackground,
            }}
          >
            <CopyIcon size={IconSize.md} color={colors.text} weight="light" />
            <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: FontSize.sm, color: colors.text }}>Copy</Text>
          </PressScale>
          {supportIdCopied && (
            // The copy hook already says "Copied" to a screen reader.
            <Animated.View
              testID="support-id-copied-toast"
              pointerEvents="none"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              entering={reducedMotion ? undefined : FadeIn.duration(Duration.fast).easing(Ease.out)}
              exiting={reducedMotion ? undefined : FadeOut.duration(Duration.fast).easing(Ease.out)}
              style={[
                {
                  position: 'absolute',
                  top: -Spacing['3'],
                  right: Spacing['4'],
                  paddingHorizontal: Spacing['3'],
                  paddingVertical: Spacing['1.5'],
                  borderRadius: Radius.full,
                  // The same neutral pill as the Bible reader's copy toast.
                  backgroundColor: Fixed.toolbarDark,
                },
                elevated('md', isDark),
              ]}
            >
              <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: FontSize.footnote, lineHeight: Leading[18], letterSpacing: Tracking.wide, color: Fixed.white }}>
                {COPIED_MESSAGE}
              </Text>
            </Animated.View>
          )}
        </View>

        <TouchableOpacity
          activeOpacity={PressOpacity.default}
          onPress={handleReportBug}
          disabled={isExportingData}
          testID="report-a-bug"
          accessibilityRole="button"
          accessibilityLabel="Report a bug"
          accessibilityState={{ disabled: isExportingData }}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            padding: Spacing['4'],
            borderBottomWidth: 1,
            borderBottomColor: colors.border,
            opacity: isExportingData ? 0.6 : 1,
          }}
        >
          <View
            style={{
              width: 36, height: 36, borderRadius: Radius.chip,
              backgroundColor: colors.buttonBackground,
              justifyContent: 'center', alignItems: 'center',
            }}
          >
            {isExportingData ? (
              <ActivityIndicator size="small" color={colors.accent} />
            ) : (
              <ChatDotsIcon size={IconSize.lg} color={colors.text} weight="light" />
            )}
          </View>
          <View style={{ marginLeft: Spacing['3.5'], flex: 1, minWidth: 0 }}>
            <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.subhead, lineHeight: Leading[22], color: colors.text }}>
              {isExportingData ? 'Sending report...' : 'Report a bug'}
            </Text>
            <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.xs, lineHeight: Leading[16], color: colors.textMuted, marginTop: Spacing['0.5'] }}>
              {isExportingData ? 'Please wait...' : 'Send diagnostics report'}
            </Text>
          </View>
          <CaretRightIcon size={IconSize.md} color={colors.textMuted} weight="light" />
        </TouchableOpacity>

        {isPremium && (
          <TouchableOpacity
            activeOpacity={PressOpacity.default}
            onPress={() => Linking.openURL('https://apps.apple.com/account/subscriptions')}
            accessibilityRole="link"
            accessibilityLabel="Manage subscription"
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              padding: Spacing['4'],
              borderBottomWidth: 1,
              borderBottomColor: colors.border,
            }}
          >
            <View
              style={{
                width: 36, height: 36, borderRadius: Radius.chip,
                backgroundColor: colors.buttonBackground,
                justifyContent: 'center', alignItems: 'center',
              }}
            >
              <CreditCardIcon size={IconSize.lg} color={colors.text} weight="light" />
            </View>
            <View style={{ marginLeft: Spacing['3.5'], flex: 1, minWidth: 0 }}>
              <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.subhead, color: colors.text }}>
                Manage subscription
              </Text>
            </View>
            <CaretRightIcon size={IconSize.md} color={colors.textMuted} weight="light" />
          </TouchableOpacity>
        )}

        <TouchableOpacity activeOpacity={PressOpacity.default}
          onPress={handleRateApp}
          accessibilityRole="link"
          accessibilityLabel="Rate Unfold"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            padding: Spacing['4'],
            borderBottomWidth: 1,
            borderBottomColor: colors.border,
          }}
        >
          <View
            style={{
              width: 36, height: 36, borderRadius: Radius.chip,
              backgroundColor: colors.buttonBackground,
              justifyContent: 'center', alignItems: 'center',
            }}
          >
            <StarIcon size={IconSize.lg} color={colors.text} weight="light" />
          </View>
          <View style={{ marginLeft: Spacing['3.5'], flex: 1 }}>
            <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.subhead, color: colors.text }}>
              Rate Unfold
            </Text>
            <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.xs, color: colors.textMuted, marginTop: Spacing['0.5'] }}>
              Leave a review
            </Text>
          </View>
          <CaretRightIcon size={IconSize.md} color={colors.textMuted} weight="light" />
        </TouchableOpacity>

        <TouchableOpacity activeOpacity={PressOpacity.default}
          onPress={() => Linking.openURL(LEGAL_LINKS.privacy)}
          accessibilityRole="link"
          accessibilityLabel="Privacy Policy"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            padding: Spacing['4'],
            borderBottomWidth: 1,
            borderBottomColor: colors.border,
          }}
        >
          <View
            style={{
              width: 36, height: 36, borderRadius: Radius.chip,
              backgroundColor: colors.buttonBackground,
              justifyContent: 'center', alignItems: 'center',
            }}
          >
            <LockIcon size={IconSize.lg} color={colors.text} weight="light" />
          </View>
          <View style={{ marginLeft: Spacing['3.5'], flex: 1 }}>
            <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.subhead, color: colors.text }}>
              Privacy Policy
            </Text>
          </View>
          <CaretRightIcon size={IconSize.md} color={colors.textMuted} weight="light" />
        </TouchableOpacity>

        <TouchableOpacity activeOpacity={PressOpacity.default}
          onPress={() => Linking.openURL(LEGAL_LINKS.terms)}
          accessibilityRole="link"
          accessibilityLabel="Terms of Use"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            padding: Spacing['4'],
          }}
        >
          <View
            style={{
              width: 36, height: 36, borderRadius: Radius.chip,
              backgroundColor: colors.buttonBackground,
              justifyContent: 'center', alignItems: 'center',
            }}
          >
            <BookIcon size={IconSize.lg} color={colors.text} weight="light" />
          </View>
          <View style={{ marginLeft: Spacing['3.5'], flex: 1 }}>
            <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.subhead, color: colors.text }}>
              Terms of Use
            </Text>
          </View>
          <CaretRightIcon size={IconSize.md} color={colors.textMuted} weight="light" />
        </TouchableOpacity>
      </View>
      <AppFeedbackSheet visible={showFeedback} onClose={() => setShowFeedback(false)} source="profile" />
    </>
  );
}
