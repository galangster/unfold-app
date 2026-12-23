import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Linking,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { CrisisHelp } from '@/components/journal/CrisisHelp';
import { AppText as Text } from '@/components/ui/AppText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn, FadeInDown, FadeOut, FadeOutDown } from 'react-native-reanimated';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';
import {
  requestRecordingPermissionsAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';

import { CheckIcon, MicrophoneIcon } from '@/components/icons';
import { CompanionAvatar } from '@/components/companion/CompanionAvatar';
import type { ColorTheme } from '@/constants/colors';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Spacing } from '@/constants/spacing';
import { useFieldAboveKeyboard } from '@/hooks/useFieldAboveKeyboard';
import { useTheme } from '@/lib/theme';
import { ADAPTIVE_SHEET_MEASURE, adaptiveSafeGutterStyle } from '@/lib/adaptive-layout';
import { pauseForVoiceInput, resumeAfterVoiceInput } from '@/hooks/useGlobalAudioPlayer';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import {
  acquireVoiceRecordingSession,
  acquireVoiceReviewSession,
  type AudioSessionLease,
} from '@/lib/voice-audio-session';
import {
  composeOnboardingVoiceDraft,
  ONBOARDING_VOICE_ANSWER_MAX_LENGTH,
  voiceAnswerAcceptance,
  voiceAnswerCountLabel,
} from '@/lib/onboarding-voice-answer';
import {
  deleteLocalVoiceAudio,
  transcribeVoiceInput,
  VoiceInputApiError,
} from '@/lib/voice-input';
import {
  VOICE_RECORDING_MAX_DURATION_MS,
  VOICE_RECORDING_OPTIONS,
  buildWaveform,
  meterToLevel,
} from '@/lib/voice-recording';
import { Duration, Ease } from '@/constants/animations';
import { Button } from '@/components/ui/Button';
import { SheetScrim } from '@/components/ui/SheetScrim';
import { useSheetDrag, useSheetMotion } from '@/components/ui/useSheetMotion';
import { Input } from '@/components/ui/Input';
import {
  VoiceDiscardButton,
  VoiceErrorPanel,
  VoiceMicWell,
  VoicePlayback,
  VoiceRecordingPanel,
  VoiceSheetHeader,
  voiceSheetStyles,
} from '@/components/voice/VoiceSheetParts';
import { elevated } from '@/constants/shadows';

export type OnboardingVoiceAnswerPhase =
  | 'idle'
  | 'recording'
  | 'review'
  | 'transcribing'
  | 'transcript'
  | 'error';

type OnboardingVoiceErrorKind = 'permission' | 'microphone' | 'recording' | 'transcribe';

export interface OnboardingVoiceAnswerSheetProps {
  visible: boolean;
  autoStart?: boolean;
  companion?: boolean;
  onClose: () => void;
  existingText: string;
  maxLength?: number;
  prompt?: string;
  acceptHint?: string;
  onAccept: (text: string) => void;
  demoMode?: boolean;
  initialDemoPhase?: OnboardingVoiceAnswerPhase;
  demoTranscript?: string;
  previewColors?: ColorTheme;
  previewIsDark?: boolean;
}

const DEMO_DURATION_MS = 24_000;
const DEMO_TRANSCRIPT = 'I am a parent figuring out how to stay present, and I want my mornings to start more quietly.';
const SHEET_EXIT_PRESENCE_MS = 200;

