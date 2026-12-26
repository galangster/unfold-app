import { Alert } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { TouchableOpacity } from 'react-native-gesture-handler';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { FontFamily, FontSize } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { Spacing, PressOpacity } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { isQaToolsEnabled } from '@/lib/qa-tools';
import { QA_TRIAL_LENGTH_OPTIONS, simulateTrialPurchase } from '@/lib/qa-simulated-trial';
import { pretendAway } from '@/lib/welcome-back';
import { resolveLaterEntryExit } from '@/lib/auto-trial-exit';
import { useUnfoldStore, ThemeMode } from '@/lib/store';
import { debugFireTrialEndingNotification } from '@/lib/trial-notification';
import { mmkvStorage } from '@/lib/mmkv-storage';
import { useUIState } from '@/lib/ui-state';
import { scheduleDevotionalReadyTapTestNotification } from '@/lib/notifications';
import { seedBookshelfExamples } from '@/lib/bookshelf-qa';
import { assertTrialSeriesFixtureEnvironment, buildDevotionalSeed } from '@/lib/dev-seed';
import { SettingsSectionHeader } from './SettingsSectionHeader';

const QA_ROW_STYLE = {
  padding: Spacing['4'],
  borderRadius: Radius.md,
  backgroundColor: 'rgba(200, 165, 92, 0.1)',
  alignItems: 'center' as const,
  marginBottom: Spacing['3'],
};

