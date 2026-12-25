import React from 'react';
import { AppState, Modal, TextInput } from 'react-native';

import * as renderer from 'react-test-renderer';
import { OnboardingVoiceAnswerSheet } from '../OnboardingVoiceAnswerSheet';

const { act } = renderer;

let mockReducedMotion = false;
const mockRequestPermissions = jest.fn(async () => ({ granted: true }));
const mockSetAudioMode = jest.fn(async (..._args: unknown[]) => undefined);
const mockTranscribe = jest.fn();
const mockDeleteAudio = jest.fn();
const mockHoldMusic = jest.fn();
const mockLetMusicBack = jest.fn();
const mockRecordingLease = {
  configure: jest.fn(async () => true),
  isActive: jest.fn(() => true),
  release: jest.fn(),
};
const mockReviewLease = {
  configure: jest.fn(async () => true),
  isActive: jest.fn(() => true),
  release: jest.fn(),
};

let mockRecordingInvalidated: (() => void) | undefined;

jest.mock('@/lib/voice-audio-session', () => ({
  acquireVoiceRecordingSession: (onInvalidated: () => void) => {
    mockRecordingInvalidated = onInvalidated;
    return mockRecordingLease;
  },
  acquireVoiceReviewSession: () => mockReviewLease,
}));

const mockRecorder = {
  isRecording: false,
  uri: 'file:///about-me.m4a',
  prepareToRecordAsync: jest.fn(async (..._args: unknown[]) => undefined),
  record: jest.fn(() => { mockRecorder.isRecording = true; }),
  stop: jest.fn(async () => { mockRecorder.isRecording = false; }),
  getStatus: jest.fn(() => ({ durationMillis: 4_200 })),
};

const mockRecorderState = {
  durationMillis: 4_200,
  metering: -12,
  url: 'file:///about-me.m4a',
  isRecording: false,
};

const mockPlayer = {
  replace: jest.fn(),
  pause: jest.fn(),
  play: jest.fn(),
  seekTo: jest.fn(async (..._args: unknown[]) => undefined),
};

const mockPlayerStatus = {
  currentTime: 0,
  playing: false,
  didJustFinish: false,
  duration: 4.2,
};

const mockAppStateListeners: ((state: string) => void)[] = [];

jest.mock('expo-audio', () => ({
  RecordingPresets: { HIGH_QUALITY: { web: {} } },
  requestRecordingPermissionsAsync: () => mockRequestPermissions(),
  setAudioModeAsync: (...args: unknown[]) => mockSetAudioMode(...args),
  useAudioRecorder: () => mockRecorder,
  useAudioRecorderState: () => mockRecorderState,
  useAudioPlayer: () => mockPlayer,
  useAudioPlayerStatus: () => mockPlayerStatus,
}));

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Error: 'error' },
}));

jest.mock('@/lib/ambient-audio-coordination', () => ({
  beginAmbientVoiceInterruption: () => mockHoldMusic(),
  endAmbientVoiceInterruption: () => mockLetMusicBack(),
}));

jest.mock('@/hooks/useAccessibility', () => ({
  useAccessibleAnimation: () => ({ reducedMotion: mockReducedMotion }),
}));

jest.mock('@/lib/voice-input', () => ({
  transcribeVoiceInput: (...args: unknown[]) => mockTranscribe(...args),
  deleteLocalVoiceAudio: (...args: unknown[]) => mockDeleteAudio(...args),
  VoiceInputApiError: class VoiceInputApiError extends Error {
    readonly code: string;
    readonly status?: number;
    constructor(code: string, message: string, status?: number) {
      super(message);
      this.code = code;
      this.status = status;
      this.name = 'VoiceInputApiError';
    }
  },
}));

jest.mock('@/lib/theme', () => ({
  useTheme: () => ({
    colors: {
      accent: '#C8A55C',
      background: '#0A0A0A',
      backgroundElevated: '#141210',
      text: '#F5F0EB',
      textMuted: 'rgba(245,240,235,0.6)',
      textHint: 'rgba(245,240,235,0.25)',
      error: '#E85D4C',
      border: 'rgba(245,240,235,0.08)',
      borderFocused: 'rgba(245,240,235,0.18)',
      borderStrong: 'rgba(245,240,235,0.28)',
      inputBackground: 'rgba(245,240,235,0.05)',
      success: '#7CB87C',
    },
    isDark: true,
  }),
}));

