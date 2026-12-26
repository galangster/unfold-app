import { BugReportSheet } from './BugReportSheet';
import { showDialog } from '@/lib/dialog';
import { useState, useSyncExternalStore } from 'react';
import { View, Linking, Platform, Share } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import {
  ChatDotsIcon,
  StarIcon,
  WarningCircleIcon,
  CheckIcon,
  CopyIcon,
  FingerprintIcon,
  InfoIcon,
  ShareNetworkIcon,
  SparkleIcon,
  SunHorizonIcon,
} from '@/components/icons';
import { useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';
import * as Clipboard from 'expo-clipboard';
import Constants from 'expo-constants';
import { Type } from '@/constants/typography';
import { Spacing, IconWeight, Stroke, Reach } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { COPIED_MESSAGE, useCopyConfirmation } from '@/hooks/useCopyConfirmation';
import { exportBugReportBundleToFile, logBugEvent } from '@/lib/bug-logger';
import { analyzeNetworkError } from '@/lib/network-error-handler';
import { APP_STORE_URL } from '@/lib/app-version';
import { PRIMARY_BACKEND_URL, getAuthHeaders } from '@/lib/api-config';
import { authenticatedFetch } from '@/lib/device-credential';
import { getRevenueCatSupportId, subscribeRevenueCatIdentityState } from '@/lib/revenuecatClient';
import { SettingsSectionHeader, getSettingsCardStyle } from './SettingsSectionHeader';
import { SettingsIcon, SettingsRow } from './SettingsRow';
import { SETTINGS_TITLES } from './settings-sections';
import { AppFeedbackSheet } from '@/components/AppFeedbackSheet';
import { Button } from '@/components/ui/Button';
import { Touch } from '@/lib/haptics';
import { useTodayTour } from '@/lib/today-tour';
import { WELCOME_CHAPTERS } from '@/lib/whats-new';

/** Enough of a long Support ID to recognize it. The clipboard always gets the full ID. */
function shortenSupportId(id: string): string {
  return id.length <= 20 ? id : `${id.slice(0, 10)}…${id.slice(-6)}`;
}

export function SupportSection() {
  const router = useRouter();
  const { colors } = useTheme();
  const { copied: supportIdCopied, copy: copySupportId } = useCopyConfirmation();
  // The ID can verify, fail, or reset while Settings is open. The row reads it again each time.
  const supportId = useSyncExternalStore(subscribeRevenueCatIdentityState, getRevenueCatSupportId);

  const [isExportingData, setIsExportingData] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);
  const [showBugReport, setShowBugReport] = useState(false);

  const handleShareApp = async () => {
    try {
      await Share.share({
        title: 'Unfold',
        message: 'A daily reading, written for you: https://unfoldapp.co',
      });
    } catch {
      showDialog('That didn’t open', 'Try again.');
    }
  };

  const handleRateApp = async () => {
    Touch.press();
    if (Platform.OS === 'ios') {
      try {
        await Linking.openURL(`${APP_STORE_URL}?action=write-review`);
      } catch {
        showDialog('That didn’t open', 'Try again.');
      }
    } else if (Platform.OS === 'android') {
      const bundleId = Constants.expoConfig?.android?.package ?? 'com.unfold.app';
      try {
        await Linking.openURL(`https://play.google.com/store/apps/details?id=${bundleId}`);
      } catch {
        showDialog('That didn’t open', 'Try again.');
      }
    }
  };

  const handleCopySupportId = async () => {
    const supportId = getRevenueCatSupportId();

    if (!supportId) {
      Touch.error();
      showDialog('No Support ID yet', 'Restart Unfold and try again.');
      return;
    }

    // The full ID goes to the clipboard. The button says "Copied".
    if (await copySupportId(supportId)) {
      Touch.success();
      return;
    }
    Touch.error();
    showDialog('That didn’t copy', 'Try again.');
  };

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

  const sendBugReport = async (note: string | undefined) => {
    if (isExportingData) return;
    setIsExportingData(true);
    try {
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
        showDialog('Sent', 'Thanks — your report was sent automatically.');
        return;
      } catch (emailError) {
        void logBugEvent('profile', 'bug-report-email-failed', {
          error: emailError instanceof Error ? emailError.message : String(emailError),
        }, 'error');
        const analyzed = analyzeNetworkError(emailError);
        if (analyzed.type !== 'unknown') {
          showDialog('Not sent', analyzed.userFriendlyMessage);
        }
      }
      const sharingAvailable = await Sharing.isAvailableAsync();
      if (sharingAvailable) {
        await Sharing.shareAsync(path, { mimeType: 'application/json', dialogTitle: 'Share Unfold bug report' });
        showDialog("Not sent yet", 'Send it from the share sheet.');
      } else {
        const text = JSON.stringify(reportPayload, null, 2);
        await Clipboard.setStringAsync(text);
        showDialog('Bug report copied', 'It’s on your clipboard. Paste it in an email to us.');
      }
      void logBugEvent('profile', 'bug-report-fallback-used', { hasNote: !!note }, 'warn');
    } catch (error) {
      void logBugEvent('profile', 'bug-report-export-failed', {
        error: error instanceof Error ? error.message : String(error),
      }, 'error');
      showDialog("No report made", 'Restart Unfold and try again.');
    } finally {
      setIsExportingData(false);
    }
  };

  const handleReportBug = () => {
    if (isExportingData) return;
    Touch.press();
    setShowBugReport(true);
  };

  return (
    <>
      <SettingsSectionHeader label={SETTINGS_TITLES.support} />

      <View style={getSettingsCardStyle(colors)}>
        <SettingsRow icon={InfoIcon} label="How Unfold works" onPress={() => { Touch.tap(); router.push('/how-it-works'); }} />
        <SettingsRow
          icon={SparkleIcon}
          label="Show me around"
          onPress={() => {
            Touch.tap();
            useTodayTour.getState().set({ again: true });
            router.navigate('/(tabs)/(today)');
          }}
        />
        {WELCOME_CHAPTERS.length ? (
          <SettingsRow icon={SunHorizonIcon} label="What’s new" onPress={() => { Touch.tap(); router.push('/whats-new'); }} />
        ) : null}
        <SettingsRow icon={ChatDotsIcon} label="Send feedback" onPress={() => setShowFeedback(true)} />
        <SettingsRow icon={ShareNetworkIcon} label="Share Unfold" onPress={() => { void handleShareApp(); }} />
        <View
          testID="support-id-row"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            padding: Spacing['4'],
            borderBottomWidth: Stroke.line,
            borderBottomColor: colors.border,
          }}
        >
          <SettingsIcon icon={FingerprintIcon} />
          <View style={{ marginLeft: Spacing['3.5'], flex: 1, minWidth: 0 }}>
            <Text style={{ ...Type.block.text.subhead, color: colors.text }}>
              Support ID
            </Text>
            <Text
              numberOfLines={supportId ? 1 : undefined}
              style={{ ...Type.block.text.footnote, color: colors.textMuted, marginTop: Spacing['0.5'], fontVariant: ['tabular-nums'] }}
            >
              {supportId ? shortenSupportId(supportId) : 'For account help'}
            </Text>
          </View>
          <Button
            variant="secondary"
            size="sm"
            shape="pill"
            haptic={false}
            // The copy hook already says "Copied" to a screen reader.
            label={supportIdCopied ? COPIED_MESSAGE : 'Copy'}
            icon={supportIdCopied ? <CheckIcon weight={IconWeight.small} /> : <CopyIcon weight={IconWeight.base} />}
            onPress={handleCopySupportId}
            testID="copy-support-id"
            accessibilityLabel="Copy Support ID"
            accessibilityHint="Copies the identifier used to find your subscription account."
            hitSlop={Reach.tight}
            style={{ marginLeft: Spacing['3'] }}
          />
        </View>

        <SettingsRow
          icon={WarningCircleIcon}
          label="Report a bug"
          detail={isExportingData ? 'Sending your report' : 'Tell us what went wrong'}
          busy={isExportingData}
          testID="report-a-bug"
          onPress={() => { handleReportBug(); }}
        />
        <SettingsRow icon={StarIcon} label="Rate Unfold" opensLink last onPress={handleRateApp} />
      </View>
      <AppFeedbackSheet visible={showFeedback} onClose={() => setShowFeedback(false)} source="profile" />
      <BugReportSheet visible={showBugReport} onClose={() => setShowBugReport(false)} onSend={(note) => { void sendBugReport(note); }} />
    </>
  );
}
