/**
 * VoiceInputBar
 *
 * Claude-style microphone → animated waveform → X / ✓ flow.
 * Drop this anywhere near a TextInput — idle shows a mic icon,
 * tap starts recording, ✓ appends transcript to existing value.
 *
 * Uses expo-speech-recognition (pre-installed) for native iOS STT.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withSequence,
  withTiming,
  withDelay,
  FadeIn,
  FadeOut,
  cancelAnimation,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from 'expo-speech-recognition';
import { MicrophoneIcon, XIcon, CheckIcon } from '@/components/icons';
import { FontFamily, FontSize, Tracking } from '@/constants/fonts';
import { Duration, Ease } from '@/constants/animations';
import { Radius } from '@/constants/radius';
import { Spacing, PressOpacity, IconSize } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { alpha } from '@/components/ui';
import { pauseForVoiceInput, resumeAfterVoiceInput } from '@/hooks/useGlobalAudioPlayer';
import {
  acquireSpeechRecognitionSession,
  type AudioSessionLease,
} from '@/lib/voice-audio-session';

/* ─────────────────────────────────────────────────────────
 * ANIMATION STORYBOARD
 *
 *   Idle       mic icon button — tap to start
 *   0ms        recording bar fades in (200ms)
 *   +80ms ea.  5 bars stagger into their breathing loops
 *   loop       each bar scaleY-cycles min→max→min every 600-900ms
 *   reduce     static waveform, repeating motion cancelled
 *   on stop    bars freeze, transcript merged into field value
 * ───────────────────────────────────────────────────────── */

const BAR_COUNT = 5;
const BAR_MIN_H = 4;
const BAR_MAX_H = 26;
const BAR_MIN_SCALE = BAR_MIN_H / BAR_MAX_H;
const BAR_STATIC_SCALES = [0.38, 0.72, 1, 0.55, 0.88] as const;
const FINAL_RESULT_FLUSH_MS = 200;
const HIT_TARGET = 44;
const MIC_VISUAL = 36;
const ACTION_VISUAL = 34;
const INLINE_MIC_INSET = 8;

const BAR_DURATIONS = [700, 550, 800, 600, 720] as const;
const BAR_DELAYS    = [0,   80,  160, 40,  240] as const;

let activeRecorder: symbol | null = null;
let activeRecorderHandoff: (() => void) | null = null;
let speechRecognitionLease: AudioSessionLease | null = null;
let speechRecognitionLeaseOwner: symbol | null = null;
/** Narration paused because dictation took the audio session; resume when the last owner ends. */
let narrationPausedForDictation = false;