/** Internal QA affordances for notification/reveal verification builds. */
export function QaToolsSection() {
  const router = useRouter();
  const { colors } = useTheme();
  const user = useUnfoldStore((s) => s.user);
  const updateUser = useUnfoldStore((s) => s.updateUser);
  const setHasSeenHomeTooltips = useUnfoldStore((s) => s.setHasSeenHomeTooltips);
  const debugForceTrialExpired = useUIState((s) => s.debugForceTrialExpired);
  const setDebugForceTrialExpired = useUIState((s) => s.setDebugForceTrialExpired);
  const qaPremiumOverride = useUIState((s) => s.qaPremiumOverride);
  const setQaPremiumOverride = useUIState((s) => s.setQaPremiumOverride);
  const setRevenueCatResolved = useUIState((s) => s.setRevenueCatResolved);

  if (!isQaToolsEnabled()) {
    return null;
  }

  return (
    <>
      {/* --- QA Tools --- Internal QA affordances for notification/reveal verification builds. */}
      <SettingsSectionHeader label={__DEV__ ? "Dev Tools" : "QA Tools"} />
      {([
        { state: 'today-day2', label: 'Seed reader day completion' },
        { state: 'today-day3', label: 'Seed reader series completion' },
        { state: 'series-complete', label: 'Seed feedback invitation' },
      ] as const).map(({ state, label }) => (
        <TouchableOpacity activeOpacity={PressOpacity.default} key={state} accessibilityRole="button" style={QA_ROW_STYLE}
          accessibilityLabel={label}
          onPress={() => {
            try {
              assertTrialSeriesFixtureEnvironment();
              if (state === 'series-complete') {
                useUnfoldStore.setState({ appFeedbackPromptLastDate: null, reviewPromptLastDate: null });
              }
              router.push({ pathname: '/dev/trial-series', params: { state } });
            } catch (error) {
              Alert.alert('Reader fixture unavailable', error instanceof Error ? error.message : 'Use the local QA environment.');
            }
          }}>
          <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: 14, color: colors.accent }}>
            {label}
          </Text>
        </TouchableOpacity>
      ))}
      <TouchableOpacity
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel="Preview companion voice update"
        style={QA_ROW_STYLE}
        onPress={() => router.push({ pathname: '/dev/onboarding-voice-answer', params: { state: 'recording' } })}
      >
        <Text style={{ fontFamily: FontFamily.bodyMedium, fontSize: 14, color: colors.accent }}>Preview companion voice update (microphone off)</Text>
      </TouchableOpacity>
      <TouchableOpacity activeOpacity={PressOpacity.default} accessibilityRole="button" style={QA_ROW_STYLE} onPress={() => router.push('/dev/motion-kit')}>
        <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: FontSize.sm, color: colors.accent }}>Try the new movements</Text>
      </TouchableOpacity>
      <TouchableOpacity activeOpacity={PressOpacity.default} accessibilityRole="button" style={QA_ROW_STYLE} onPress={() => router.push('/dev/touch-kit')}>
        <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: FontSize.sm, color: colors.accent }}>Feel every vibration</Text>
      </TouchableOpacity>
      <TouchableOpacity activeOpacity={PressOpacity.default} accessibilityRole="button" style={QA_ROW_STYLE} onPress={() => router.push('/dev/methods')}>
        <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: FontSize.sm, color: colors.accent }}>Try the study methods</Text>
      </TouchableOpacity>
      {([[5, 'a few days'], [25, 'a few weeks'], [100, 'a few months']] as const).map(([days, label]) => (
        <TouchableOpacity key={days} activeOpacity={PressOpacity.default} accessibilityRole="button" style={QA_ROW_STYLE}
          onPress={() => { pretendAway(days); router.navigate('/(tabs)/(today)'); }}>
          <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: FontSize.sm, color: colors.accent }}>{`Come back after ${label}`}</Text>
        </TouchableOpacity>
      ))}
      <TouchableOpacity activeOpacity={PressOpacity.default} accessibilityRole="button" style={QA_ROW_STYLE} onPress={() => router.push('/meditate')}>
        <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: FontSize.sm, color: colors.accent }}>Try guided meditation</Text>
      </TouchableOpacity>
      <TouchableOpacity activeOpacity={PressOpacity.default} accessibilityRole="button" style={QA_ROW_STYLE} onPress={() => router.push('/listen')}>
        <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: FontSize.sm, color: colors.accent }}>Try listening</Text>
      </TouchableOpacity>
      <TouchableOpacity activeOpacity={0.7} accessibilityRole="button" accessibilityLabel="Seed bookshelf examples" style={QA_ROW_STYLE}
        onPress={() => {
          try { seedBookshelfExamples(); router.push({ pathname: '/(tabs)/(study)/past-devotionals', params: { from: 'study' } }); }
          catch (error) { Alert.alert('Bookshelf fixture unavailable', error instanceof Error ? error.message : 'Use the local QA environment.'); }
        }}>
        <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: 14, color: colors.accent }}>Seed bookshelf examples</Text>
      </TouchableOpacity>


      {/* Grants premium locally so gated surfaces (notes, journal, premium fonts)
          can be exercised on a build with no RevenueCat keys. Session-only —
          `qaPremiumOverride` is not persisted, and the policy ignores it unless
          QA tools are enabled (src/lib/premium-access-policy.ts). */}
      <TouchableOpacity accessibilityRole="button"
        activeOpacity={0.7}
        onPress={() => {
          const next = !qaPremiumOverride;
          setQaPremiumOverride(next);
          if (next) {
            setDebugForceTrialExpired(false);
            setRevenueCatResolved();
          }
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        }}
        style={{
          padding: Spacing['4'],
          borderRadius: Radius.md,
          backgroundColor: 'rgba(200, 165, 92, 0.1)',
          alignItems: 'center',
          marginBottom: Spacing['3'],
        }}
      >
        <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: 14, color: colors.accent }}>
          {qaPremiumOverride ? 'Premium Override: ON (tap to disable)' : 'Grant Premium (QA)'}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity accessibilityRole="button"
        activeOpacity={0.7}
        onPress={() => {
          const seeded = buildDevotionalSeed();
          const store = useUnfoldStore.getState();
          store.addDevotional(seeded);
          store.setCurrentDevotional(seeded.id);
          router.push({
            pathname: '/reveal',
            params: {
              devotionalId: seeded.id,
              dayNumber: String(seeded.currentDay),
              seriesTitle: seeded.title,
              dayTitle: seeded.days[0]?.title ?? '',
              totalDays: String(seeded.totalDays),
            },
          });
        }}
        style={{
          padding: Spacing['4'],
          borderRadius: Radius.md,
          backgroundColor: 'rgba(200, 165, 92, 0.1)',
          alignItems: 'center',
          marginBottom: Spacing['3'],
        }}
      >
        <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: 14, color: colors.accent }}>
          Seed Real Devotional + Reveal (Dev)
        </Text>
      </TouchableOpacity>

      <TouchableOpacity accessibilityRole="button"
        activeOpacity={0.7}
        onPress={async () => {
          const seeded = buildDevotionalSeed();
          const store = useUnfoldStore.getState();
          store.addDevotional(seeded);
          store.setCurrentDevotional(seeded.id);

          const scheduled = await scheduleDevotionalReadyTapTestNotification(seeded, {
            dayNumber: seeded.currentDay,
            delaySeconds: 2,
          });

          if (scheduled) {
            Alert.alert(
              'Tap-test notification scheduled',
              'A devotional-ready notification with the real routing payload should appear in about 2 seconds.',
            );
          } else {
            Alert.alert(
              'Notification not scheduled',
              'Check notification permission on this simulator/device before retrying.',
            );
          }
        }}
        style={{
          padding: Spacing['4'],
          borderRadius: Radius.md,
          backgroundColor: 'rgba(200, 165, 92, 0.1)',
          alignItems: 'center',
          marginBottom: Spacing['3'],
        }}
      >
        <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: 14, color: colors.accent }}>
          Seed Devotional + Notification Tap Test (Dev)
        </Text>
      </TouchableOpacity>

      <TouchableOpacity accessibilityRole="button"
        activeOpacity={0.7}
        onPress={() => {
          // With no current series this used to do nothing at all, which
          // read as a dead button. Seed one so the reveal is always testable.
          const store = useUnfoldStore.getState();
          let dev = store.devotionals.find((d) => d.id === store.currentDevotionalId);
          if (!dev) {
            dev = buildDevotionalSeed();
            store.addDevotional(dev);
            store.setCurrentDevotional(dev.id);
          }
          router.push({
            pathname: '/reveal',
            params: {
              devotionalId: dev.id,
              dayNumber: String(dev.currentDay),
              seriesTitle: dev.title,
              dayTitle: dev.days?.find((d) => d.dayNumber === dev.currentDay)?.title ?? '',
              totalDays: String(dev.totalDays),
            },
          });
        }}
        style={{
          padding: Spacing['4'],
          borderRadius: Radius.md,
          backgroundColor: 'rgba(200, 165, 92, 0.1)',
          alignItems: 'center',
          marginBottom: Spacing['3'],
        }}
      >
        <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: 14, color: colors.accent }}>
          Test Reveal Screen (Dev)
        </Text>
      </TouchableOpacity>

      {/* Toggle light ↔ dark mode for testing the theme-aware fixes. */}
      <TouchableOpacity accessibilityRole="button"
        activeOpacity={0.7}
        onPress={() => {
          const current = useUnfoldStore.getState().user?.themeMode ?? 'dark';
          const next: ThemeMode = current === 'light' ? 'dark' : 'light';
          updateUser({ themeMode: next });
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        }}
        style={{
          padding: Spacing['4'],
          borderRadius: Radius.md,
          backgroundColor: 'rgba(200, 165, 92, 0.1)',
          alignItems: 'center',
          marginBottom: Spacing['3'],
        }}
      >
        <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: 14, color: colors.accent }}>
          Toggle Light/Dark Mode (Dev) — currently {user?.themeMode ?? 'dark'}
        </Text>
      </TouchableOpacity>

      {/* Replay the first-run tour of Today. We navigate to the
          Today tab FIRST, then flip the persisted flag after the tab
          settles, as it does for a reader who meets the tour for the first time. */}
      <TouchableOpacity accessibilityRole="button"
        activeOpacity={0.7}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          setHasSeenHomeTooltips(true);
          router.replace('/(tabs)/(today)');
          setTimeout(() => {
            setHasSeenHomeTooltips(false);
          }, 600);
        }}
        style={{
          padding: Spacing['4'],
          borderRadius: Radius.md,
          backgroundColor: 'rgba(200, 165, 92, 0.1)',
          alignItems: 'center',
          marginBottom: Spacing['3'],
        }}
      >
        <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: 14, color: colors.accent }}>
          Replay Today Tour (Dev)
        </Text>
      </TouchableOpacity>

      <TouchableOpacity accessibilityRole="button"
        activeOpacity={0.7}
        onPress={() => {
          setDebugForceTrialExpired(!debugForceTrialExpired);
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        }}
        style={{
          padding: Spacing['4'],
          borderRadius: Radius.md,
          backgroundColor: 'rgba(200, 165, 92, 0.1)',
          alignItems: 'center',
          marginBottom: Spacing['3'],
        }}
      >
        <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: 14, color: colors.accent }}>
          {debugForceTrialExpired ? '✓ Churned User ON — tap to clear' : 'Simulate Churned User (Dev)'}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel="Simulate Trial Purchase (Dev)"
        onPress={() => {
          Alert.alert(
            'Simulate Trial Purchase (Dev)',
            'Choose a trial length.',
            [
              ...QA_TRIAL_LENGTH_OPTIONS.map((option) => ({
                text: option.label,
                    onPress: () => {
                  const result = simulateTrialPurchase({
                    trialLengthMs: option.trialLengthMs,
                    handle: (exit) => {
                      void resolveLaterEntryExit(exit, 'paywall_route').then((decision) => {
                        if (decision.kind === 'auto') {
                          router.push('/generating');
                          return;
                        }
                        Alert.alert('Fallback', decision.reason);
                      });
                    },
                  });
                  if (!result.ok) Alert.alert('Fallback', result.reason);
                },
              })),
              { text: 'Cancel', style: 'cancel' },
            ],
          );
        }}
        style={QA_ROW_STYLE}
      >
        <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: 14, color: colors.accent }}>
          Simulate Trial Purchase (Dev)
        </Text>
      </TouchableOpacity>

      <TouchableOpacity accessibilityRole="button"
        activeOpacity={0.7}
        onPress={() => {
          mmkvStorage.removeItem('@unfold_exclusive_offer_seen');
          mmkvStorage.removeItem('@unfold_onboarding_offer_seen');
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          Alert.alert('Reset', 'Both exclusive offers reset. Enable "Simulate Churned User" then tap any creation action to see the win-back offer, or cancel Apple Pay on the paywall for the onboarding offer.');
        }}
        style={{
          padding: Spacing['4'],
          borderRadius: Radius.md,
          backgroundColor: 'rgba(200, 165, 92, 0.1)',
          alignItems: 'center',
          marginBottom: Spacing['3'],
        }}
      >
        <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: 14, color: colors.accent }}>
          Reset Exclusive Offers (Dev)
        </Text>
      </TouchableOpacity>

      {/* Fire the real trial-ending notification content in 5s so we
          can see what it looks like without waiting for an actual
          trial to expire. Uses a distinct identifier so it does not
          clobber any real schedule. */}
      <TouchableOpacity accessibilityRole="button"
        activeOpacity={0.7}
        onPress={async () => {
          const id = await debugFireTrialEndingNotification(5, 3);
          Haptics.notificationAsync(
            id
              ? Haptics.NotificationFeedbackType.Success
              : Haptics.NotificationFeedbackType.Warning,
          );
          Alert.alert(
            id ? 'Scheduled' : 'Could not schedule',
            id
              ? 'Trial-ending notification will fire in 5 seconds. Background the app to see it.'
              : 'Notification permission may not be granted. Check system settings.',
          );
        }}
        style={{
          padding: Spacing['4'],
          borderRadius: Radius.md,
          backgroundColor: 'rgba(200, 165, 92, 0.1)',
          alignItems: 'center',
          marginBottom: Spacing['6'],
        }}
      >
        <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: 14, color: colors.accent }}>
          Test Trial-Ending Notification (Dev)
        </Text>
      </TouchableOpacity>
    </>
  );
}