export function OnboardingVoiceAnswerSheet({
  visible,
  autoStart = false,
  companion = false,
  onClose,
  existingText,
  maxLength = ONBOARDING_VOICE_ANSWER_MAX_LENGTH,
  prompt = 'Speak a little about yourself. You can review the text before it is added.',
  acceptHint = 'Adds the reviewed text to Tell us about yourself',
  onAccept,
  demoMode = false,
  initialDemoPhase = 'idle',
  demoTranscript = DEMO_TRANSCRIPT,
  previewColors,
  previewIsDark,
}: OnboardingVoiceAnswerSheetProps) {
  const theme = useTheme();
  const colors = previewColors ?? theme.colors;
  const isDark = previewIsDark ?? theme.isDark;
  const { reducedMotion } = useAccessibleAnimation();
  const { scrollRef, contentRef, fieldRef, onScrollLayout } = useFieldAboveKeyboard(reducedMotion);
  const { height: windowHeight, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const [phase, setPhase] = useState<OnboardingVoiceAnswerPhase>(demoMode ? initialDemoPhase : 'idle');
  const [audioUri, setAudioUri] = useState<string | null>(null);
  const [recordedDurationMs, setRecordedDurationMs] = useState(demoMode && initialDemoPhase !== 'idle' ? DEMO_DURATION_MS : 0);
  const [demoElapsedMs, setDemoElapsedMs] = useState(initialDemoPhase === 'recording' ? 11_000 : 0);
  const [demoPlaybackMs, setDemoPlaybackMs] = useState(0);
  const [demoPlaying, setDemoPlaying] = useState(false);
  const [draft, setDraft] = useState(() => (
    demoMode && (initialDemoPhase === 'transcript' || initialDemoPhase === 'error')
      ? composeOnboardingVoiceDraft(existingText, demoTranscript)
      : ''
  ));
  const [errorMessage, setErrorMessage] = useState('Your recording is still on this device. Try again.');
  const [errorKind, setErrorKind] = useState<OnboardingVoiceErrorKind>('transcribe');
  const [isBusy, setIsBusy] = useState(false);
  const [modalVisible, setModalVisible] = useState(visible);
  const [modalContentVisible, setModalContentVisible] = useState(visible);

  const busyRef = useRef(false);
  const isClosingRef = useRef(false);
  const mountedRef = useRef(true);
  const autoStartedRef = useRef(false);
  const visibleRef = useRef(visible);
  const generationRef = useRef(0);
  const transcribeControllerRef = useRef<AbortController | null>(null);
  const audioUriRef = useRef<string | null>(null);
  const narrationWasPlayingRef = useRef(false);
  const recordingLeaseRef = useRef<AudioSessionLease | null>(null);
  const recordingCaptureRef = useRef<{ stopping: boolean } | null>(null);
  const reviewLeaseRef = useRef<AudioSessionLease | null>(null);
  const reviewGenerationRef = useRef(0);
  const reviewWasPlayingRef = useRef(false);
  const acceptedRef = useRef(false);
  const wasVisibleRef = useRef(false);
  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  visibleRef.current = visible;
  audioUriRef.current = audioUri;

  const recorder = useAudioRecorder({ ...VOICE_RECORDING_OPTIONS, directory: 'cache' });
  const recorderState = useAudioRecorderState(recorder, 100);
  const player = useAudioPlayer(null, {
    updateInterval: 100,
    keepAudioSessionActive: false,
    autoResumeOnInterruption: false,
  });
  const playerStatus = useAudioPlayerStatus(player);

  useEffect(() => {
    if (exitTimerRef.current) {
      clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
    if (visible) {
      setModalVisible(true);
      setModalContentVisible(true);
      return;
    }
    if (!modalVisible) return;
    setModalContentVisible(false);
    exitTimerRef.current = setTimeout(() => {
      exitTimerRef.current = null;
      if (!visibleRef.current) setModalVisible(false);
    }, SHEET_EXIT_PRESENCE_MS);
    return () => {
      if (exitTimerRef.current) {
        clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
    };
  }, [modalVisible, visible]);

  const invalidateAsync = useCallback(() => {
    generationRef.current += 1;
    transcribeControllerRef.current?.abort();
    transcribeControllerRef.current = null;
  }, []);

  const releaseRecordingLease = useCallback(() => {
    recordingLeaseRef.current?.release();
    recordingLeaseRef.current = null;
  }, []);

  const releaseCapturedRecordingLease = useCallback((lease: AudioSessionLease | null) => {
    lease?.release();
    if (recordingLeaseRef.current === lease) recordingLeaseRef.current = null;
  }, []);

  const releaseReviewLease = useCallback(() => {
    reviewGenerationRef.current += 1;
    reviewWasPlayingRef.current = false;
    reviewLeaseRef.current?.release();
    reviewLeaseRef.current = null;
  }, []);

  const stopForAudioInterruption = useCallback(async (
    lease = recordingLeaseRef.current,
  ) => {
    const capture = recordingCaptureRef.current;
    if (!lease || !capture || capture.stopping || lease !== recordingLeaseRef.current) return;
    capture.stopping = true;
    const durationMs = recorder.getStatus().durationMillis;
    try {
      await recorder.stop();
      releaseCapturedRecordingLease(lease);
      if (!mountedRef.current || capture !== recordingCaptureRef.current) return;
      const uri = recorder.uri;
      if (!uri) throw new Error('Recorded audio is unavailable');
      if (uri) {
        audioUriRef.current = uri;
        setAudioUri(uri);
        setRecordedDurationMs(Math.max(1_000, durationMs));
        player.replace(uri);
        recordingCaptureRef.current = null;
        setPhase('review');
      }
    } catch {
      releaseCapturedRecordingLease(lease);
      if (!mountedRef.current || capture !== recordingCaptureRef.current) return;
      recordingCaptureRef.current = null;
      setErrorKind('recording');
      setErrorMessage('Recording was interrupted, but its local file could not be prepared.');
      setPhase('error');
    }
  }, [player, recorder, releaseCapturedRecordingLease]);

  const restoreNarration = useCallback(() => {
    const shouldResume = narrationWasPlayingRef.current;
    narrationWasPlayingRef.current = false;
    void resumeAfterVoiceInput(shouldResume);
  }, []);

  const resetSession = useCallback((nextPhase: OnboardingVoiceAnswerPhase = 'idle') => {
    recordingCaptureRef.current = null;
    setPhase(nextPhase);
    audioUriRef.current = null;
    setAudioUri(null);
    setRecordedDurationMs(0);
    setDemoElapsedMs(0);
    setDemoPlaybackMs(0);
    setDemoPlaying(false);
    setDraft('');
    setErrorMessage('');
    setIsBusy(false);
    busyRef.current = false;
  }, []);

  useEffect(() => {
    const justOpened = visible && !wasVisibleRef.current;
    wasVisibleRef.current = visible;
    if (!justOpened) return;
    acceptedRef.current = false;
    narrationWasPlayingRef.current = pauseForVoiceInput();
    if (demoMode) {
      setPhase(initialDemoPhase);
      setDemoElapsedMs(initialDemoPhase === 'recording' ? 11_000 : 0);
      setRecordedDurationMs(initialDemoPhase === 'idle' ? 0 : DEMO_DURATION_MS);
      setDraft(
        initialDemoPhase === 'transcript' || initialDemoPhase === 'error'
          ? composeOnboardingVoiceDraft(existingText, demoTranscript)
          : '',
      );
      setDemoPlaybackMs(0);
      setDemoPlaying(false);
      setErrorKind('transcribe');
      setErrorMessage('Your recording is still on this device. Try again.');
      return;
    }
    setPhase('idle');
    setAudioUri(null);
    setRecordedDurationMs(0);
    setDraft('');
    setErrorMessage('');
  }, [demoMode, demoTranscript, existingText, initialDemoPhase, visible]);

  useEffect(() => {
    if (visible) return;
    autoStartedRef.current = false;
    restoreNarration();
  }, [restoreNarration, visible]);

  useEffect(() => () => {
    invalidateAsync();
    releaseRecordingLease();
    releaseReviewLease();
    if (narrationWasPlayingRef.current) restoreNarration();
    if (!acceptedRef.current) deleteLocalVoiceAudio(audioUriRef.current);
  }, [invalidateAsync, releaseRecordingLease, releaseReviewLease, restoreNarration]);

  useEffect(() => {
    mountedRef.current = true;
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') {
        player.pause();
        releaseReviewLease();
        void stopForAudioInterruption();
      }
    });
    return () => {
      mountedRef.current = false;
      subscription.remove();
      releaseRecordingLease();
      releaseReviewLease();
    };
  }, [player, releaseRecordingLease, releaseReviewLease, stopForAudioInterruption]);

  useEffect(() => {
    if (!demoMode || phase !== 'recording' || !visible) return;
    const timer = setInterval(() => setDemoElapsedMs((value) => value + 100), 100);
    return () => clearInterval(timer);
  }, [demoMode, phase, visible]);

  useEffect(() => {
    if (!demoMode || !demoPlaying || phase !== 'review' || !visible) return;
    const timer = setInterval(() => {
      setDemoPlaybackMs((value) => {
        const next = value + 100;
        if (next >= recordedDurationMs) {
          setDemoPlaying(false);
          return 0;
        }
        return next;
      });
    }, 100);
    return () => clearInterval(timer);
  }, [demoMode, demoPlaying, phase, recordedDurationMs, visible]);

  useEffect(() => {
    if (playerStatus.playing) {
      reviewWasPlayingRef.current = true;
      return;
    }
    if (playerStatus.error || playerStatus.didJustFinish || reviewWasPlayingRef.current) {
      releaseReviewLease();
      if (playerStatus.didJustFinish) void player.seekTo(0);
    }
  }, [player, playerStatus.didJustFinish, playerStatus.error, playerStatus.playing, releaseReviewLease]);

  const activeDurationMs = phase === 'recording'
    ? (demoMode ? demoElapsedMs : recorderState.durationMillis)
    : recordedDurationMs;
  const playbackMs = demoMode ? demoPlaybackMs : playerStatus.currentTime * 1000;
  const isPlaying = demoMode ? demoPlaying : playerStatus.playing;
  const meterLevel = demoMode
    ? 0.48 + Math.sin(demoElapsedMs / 480) * 0.22
    : meterToLevel(recorderState.metering);
  const waveform = useMemo(
    () => reducedMotion
      ? buildWaveform(0.56, 0)
      : buildWaveform(phase === 'recording' ? meterLevel : 0.56, Math.floor((phase === 'recording' ? activeDurationMs : playbackMs) / 100)),
    [activeDurationMs, meterLevel, phase, playbackMs, reducedMotion],
  );
  const acceptance = voiceAnswerAcceptance(draft, maxLength);
  const isListening = phase === 'recording' && !isBusy && (demoMode || recorderState.isRecording);

  const startRecording = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    recordingCaptureRef.current = null;
    setIsBusy(true);
    setErrorMessage('');
    if (demoMode) {
      setDemoElapsedMs(0);
      setRecordedDurationMs(0);
      setDraft('');
      setPhase('recording');
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      busyRef.current = false;
      setIsBusy(false);
      return;
    }

    const generation = generationRef.current;
    let operationLease: AudioSessionLease | null = null;
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        if (!mountedRef.current || generation !== generationRef.current || !visibleRef.current) return;
        setErrorKind('permission');
        setErrorMessage('Turn on the microphone for Unfold in Settings, or close this and type your answer.');
        setPhase('error');
        return;
      }
      if (!visibleRef.current || generation !== generationRef.current) return;
      releaseReviewLease();
      const lease = acquireVoiceRecordingSession(() => {
        void stopForAudioInterruption(lease);
      });
      if (!lease) return;
      operationLease = lease;
      recordingLeaseRef.current = lease;
      if (!(await lease.configure()) || !lease.isActive()) {
        releaseCapturedRecordingLease(lease);
        return;
      }
      await recorder.prepareToRecordAsync();
      if (!mountedRef.current || !visibleRef.current || generation !== generationRef.current || AppState.currentState !== 'active' || !lease.isActive()) {
        releaseCapturedRecordingLease(lease);
        return;
      }
      recorder.record();
      recordingCaptureRef.current = { stopping: false };
      setAudioUri(null);
      setRecordedDurationMs(0);
      setDraft('');
      setPhase('recording');
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch {
      releaseCapturedRecordingLease(operationLease);
      if (!mountedRef.current || generation !== generationRef.current) return;
      setErrorKind('microphone');
      setErrorMessage('The microphone could not start. You can still type your answer.');
      setPhase('error');
    } finally {
      if (mountedRef.current && generation === generationRef.current) {
        busyRef.current = false;
        setIsBusy(false);
      }
    }
  }, [demoMode, recorder, releaseCapturedRecordingLease, releaseReviewLease, stopForAudioInterruption]);

  useEffect(() => {
    if (!visible || !autoStart || demoMode || phase !== 'idle' || autoStartedRef.current) return;
    autoStartedRef.current = true;
    void startRecording();
  }, [autoStart, demoMode, phase, startRecording, visible]);

  const stopRecording = useCallback(async () => {
    recordingCaptureRef.current = null;
    if (phase !== 'recording' || busyRef.current) return;
    busyRef.current = true;
    setIsBusy(true);
    const generation = generationRef.current;
    const operationLease = recordingLeaseRef.current;
    try {
      if (demoMode) {
        setRecordedDurationMs(Math.max(1_000, demoElapsedMs));
      } else {
        const durationMs = recorderState.durationMillis;
        await recorder.stop();
        releaseCapturedRecordingLease(operationLease);
        const uri = recorder.uri ?? recorderState.url;
        if (!uri) throw new Error('Recording URI unavailable');
        if (!mountedRef.current || generation !== generationRef.current || isClosingRef.current) {
          deleteLocalVoiceAudio(uri);
          return;
        }
        audioUriRef.current = uri;
        setAudioUri(uri);
        setRecordedDurationMs(Math.max(1_000, durationMs));
        player.replace(uri);
      }
      if (!mountedRef.current || generation !== generationRef.current) return;
      setPhase('review');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {
      releaseCapturedRecordingLease(operationLease);
      if (!mountedRef.current || generation !== generationRef.current) return;
      setErrorKind('recording');
      setErrorMessage('The recording stopped, but its local file could not be prepared. Try recording again.');
      setPhase('error');
    } finally {
      if (mountedRef.current && generation === generationRef.current) {
        busyRef.current = false;
        setIsBusy(false);
      }
    }
  }, [demoElapsedMs, demoMode, phase, player, recorder, recorderState.durationMillis, recorderState.url, releaseCapturedRecordingLease]);

  useEffect(() => {
    if (phase !== 'recording' || demoMode || recorderState.durationMillis < VOICE_RECORDING_MAX_DURATION_MS) return;
    void stopRecording();
  }, [demoMode, phase, recorderState.durationMillis, stopRecording]);

  const togglePlayback = useCallback(async () => {
    if (demoMode) {
      setDemoPlaying((value) => !value);
    } else if (playerStatus.playing) {
      player.pause();
      releaseReviewLease();
    } else {
      releaseReviewLease();
      const generation = reviewGenerationRef.current;
      const lease = acquireVoiceReviewSession(() => {
        player.pause();
        reviewLeaseRef.current = null;
      });
      if (!lease) return;
      reviewLeaseRef.current = lease;
      try {
        if (!(await lease.configure()) || !lease.isActive() || generation !== reviewGenerationRef.current) {
          lease.release();
          if (reviewLeaseRef.current === lease) reviewLeaseRef.current = null;
          return;
        }
        if (playerStatus.didJustFinish || playerStatus.currentTime >= playerStatus.duration) {
          await player.seekTo(0);
          if (!lease.isActive() || generation !== reviewGenerationRef.current) {
            lease.release();
            if (reviewLeaseRef.current === lease) reviewLeaseRef.current = null;
            return;
          }
        }
        player.play();
      } catch {
        lease.release();
        if (reviewLeaseRef.current === lease) reviewLeaseRef.current = null;
        setErrorKind('recording');
        setErrorMessage('The recording could not be played. Your recording is still on this device.');
        setPhase('error');
        return;
      }
    }
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, [demoMode, player, playerStatus.currentTime, playerStatus.didJustFinish, playerStatus.duration, playerStatus.playing, releaseReviewLease]);

  const discard = useCallback(async () => {
    recordingCaptureRef.current = null;
    if (busyRef.current) return;
    invalidateAsync();
    releaseRecordingLease();
    releaseReviewLease();
    try {
      if (!demoMode && recorderState.isRecording) await recorder.stop();
      player.pause();
    } catch {
      // Reset still clears local state if a stale file cannot be removed.
    } finally {
      if (!demoMode) deleteLocalVoiceAudio(audioUriRef.current);
    }
    Keyboard.dismiss();
    resetSession('idle');
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, [demoMode, invalidateAsync, player, recorder, recorderState.isRecording, releaseRecordingLease, releaseReviewLease, resetSession]);

  const transcribe = useCallback(async () => {
    if (busyRef.current || phase === 'transcribing') return;
    Keyboard.dismiss();
    if (demoMode) {
      setDraft(composeOnboardingVoiceDraft(existingText, demoTranscript));
      setPhase('transcript');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      return;
    }
    if (!audioUri) {
      setErrorKind('transcribe');
      setErrorMessage('The local recording file is missing. Record another answer to continue.');
      setPhase('error');
      return;
    }

    busyRef.current = true;
    setIsBusy(true);
    setPhase('transcribing');
    const generation = generationRef.current;
    const controller = new AbortController();
    transcribeControllerRef.current = controller;
    try {
      player.pause();
      releaseReviewLease();
      const transcript = await transcribeVoiceInput(audioUri, recordedDurationMs, controller.signal);
      if (!mountedRef.current || generation !== generationRef.current || !visibleRef.current) return;
      setDraft(composeOnboardingVoiceDraft(existingText, transcript));
      setPhase('transcript');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (error) {
      if (!mountedRef.current || generation !== generationRef.current || !visibleRef.current) return;
      setErrorKind('transcribe');
      setErrorMessage(error instanceof VoiceInputApiError
        ? error.message
        : 'The recording could not be transcribed. Your recording is still on this device.');
      setPhase('error');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      if (transcribeControllerRef.current === controller) transcribeControllerRef.current = null;
      if (mountedRef.current && generation === generationRef.current) {
        busyRef.current = false;
        setIsBusy(false);
      }
    }
  }, [audioUri, demoMode, demoTranscript, existingText, phase, player, recordedDurationMs, releaseReviewLease]);

  const acceptAnswer = useCallback(() => {
    recordingCaptureRef.current = null;
    if (busyRef.current || !voiceAnswerAcceptance(draft, maxLength).canAccept) return;
    Keyboard.dismiss();
    acceptedRef.current = true;
    if (!demoMode) deleteLocalVoiceAudio(audioUriRef.current);
    const accepted = draft;
    invalidateAsync();
    releaseRecordingLease();
    releaseReviewLease();
    resetSession('idle');
    onAccept(accepted);
    onClose();
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }, [demoMode, draft, maxLength, invalidateAsync, onAccept, onClose, releaseRecordingLease, releaseReviewLease, resetSession]);

  const retryAfterError = useCallback(() => {
    if (recordedDurationMs > 0 || audioUri || demoMode) {
      setPhase('review');
    } else {
      setPhase('idle');
    }
    setErrorMessage('');
  }, [audioUri, demoMode, recordedDurationMs]);

  const closeSheet = useCallback(async () => {
    recordingCaptureRef.current = null;
    if (isClosingRef.current) return;
    isClosingRef.current = true;
    invalidateAsync();
    releaseReviewLease();
    Keyboard.dismiss();
    if (phase === 'recording') await stopRecording();
    else if (!demoMode && recorder.isRecording) {
      try { await recorder.stop(); } catch { /* closing still removes the local file below */ }
      releaseRecordingLease();
    }
    if (isPlaying) {
      if (demoMode) setDemoPlaying(false);
      else player.pause();
    }
    if (!demoMode && !acceptedRef.current) deleteLocalVoiceAudio(audioUriRef.current);
    resetSession('idle');
    onClose();
    isClosingRef.current = false;
  }, [demoMode, invalidateAsync, isPlaying, onClose, phase, player, recorder, releaseRecordingLease, releaseReviewLease, resetSession, stopRecording]);

  // FadeInDown and FadeOutDown play the entrance and exit, so the drag starts from rest.
  const sheetMotion = useSheetMotion({ visible, reducedMotion, enterFrom: 0 });
  const handleDragDismiss = useCallback(() => void closeSheet(), [closeSheet]);
  const dragGesture = useSheetDrag(sheetMotion, handleDragDismiss, { verticalOnly: true });

  const renderIdle = () => (
    <View style={voiceSheetStyles.stateContent}>
      <VoiceMicWell colors={colors} />
      <Text style={[voiceSheetStyles.title, { color: colors.text }]}>Record your answer</Text>
      <Text style={[voiceSheetStyles.body, { color: colors.textMuted }]}>
        {prompt}
      </Text>
      <Button
        size="lg"
        shape="pill"
        haptic={false}
        fullWidth
        icon={<MicrophoneIcon weight="fill" />}
        label="Start recording"
        accessibilityLabel={demoMode ? 'Start demo recording' : 'Start recording your answer'}
        accessibilityHint={demoMode ? 'Starts a microphone-free preview' : 'Requests microphone access and starts recording'}
        disabled={isBusy}
        onPress={() => void startRecording()}
        style={voiceSheetStyles.primaryButton}
      />
    </View>
  );

  const renderRecording = () => (
    <View style={voiceSheetStyles.stateContent}>
      <VoiceRecordingPanel
        elapsedMs={activeDurationMs}
        waveform={waveform}
        isBusy={isBusy}
        onStop={() => void stopRecording()}
        colors={colors}
      />
    </View>
  );

  const renderReview = () => {
    return (
      <View style={voiceSheetStyles.stateContent}>
        <VoicePlayback
          isPlaying={isPlaying}
          playbackMs={playbackMs}
          durationMs={recordedDurationMs}
          waveform={waveform}
          onToggle={() => void togglePlayback()}
          colors={colors}
        />

        <Text style={[voiceSheetStyles.disclosure, { color: colors.textMuted }]}>
          Tap Transcribe to send this recording to OpenAI for transcription. You can edit the text before using it.
        </Text>

        <View style={[voiceSheetStyles.reviewActions, fontScale > 1.3 && styles.stackedActions]}>
          <VoiceDiscardButton onPress={() => void discard()} colors={colors} />
          <Button
            size="lg"
            shape="pill"
            haptic={false}
            icon={<CheckIcon weight="bold" />}
            label="Transcribe"
            accessibilityLabel="Transcribe recording"
            accessibilityHint={demoMode ? 'Shows a preview transcript' : 'Sends the recording to turn it into text'}
            loading={isBusy}
            loadingLabel="Transcribe"
            onPress={() => void transcribe()}
            style={styles.sendButton}
          />
        </View>
      </View>
    );
  };

  const renderTranscribing = () => (
    <View style={voiceSheetStyles.stateContent}>
      <ActivityIndicator size="large" color={colors.accent} />
      <Text style={[voiceSheetStyles.title, { color: colors.text }]}>Transcribing</Text>
      <Text style={[voiceSheetStyles.body, { color: colors.textMuted }]}>
        Turning your recording into text. This usually takes a few seconds.
      </Text>
    </View>
  );

  const renderTranscript = () => (
    <View style={voiceSheetStyles.stateContent}>
      <Text style={[voiceSheetStyles.kicker, { color: colors.textMuted }]}>Review the text</Text>
      <Text style={[voiceSheetStyles.body, { color: colors.textMuted }]}>
        Edit anything that needs a correction. This is not added until you use it.
      </Text>
      <View ref={fieldRef} style={voiceSheetStyles.transcriptBlock}>
        <Text style={[voiceSheetStyles.fieldLabel, { color: colors.textMuted }]}>Answer</Text>
        <Input
          value={draft}
          accessibilityLabel="Your answer"
          onChangeText={setDraft}
          multiline
          scrollEnabled
          invalid={acceptance.overLimit}
          style={styles.transcriptInput}
        />
        <Text
          accessibilityRole="text"
          style={[styles.countLabel, { color: acceptance.overLimit ? colors.error : colors.textMuted }]}
        >
          {voiceAnswerCountLabel(acceptance.count, maxLength)}
        </Text>
        {acceptance.empty ? (
          <Text accessibilityRole="alert" style={[styles.limitNote, { color: colors.textMuted }]}>
            Add at least one word before using this answer.
          </Text>
        ) : null}
        {acceptance.overLimit ? (
          <Text accessibilityRole="alert" style={[styles.limitNote, { color: colors.error }]}>
            This answer is over the {maxLength}-character limit. Shorten it to use it.
          </Text>
        ) : null}
        <CrisisHelp words={draft} />
      </View>
      <View style={[voiceSheetStyles.reviewActions, fontScale > 1.3 && styles.stackedActions]}>
        <VoiceDiscardButton onPress={() => void discard()} colors={colors} />
        <Button
          size="lg"
          shape="pill"
          haptic={false}
          icon={<CheckIcon weight="bold" />}
          label="Use this answer"
          accessibilityHint={acceptHint}
          disabled={!acceptance.canAccept}
          onPress={acceptAnswer}
          style={styles.sendButton}
        />
      </View>
    </View>
  );

  const renderError = () => (
    <View style={voiceSheetStyles.stateContent}>
      <VoiceErrorPanel
        title={errorKind === 'permission'
          ? 'Microphone access is off'
          : errorKind === 'microphone'
          ? 'Microphone unavailable'
          : errorKind === 'recording'
            ? 'Recording interrupted'
            : 'Couldn’t transcribe'}
        message={errorMessage}
        canReview={recordedDurationMs > 0 || Boolean(audioUri)}
        retryAccessibilityLabel={recordedDurationMs > 0 || audioUri ? 'Review recording and retry' : 'Return to voice answer'}
        onRetry={retryAfterError}
        onOpenSettings={errorKind === 'permission' ? () => void Linking.openSettings() : undefined}
        onDiscard={() => void discard()}
        colors={colors}
      />
    </View>
  );

  return (
    <Modal visible={modalVisible} transparent animationType="none" onRequestClose={() => void closeSheet()} onShow={() => StatusBar.setBarStyle(isDark ? 'light-content' : 'dark-content')} statusBarTranslucent>
      {modalContentVisible ? <GestureHandlerRootView collapsable={false} pointerEvents={visible ? 'auto' : 'none'} style={[voiceSheetStyles.modalRoot, { paddingTop: insets.top }]}>
        <Animated.View
          pointerEvents="none"
          entering={FadeIn.duration(Duration.fast).easing(Ease.out)}
          exiting={FadeOut.duration(Duration.fast).easing(Ease.out)}
          style={voiceSheetStyles.backdrop}
        >
          <SheetScrim motion={sheetMotion} />
        </Animated.View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close voice answer"
          onPress={() => void closeSheet()}
          style={voiceSheetStyles.backdrop}
        />
        {/* The sheet gives up height to the keyboard, so its Close button stays on short screens. */}
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} pointerEvents="box-none" style={voiceSheetStyles.keyboardFit}>
          <Animated.View pointerEvents="box-none" style={[adaptiveSafeGutterStyle(insets.left, insets.right), voiceSheetStyles.keyboardFit, { width: '100%' }, sheetMotion.sheetMotionStyle]}>
          <Animated.View
            entering={reducedMotion
              ? FadeIn.duration(Duration.fast).easing(Ease.out)
              : FadeInDown.duration(Duration.normal).easing(Ease.sheet)}
            exiting={reducedMotion
              ? FadeOut.duration(Duration.fast).easing(Ease.out)
              : FadeOutDown.duration(Duration.fast).easing(Ease.out)}
            accessibilityViewIsModal
            onAccessibilityEscape={() => void closeSheet()}
            onLayout={sheetMotion.onSheetLayout}
            style={[
              voiceSheetStyles.sheet,
              voiceSheetStyles.keyboardFit,
              {
                width: '100%',
                maxWidth: ADAPTIVE_SHEET_MEASURE,
                alignSelf: 'center',
                maxHeight: windowHeight * 0.84,
                backgroundColor: colors.backgroundElevated,
                ...elevated('sheet', isDark),
                paddingBottom: Math.max(insets.bottom, Spacing['3']),
              },
            ]}
          >
            <VoiceSheetHeader
              dragGesture={dragGesture}
              title="About you"
              demoMode={demoMode}
              closeLabel="Close voice answer"
              closeHint="Leaves the typed answer unchanged"
              onClose={() => void closeSheet()}
              colors={colors}
            />

            <ScrollView
              ref={scrollRef}
              innerViewRef={contentRef}
              onLayout={onScrollLayout}
              style={voiceSheetStyles.sheetScroll}
              contentContainerStyle={voiceSheetStyles.sheetScrollContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              bounces={false}
            >
              {companion && (
                <View style={styles.companion} accessible={false} importantForAccessibility="no-hide-descendants">
                  <CompanionAvatar
                    size={132}
                    active={visible}
                    expression={phase === 'idle' || phase === 'transcript' ? 'welcome' : 'gentle'}
                    idleStyle={isListening ? 'listening' : phase === 'idle' && !isBusy ? 'inviting' : 'off'}
                    listeningLevel={isListening ? meterLevel : 0}
                    thinking={phase === 'transcribing'}
                  />
                </View>
              )}
              {phase === 'idle' && renderIdle()}
              {phase === 'recording' && renderRecording()}
              {phase === 'review' && renderReview()}
              {phase === 'transcribing' && renderTranscribing()}
              {phase === 'transcript' && renderTranscript()}
              {phase === 'error' && renderError()}

              <Text style={[voiceSheetStyles.privacyLine, { color: colors.textMuted }]}>
                {demoMode
                  ? 'Demo · microphone and network off'
                  : 'Audio is removed after you use or discard this answer'}
              </Text>
            </ScrollView>
          </Animated.View>
          </Animated.View>
        </KeyboardAvoidingView>
      </GestureHandlerRootView> : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  companion: { alignItems: 'center', height: 138, justifyContent: 'center' },
  transcriptInput: { minHeight: 92, maxHeight: 192, fontSize: FontSize.sm, lineHeight: Leading[22] },
  countLabel: { fontFamily: FontFamily.ui, fontSize: FontSize.xs, textAlign: 'right', fontVariant: ['tabular-nums'] },
  limitNote: { fontFamily: FontFamily.body, fontSize: FontSize.xs, lineHeight: Leading[18] },
  stackedActions: { flexDirection: 'column' },
  sendButton: { flex: 1 },
});
