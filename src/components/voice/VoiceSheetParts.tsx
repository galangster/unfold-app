/**
 * What the two voice sheets look like: the onboarding answer and the daily
 * check-in. Each sheet keeps its own recording, upload and draft rules; the
 * header, live waveform, playback card and error state live here once.
 */

import type { ReactNode } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { GestureDetector, type PanGesture } from 'react-native-gesture-handler';
import {
  ArrowCounterClockwiseIcon,
  MicrophoneIcon,
  PauseIcon,
  PlayIcon,
  StopCircleIcon,
  TrashIcon,
  WarningCircleIcon,
  XIcon,
} from '@/components/icons';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { SheetHandle } from '@/components/ui/SheetHandle';
import { alpha } from '@/components/ui/utils/alpha';
import { PressScale } from '@/components/ui/PressScale';
import type { ColorTheme } from '@/constants/colors';
import { FontFamily, FontSize, Leading, Tracking } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { IconSize, PressOpacity, Spacing } from '@/constants/spacing';
import { VOICE_WAVEFORM_BARS, formatRecordingTime } from '@/lib/voice-recording';

function RoundIconButton({
  label,
  hint,
  onPress,
  color,
  backgroundColor,
  children,
}: {
  label: string;
  hint?: string;
  onPress: () => void;
  color: string;
  backgroundColor: string;
  children: ReactNode;
}) {
  return (
    <TouchableOpacity
      activeOpacity={PressOpacity.default}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      onPress={onPress}
      style={[voiceSheetStyles.roundButton, { backgroundColor, borderColor: alpha(color, 0.18) }]}
    >
      {children}
    </TouchableOpacity>
  );
}

export function VoiceSheetHeader({
  dragGesture,
  title,
  demoMode,
  closeLabel,
  closeHint,
  onClose,
  colors,
}: {
  /** Pulls the sheet down from the handle or the title row. */
  dragGesture: PanGesture;
  title: string;
  demoMode: boolean;
  closeLabel: string;
  closeHint: string;
  onClose: () => void;
  colors: ColorTheme;
}) {
  return (
    <GestureDetector gesture={dragGesture}>
      <View collapsable={false}>
      <SheetHandle style={voiceSheetStyles.sheetHandle} />
      <View style={voiceSheetStyles.sheetHeader}>
        <View>
          <Text accessibilityRole="header" style={[voiceSheetStyles.sheetEyebrow, { color: colors.textMuted }]}>{title}</Text>
          {demoMode ? (
            <Text style={[voiceSheetStyles.demoLabel, { color: colors.accent }]}>Demo · microphone off</Text>
          ) : null}
        </View>
        <RoundIconButton
          label={closeLabel}
          hint={closeHint}
          onPress={onClose}
          color={colors.text}
          backgroundColor={alpha(colors.text, 0.06)}
        >
          <XIcon size={IconSize.lg} color={colors.textMuted} weight="regular" />
        </RoundIconButton>
      </View>
      </View>
    </GestureDetector>
  );
}

export function VoiceMicWell({ colors }: { colors: ColorTheme }) {
  return (
    <View style={[voiceSheetStyles.micWell, { backgroundColor: alpha(colors.accent, 0.12), borderColor: alpha(colors.accent, 0.24) }]}>
      <MicrophoneIcon size={IconSize['3xl']} color={colors.accent} weight="regular" />
    </View>
  );
}

export function VoiceRecordingPanel({
  elapsedMs,
  waveform,
  isBusy,
  onStop,
  colors,
}: {
  elapsedMs: number;
  waveform: number[];
  isBusy: boolean;
  onStop: () => void;
  colors: ColorTheme;
}) {
  return (
    <>
      <View style={voiceSheetStyles.recordingStatusRow}>
        <View style={[voiceSheetStyles.liveDot, { backgroundColor: colors.error }]} />
        <Text style={[voiceSheetStyles.kicker, { color: colors.textMuted }]}>Listening</Text>
      </View>
      <Text accessibilityRole="timer" style={[voiceSheetStyles.timer, { color: colors.text }]}>{formatRecordingTime(elapsedMs)}</Text>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={`Recording ${formatRecordingTime(elapsedMs)}`}
        style={[voiceSheetStyles.waveform, { backgroundColor: alpha(colors.text, 0.035), borderColor: colors.border }]}
      >
        {waveform.map((bar, index) => (
          <View
            key={index}
            style={{
              width: 3,
              height: 8 + bar * 42,
              borderRadius: Radius.full,
              backgroundColor: index > VOICE_WAVEFORM_BARS - 5 ? alpha(colors.accent, 0.42) : colors.accent,
            }}
          />
        ))}
      </View>
      <PressScale
        activeOpacity={PressOpacity.default}
        disabled={isBusy}
        onPress={onStop}
        accessibilityRole="button"
        accessibilityLabel="Stop and review recording"
        accessibilityHint="Stops recording and opens playback review"
        style={[voiceSheetStyles.stopButton, { backgroundColor: colors.text, opacity: isBusy ? 0.55 : 1 }]}
      >
        <StopCircleIcon size={IconSize.xl} color={colors.background} weight="fill" />
        <Text style={[voiceSheetStyles.stopButtonText, { color: colors.background }]}>Stop & review</Text>
      </PressScale>
    </>
  );
}