jest.mock('@/components/companion/CompanionAvatar', () => ({
  CompanionAvatar: (props: object) => jest.requireActual('react').createElement('CompanionAvatar', props),
}));

jest.mock('@/components/ui', () => ({ alpha: (color: string) => color }));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('react-native-gesture-handler', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const gesture: Record<string, unknown> = {};
  for (const method of ['activeOffsetY', 'failOffsetX', 'onStart', 'onUpdate', 'onEnd']) gesture[method] = () => gesture;
  return {
    Gesture: { Pan: () => gesture },
    GestureDetector: ({ children }: { children: React.ReactNode }) => children,
    GestureHandlerRootView: View,
  };
});
jest.mock('react-native-reanimated', () => {
  const ReactNative = jest.requireActual('react-native');
  const chainable = () => {
    const anim: Record<string, unknown> = {};
    for (const method of ['duration', 'delay', 'easing', 'springify', 'damping', 'build']) {
      anim[method] = () => anim;
    }
    return anim;
  };
  return {
    __esModule: true,
    default: {
      View: ReactNative.View,
      Text: ReactNative.Text,
      createAnimatedComponent: (component: unknown) => component,
    },
    FadeIn: chainable(),
    FadeInDown: chainable(),
    FadeOut: chainable(),
    FadeOutDown: chainable(),
    Easing: { bezier: jest.fn(() => 'bezier'), out: (fn: unknown) => fn, in: (fn: unknown) => fn, inOut: (fn: unknown) => fn, cubic: 'cubic' },
    useReducedMotion: () => false,
    useSharedValue: (value: unknown) => ({ value }),
    useAnimatedStyle: (factory: () => unknown) => factory(),
  };
});

jest.mock('@/components/icons', () => {
  const ReactNative = jest.requireActual('react-native');
  const Icon = () => null;
  return {
    ArrowCounterClockwiseIcon: Icon,
    CheckIcon: Icon,
    MicrophoneIcon: Icon,
    PauseIcon: Icon,
    PlayIcon: Icon,
    StopCircleIcon: Icon,
    TrashIcon: Icon,
    WarningCircleIcon: Icon,
    XIcon: Icon,
    View: ReactNative.View,
  };
});

jest.spyOn(AppState, 'addEventListener').mockImplementation(((event: string, listener: (state: string) => void) => {
  if (event === 'change') mockAppStateListeners.push(listener);
  return { remove: jest.fn() };
}) as typeof AppState.addEventListener);


type TestNode = renderer.ReactTestInstance;

function walk(node: TestNode | string | null | undefined, visit: (node: TestNode) => void) {
  if (!node || typeof node !== 'object') return;
  visit(node);
  for (const child of node.children ?? []) walk(child, visit);
}

function flattenText(node: TestNode | string | null | undefined): string {
  if (typeof node === 'string') return node;
  if (!node || typeof node !== 'object') return '';
  return (node.children ?? []).map((child) => flattenText(child)).join('');
}

function findByLabel(root: TestNode, label: string) {
  let found: TestNode | undefined;
  walk(root, (node) => {
    if (!found && node.props?.accessibilityLabel === label) found = node;
  });
  return found;
}

function findByRole(root: TestNode, role: string) {
  let found: TestNode | undefined;
  walk(root, (node) => {
    if (!found && node.props?.accessibilityRole === role) found = node;
  });
  return found;
}

function waveformHeights(root: TestNode): number[] {
  const waveform = findByRole(root, 'progressbar');
  return React.Children.toArray(waveform?.props.children).map((child) => (
    (child as React.ReactElement<{ style: { height: number } }>).props.style.height
  ));
}

async function renderSheet(props: Record<string, unknown> = {}) {
  let tree: renderer.ReactTestRenderer;
  await act(async () => {
    tree = renderer.create(
      <OnboardingVoiceAnswerSheet
        visible
        existingText=""
        onClose={jest.fn()}
        onAccept={jest.fn()}
        previewIsDark
        {...props}
      />,
    );
  });
  return tree!;
}

