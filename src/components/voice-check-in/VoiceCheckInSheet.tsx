import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  AppState,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { CrisisHelp } from '@/components/journal/CrisisHelp';
import { AppText as Text } from '@/components/ui/AppText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn, FadeInDown, withSpring } from 'react-native-reanimated';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';
import {
  requestRecordingPermissionsAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';

import {
  CheckIcon,
  MicrophoneIcon,
  PencilSimpleIcon,
  TrashIcon,
} from '@/components/icons';
import { DrawnCheck } from '@/components/motion/DrawnCheck';
import { ProcessingBars } from '@/components/motion/ProcessingBars';
import { alpha } from '@/components/ui';
import { useFieldAboveKeyboard } from '@/hooks/useFieldAboveKeyboard';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useAppForegrounded } from '@/hooks/useAppForegrounded';
import type { ColorTheme } from '@/constants/colors';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { Spacing, PressOpacity, IconSize } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { ADAPTIVE_SHEET_MEASURE, adaptiveSafeGutterStyle } from '@/lib/adaptive-layout';
import { pauseForVoiceInput, resumeAfterVoiceInput } from '@/hooks/useGlobalAudioPlayer';
import {
  acquireVoiceRecordingSession,
  acquireVoiceReviewSession,
  type AudioSessionLease,
} from '@/lib/voice-audio-session';
import {
  VOICE_CHECK_IN_MAX_DURATION_MS,
  VoiceCheckInApiError,
  createVoiceCheckInDraft,
  deleteVoiceCheckIn,
  discardVoiceCheckInDraft,
  editVoiceCheckIn,
  listVoiceCheckIns,
  readVoiceCheckInDraft,
  retryPendingVoiceAudioCleanup,
  sendVoiceCheckInDraft,
  type SavedVoiceCheckIn,
  type VoiceCheckInDraft,
} from '@/lib/voice-check-ins';
import { VOICE_RECORDING_OPTIONS, buildWaveform, meterToLevel } from '@/lib/voice-recording';
import { Duration } from '@/constants/animations';
import { Fixed } from '@/constants/colors';
import { Button } from '@/components/ui/Button';
import { SHEET_RETURN } from '@/components/ui/sheet-motion';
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

export type VoiceCheckInPhase = 'idle' | 'recording' | 'review' | 'saved' | 'error';
type VoiceCheckInErrorKind = 'microphone' | 'recording' | 'send';

interface VoiceCheckInSheetProps {
  visible: boolean;
  onClose: () => void;
  autoStart?: boolean;
  demoMode?: boolean;
  initialDemoPhase?: VoiceCheckInPhase;
  previewColors?: ColorTheme;
  previewIsDark?: boolean;
  draftRefreshKey?: number;
}

const DEMO_DURATION_MS = 28_000;
const DEMO_TRANSCRIPT = 'Work was a lot today. I finally got outside for a walk, and I felt a little more like myself.';