export function VoicePlayback({
  isPlaying,
  playbackMs,
  durationMs,
  waveform,
  onToggle,
  colors,
}: {
  isPlaying: boolean;
  playbackMs: number;
  durationMs: number;
  waveform: number[];
  onToggle: () => void;
  colors: ColorTheme;
}) {
  const progress = durationMs > 0 ? Math.min(1, playbackMs / durationMs) : 0;
  return (
    <>
      <Text style={[voiceSheetStyles.kicker, { color: colors.textMuted }]}>Ready to review</Text>
      <Text style={[voiceSheetStyles.timer, { color: colors.text }]}>{formatRecordingTime(isPlaying ? playbackMs : durationMs)}</Text>
      <TouchableOpacity
        activeOpacity={PressOpacity.default}
        accessibilityRole="button"
        accessibilityLabel={isPlaying ? 'Pause recording playback' : 'Play recording'}
        onPress={onToggle}
        style={[voiceSheetStyles.playbackCard, { backgroundColor: alpha(colors.text, 0.035), borderColor: colors.border }]}
      >
        <View style={[voiceSheetStyles.playButton, { backgroundColor: alpha(colors.accent, 0.14) }]}>
          {isPlaying
            ? <PauseIcon size={IconSize.xl} color={colors.accent} weight="fill" />
            : <PlayIcon size={IconSize.xl} color={colors.accent} weight="fill" />}
        </View>
        <View style={voiceSheetStyles.reviewWaveform}>
          {waveform.slice(0, 19).map((bar, index) => (
            <View
              key={index}
              style={{
                flex: 1,
                height: 6 + bar * 24,
                borderRadius: Radius.full,
                backgroundColor: index / 19 <= progress ? colors.accent : alpha(colors.text, 0.16),
              }}
            />
          ))}
        </View>
        <Text style={[voiceSheetStyles.playbackTime, { color: colors.textMuted }]}>{formatRecordingTime(durationMs)}</Text>
      </TouchableOpacity>
    </>
  );
}

export function VoiceDiscardButton({ onPress, colors }: { onPress: () => void; colors: ColorTheme }) {
  return (
    <PressScale
      activeOpacity={PressOpacity.default}
      accessibilityRole="button"
      accessibilityLabel="Discard recording"
      accessibilityHint="Deletes this recording from this device"
      onPress={onPress}
      style={[voiceSheetStyles.secondaryButton, { borderColor: colors.border }]}
    >
      <TrashIcon size={IconSize.lg} color={colors.textMuted} weight="regular" />
      <Text style={[voiceSheetStyles.secondaryButtonText, { color: colors.textMuted }]}>Discard</Text>
    </PressScale>
  );
}

export function VoiceErrorPanel({
  title,
  message,
  canReview,
  retryAccessibilityLabel,
  onRetry,
  onDiscard,
  onOpenSettings,
  colors,
}: {
  title: string;
  message: string;
  canReview: boolean;
  retryAccessibilityLabel: string;
  onRetry: () => void;
  onDiscard: () => void;
  /** Given when only Settings can fix it: iOS asks for the microphone once, so trying again fails the same way. */
  onOpenSettings?: () => void;
  colors: ColorTheme;
}) {
  return (
    <>
      <View style={[voiceSheetStyles.resultIcon, { backgroundColor: alpha(colors.error, 0.1), borderColor: alpha(colors.error, 0.22) }]}>
        <WarningCircleIcon size={IconSize['3xl']} color={colors.error} weight="regular" />
      </View>
      <Text accessibilityRole="header" style={[voiceSheetStyles.title, { color: colors.text }]}>
        {title}
      </Text>
      <Text accessibilityRole="alert" style={[voiceSheetStyles.body, { color: colors.textMuted }]}>{message}</Text>
      {onOpenSettings ? (
        <Button
          size="lg"
          shape="pill"
          fullWidth
          label="Open Settings"
          onPress={onOpenSettings}
          style={voiceSheetStyles.primaryButton}
        />
      ) : null}
      <Button
        size="lg"
        shape="pill"
        variant={onOpenSettings ? 'ghost' : 'primary'}
        haptic={false}
        fullWidth
        icon={<ArrowCounterClockwiseIcon weight="bold" />}
        label={canReview ? 'Review & retry' : 'Try again'}
        accessibilityLabel={retryAccessibilityLabel}
        onPress={onRetry}
        style={onOpenSettings ? undefined : voiceSheetStyles.primaryButton}
      />
      {/* Nothing was recorded without the microphone, so there is nothing to discard. */}
      {onOpenSettings ? null : (
        <TouchableOpacity
          activeOpacity={PressOpacity.default}
          accessibilityRole="button"
          accessibilityLabel="Discard failed recording"
          onPress={onDiscard}
          style={voiceSheetStyles.textButton}
        >
          <Text style={[voiceSheetStyles.textButtonLabel, { color: colors.textMuted }]}>Discard recording</Text>
        </TouchableOpacity>
      )}
    </>
  );
}

