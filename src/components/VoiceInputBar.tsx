/**
 * VoiceInputBar
 *
 * Claude-style microphone → animated waveform → X / ✓ flow.
 * Drop this anywhere near a TextInput — idle shows a mic icon,
 * tap starts recording, ✓ appends transcript to existing value.
 *
 * Uses expo-speech-recognition (pre-installed) for native iOS STT.
 */

import { Arrive, Leave } from '@/lib/arrive';
import { showDialog } from '@/lib/dialog';
import { useState, useEffect, useLayoutEffect, useCallback, useRef } from 'react';
import { Linking, ScrollView, View, StyleSheet } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import Animated, { useSharedValue, useAnimatedStyle, withTiming, type SharedValue } from 'react-native-reanimated';
import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from 'expo-speech-recognition';
import { MicrophoneIcon, XIcon, CheckIcon } from '@/components/icons';
import { Leading, Tracking } from '@/constants/fonts';
import { Type, Typography } from '@/constants/typography';
import { Duration, Ease } from '@/constants/animations';
import { Corner, Radius } from '@/constants/radius';
import { Spacing, PressOpacity, IconSize, IconWeight, Stroke, Size } from '@/constants/spacing';
import { COMPOSER_EDGE } from '@/lib/companion-composer';
import { useTheme } from '@/lib/theme';
import { accentFillInk } from '@/constants/contrast';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { alpha } from '@/components/ui';
import { Button } from '@/components/ui/Button';
import { PressScale } from '@/components/ui/PressScale';
import { beginAmbientVoiceInterruption, endAmbientVoiceInterruption } from '@/lib/ambient-audio-coordination';
import {
  acquireSpeechRecognitionSession,
  type AudioSessionLease,
} from '@/lib/voice-audio-session';
import { Touch } from '@/lib/haptics';
import { Tint } from '@/constants/tint';

/* ─────────────────────────────────────────────────────────
 * ANIMATION STORYBOARD
 *
 *   Idle       mic icon button — tap to start
 *   0ms        recording bar fades in, bars at rest, "Listening…"
 *   speaking   bars rise with the reader's voice, centre bar highest
 *   silence    bars settle back to rest, so stillness means nothing is heard
 *   words      the words appear above, at reading size, the latest always in view
 *   reduce     static waveform; the words are the sign that it hears you
 *   on stop    transcript merged into field value
 * ───────────────────────────────────────────────────────── */

const BAR_COUNT = 5;
const BAR_MIN_H = 4;
const BAR_MAX_H = 26;
const BAR_MIN_SCALE = BAR_MIN_H / BAR_MAX_H;
const BAR_STATIC_SCALES = [0.38, 0.72, 1, 0.55, 0.88] as const;
const FINAL_RESULT_FLUSH_MS = 200;
const HIT_TARGET = Size.touch;
const MIC_VISUAL = 36;
const ACTION_VISUAL = Size.compact;
const INLINE_MIC_INSET = 8;
/** Enough to follow a thought without pushing the screen away. */
const HEARD_LINES = 4;

/** How far each bar rises with the voice. The centre leads and the edges follow. */
const BAR_REACH = [0.5, 0.8, 1, 0.7, 0.45] as const;
/** Edge bars take a little longer, so the row moves as one wave rather than a block. */
const BAR_SETTLE_MS = [Duration.normal, Duration.fast, Duration.instant, Duration.fast, Duration.normal] as const;

/** The recognizer reports volume from -2 (-60 dB) to 10 (0 dB). A quiet room
 * sits below the floor and close speech near the ceiling. */
const VOLUME_FLOOR = 1;
const VOLUME_CEILING = 7;
const RECOGNITION_OPTIONS = {
  lang: 'en-US',
  interimResults: true,
  maxAlternatives: 1,
  continuous: true,
  volumeChangeEventOptions: { enabled: true, intervalMillis: 100 },
};

export function voiceLevelFromVolume(volume: number): number {
  if (!Number.isFinite(volume)) return 0;
  return Math.min(1, Math.max(0, (volume - VOLUME_FLOOR) / (VOLUME_CEILING - VOLUME_FLOOR)));
}

let activeRecorder: symbol | null = null;
let activeRecorderHandoff: (() => void) | null = null;
let speechRecognitionLease: AudioSessionLease | null = null;
let speechRecognitionLeaseOwner: symbol | null = null;

function releaseSpeechRecognitionSession(owner: symbol): void {
  if (speechRecognitionLeaseOwner !== owner) return;
  speechRecognitionLease?.release();
  speechRecognitionLease = null;
  speechRecognitionLeaseOwner = null;
}

