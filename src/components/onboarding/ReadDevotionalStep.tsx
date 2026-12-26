/**
 * ReadDevotionalStep — Inline reading experience during onboarding.
 *
 * Shows the actual generated devotional content using DevotionalContent,
 * with a fixed "Mark as complete" button at the bottom. On mount, persists
 * the first reading so the completion screen can tell the truth.
 */

import { useEffect, useState } from 'react';
import { View, ScrollView, StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';
import { AppText as Text } from '@/components/ui/AppText';
import { Spinner } from '@/components/ui/Spinner';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
// LinearGradient removed — button is now inline, not fixed with gradient
import { Tracking } from '@/constants/fonts';
import { Type, Typography } from '@/constants/typography';
import { Spacing, Page, Measure } from '@/constants/spacing';
import { DevotionalContent } from '@/components/reading/DevotionalContent';
import { persistOnboardingFirstReading } from '@/lib/onboarding-first-reading';
import { requeueHeldDayRead } from '@/lib/devotional-read-sync';
import { widePageExtra } from '@/lib/reading-size';
import { useUnfoldStore } from '@/lib/store';
import { drainSyncOutbox } from '@/lib/sync-outbox';
import type { ColorTheme } from '@/constants/colors';
import { Button } from '@/components/ui/Button';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { Arrive } from '@/lib/arrive';
import { beat } from '@/constants/animations';
import { Touch } from '@/lib/haptics';

interface Props {
  devotionalDay: any | null;
  devotionalId: string;
  colors: ColorTheme;
  onComplete: () => void;
  onRetry?: () => void;
}

const READINESS_RECOVERY_DELAY_MS = 12_000;

export function ReadDevotionalStep({
  devotionalDay,
  devotionalId,
  colors,
  onComplete,
  onRetry,
}: Props) {
  const insets = useSafeAreaInsets();
  const { reducedMotion } = useAccessibleAnimation();
  const layout = useAdaptiveLayout();
  const markDayAsRead = useUnfoldStore((s) => s.markDayAsRead);
  const [showRecovery, setShowRecovery] = useState(false);

  useEffect(() => {
    persistOnboardingFirstReading({ id: devotionalId, day: devotionalDay });
  }, [devotionalDay, devotionalId]);

  useEffect(() => {
    if (devotionalDay) {
      setShowRecovery(false);
      return;
    }

    const timer = setTimeout(() => setShowRecovery(true), READINESS_RECOVERY_DELAY_MS);
    return () => clearTimeout(timer);
  }, [devotionalDay]);

  // The read has to be sent from here: the reading screen skips a day that is
  // already read, so nothing later would tell the server. Only the day is queued.
  // This series has one day, and a series row moved on to day 2 would come back
  // in a pull and make the finished reading look paused.
  const finishFirstReading = () => {
    const storedRow = () => useUnfoldStore.getState().devotionals.find((row) => row.id === devotionalId);
    if (storedRow()?.days.find((row) => row.dayNumber === 1)?.isRead) return;

    markDayAsRead(devotionalId, 1);
    // Setup never waits for the push, and one that fails stays queued.
    if (requeueHeldDayRead(storedRow(), 1)) void drainSyncOutbox();
  };

  const handleComplete = () => {
    Touch.press();
    persistOnboardingFirstReading({ id: devotionalId, day: devotionalDay });
    finishFirstReading();
    onComplete();
  };

  // Loading state while devotional is being generated
  if (!devotionalDay) {
    if (showRecovery) {
      return (
        <View style={styles.loadingContainer}>
          <Text style={[styles.recoveryTitle, { color: colors.text }]}>
            Still preparing your reading.
          </Text>
          <Text style={[styles.recoveryText, { color: colors.textMuted }]}>
            It is taking longer than usual to open. Try again to pick it up
            where it was.
          </Text>
          {onRetry && (
            <Button size="lg" label="Try again" onPress={onRetry} style={styles.retryButton} />
          )}
        </View>
      );
    }

    return (
      <View style={styles.loadingContainer}>
        <Spinner size="large" />
        <Text style={[styles.loadingText, { color: colors.textMuted }]}>
          Opening your reading…
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: Math.max(insets.bottom + Spacing['8'], Spacing['10']) }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Devotional content. The top padding separates the title from the
            onboarding progress line above it. */}
        <View style={{ paddingHorizontal: Page.gutter, paddingTop: Spacing['8'] }}>
          <DevotionalContent
            day={devotionalDay}
            fontSize="medium"
            bodyExtra={widePageExtra(layout.availableWidth)}
            devotionalId={devotionalId}
          />
        </View>

        {/* At the end of the content. It comes once the reading has taken its
            full height, so it is never seen moving down the page. */}
        <Animated.View entering={reducedMotion ? undefined : Arrive.tell(beat(6))} style={{ paddingHorizontal: Page.gutter, marginTop: Spacing['8'] }}>
          <Button size="lg" haptic={false} label="I’ve finished reading" onPress={handleComplete} />
        </Animated.View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing['4'],
  },
  loadingText: {
    ...Type.line.text.base,
    marginTop: Spacing['3'],
  },
  recoveryTitle: {
    ...Type.block.title.headline,
    letterSpacing: Tracking.snug,
    textAlign: 'center',
  },
  recoveryText: {
    ...Typography.bodyMd,
    maxWidth: Measure.note,
    textAlign: 'center',
  },
  retryButton: { marginTop: Spacing[4], minWidth: 180 },
  scrollContent: {
    flexGrow: 1,
  },
});