export const voiceSheetStyles = StyleSheet.create({
  modalRoot: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill },
  keyboardFit: { flexShrink: 1 },
  sheet: {
    borderTopLeftRadius: Radius['2xl'],
    borderTopRightRadius: Radius['2xl'],
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing['6'],
    overflow: 'hidden',
  },
  sheetHandle: { paddingBottom: Spacing['1'] },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheetScroll: { flexShrink: 1 },
  sheetScrollContent: { paddingBottom: Spacing['1'] },
  sheetEyebrow: { fontFamily: FontFamily.uiSemiBold, fontSize: FontSize.sm },
  demoLabel: { fontFamily: FontFamily.uiMedium, fontSize: FontSize.xs, marginTop: Spacing[1] },
  roundButton: {
    width: 44,
    height: 44,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stateContent: { alignItems: 'center', paddingTop: Spacing['3'], gap: Spacing['3'] },
  micWell: {
    width: 64,
    height: 64,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing['1'],
  },
  resultIcon: {
    width: 58,
    height: 58,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing['1'],
  },
  title: { fontFamily: FontFamily.display, fontSize: FontSize['2xl'], lineHeight: Leading[30], textAlign: 'center' },
  body: { fontFamily: FontFamily.body, fontSize: FontSize.sm, lineHeight: Leading[22], textAlign: 'center', maxWidth: 310 },
  kicker: { fontFamily: FontFamily.uiSemiBold, fontSize: FontSize.xs },
  recordingStatusRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing['2'], marginTop: Spacing['1'] },
  liveDot: { width: 7, height: 7, borderRadius: Radius.full },
  timer: { fontFamily: FontFamily.monoMedium, fontSize: FontSize.hero, lineHeight: Leading[40], fontVariant: ['tabular-nums'], letterSpacing: Tracking.display },
  waveform: {
    width: '100%',
    height: 72,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing['4'],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  primaryButton: { marginTop: Spacing[1] },
  stopButton: {
    width: '100%',
    minHeight: 50,
    borderRadius: Radius.full,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing['2'],
  },
  stopButtonText: { fontFamily: FontFamily.uiSemiBold, fontSize: FontSize.sm },
  playbackCard: {
    width: '100%',
    minHeight: 68,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing['3'],
    gap: Spacing['3'],
  },
  playButton: { width: 44, height: 44, borderRadius: Radius.full, alignItems: 'center', justifyContent: 'center' },
  reviewWaveform: { flex: 1, height: 42, flexDirection: 'row', alignItems: 'center', gap: Spacing['0.5'] },
  playbackTime: { fontFamily: FontFamily.mono, fontSize: FontSize.xs, fontVariant: ['tabular-nums'] },
  transcriptBlock: { width: '100%', gap: Spacing['2'] },
  disclosure: { fontFamily: FontFamily.body, fontSize: FontSize.xs, lineHeight: Leading[18], textAlign: 'center', maxWidth: 320 },
  fieldLabel: { fontFamily: FontFamily.uiSemiBold, fontSize: FontSize.xs },
  reviewActions: { width: '100%', flexDirection: 'row', gap: Spacing['2'] },
  secondaryButton: {
    minHeight: 50,
    paddingHorizontal: Spacing['4'],
    borderRadius: Radius.full,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing['2'],
  },
  secondaryButtonText: { fontFamily: FontFamily.uiMedium, fontSize: FontSize.sm },
  textButton: { minHeight: 44, paddingHorizontal: Spacing['4'], alignItems: 'center', justifyContent: 'center' },
  textButtonLabel: { fontFamily: FontFamily.uiMedium, fontSize: FontSize.sm },
  privacyLine: { fontFamily: FontFamily.ui, fontSize: FontSize.xs, textAlign: 'center', marginTop: Spacing['3'], letterSpacing: Tracking.wide },
});
