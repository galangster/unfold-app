import React from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { EmptyState } from '@/components/ui/EmptyState';
import { BookBookmarkIcon, WarningCircleIcon } from '@/components/icons';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import type { ColorTheme } from '@/constants/colors';
import { Corner, Radius } from '@/constants/radius';
import { Spacing } from '@/constants/spacing';
import { Duration, Ease } from '@/constants/animations';
import { Button } from '@/components/ui/Button';

const GENERIC_DOWNLOAD_ERROR = "The download didn't finish. Please try again.";

/**
 * Map a raw download error (a thrown Error's message, straight from the
 * network/filesystem layer in bible-db.ts) to short, friendly copy. Falls
 * back to a safe generic message for anything unrecognized.
 */
export function mapBibleDownloadError(rawError: string | null): string {
  if (!rawError) return GENERIC_DOWNLOAD_ERROR;

  const message = rawError.toLowerCase();

  if (
    message.includes('network') ||
    message.includes('offline') ||
    message.includes('internet') ||
    message.includes('fetch') ||
    message.includes('timed out') ||
    message.includes('timeout')
  ) {
    return "You're offline. Check your connection and try again.";
  }

  if (message.includes('status 5') || message.includes('status 4')) {
    return "Our server had a problem. Please try again in a moment.";
  }

  if (
    message.includes('space') ||
    message.includes('storage') ||
    message.includes('too small') ||
    message.includes('corrupt') ||
    message.includes('not found after download') ||
    message.includes('verification failed')
  ) {
    return "Couldn't save the download. Free up storage and try again.";
  }

  return GENERIC_DOWNLOAD_ERROR;
}

interface DownloadBibleSheetProps {
  visible: boolean;
  onComplete: () => void;
  colors: ColorTheme;
  isDark: boolean;
  progress: number | null;
  isDownloading: boolean;
  error: string | null;
  onDownload: () => void;
}

export function DownloadBibleSheet({
  visible,
  colors,
  progress,
  isDownloading,
  error,
  onDownload,
}: DownloadBibleSheetProps) {
  const reducedMotion = useReducedMotion();

  if (!visible) return null;
  // A retry in progress shows the setup words again, not the last failure.
  const failed = Boolean(error) && !isDownloading;

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.container}>
      <Animated.View entering={reducedMotion ? undefined : FadeInDown.duration(Duration.normal).easing(Ease.out)} style={styles.content}>
        <EmptyState
          icon={failed ? WarningCircleIcon : BookBookmarkIcon}
          title={failed ? 'Your Bible isn’t ready yet' : 'Set up your Bible'}
          message={failed ? mapBibleDownloadError(error) : 'Download it once, then read anywhere, even without a connection.'}
        />

        <Text style={[styles.sizeText, { color: colors.textMuted }]}>
          About 14 MB. Includes the Berean Standard Bible and the King James Version.
        </Text>

        {isDownloading ? (
          <View style={styles.progressContainer}>
            <View
              style={[styles.progressBar, { backgroundColor: colors.inputBackground }]}
              accessibilityRole="progressbar"
              accessibilityValue={{
                min: 0,
                max: 100,
                now: progress != null && progress >= 0 ? Math.round(progress * 100) : undefined,
              }}
            >
              <View
                style={[
                  styles.progressFill,
                  // progress < 0 means Content-Length is absent (no progress info)
                  // — render full-width bar at 30% opacity as an indeterminate indicator
                  progress != null && progress < 0
                    ? { backgroundColor: colors.accent, width: '100%', opacity: 0.3 }
                    : { backgroundColor: colors.accent, width: `${Math.round((progress ?? 0) * 100)}%` },
                ]}
              />
            </View>
            <Text style={[styles.progressText, { color: colors.textMuted }]}>
              {progress != null && progress < 0 ? 'Downloading…' : `${Math.round((progress ?? 0) * 100)}%`}
            </Text>
          </View>
        ) : (
          <Button
            size="lg"
            haptic={false}
            label={error ? 'Try again' : 'Download'}
            accessibilityLabel={error ? 'Try again' : 'Download Bible'}
            onPress={onDownload}
            style={styles.downloadButton}
          />
        )}
      </Animated.View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    paddingVertical: Spacing[6],
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing['10'],
  },
  content: {
    alignItems: 'center',
    gap: Spacing['3'],
  },
  sizeText: {
    textAlign: 'center',
    fontFamily: FontFamily.ui,
    fontSize: FontSize.footnote,
    lineHeight: Leading[20],
  },
  progressContainer: {
    width: '100%',
    marginTop: Spacing['4'],
    gap: Spacing['2'],
    alignItems: 'center',
  },
  progressBar: {
    width: '100%',
    height: 6,
    borderRadius: Radius.full,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: Corner.trackThick,
  },
  progressText: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.footnote,
    fontVariant: ['tabular-nums'],
  },
  downloadButton: { marginTop: Spacing[4] },
});