function releaseSpeechRecognitionSession(owner: symbol): void {
  if (speechRecognitionLeaseOwner !== owner) return;
  speechRecognitionLease?.release();
  speechRecognitionLease = null;
  speechRecognitionLeaseOwner = null;
}

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60).toString().padStart(2, '0');
  const s = (seconds % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

function joinTranscriptParts(...parts: string[]): string {
  return parts.map((part) => part.trim()).filter(Boolean).join(' ');
}

// ── Single animated bar ──────────────────────────────────
function WaveBar({
  barIndex,
  accent,
  reducedMotion,
}: {
  barIndex: number;
  accent: string;
  reducedMotion: boolean;
}) {
  const scaleY = useSharedValue(reducedMotion ? BAR_STATIC_SCALES[barIndex] : BAR_MIN_SCALE);

  useEffect(() => {
    if (reducedMotion) {
      cancelAnimation(scaleY);
      scaleY.value = BAR_STATIC_SCALES[barIndex];
      return () => {
        cancelAnimation(scaleY);
      };
    }

    scaleY.value = withDelay(
      BAR_DELAYS[barIndex],
      withRepeat(
        withSequence(
          withTiming(1, {
            duration: BAR_DURATIONS[barIndex],
            easing: Ease.loop,
          }),
          withTiming(BAR_MIN_SCALE, {
            duration: BAR_DURATIONS[barIndex],
            easing: Ease.loop,
          }),
        ),
        -1,
        false,
      ),
    );
    return () => {
      cancelAnimation(scaleY);
      scaleY.value = BAR_MIN_SCALE;
    };
  }, [barIndex, reducedMotion, scaleY]);

  const barStyle = useAnimatedStyle(() => ({
    transform: [{ scaleY: scaleY.value }],
  }));

  return (
    <Animated.View style={[styles.bar, barStyle, { backgroundColor: accent }]} />
  );
}

/** `empty`: nothing was heard. `failed`: the recognizer or microphone stopped. */
export type VoiceInputOutcome = 'empty' | 'failed';

// ── Props ────────────────────────────────────────────────
interface VoiceInputBarProps {
  value: string;
  onChangeText: (text: string) => void;
  accentColor?: string;
  /** Place mic icon inside the input card (absolute bottom-right) instead of below it */
  inline?: boolean;
  /** Start recording immediately on mount (skip idle mic button state) */
  autoStart?: boolean;
  /** Called when recording is cancelled — lets parent exit voice mode */
  onCancel?: () => void;
  /** Called when the mic permission is denied — lets parent exit voice mode
   * and explain, instead of silently doing nothing */
  onPermissionDenied?: () => void;
  /** Called when a recording ends on its own with no words to add, so the
   * parent can leave voice mode and say why. */
  onEnded?: (outcome: VoiceInputOutcome) => void;
}

// ── Component ────────────────────────────────────────────
export function VoiceInputBar({ value, onChangeText, accentColor, inline, autoStart, onCancel, onPermissionDenied, onEnded }: VoiceInputBarProps) {
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const accent = accentColor ?? colors.accent;

  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const MAX_DURATION_SECONDS = 60;

  // Use refs to avoid stale closures in event callbacks
  const instanceId = useRef<symbol>(Symbol('voiceInput'));
  const isRecordingRef = useRef(false);
  const mountedRef = useRef(true);
  const userStoppedRef = useRef(false); // distinguishes user-stop vs silence-stop
  const committedSegmentsRef = useRef('');
  const finalTranscriptRef = useRef('');
  const interimTranscriptRef = useRef('');
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startGenerationRef = useRef(0);
  const valueRef = useRef(value);
  const onChangeRef = useRef(onChangeText);
  const onEndedRef = useRef(onEnded);

  // Keep refs in sync
  useEffect(() => { valueRef.current = value; }, [value]);
  useEffect(() => { onChangeRef.current = onChangeText; }, [onChangeText]);
  useEffect(() => { onEndedRef.current = onEnded; }, [onEnded]);

  const commitCurrentSegment = useCallback(() => {
    const transcript = (finalTranscriptRef.current || interimTranscriptRef.current).trim();
    if (!transcript) return;

    committedSegmentsRef.current = joinTranscriptParts(committedSegmentsRef.current, transcript);
    finalTranscriptRef.current = '';
    interimTranscriptRef.current = '';
  }, []);

  // ── STT events ───────────────────────────────────────────
  useSpeechRecognitionEvent('result', (e) => {
    if (!isRecordingRef.current || activeRecorder !== instanceId.current) return; // Only the owning recording instance processes results
    const transcript = e.results?.[0]?.transcript ?? '';
    interimTranscriptRef.current = transcript;
    if (e.isFinal) {
      finalTranscriptRef.current = transcript;
      commitCurrentSegment();
    }
  });

  useSpeechRecognitionEvent('error', (e) => {
    if (!isRecordingRef.current || activeRecorder !== instanceId.current) return; // Only the owning recording instance handles errors
    if (e.error !== 'no-speech') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    }
    finishRecording(e.error === 'no-speech' ? 'empty' : 'failed');
  });

  useSpeechRecognitionEvent('end', () => {
    if (isRecordingRef.current && activeRecorder === instanceId.current && !userStoppedRef.current) {
      // STT ended on its own (silence) — restart so pauses don't kill the session
      commitCurrentSegment();
      const lease = speechRecognitionLeaseOwner === instanceId.current
        ? speechRecognitionLease
        : null;
      void lease?.configure().then((ready) => {
        if (!ready || !lease.isActive() || !isRecordingRef.current || activeRecorder !== instanceId.current || userStoppedRef.current) return;
        ExpoSpeechRecognitionModule.start({
          lang: 'en-US',
          interimResults: true,
          maxAlternatives: 1,
          continuous: true,
        });
      }).catch(() => finishRecording('failed'));
    }
  });

  // ── Helpers ──────────────────────────────────────────────
  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const resetRecordingState = useCallback(() => {
    if (activeRecorder === instanceId.current) {
      activeRecorder = null;
      activeRecorderHandoff = null;
    }
    releaseSpeechRecognitionSession(instanceId.current);
    if (activeRecorder === null) {
      // Last owner ended: STT flipped the shared AVAudioSession into record
      // mode — re-arm playback mode, and resume narration if dictation paused it.
      const shouldResume = narrationPausedForDictation;
      narrationPausedForDictation = false;
      void resumeAfterVoiceInput(shouldResume);
    }
    isRecordingRef.current = false;
    userStoppedRef.current = false;
    committedSegmentsRef.current = '';
    finalTranscriptRef.current = '';
    interimTranscriptRef.current = '';
    clearTimer();
    setIsRecording(false);
    setElapsedSeconds(0);
  }, [clearTimer]);

  /** Ends the recording. Words already heard always reach the field; with none,
   * the parent hears why. */
  const finishRecording = useCallback((outcome: VoiceInputOutcome) => {
    const transcript = joinTranscriptParts(
      committedSegmentsRef.current,
      finalTranscriptRef.current || interimTranscriptRef.current,
    );
    if (transcript) {
      const base = valueRef.current;
      const separator = base.trim() ? ' ' : '';
      onChangeRef.current(base + separator + transcript);
      if (outcome !== 'failed') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    resetRecordingState();
    if (!transcript && mountedRef.current) onEndedRef.current?.(outcome);
  }, [resetRecordingState]);

  /** The flush after ✓. An error during it may already have ended the recording. */
  const doCommit = useCallback(() => {
    if (isRecordingRef.current) finishRecording('empty');
  }, [finishRecording]);

  // ── Lifecycle ────────────────────────────────────────────
  useEffect(() => {
    const owner = instanceId.current;
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      startGenerationRef.current += 1;
      clearTimer();
      if (activeRecorder === owner) {
        activeRecorder = null;
        activeRecorderHandoff = null;
        if (isRecordingRef.current) ExpoSpeechRecognitionModule.stop();
        releaseSpeechRecognitionSession(owner);
        const shouldResume = narrationPausedForDictation;
        narrationPausedForDictation = false;
        void resumeAfterVoiceInput(shouldResume);
      }
    };
  }, [clearTimer]);

  // ── Start ────────────────────────────────────────────────
  const startRecording = useCallback(async () => {
    const generation = ++startGenerationRef.current;
    let granted: boolean;
    try {
      ({ granted } = await ExpoSpeechRecognitionModule.requestPermissionsAsync());
    } catch {
      if (mountedRef.current && generation === startGenerationRef.current) onEndedRef.current?.('failed');
      return;
    }
    // The permission prompt can outlive this field: an unmounted bar must not
    // claim the recognizer, start it, or leak the elapsed-time interval.
    if (!mountedRef.current || generation !== startGenerationRef.current) return;
    if (!granted) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      onPermissionDenied?.();
      return;
    }

    if (activeRecorder && activeRecorder !== instanceId.current) {
      // Hand off: commit the current owner's dictation to its own field
      // (spoken words must never silently vanish), then take the recognizer.
      // Claim ownership BEFORE the handoff so the outgoing owner's reset sees
      // a live owner and does not resume narration mid-handoff.
      const handoff = activeRecorderHandoff;
      activeRecorder = instanceId.current;
      activeRecorderHandoff = null;
      handoff?.();
      ExpoSpeechRecognitionModule.stop();
    }

    if (pauseForVoiceInput()) {
      narrationPausedForDictation = true;
    }

    const owner = instanceId.current;
    const lease = acquireSpeechRecognitionSession(() => {
      if (activeRecorder === owner && isRecordingRef.current) {
        ExpoSpeechRecognitionModule.stop();
      }
      if (activeRecorder === owner) finishRecording('failed');
    });
    if (!lease) {
      if (activeRecorder === owner) resetRecordingState();
      onEndedRef.current?.('failed');
      return;
    }

    committedSegmentsRef.current = '';
    finalTranscriptRef.current = '';
    interimTranscriptRef.current = '';
    activeRecorder = instanceId.current;
    activeRecorderHandoff = doCommit;
    speechRecognitionLease = lease;
    speechRecognitionLeaseOwner = instanceId.current;

    try {
      const ready = await lease.configure();
      if (!ready || !lease.isActive() || !mountedRef.current || generation !== startGenerationRef.current || activeRecorder !== instanceId.current) {
        const superseded = !mountedRef.current
          || generation !== startGenerationRef.current
          || activeRecorder !== instanceId.current;
        resetRecordingState();
        if (!superseded) onEndedRef.current?.('failed');
        return;
      }
    } catch {
      resetRecordingState();
      onEndedRef.current?.('failed');
      return;
    }

    isRecordingRef.current = true;
    setIsRecording(true);
    setElapsedSeconds(0);

    ExpoSpeechRecognitionModule.start({
      lang: 'en-US',
      interimResults: true,
      maxAlternatives: 1,
      continuous: true,
    });

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    timerRef.current = setInterval(() => {
      setElapsedSeconds((s) => {
        const next = s + 1;
        if (next >= MAX_DURATION_SECONDS) {
          // Safety net — auto-commit after max duration
          userStoppedRef.current = true;
          ExpoSpeechRecognitionModule.stop();
          // Slight delay to let final result arrive before committing
          setTimeout(() => doCommit(), FINAL_RESULT_FLUSH_MS);
        }
        return next;
      });
    }, 1000);
  }, [doCommit, finishRecording, resetRecordingState, onPermissionDenied]);

  // ── Auto-start on mount (when rendered from CompanionInput voice mode) ──
  const autoStartedRef = useRef(false);
  useEffect(() => {
    if (autoStart && !autoStartedRef.current && !isRecordingRef.current) {
      autoStartedRef.current = true;
      startRecording();
    }
  }, [autoStart, startRecording]);

  // ── Cancel ───────────────────────────────────────────────
  const cancelRecording = useCallback(() => {
    startGenerationRef.current += 1;
    userStoppedRef.current = true;
    ExpoSpeechRecognitionModule.stop();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    resetRecordingState();
    onCancel?.();
  }, [resetRecordingState, onCancel]);

  // ── Accept ───────────────────────────────────────────────
  const acceptRecording = useCallback(() => {
    startGenerationRef.current += 1;
    userStoppedRef.current = true;
    ExpoSpeechRecognitionModule.stop();
    setTimeout(() => doCommit(), FINAL_RESULT_FLUSH_MS);
  }, [doCommit]);

  // ── Idle state ───────────────────────────────────────────
  if (!isRecording) {
    // When auto-started from parent (CompanionInput), don't show idle mic — parent handles that
    if (autoStart) return null;

    return (
      <TouchableOpacity
        onPress={startRecording}
        activeOpacity={PressOpacity.default}
        accessibilityRole="button"
        accessibilityLabel="Tap to speak"
        style={inline ? styles.micButtonInline : styles.micButton}
      >
        <View style={[styles.micInner, { backgroundColor: alpha(accent, 0.09), borderColor: alpha(accent, 0.19) }]}>
          <MicrophoneIcon size={IconSize.lg} color={accent} weight="light" />
        </View>
      </TouchableOpacity>
    );
  }

  // ── Recording state ──────────────────────────────────────
  return (
    <Animated.View
      entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)}
      exiting={reducedMotion ? undefined : FadeOut.duration(Duration.fast).easing(Ease.out)}
      style={[styles.recordingBar, { backgroundColor: colors.inputBackground, borderColor: alpha(accent, 0.25) }]}
    >
      {/* Cancel ✕ */}
      <TouchableOpacity
        onPress={cancelRecording}
        activeOpacity={PressOpacity.default}
        accessibilityRole="button"
        accessibilityLabel="Cancel voice input"
        style={styles.actionButton}
      >
        <View style={[styles.actionInner, { backgroundColor: colors.buttonBackground }]}>
          <XIcon size={IconSize.md} color={colors.textMuted} weight="light" />
        </View>
      </TouchableOpacity>

      {/* Waveform + timer */}
      <View style={styles.waveformArea}>
        <View style={styles.barsContainer}>
          {Array.from({ length: BAR_COUNT }, (_, i) => (
            <WaveBar
              key={i}
              barIndex={i}
              accent={accent}
              reducedMotion={reducedMotion}
            />
          ))}
        </View>
        <Text style={[styles.timer, { color: colors.textMuted }]}>
          {formatTimer(elapsedSeconds)}
        </Text>
      </View>

      {/* Accept ✓ */}
      <TouchableOpacity
        onPress={acceptRecording}
        activeOpacity={PressOpacity.default}
        accessibilityRole="button"
        accessibilityLabel="Accept voice input"
        style={styles.actionButton}
      >
        <View style={[styles.actionInner, { backgroundColor: accent }]}>
          <CheckIcon size={IconSize.md} color={colors.background} weight="bold" />
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
}