export function VoiceCheckInSheet({
  visible,
  onClose,
  autoStart = false,
  demoMode = false,
  initialDemoPhase = 'idle',
  previewColors,
  previewIsDark,
  draftRefreshKey = 0,
}: VoiceCheckInSheetProps) {
  const theme = useTheme();
  const colors = previewColors ?? theme.colors;
  const isDark = previewIsDark ?? theme.isDark;
  const { reducedMotion } = useAccessibleAnimation();
  const { scrollRef, contentRef, fieldRef, onScrollLayout } = useFieldAboveKeyboard(reducedMotion);
  const appForegrounded = useAppForegrounded();
  const { height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [phase, setPhase] = useState<VoiceCheckInPhase>(demoMode ? initialDemoPhase : 'idle');
  const [audioUri, setAudioUri] = useState<string | null>(null);
  const [recordedDurationMs, setRecordedDurationMs] = useState(demoMode ? DEMO_DURATION_MS : 0);
  const [demoElapsedMs, setDemoElapsedMs] = useState(initialDemoPhase === 'recording' ? 13_000 : 0);
  const [demoPlaybackMs, setDemoPlaybackMs] = useState(0);
  const [demoPlaying, setDemoPlaying] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);
  const [transcript, setTranscript] = useState(demoMode && initialDemoPhase !== 'idle' ? DEMO_TRANSCRIPT : '');
  const [errorMessage, setErrorMessage] = useState('Your recording is still here. Try sending it again.');
  const [errorKind, setErrorKind] = useState<VoiceCheckInErrorKind>('send');
  const [draft, setDraft] = useState<VoiceCheckInDraft | null>(null);
  const [savedCheckIns, setSavedCheckIns] = useState<SavedVoiceCheckIn[]>([]);
  const [selectedCheckIn, setSelectedCheckIn] = useState<SavedVoiceCheckIn | null>(null);
  const [isEditingTranscript, setIsEditingTranscript] = useState(false);
  const [historyExpanded, setHistoryExpanded] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [savePlayKey, setSavePlayKey] = useState(0);
  const playedSaveRef = useRef(0);
  const saveSequenceRef = useRef(0);
  const busyRef = useRef(false);
  const isClosingRef = useRef(false);
  const mountedRef = useRef(true);
  const visibleRef = useRef(visible);
  const wasVisibleRef = useRef(visible);
  const narrationWasPlayingRef = useRef(false);
  const recordingLeaseRef = useRef<AudioSessionLease | null>(null);
  const recordingCaptureRef = useRef<{ stopping: boolean } | null>(null);
  const reviewLeaseRef = useRef<AudioSessionLease | null>(null);
  const reviewGenerationRef = useRef(0);
  const reviewWasPlayingRef = useRef(false);
  const startGenerationRef = useRef(0);
  visibleRef.current = visible;

  const recorder = useAudioRecorder(VOICE_RECORDING_OPTIONS);
  const recorderState = useAudioRecorderState(recorder, 100);
  const player = useAudioPlayer(null, {
    updateInterval: 100,
    keepAudioSessionActive: false,
    autoResumeOnInterruption: false,
  });
  const playerStatus = useAudioPlayerStatus(player);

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
        const localDraft = createVoiceCheckInDraft(uri, Math.max(1_000, durationMs));
        setDraft(localDraft);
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

  const refreshHistory = useCallback(async () => {
    if (demoMode) return;
    try {
      setSavedCheckIns(await listVoiceCheckIns());
    } catch {
      // Recording and local draft recovery stay available when history cannot load.
    }
  }, [demoMode]);

  useEffect(() => {
    if (demoMode || !visible) return;
    narrationWasPlayingRef.current = pauseForVoiceInput();
    retryPendingVoiceAudioCleanup();
    const localDraft = readVoiceCheckInDraft();
    setDraft(localDraft);
    if (localDraft) {
      setAudioUri(localDraft.audioUri);
      setRecordedDurationMs(localDraft.durationMs);
      player.replace(localDraft.audioUri);
      setPhase(localDraft.status === 'failed' ? 'error' : 'review');
      if (localDraft.status === 'failed') {
        setErrorKind('send');
        setErrorMessage('Your recording is still on this device. Try sending it again.');
      }
    } else {
      setPhase('idle');
      setSelectedCheckIn(null);
    }
    void refreshHistory();
  }, [demoMode, draftRefreshKey, player, refreshHistory, visible]);

  useEffect(() => {
    if (visible || demoMode) return;
    const shouldResume = narrationWasPlayingRef.current;
    narrationWasPlayingRef.current = false;
    void resumeAfterVoiceInput(shouldResume);
  }, [demoMode, visible]);

  useEffect(() => () => {
    startGenerationRef.current += 1;
    releaseRecordingLease();
    releaseReviewLease();
    if (narrationWasPlayingRef.current) {
      void resumeAfterVoiceInput(true);
      narrationWasPlayingRef.current = false;
    }
  }, [releaseRecordingLease, releaseReviewLease]);

  useEffect(() => {
    if (!demoMode) return;
    setPhase(initialDemoPhase);
    setDemoElapsedMs(initialDemoPhase === 'recording' ? 13_000 : 0);
    setRecordedDurationMs(initialDemoPhase === 'idle' ? 0 : DEMO_DURATION_MS);
    setTranscript(initialDemoPhase === 'idle' ? '' : DEMO_TRANSCRIPT);
    setShowTranscript(false);
    setDemoPlaybackMs(0);
    setDemoPlaying(false);
    setErrorMessage('Your recording is still here. Try sending it again.');
  }, [demoMode, initialDemoPhase]);

  useEffect(() => {
    mountedRef.current = true;
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') {
        startGenerationRef.current += 1;
        busyRef.current = false;
        setIsBusy(false);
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
    () => buildWaveform(phase === 'recording' ? meterLevel : 0.56, Math.floor((phase === 'recording' ? activeDurationMs : playbackMs) / 100)),
    [activeDurationMs, meterLevel, phase, playbackMs]
  );

  const startRecording = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    recordingCaptureRef.current = null;
    setIsBusy(true);
    setErrorMessage('');
    if (demoMode) {
      setDemoElapsedMs(0);
      setRecordedDurationMs(0);
      setTranscript('');
      setPhase('recording');
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      busyRef.current = false;
      setIsBusy(false);
      return;
    }

    const generation = ++startGenerationRef.current;
    let operationLease: AudioSessionLease | null = null;
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!mountedRef.current || !visibleRef.current || generation !== startGenerationRef.current) return;
      if (!permission.granted) {
        setErrorKind('microphone');
        setErrorMessage('Microphone access is off. Enable it in Settings, then try again.');
        setPhase('error');
        return;
      }
      if (!visibleRef.current) return;
      releaseReviewLease();
      const lease = acquireVoiceRecordingSession(() => {
        void stopForAudioInterruption(lease);
      });
      if (!lease) return;
      operationLease = lease;
      recordingLeaseRef.current = lease;
      if (!(await lease.configure()) || !lease.isActive() || generation !== startGenerationRef.current) {
        releaseCapturedRecordingLease(lease);
        return;
      }
      await recorder.prepareToRecordAsync();
      if (!mountedRef.current || !visibleRef.current || AppState.currentState !== 'active' || !lease.isActive() || generation !== startGenerationRef.current) {
        releaseCapturedRecordingLease(lease);
        return;
      }
      recorder.record();
      recordingCaptureRef.current = { stopping: false };
      setAudioUri(null);
      setRecordedDurationMs(0);
      setTranscript('');
      setPhase('recording');
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch {
      releaseCapturedRecordingLease(operationLease);
      if (!mountedRef.current || generation !== startGenerationRef.current) return;
      setErrorKind('microphone');
      setErrorMessage('The microphone could not start. Your previous draft was not changed.');
      setPhase('error');
    } finally {
      if (mountedRef.current && generation === startGenerationRef.current) {
        busyRef.current = false;
        setIsBusy(false);
      }
    }
  }, [demoMode, recorder, releaseCapturedRecordingLease, releaseReviewLease, stopForAudioInterruption]);

  useEffect(() => {
    const justOpened = visible && !wasVisibleRef.current;
    wasVisibleRef.current = visible;
    if (!justOpened || !autoStart || phase !== 'idle' || recordedDurationMs > 0 || audioUri) return;
    if (!demoMode && readVoiceCheckInDraft()) return;
    void startRecording();
  }, [audioUri, autoStart, demoMode, phase, recordedDurationMs, startRecording, visible]);

  const stopRecording = useCallback(async () => {
    recordingCaptureRef.current = null;
    if (phase !== 'recording' || busyRef.current) return;
    busyRef.current = true;
    setIsBusy(true);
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
        const localDraft = createVoiceCheckInDraft(uri, Math.max(1_000, durationMs));
        setDraft(localDraft);
        setAudioUri(uri);
        setRecordedDurationMs(Math.max(1_000, durationMs));
        player.replace(uri);
      }
      setPhase('review');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {
      releaseCapturedRecordingLease(operationLease);
      setErrorKind('recording');
      setErrorMessage('The recording stopped, but its local file could not be prepared. Try recording again.');
      setPhase('error');
    } finally {
      busyRef.current = false;
      setIsBusy(false);
    }
  }, [demoElapsedMs, demoMode, phase, player, recorder, recorderState.durationMillis, recorderState.url, releaseCapturedRecordingLease]);

  useEffect(() => {
    if (phase !== 'recording' || demoMode || recorderState.durationMillis < VOICE_CHECK_IN_MAX_DURATION_MS) return;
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
    startGenerationRef.current += 1;
    busyRef.current = false;
    setIsBusy(false);
    releaseRecordingLease();
    releaseReviewLease();
    try {
      if (!demoMode && recorderState.isRecording) await recorder.stop();
      player.pause();
    } catch {
      // The explicit reset still clears the prototype state if a stale file cannot be removed.
    } finally {
      if (!demoMode) discardVoiceCheckInDraft(true);
    }
    Keyboard.dismiss();
    setPhase('idle');
    setAudioUri(null);
    setRecordedDurationMs(0);
    setDemoElapsedMs(0);
    setDemoPlaybackMs(0);
    setDemoPlaying(false);
    setTranscript('');
    setDraft(null);
    setShowTranscript(false);
    setErrorMessage('');
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, [demoMode, player, recorder, recorderState.isRecording, releaseRecordingLease, releaseReviewLease]);

  const sendCheckIn = useCallback(async () => {
    recordingCaptureRef.current = null;
    if (busyRef.current) return;
    Keyboard.dismiss();
    if (demoMode) {
      setPhase('saved');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      return;
    }

    const localDraft = draft ?? readVoiceCheckInDraft();
    if (!audioUri || !localDraft) {
      setErrorKind('send');
      setErrorMessage('The local recording file is missing. Record another check-in to continue.');
      setPhase('error');
      return;
    }

    busyRef.current = true;
    setIsBusy(true);
    setIsSending(true);
    try {
      player.pause();
      releaseReviewLease();
      const saved = await sendVoiceCheckInDraft(localDraft);
      setDraft(null);
      setAudioUri(null);
      setSelectedCheckIn(saved);
      setTranscript(saved.transcript);
      setSavedCheckIns((current) => [saved, ...current.filter((item) => item.id !== saved.id)]);
      setPhase('saved');
      if (mountedRef.current && visibleRef.current && AppState.currentState === 'active') {
        setSavePlayKey(++saveSequenceRef.current);
      } else {
        setSavePlayKey(0);
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (error) {
      setDraft(readVoiceCheckInDraft());
      setErrorKind('send');
      setErrorMessage(error instanceof VoiceCheckInApiError
        ? error.message.toLowerCase().includes('still on this device')
          ? error.message
          : `${error.message} Your recording is still on this device.`
        : 'Your recording is still on this device. Check your connection and try again.');
      setPhase('error');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      busyRef.current = false;
      setIsBusy(false);
      setIsSending(false);
    }
  }, [audioUri, demoMode, draft, player, releaseReviewLease]);

  const saveTranscriptEdit = useCallback(async () => {
    if (!selectedCheckIn || !transcript.trim() || busyRef.current) return;
    busyRef.current = true;
    setIsBusy(true);
    try {
      const updated = await editVoiceCheckIn(selectedCheckIn.id, transcript.trim());
      setSelectedCheckIn(updated);
      setSavedCheckIns((current) => current.map((item) => item.id === updated.id ? updated : item));
      setIsEditingTranscript(false);
      Keyboard.dismiss();
    } catch {
      setErrorKind('send');
      setErrorMessage('The transcript could not be updated. Your saved check-in is unchanged.');
      setPhase('error');
    } finally {
      busyRef.current = false;
      setIsBusy(false);
    }
  }, [selectedCheckIn, transcript]);

  const removeSavedCheckIn = useCallback(async () => {
    if (!selectedCheckIn || busyRef.current) return;
    busyRef.current = true;
    setIsBusy(true);
    try {
      await deleteVoiceCheckIn(selectedCheckIn.id);
      setSavedCheckIns((current) => current.filter((item) => item.id !== selectedCheckIn.id));
      setSelectedCheckIn(null);
      setTranscript('');
      setIsEditingTranscript(false);
      setPhase('idle');
    } catch {
      setErrorKind('send');
      setErrorMessage('The saved check-in could not be deleted. Try again.');
      setPhase('error');
    } finally {
      busyRef.current = false;
      setIsBusy(false);
    }
  }, [selectedCheckIn]);

  const confirmRemoveSavedCheckIn = useCallback(() => {
    Alert.alert('Delete this check-in?', 'Your companion and future readings will stop using it. This can’t be undone.', [
      { text: 'Keep it', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void removeSavedCheckIn() },
    ]);
  }, [removeSavedCheckIn]);

  const retryAfterError = useCallback(() => {
    if (selectedCheckIn) {
      setPhase('saved');
    } else if (recordedDurationMs > 0 || demoMode) {
      setPhase('review');
    } else {
      setPhase('idle');
    }
    setErrorMessage('');
  }, [demoMode, recordedDurationMs, selectedCheckIn]);

  const closeSheet = useCallback(async () => {
    recordingCaptureRef.current = null;
    if (isClosingRef.current || isBusy) return;
    isClosingRef.current = true;
    startGenerationRef.current += 1;
    busyRef.current = false;
    setIsBusy(false);
    Keyboard.dismiss();
    releaseReviewLease();
    if (phase === 'recording') await stopRecording();
    if (isPlaying) {
      if (demoMode) setDemoPlaying(false);
      else player.pause();
    }
    if (phase === 'saved') {
      setPhase('idle');
      setSelectedCheckIn(null);
      setSavePlayKey(0);
      setIsEditingTranscript(false);
      setAudioUri(null);
      setRecordedDurationMs(0);
      setTranscript('');
      setShowTranscript(false);
      setDemoPlaybackMs(0);
    }
    onClose();
    isClosingRef.current = false;
  }, [demoMode, isBusy, isPlaying, onClose, phase, player, releaseReviewLease, stopRecording]);

  // FadeInDown plays the entrance, so the drag starts from rest.
  const sheetMotion = useSheetMotion({ visible, reducedMotion, enterFrom: 0 });
  const { slideOut, translateY } = sheetMotion;
  const handleDragDismiss = useCallback(() => {
    // Closing waits while the check-in saves, so the sheet stays too.
    if (isBusy) {
      translateY.value = reducedMotion ? 0 : withSpring(0, SHEET_RETURN);
      return;
    }
    slideOut(() => {});
    void closeSheet();
  }, [closeSheet, isBusy, reducedMotion, slideOut, translateY]);
  const dragGesture = useSheetDrag(sheetMotion, handleDragDismiss, { verticalOnly: true });

  const renderIdle = () => (
    <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(Duration.fast)} style={voiceSheetStyles.stateContent}>
      <VoiceMicWell colors={colors} />
      <Text style={[voiceSheetStyles.title, { color: colors.text }]}>How’s your day going?</Text>
      <Text style={[voiceSheetStyles.body, { color: colors.textMuted }]}>Share a little of your day. It doesn’t need to come out perfectly.</Text>
      <Button
        size="lg"
        shape="pill"
        haptic={false}
        fullWidth
        icon={<MicrophoneIcon weight="fill" />}
        label="Start recording"
        accessibilityLabel={demoMode ? 'Start demo recording' : 'Start voice check-in recording'}
        accessibilityHint={demoMode ? 'Starts a microphone-free preview' : 'Requests microphone access and starts recording'}
        disabled={isBusy}
        onPress={() => void startRecording()}
        style={voiceSheetStyles.primaryButton}
      />
      {!demoMode && savedCheckIns.length > 0 ? (
        <View style={styles.historyBlock}>
          <Text style={[voiceSheetStyles.fieldLabel, { color: colors.textMuted }]}>Recent check-ins</Text>
          {savedCheckIns.slice(0, historyExpanded ? 25 : 3).map((item) => (
            <TouchableOpacity
              key={item.id}
              activeOpacity={PressOpacity.default}
              accessibilityRole="button"
              accessibilityLabel={`Open voice check-in from ${new Date(item.capturedAt).toLocaleDateString()}`}
              onPress={() => {
                setSelectedCheckIn(item);
                setTranscript(item.transcript);
                setIsEditingTranscript(false);
                setSavePlayKey(0);
                setPhase('saved');
              }}
              style={[styles.historyRow, { borderColor: colors.border }]}
            >
              <Text numberOfLines={1} style={[styles.historyText, { color: colors.text }]}>{item.transcript}</Text>
              <Text style={[styles.historyDate, { color: colors.textMuted }]}>{new Date(item.capturedAt).toLocaleDateString()}</Text>
            </TouchableOpacity>
          ))}
          {savedCheckIns.length > 3 ? (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={historyExpanded ? 'Show fewer saved check-ins' : 'Show all saved check-ins'}
              onPress={() => setHistoryExpanded((value) => !value)}
              style={voiceSheetStyles.textButton}
            >
              <Text style={[voiceSheetStyles.textButtonLabel, { color: colors.accent }]}>{historyExpanded ? 'Show less' : `Show all ${savedCheckIns.length}`}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}
    </Animated.View>
  );

  const renderRecording = () => (
    <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(Duration.fast)} style={voiceSheetStyles.stateContent}>
      <VoiceRecordingPanel
        elapsedMs={activeDurationMs}
        waveform={waveform}
        isBusy={isBusy}
        onStop={() => void stopRecording()}
        colors={colors}
      />
    </Animated.View>
  );

  const renderReview = () => {
    return (
      <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(Duration.fast)} style={voiceSheetStyles.stateContent}>
        <VoicePlayback
          isPlaying={isPlaying}
          playbackMs={playbackMs}
          durationMs={recordedDurationMs}
          waveform={waveform}
          onToggle={() => void togglePlayback()}
          colors={colors}
        />

        {demoMode && showTranscript ? (
          <View ref={fieldRef} style={voiceSheetStyles.transcriptBlock}>
            <Text style={[voiceSheetStyles.fieldLabel, { color: colors.textMuted }]}>{demoMode ? 'Transcript' : 'Optional note'}</Text>
            <Input
              value={transcript}
              onChangeText={setTranscript}
              placeholder="Add a few words about what you said…"
              multiline
              autoFocus
              style={styles.transcriptInput}
            />
          </View>
        ) : demoMode ? (
          <TouchableOpacity
            activeOpacity={PressOpacity.default}
            accessibilityRole="button"
            accessibilityLabel={demoMode ? 'Edit transcript' : 'Add a note'}
            accessibilityHint="Opens the keyboard and a text field"
            onPress={() => setShowTranscript(true)}
            style={styles.transcriptLink}
          >
            <PencilSimpleIcon size={IconSize.md} color={colors.textMuted} weight="regular" />
            <Text style={[styles.transcriptLinkText, { color: colors.textMuted }]}>{demoMode ? 'Edit transcript' : 'Add a note'}</Text>
          </TouchableOpacity>
        ) : null}

        {!demoMode ? (
          <Text style={[voiceSheetStyles.disclosure, { color: colors.textMuted }]}>When you send, OpenAI turns your recording into text. The saved text can guide Companion and future readings.</Text>
        ) : null}

        <View style={voiceSheetStyles.reviewActions}>
          <VoiceDiscardButton onPress={() => void discard()} colors={colors} />
          <TouchableOpacity
            activeOpacity={PressOpacity.default}
            disabled={isBusy}
            accessibilityRole="button"
            accessibilityLabel="Send voice check-in"
            accessibilityState={{ disabled: isBusy, busy: isSending }}
            accessibilityHint={demoMode ? 'Simulates a saved check-in' : 'Uploads the recording for transcription'}
            onPress={() => void sendCheckIn()}
            style={[styles.sendButton, {
              backgroundColor: isSending ? colors.backgroundElevated : colors.accent,
              borderWidth: 1,
              borderColor: isSending ? alpha(colors.accent, 0.25) : colors.accent,
            }]}
          >
            {isSending ? (
              <ProcessingBars
                active={visible && appForegrounded}
                color={colors.accent}
              />
            ) : (
              <CheckIcon size={IconSize.lg} color={colors.background} weight="bold" />
            )}
            <Text style={[styles.sendButtonText, { color: isSending ? colors.text : colors.background }]}>{isSending ? 'Saving…' : 'Send'}</Text>
          </TouchableOpacity>
        </View>
      </Animated.View>
    );
  };

  const renderSaved = () => (
    <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(Duration.fast)} style={voiceSheetStyles.stateContent}>
      <View style={[voiceSheetStyles.resultIcon, { backgroundColor: alpha(colors.success, 0.12), borderColor: alpha(colors.success, 0.24) }]}>
        <DrawnCheck
          visible
          playKey={savePlayKey}
          playedKeyRef={playedSaveRef}
          color={colors.success}
          size={22}
          testID={savePlayKey > 0 ? 'voice-save-check-draw' : 'voice-save-check-static'}
        />
      </View>
      <Text style={[voiceSheetStyles.title, { color: colors.text }]}>{demoMode ? 'Simulated save complete' : 'Check-in saved'}</Text>
      <Text style={[voiceSheetStyles.body, { color: colors.textMuted }]}>
        {demoMode
          ? 'Demo mode did not create a file or upload anything.'
          : 'Your transcript is saved. You can review, edit, or delete it below.'}
      </Text>
      {!demoMode && selectedCheckIn ? (
        <View ref={fieldRef} style={voiceSheetStyles.transcriptBlock}>
          <Text style={[voiceSheetStyles.fieldLabel, { color: colors.textMuted }]}>Transcript · {new Date(selectedCheckIn.capturedAt).toLocaleDateString()}</Text>
          {isEditingTranscript ? (
            <Input
              value={transcript}
              onChangeText={setTranscript}
              multiline
              style={styles.transcriptInput}
            />
          ) : (
            <Text style={[styles.savedTranscript, { color: colors.text }]}>{selectedCheckIn.transcript}</Text>
          )}
          <CrisisHelp words={isEditingTranscript ? transcript : selectedCheckIn.transcript} />
          <View style={styles.savedActions}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={isEditingTranscript ? 'Save transcript changes' : 'Edit saved transcript'}
              disabled={isBusy}
              onPress={() => isEditingTranscript ? void saveTranscriptEdit() : setIsEditingTranscript(true)}
              style={[voiceSheetStyles.secondaryButton, { borderColor: colors.border }]}
            >
              <PencilSimpleIcon size={IconSize.md} color={colors.textMuted} weight="regular" />
              <Text style={[voiceSheetStyles.secondaryButtonText, { color: colors.textMuted }]}>{isEditingTranscript ? 'Save changes' : 'Edit'}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Delete saved voice check-in"
              accessibilityHint="Deletes this transcript from future context"
              disabled={isBusy}
              onPress={confirmRemoveSavedCheckIn}
              style={[voiceSheetStyles.secondaryButton, { borderColor: colors.border }]}
            >
              <TrashIcon size={IconSize.md} color={colors.error} weight="regular" />
              <Text style={[voiceSheetStyles.secondaryButtonText, { color: colors.error }]}>Delete</Text>
            </TouchableOpacity>
          </View>
          <Text style={[styles.retentionNote, { color: colors.textMuted }]}>Deleting removes this transcript from future Companion and reading context. It does not change text already generated.</Text>
        </View>
      ) : null}
      <Button
        size="lg"
        shape="pill"
        haptic={false}
        fullWidth
        label="Done"
        accessibilityLabel="Close saved check-in"
        onPress={() => void closeSheet()}
        style={voiceSheetStyles.primaryButton}
      />
    </Animated.View>
  );

  const renderError = () => (
    <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(Duration.fast)} style={voiceSheetStyles.stateContent}>
      <VoiceErrorPanel
        title={errorKind === 'microphone'
          ? 'Microphone unavailable'
          : errorKind === 'recording'
            ? 'Recording interrupted'
            : 'Couldn’t send check-in'}
        message={errorMessage}
        canReview={recordedDurationMs > 0}
        retryAccessibilityLabel={errorKind === 'send' ? 'Try sending again' : 'Return to voice check-in'}
        onRetry={retryAfterError}
        onDiscard={() => void discard()}
        colors={colors}
      />
    </Animated.View>
  );

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => void closeSheet()} onShow={() => StatusBar.setBarStyle(isDark ? 'light-content' : 'dark-content')} statusBarTranslucent>
      <GestureHandlerRootView style={[voiceSheetStyles.modalRoot, { paddingTop: insets.top }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close voice check-in"
          onPress={() => void closeSheet()}
          style={[voiceSheetStyles.backdrop, { backgroundColor: Fixed.scrim }]}
        />
        {/* The sheet gives up height to the keyboard, so its Close button stays on short screens. */}
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} pointerEvents="box-none" style={voiceSheetStyles.keyboardFit}>
          <Animated.View pointerEvents="box-none" style={[adaptiveSafeGutterStyle(insets.left, insets.right), voiceSheetStyles.keyboardFit, { width: '100%' }, sheetMotion.sheetMotionStyle]}>
          <Animated.View
            entering={reducedMotion ? undefined : FadeInDown.duration(Duration.normal)}
            accessibilityViewIsModal
            onAccessibilityEscape={() => void closeSheet()}
            style={[
              voiceSheetStyles.sheet,
              voiceSheetStyles.keyboardFit,
              {
                width: '100%',
                maxWidth: ADAPTIVE_SHEET_MEASURE,
                alignSelf: 'center',
                maxHeight: windowHeight * 0.84,
                backgroundColor: colors.backgroundElevated,
                borderColor: colors.borderStrong,
                paddingBottom: Math.max(insets.bottom, Spacing['3']),
              },
            ]}
          >
            <VoiceSheetHeader
              dragGesture={dragGesture}
              title="Voice check-in"
              demoMode={demoMode}
              closeLabel="Close voice check-in"
              closeHint="Keeps the current draft available while this screen stays open"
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
              {phase === 'idle' && renderIdle()}
              {phase === 'recording' && renderRecording()}
              {phase === 'review' && renderReview()}
              {phase === 'saved' && renderSaved()}
              {phase === 'error' && renderError()}

              <Text style={[voiceSheetStyles.privacyLine, { color: colors.textMuted }]}>
                {demoMode ? 'Demo · microphone and network off' : 'Audio removed after saving · transcript stays until you delete it'}
              </Text>
            </ScrollView>
          </Animated.View>
          </Animated.View>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  historyBlock: { width: '100%', gap: Spacing['2'], marginTop: Spacing['2'] },
  historyRow: { width: '100%', minHeight: 48, borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', gap: Spacing['3'], paddingVertical: Spacing['2'] },
  historyText: { flex: 1, fontFamily: FontFamily.body, fontSize: FontSize.sm },
  historyDate: { fontFamily: FontFamily.uiMedium, fontSize: FontSize.xs },
  savedTranscript: { fontFamily: FontFamily.body, fontSize: FontSize.sm, lineHeight: Leading[22], padding: Spacing['3'] },
  savedActions: { flexDirection: 'row', gap: Spacing['2'] },
  retentionNote: { fontFamily: FontFamily.body, fontSize: FontSize.xs, lineHeight: Leading[18] },
  transcriptInput: { minHeight: 64, maxHeight: 104, fontSize: FontSize.sm, lineHeight: Leading[22] },
  transcriptLink: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing['2'] },
  transcriptLinkText: { fontFamily: FontFamily.uiMedium, fontSize: FontSize.sm },
  sendButton: {
    flex: 1,
    minHeight: 50,
    borderRadius: Radius.full,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing['2'],
  },
  sendButtonText: { fontFamily: FontFamily.uiSemiBold, fontSize: FontSize.sm },
});