describe('OnboardingVoiceAnswerSheet', () => {
  beforeEach(() => {
    AppState.currentState = 'active';
    mockReducedMotion = false;
    mockRequestPermissions.mockReset();
    mockRequestPermissions.mockResolvedValue({ granted: true });
    mockSetAudioMode.mockReset();
    mockSetAudioMode.mockResolvedValue(undefined);
    mockTranscribe.mockReset();
    mockDeleteAudio.mockReset();
    mockHoldMusic.mockReset();
    mockLetMusicBack.mockReset();
    mockRecorder.isRecording = false;
    mockRecorderState.isRecording = false;
    mockRecorder.prepareToRecordAsync.mockClear();
    mockRecorder.record.mockClear();
    mockRecorder.stop.mockClear();
    mockPlayer.replace.mockClear();
    mockPlayer.pause.mockClear();
    mockPlayer.play.mockClear();
    mockRecordingLease.configure.mockClear();
    mockRecordingLease.isActive.mockReturnValue(true);
    mockRecordingLease.release.mockClear();
    mockReviewLease.configure.mockClear();
    mockReviewLease.isActive.mockReturnValue(true);
    mockReviewLease.release.mockClear();
    mockAppStateListeners.length = 0;
  });

  it('holds music back while it is open, and lets it play again when it goes', async () => {
    const tree = await renderSheet();
    expect(mockHoldMusic).toHaveBeenCalledTimes(1);
    expect(mockLetMusicBack).not.toHaveBeenCalled();
    act(() => tree.unmount());
    expect(mockLetMusicBack).toHaveBeenCalledTimes(1);
  });

  it('shows listening only while native capture is active and settles after stopping', async () => {
    const tree = await renderSheet({ companion: true });
    const companion = () => tree.root.findByType('CompanionAvatar' as React.ElementType).props;
    expect(companion().idleStyle).toBe('inviting');

    await act(async () => {
      findByLabel(tree.root, 'Start recording your answer')?.props?.onPress?.();
    });
    expect(companion().idleStyle).toBe('off');
    expect(companion().listeningLevel).toBe(0);

    mockRecorderState.isRecording = true;
    await act(async () => {
      tree.update(<OnboardingVoiceAnswerSheet visible companion existingText="" onClose={jest.fn()} onAccept={jest.fn()} />);
    });
    expect(companion().idleStyle).toBe('listening');
    expect(companion().listeningLevel).toBeGreaterThan(0);

    await act(async () => {
      findByLabel(tree.root, 'Stop and review recording')?.props?.onPress?.();
    });
    expect(companion().idleStyle).toBe('off');
    expect(companion().listeningLevel).toBe(0);
    await act(async () => tree.unmount());
  });

  it('does not show a listening companion after microphone permission is denied', async () => {
    mockRequestPermissions.mockResolvedValue({ granted: false });
    const tree = await renderSheet({ companion: true, autoStart: true });
    expect(tree.root.findByType('CompanionAvatar' as React.ElementType).props.idleStyle).toBe('off');
    expect(mockRecorder.record).not.toHaveBeenCalled();
    await act(async () => tree.unmount());
  });

  it('freezes waveform geometry when reduced motion changes while the sheet stays open', async () => {
    const tree = await renderSheet({ companion: true });

    await act(async () => {
      findByLabel(tree.root, 'Start recording your answer')?.props?.onPress?.();
    });
    mockRecorderState.isRecording = true;
    mockRecorderState.durationMillis = 4_800;
    mockRecorderState.metering = -8;
    await act(async () => {
      tree.update(<OnboardingVoiceAnswerSheet visible companion existingText="" onClose={jest.fn()} onAccept={jest.fn()} />);
    });
    const movingHeights = waveformHeights(tree.root);

    mockReducedMotion = true;
    mockRecorderState.durationMillis = 5_400;
    mockRecorderState.metering = -3;
    await act(async () => {
      tree.update(<OnboardingVoiceAnswerSheet visible companion existingText="" onClose={jest.fn()} onAccept={jest.fn()} />);
    });
    const reducedHeights = waveformHeights(tree.root);

    mockRecorderState.durationMillis = 6_100;
    mockRecorderState.metering = -30;
    await act(async () => {
      tree.update(<OnboardingVoiceAnswerSheet visible companion existingText="" onClose={jest.fn()} onAccept={jest.fn()} />);
    });

    expect(reducedHeights).not.toEqual(movingHeights);
    expect(waveformHeights(tree.root)).toEqual(reducedHeights);
    expect(findByLabel(tree.root, 'Stop and review recording')).toBeDefined();
    await act(async () => tree.unmount());
  });

  it('keeps the modal present for exit and cancels that exit on rapid reopen', async () => {
    jest.useFakeTimers();
    const props = { existingText: '', onClose: jest.fn(), onAccept: jest.fn() };
    const tree = await renderSheet(props);
    const modalVisible = () => tree.root.findByType(Modal).props.visible;

    await act(async () => {
      tree.update(<OnboardingVoiceAnswerSheet {...props} visible={false} />);
    });
    expect(modalVisible()).toBe(true);
    expect(findByLabel(tree.root, 'Close voice answer')).toBeUndefined();

    await act(async () => {
      tree.update(<OnboardingVoiceAnswerSheet {...props} visible />);
      jest.advanceTimersByTime(250);
    });
    expect(modalVisible()).toBe(true);
    expect(findByLabel(tree.root, 'Close voice answer')).toBeDefined();

    await act(async () => {
      tree.update(<OnboardingVoiceAnswerSheet {...props} visible={false} />);
    });
    await act(async () => {
      jest.advanceTimersByTime(250);
    });
    expect(modalVisible()).toBe(false);
    await act(async () => tree.unmount());
    jest.useRealTimers();
  });

  it('starts recording once when opened from the microphone button', async () => {
    await renderSheet({ autoStart: true });
    expect(mockRequestPermissions).toHaveBeenCalledTimes(1);
    expect(mockRecorder.record).toHaveBeenCalledTimes(1);
    expect(mockTranscribe).not.toHaveBeenCalled();
  });

  it('writes the reviewed answer only after Use this answer, not after close', async () => {
    const onAccept = jest.fn();
    const onClose = jest.fn();
    const tree = await renderSheet({
      demoMode: true,
      initialDemoPhase: 'transcript',
      demoTranscript: 'I want quieter mornings.',
      existingText: 'I am a dad.',
      onAccept,
      onClose,
    });

    const firstInput = tree.root.findAllByType(TextInput)[0];
    expect(firstInput.props.value).toBe('I am a dad. I want quieter mornings.');

    await act(async () => {
      findByLabel(tree.root, 'Close voice answer')?.props?.onPress?.();
    });

    expect(onAccept).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
    expect(mockDeleteAudio).not.toHaveBeenCalled();

    const accepted = await renderSheet({
      demoMode: true,
      initialDemoPhase: 'transcript',
      demoTranscript: 'I want quieter mornings.',
      existingText: 'I am a dad.',
      onAccept,
      onClose,
    });

    await act(async () => {
      findByLabel(accepted.root, 'Use this')?.props?.onPress?.();
    });

    expect(onAccept).toHaveBeenCalledWith('I am a dad. I want quieter mornings.');
  });

  it('shows crisis help when the reviewed words name self-harm', async () => {
    const tree = await renderSheet({
      demoMode: true,
      initialDemoPhase: 'transcript',
      demoTranscript: 'I feel suicidal.',
    });

    expect(flattenText(tree.root)).toContain('Call or text 988');
    expect(findByLabel(tree.root, 'Use this')?.props?.disabled).toBe(false);
  });

  it('preserves existing typed text until explicit acceptance', async () => {
    const onAccept = jest.fn();
    const tree = await renderSheet({
      demoMode: true,
      initialDemoPhase: 'review',
      existingText: 'Keep this typed answer.',
      onAccept,
    });

    await act(async () => {
      findByLabel(tree.root, 'Close voice answer')?.props?.onPress?.();
    });

    expect(onAccept).not.toHaveBeenCalled();
    expect(flattenText(tree.root)).not.toContain('Keep this typed answer.');
  });

  it('shows the full over-limit transcript and disables acceptance', async () => {
    const onAccept = jest.fn();
    const overLimit = `${'I want a quieter morning. '.repeat(120)}`;
    const tree = await renderSheet({
      demoMode: true,
      initialDemoPhase: 'transcript',
      demoTranscript: overLimit,
      onAccept,
    });

    const text = flattenText(tree.root);
    const input = tree.root.findAllByType(TextInput)[0];
    expect(input.props.value).toBe(overLimit);
    expect(text).toContain(`${overLimit.length} / 2000`);
    expect(text).toContain('2000-character limit');

    const useButton = findByLabel(tree.root, 'Use this');
    expect(useButton?.props?.disabled).toBe(true);
    expect(useButton?.props?.accessibilityState).toMatchObject({ disabled: true });

    await act(async () => {
      useButton?.props?.onPress?.();
    });
    expect(onAccept).not.toHaveBeenCalled();
  });

  it('keeps typing available after microphone permission is denied', async () => {
    mockRequestPermissions.mockResolvedValueOnce({ granted: false });
    const onAccept = jest.fn();
    const tree = await renderSheet({ onAccept });

    await act(async () => {
      findByLabel(tree.root, 'Start recording your answer')?.props?.onPress?.();
      await Promise.resolve();
    });

    expect(flattenText(tree.root)).toContain('Microphone access is off');
    expect(flattenText(tree.root)).toContain('or type.');
    // Only Settings can turn it back on, and nothing was recorded.
    expect(flattenText(tree.root)).toContain('Open Settings');
    expect(flattenText(tree.root)).not.toContain('Discard recording');
    expect(onAccept).not.toHaveBeenCalled();
    expect(mockTranscribe).not.toHaveBeenCalled();
  });

  it('keeps the local recording after a failed transcription so retry can run again', async () => {
    mockTranscribe
      .mockRejectedValueOnce(Object.assign(new Error('Try later.'), { code: 'RATE_LIMITED' }))
      .mockResolvedValueOnce('Recovered transcript.');
    const onAccept = jest.fn();
    const tree = await renderSheet({ onAccept });

    await act(async () => {
      findByLabel(tree.root, 'Start recording your answer')?.props?.onPress?.();
      await Promise.resolve();
    });
    await act(async () => {
      findByLabel(tree.root, 'Stop and review recording')?.props?.onPress?.();
      await Promise.resolve();
    });
    await act(async () => {
      findByLabel(tree.root, 'Transcribe recording')?.props?.onPress?.();
      await Promise.resolve();
    });

    expect(flattenText(tree.root)).toContain('Couldn’t transcribe');
    expect(mockDeleteAudio).not.toHaveBeenCalled();

    await act(async () => {
      findByLabel(tree.root, 'Try again')?.props?.onPress?.();
    });
    await act(async () => {
      findByLabel(tree.root, 'Transcribe recording')?.props?.onPress?.();
      await Promise.resolve();
    });

    expect(mockTranscribe).toHaveBeenCalledTimes(2);
    expect(tree.root.findAllByType(TextInput)[0].props.value).toBe('Recovered transcript.');
    expect(onAccept).not.toHaveBeenCalled();
  });

  it('stops recording and releases the microphone when closed', async () => {
    const onClose = jest.fn();
    const tree = await renderSheet({ autoStart: true, onClose });
    await act(async () => {
      await findByLabel(tree.root, 'Close voice answer')?.props?.onPress?.();
    });
    expect(mockRecorder.stop).toHaveBeenCalledTimes(1);
    expect(mockRecordingLease.release).toHaveBeenCalled();
    expect(mockDeleteAudio).toHaveBeenCalledWith('file:///about-me.m4a');
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(mockTranscribe).not.toHaveBeenCalled();
  });

  it('stops an in-progress recording when the app is backgrounded', async () => {
    const tree = await renderSheet();

    await act(async () => {
      findByLabel(tree.root, 'Start recording your answer')?.props?.onPress?.();
      await Promise.resolve();
    });
    mockRecorder.isRecording = true;

    await act(async () => {
      mockAppStateListeners.forEach((listener) => listener('background'));
      await Promise.resolve();
    });

    expect(mockRecorder.stop).toHaveBeenCalled();
    expect(findByLabel(tree.root, 'Transcribe recording')).toBeTruthy();
  });

  it.each(['review', 'discard'] as const)('does not revive a consumed recording after %s and background', async (action) => {
    const tree = await renderSheet({ autoStart: true });
    await act(async () => { await findByLabel(tree.root, 'Stop and review recording')?.props?.onPress?.(); });
    if (action === 'discard') {
      await act(async () => { await findByLabel(tree.root, 'Discard recording')?.props?.onPress?.(); });
    }
    mockPlayer.replace.mockClear();
    mockRecorder.stop.mockClear();
    await act(async () => { mockAppStateListeners.forEach((listener) => listener('background')); await Promise.resolve(); });
    expect(mockPlayer.replace).not.toHaveBeenCalled();
    expect(mockRecorder.stop).not.toHaveBeenCalled();
    if (action === 'discard') expect(findByLabel(tree.root, 'Start recording your answer')).toBeTruthy();
  });

  it('offers review when native capture has paused before the JS interruption event', async () => {
    const tree = await renderSheet({ autoStart: true });
    expect(mockRecorder.record).toHaveBeenCalled();
    mockRecorder.isRecording = false;
    await act(async () => { mockRecordingInvalidated?.(); await Promise.resolve(); });
    expect(mockRecorder.stop).toHaveBeenCalled();
    expect(mockPlayer.replace).toHaveBeenCalledWith('file:///about-me.m4a');
    expect(findByLabel(tree.root, 'Transcribe recording')).toBeTruthy();
    expect(mockRecordingLease.release).toHaveBeenCalled();
  });

  it('configures and holds voice review ownership before playback' , async () => {
    const tree = await renderSheet();
    await act(async () => {
      findByLabel(tree.root, 'Start recording your answer')?.props?.onPress?.();
      await Promise.resolve();
    });
    await act(async () => {
      findByLabel(tree.root, 'Stop and review recording')?.props?.onPress?.();
      await Promise.resolve();
    });
    await act(async () => {
      findByLabel(tree.root, 'Play recording')?.props?.onPress?.();
      await Promise.resolve();
    });

    expect(mockReviewLease.configure).toHaveBeenCalledTimes(1);
    expect(mockPlayer.play).toHaveBeenCalledTimes(1);
    expect(mockReviewLease.release).not.toHaveBeenCalled();
  });

  it('releases review ownership and shows the existing error state when playback setup fails', async () => {
    mockReviewLease.configure.mockRejectedValueOnce(new Error('mode failed'));
    const tree = await renderSheet();
    await act(async () => {
      findByLabel(tree.root, 'Start recording your answer')?.props?.onPress?.();
      await Promise.resolve();
    });
    await act(async () => {
      findByLabel(tree.root, 'Stop and review recording')?.props?.onPress?.();
      await Promise.resolve();
    });
    await act(async () => {
      findByLabel(tree.root, 'Play recording')?.props?.onPress?.();
      await Promise.resolve();
    });

    expect(mockReviewLease.release).toHaveBeenCalledTimes(1);
    expect(mockPlayer.play).not.toHaveBeenCalled();
    expect(flattenText(tree.root)).toContain('Recording interrupted');
    expect(flattenText(tree.root)).toContain('Your recording is safe.');
  });

  it('ignores a stale transcription after the sheet is closed', async () => {
    let resolveTranscribe!: (value: string) => void;
    mockTranscribe.mockImplementationOnce(() => new Promise((resolve) => { resolveTranscribe = resolve; }));
    const onAccept = jest.fn();
    const onClose = jest.fn();
    const tree = await renderSheet({ onAccept, onClose });

    await act(async () => {
      findByLabel(tree.root, 'Start recording your answer')?.props?.onPress?.();
      await Promise.resolve();
    });
    await act(async () => {
      findByLabel(tree.root, 'Stop and review recording')?.props?.onPress?.();
      await Promise.resolve();
    });
    await act(async () => {
      findByLabel(tree.root, 'Transcribe recording')?.props?.onPress?.();
    });

    await act(async () => {
      findByLabel(tree.root, 'Close voice answer')?.props?.onPress?.();
      await Promise.resolve();
    });

    await act(async () => {
      resolveTranscribe('Late transcript that must not be used.');
      await Promise.resolve();
    });

    expect(onAccept).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
    expect(flattenText(tree.root)).not.toContain('Late transcript that must not be used.');
  });

  it('does not accept whitespace-only reviewed text', async () => {
    const onAccept = jest.fn();
    const tree = await renderSheet({
      demoMode: true,
      initialDemoPhase: 'transcript',
      demoTranscript: '   ',
      onAccept,
    });

    const input = tree.root.findAllByType(TextInput)[0];
    expect(input).toBeTruthy();

    const useButton = findByLabel(tree.root, 'Use this');
    expect(useButton?.props?.disabled).toBe(true);

    await act(async () => {
      useButton?.props?.onPress?.();
    });
    expect(onAccept).not.toHaveBeenCalled();
  });

});
