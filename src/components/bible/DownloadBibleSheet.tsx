import React from 'react';
import { View, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { BookBookmarkIcon, WifiHighIcon, WarningCircleIcon } from '@/components/icons';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import type { ColorTheme } from '@/constants/colors';
import { Radius } from '@/constants/radius';
import { Spacing, IconSize, PressOpacity } from '@/constants/spacing';
import { Duration, Ease } from '@/constants/animations';
import { accentFillInk } from '@/lib/bible-hub-category-palette';

const GENERIC_DOWNLOAD_ERROR = "Something went wrong. Please try again.";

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
  const accentInk = accentFillInk(colors.accent, colors.contrastText ?? colors.background);

  if (!visible) return null;

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.container}>
      <Animated.View entering={reducedMotion ? undefined : FadeInDown.duration(Duration.normal).easing(Ease.out)} style={styles.content}>
        <BookBookmarkIcon size={IconSize['6xl']} color={colors.accent} weight="light" />

        <Text style={[styles.title, { color: colors.text, fontFamily: FontFamily.uiSemiBold }]}>
          Set up your Bible
        </Text>

        <Text style={[styles.subtitle, { color: colors.textMuted }]}>
          Download the Bible for offline reading. This only happens once.
        </Text>

        <View style={styles.sizeRow}>
          <WifiHighIcon size={IconSize.sm} color={colors.textMuted} weight="light" />
          <Text style={[styles.sizeText, { color: colors.textMuted }]}>
            ~14 MB — BSB + KJV translations
          </Text>
        </View>

        {error && (
          <View style={styles.errorRow}>
            <WarningCircleIcon size={IconSize.md} color={colors.error} weight="light" />
            <Text style={[styles.errorText, { color: colors.error }]}>
              {mapBibleDownloadError(error)}
            </Text>
          </View>
        )}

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
          <TouchableOpacity
            onPress={onDownload}
            style={[styles.downloadButton, { backgroundColor: colors.accent }]}
            activeOpacity={PressOpacity.default}
            accessibilityLabel={error ? 'Try again' : 'Download Bible'}
            accessibilityRole="button"
          >
            <Text style={[styles.downloadButtonText, { fontFamily: FontFamily.uiMedium, color: accentInk }]}>
              {error ? 'Try again' : 'Download'}
            </Text>
          </TouchableOpacity>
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
  title: {
    textAlign: 'center',
    fontSize: FontSize['2xl'],
    marginTop: Spacing['2'],
  },
  subtitle: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.subhead,
    textAlign: 'center',
    lineHeight: Leading[22],
  },
  sizeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['1.5'],
    marginTop: Spacing[1],
  },
  sizeText: {
    flexShrink: 1,
    fontFamily: FontFamily.ui,
    fontSize: FontSize.footnote,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['1.5'],
    marginTop: Spacing[1],
  },
  errorText: {
    flexShrink: 1,
    fontFamily: FontFamily.ui,
    fontSize: FontSize.footnote,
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
    borderRadius: Radius.xs,
  },
  progressText: {
    fontFamily: FontFamily.mono,
    fontSize: FontSize.footnote,
    fontVariant: ['tabular-nums'],
  },
  downloadButton: {
    paddingHorizontal: Spacing['8'],
    paddingVertical: Spacing['3.5'],
    borderRadius: Radius.card,
    marginTop: Spacing['4'],
  },
  downloadButtonText: {
    fontSize: FontSize.base,
  },
});