/** Ends whatever dictation is running, for a page that is about to be covered. Words already heard reach their field. */
export function endDictation(): void {
  if (!activeRecorder) return;
  ExpoSpeechRecognitionModule.stop();
  activeRecorderHandoff?.();
  // One that was only about to listen finds that it no longer may.
  activeRecorder = null;
  activeRecorderHandoff = null;
}

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60).toString().padStart(2, '0');
  const s = (seconds % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

function joinTranscriptParts(...parts: string[]): string {
  return parts.map((part) => part.trim()).filter(Boolean).join(' ');
}

// ── Single bar, driven by the voice ──────────────────────
function WaveBar({
  barIndex,
  accent,
  level,
  reducedMotion,
}: {
  barIndex: number;
  accent: string;
  level: SharedValue<number>;
  reducedMotion: boolean;
}) {
  const barStyle = useAnimatedStyle(() => ({
    transform: [{
      scaleY: reducedMotion
        ? BAR_STATIC_SCALES[barIndex]
        : withTiming(BAR_MIN_SCALE + (1 - BAR_MIN_SCALE) * BAR_REACH[barIndex] * level.value, {
          duration: BAR_SETTLE_MS[barIndex],
          easing: Ease.out,
        }),
    }],
  }), [barIndex, reducedMotion]);

  return (
    <Animated.View style={[styles.bar, barStyle, { backgroundColor: accent }]} />
  );
}

/**
 * Why a recording ended without the reader ending it, or with nothing to show.
 * `empty`: nothing was heard. `failed`: it stopped before any words.
 * `stopped`: it stopped early and the words were kept.
 * `limit`: it reached the longest recording and the words were kept.
 */
export type VoiceInputOutcome = 'empty' | 'failed' | 'stopped' | 'limit';

// ── Props ────────────────────────────────────────────────
interface VoiceInputBarProps {
  value: string;
  onChangeText: (text: string) => void;
  accentColor?: string;
  /** Place mic icon inside the input card (absolute bottom-right) instead of below it */
  inline?: boolean;
  /** Show what is already written before the new words, where the bar hides the field */
  showsValue?: boolean;
  /** Name the button in words, on its own line under the writing */
  named?: boolean;
  /** Words heard reach the field also when it leaves the screen mid-sentence. Not for a field that clears itself. */
  keepsHeard?: boolean;
  /** Start recording immediately on mount (skip idle mic button state) */
  autoStart?: boolean;
  /** Called when recording is cancelled — lets parent exit voice mode */
  onCancel?: () => void;
  /** Called when the mic permission is denied — lets parent exit voice mode
   * and explain, instead of silently doing nothing */
  onPermissionDenied?: () => void;
  /** Called when the bar is really recording, so the parent can make room. */
  onStarted?: () => void;
  /** Called when a recording ends with no words, or ends on its own, so the
   * parent can leave voice mode and say why. Kept words are added first. */
  onEnded?: (outcome: VoiceInputOutcome) => void;
}

// ── Component ────────────────────────────────────────────
/** iOS asks for the microphone once. After a no, only Settings can turn it on. */
function sayMicrophoneIsOff() {
  showDialog('Microphone access is off', 'Turn it on in Settings, or type.', [
    { text: 'Not now', style: 'cancel' },
    { text: 'Open Settings', onPress: () => void Linking.openSettings() },
  ]);
}

export function VoiceInputBar({ value, onChangeText, accentColor, inline, showsValue, named, keepsHeard, autoStart, onCancel, onPermissionDenied, onStarted, onEnded }: VoiceInputBarProps) {
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const accent = accentColor ?? colors.accent;

  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [heard, setHeard] = useState('');
  const heardScrollRef = useRef<ScrollView>(null);
  const level = useSharedValue(0);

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
  const keepsHeardRef = useRef(keepsHeard);
  const onStartedRef = useRef(onStarted);
  const onEndedRef = useRef(onEnded);

  // Keep refs in sync
  useEffect(() => { valueRef.current = value; }, [value]);
  useEffect(() => { onChangeRef.current = onChangeText; }, [onChangeText]);
  useEffect(() => { keepsHeardRef.current = keepsHeard; }, [keepsHeard]);
  useEffect(() => { onStartedRef.current = onStarted; }, [onStarted]);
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
    setHeard(joinTranscriptParts(committedSegmentsRef.current, interimTranscriptRef.current));
  });

  useSpeechRecognitionEvent('volumechange', (e) => {
    if (!isRecordingRef.current || activeRecorder !== instanceId.current) return;
    level.value = voiceLevelFromVolume(e.value);
  });

  useSpeechRecognitionEvent('error', (e) => {
    if (!isRecordingRef.current || activeRecorder !== instanceId.current) return; // Only the owning recording instance handles errors
    if (e.error !== 'no-speech') {
      Touch.error();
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
        ExpoSpeechRecognitionModule.start(RECOGNITION_OPTIONS);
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
    // Music may start again once nobody dictates.
    if (activeRecorder === null) endAmbientVoiceInterruption();
    isRecordingRef.current = false;
    userStoppedRef.current = false;
    committedSegmentsRef.current = '';
    finalTranscriptRef.current = '';
    interimTranscriptRef.current = '';
    clearTimer();
    level.value = 0;
    setIsRecording(false);
    setElapsedSeconds(0);
    setHeard('');
  }, [clearTimer, level]);

  /** Ends the recording. Words already heard always reach the field; with none,
   * the parent hears why. */
  const finishRecording = useCallback((outcome: 'empty' | 'failed' | 'limit') => {
    const transcript = joinTranscriptParts(
      committedSegmentsRef.current,
      finalTranscriptRef.current || interimTranscriptRef.current,
    );
    if (transcript) {
      const base = valueRef.current;
      const separator = base.trim() ? ' ' : '';
      onChangeRef.current(base + separator + transcript);
      if (outcome !== 'failed') Touch.heard();
    }
    resetRecordingState();
    if (!mountedRef.current) return;
    if (!transcript) onEndedRef.current?.(outcome === 'limit' ? 'empty' : outcome);
    else if (outcome !== 'empty') onEndedRef.current?.(outcome === 'failed' ? 'stopped' : 'limit');
  }, [resetRecordingState]);

  /** The flush after ✓. An error during it may already have ended the recording. */
  const doCommit = useCallback((outcome: 'empty' | 'limit' = 'empty') => {
    if (isRecordingRef.current) finishRecording(outcome);
  }, [finishRecording]);

  // ── Lifecycle ────────────────────────────────────────────
  // A layout effect, so the last words reach the field before its screen saves on the way out.
  useLayoutEffect(() => {
    const owner = instanceId.current;
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      startGenerationRef.current += 1;
      clearTimer();
      if (keepsHeardRef.current && activeRecorder === owner && isRecordingRef.current) {
        ExpoSpeechRecognitionModule.stop();
        finishRecording('failed');
      } else if (activeRecorder === owner) {
        activeRecorder = null;
        activeRecorderHandoff = null;
        if (isRecordingRef.current) ExpoSpeechRecognitionModule.stop();
        releaseSpeechRecognitionSession(owner);
        endAmbientVoiceInterruption();
      }
    };
  }, [clearTimer, finishRecording]);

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
      Touch.warning();
      if (onPermissionDenied) onPermissionDenied();
      else sayMicrophoneIsOff();
      return;
    }

    if (activeRecorder && activeRecorder !== instanceId.current) {
      // Hand off: commit the current owner's dictation to its own field
      // (spoken words must never silently vanish), then take the recognizer.
      // Claim ownership BEFORE the handoff so the outgoing owner's reset sees
      // a live owner and does not let music back in mid-handoff.
      const handoff = activeRecorderHandoff;
      activeRecorder = instanceId.current;
      activeRecorderHandoff = null;
      handoff?.();
      ExpoSpeechRecognitionModule.stop();
    }

    beginAmbientVoiceInterruption();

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

    // Before the microphone opens: iOS holds the phone still while it records.
    Touch.listens();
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
    onStartedRef.current?.();
    setElapsedSeconds(0);

    ExpoSpeechRecognitionModule.start(RECOGNITION_OPTIONS);

    timerRef.current = setInterval(() => {
      setElapsedSeconds((s) => {
        const next = s + 1;
        if (next >= MAX_DURATION_SECONDS) {
          // Safety net — auto-commit after max duration
          userStoppedRef.current = true;
          ExpoSpeechRecognitionModule.stop();
          // Slight delay to let final result arrive before committing
          setTimeout(() => doCommit('limit'), FINAL_RESULT_FLUSH_MS);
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
    Touch.tap();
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

    if (named) {
      return (
        <Button
          variant="soft"
          haptic={false}
          label={value.trim() ? 'Add by voice' : 'Speak'}
          icon={<MicrophoneIcon />}
          onPress={startRecording}
          style={styles.namedButton}
        />
      );
    }

    return (
      <PressScale
        onPress={startRecording}
        activeOpacity={PressOpacity.default}
        accessibilityRole="button"
        accessibilityLabel="Tap to speak"
        style={inline ? styles.micButtonInline : styles.micButton}
      >
        <View style={[styles.micInner, { backgroundColor: alpha(accent, Tint.soft), borderColor: alpha(accent, Tint.line) }]}>
          <MicrophoneIcon size={IconSize.lg} color={accent} weight={IconWeight.base} />
        </View>
      </PressScale>
    );
  }

  // ── Recording state ──────────────────────────────────────
  return (
    <Animated.View
      entering={reducedMotion ? undefined : Arrive.soft()}
      exiting={reducedMotion ? undefined : Leave.quick()}
      style={[styles.recordingBar, named && styles.fullRow, showsValue && styles.inPlace, { backgroundColor: colors.inputBackground, borderColor: alpha(accent, Tint.edge) }]}
    >
      {/* What was heard, first and large enough to read while speaking. Past a
          few lines it scrolls, and the latest words stay in view. */}
      <ScrollView
        ref={heardScrollRef}
        style={[styles.heardArea, showsValue && styles.heardInPlace]}
        onContentSizeChange={() => heardScrollRef.current?.scrollToEnd({ animated: false })}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Text testID="voice-heard" style={[styles.heard, { color: heard ? colors.text : colors.textMuted }]}>
          {showsValue && value.trim() ? <Text style={{ color: colors.textMuted }}>{`${value.trim()} `}</Text> : null}
          {heard || 'Listening…'}
        </Text>
      </ScrollView>

      <View style={styles.controls}>
        {/* Cancel ✕ */}
        <PressScale
          onPress={cancelRecording}
          activeOpacity={PressOpacity.default}
          accessibilityRole="button"
          accessibilityLabel="Cancel voice input"
          style={styles.actionButton}
        >
          <View style={[styles.actionInner, { backgroundColor: colors.buttonBackground }]}>
            <XIcon size={IconSize.md} color={colors.textMuted} weight={IconWeight.base} />
          </View>
        </PressScale>

        {/* Waveform + timer */}
        <View style={styles.waveformArea}>
          <View style={styles.barsContainer}>
            {Array.from({ length: BAR_COUNT }, (_, i) => (
              <WaveBar
                key={i}
                barIndex={i}
                accent={accent}
                level={level}
                reducedMotion={reducedMotion}
              />
            ))}
          </View>
          <Text style={[styles.timer, { color: colors.textMuted }]}>
            {formatTimer(elapsedSeconds)}
          </Text>
        </View>

        {/* Accept ✓ */}
        <PressScale
          onPress={acceptRecording}
          activeOpacity={PressOpacity.default}
          accessibilityRole="button"
          accessibilityLabel="Accept voice input"
          style={styles.actionButton}
        >
          <View style={[styles.actionInner, { backgroundColor: accent }]}>
            <CheckIcon size={IconSize.md} color={accentFillInk(accent, colors.contrastText ?? colors.background)} weight={IconWeight.small} />
          </View>
        </PressScale>
      </View>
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
  namedButton: { alignSelf: 'flex-start' },
  micInner: {
    width: MIC_VISUAL,
    height: MIC_VISUAL,
    borderRadius: MIC_VISUAL / 2,
    borderWidth: Stroke.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullRow: { width: '100%' },
  recordingBar: {
    marginTop: Spacing['2.5'],
    borderRadius: Corner.fieldLarge,
    borderWidth: Stroke.line,
    paddingHorizontal: Spacing['3'],
    paddingVertical: Spacing['2.5'],
    gap: Spacing['2'],
  },
  /** It stands where the companion's field was: the same corners, and the buttons on the same spots. */
  inPlace: {
    marginTop: 0,
    borderRadius: Corner.fieldRound,
    paddingHorizontal: COMPOSER_EDGE,
    paddingTop: Spacing['3'],
    paddingBottom: COMPOSER_EDGE,
  },
  heardInPlace: { marginHorizontal: Spacing['3'] },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['3'],
  },
  heardArea: {
    flexGrow: 0,
    maxHeight: Leading[24] * HEARD_LINES,
    marginHorizontal: Spacing['1'],
    marginTop: Spacing['0.5'],
  },
  heard: {
    ...Typography.bodyMd,
  },
  waveformArea: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing['3'],
  },
  barsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing['1.5'],
    height: Size.small,
  },
  bar: {
    width: 4,
    height: BAR_MAX_H,
    borderRadius: Radius.full,
  },
  timer: {
    ...Type.line.text.micro,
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