// ── Styles ───────────────────────────────────────────────
const styles = StyleSheet.create({
  micButton: {
    alignSelf: 'flex-end',
    marginTop: Spacing['2'],
    width: HIT_TARGET,
    height: HIT_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
  },
  micButtonInline: {
    position: 'absolute',
    bottom: INLINE_MIC_INSET - (HIT_TARGET - MIC_VISUAL) / 2,
    right: INLINE_MIC_INSET - (HIT_TARGET - MIC_VISUAL) / 2,
    width: HIT_TARGET,
    height: HIT_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
  },
  micInner: {
    width: MIC_VISUAL,
    height: MIC_VISUAL,
    borderRadius: MIC_VISUAL / 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordingBar: {
    marginTop: Spacing['2.5'],
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.lg,
    borderWidth: 1,
    paddingHorizontal: Spacing['3'],
    paddingVertical: Spacing['2.5'],
    gap: Spacing['3'],
  },
  waveformArea: {
    flex: 1,
    alignItems: 'center',
    gap: Spacing['1.5'],
  },
  barsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing['1.5'],
    height: 32,
  },
  bar: {
    width: 4,
    height: BAR_MAX_H,
    borderRadius: Radius.full,
  },
  timer: {
    fontFamily: FontFamily.mono,
    fontSize: FontSize.micro,
    letterSpacing: Tracking.wider,
  },
  actionButton: {
    width: HIT_TARGET,
    height: HIT_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  actionInner: {
    width: ACTION_VISUAL,
    height: ACTION_VISUAL,
    borderRadius: ACTION_VISUAL / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
