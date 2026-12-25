import React from 'react';
import { Alert } from 'react-native';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { AmbientMusicEntry } from '../AmbientMusicEntry';
import { AmbientSoundSheet } from '../AmbientSoundControls';
import {
  useAmbientAudioState,
  AMBIENT_AUDIO_INITIAL_STATE,
} from '@/lib/ambient-audio-state';
import {
  beginAmbientVoiceInterruption,
  endAmbientVoiceInterruption,
} from '@/lib/ambient-audio-coordination';
import {
  pauseAmbientSound,
  playAmbientSound,
  previewAmbientVolume,
  setAmbientShuffle,
  setAmbientTimer,
  setAmbientVolume,
} from '@/lib/ambient-audio';

const mockPlayerCame = jest.fn();
jest.mock('../AmbientPlaybackControls', () => ({
  AmbientPlaybackControls: () => {
    jest.requireActual<typeof import('react')>('react').useEffect(() => { mockPlayerCame(); }, []);
    return null;
  },
}));

// The real one looks for its native half as soon as it is imported.
jest.mock('react-native-gesture-handler', () => ({ GestureHandlerRootView: 'GestureRoot' }));

jest.mock('expo-router', () => ({ useIsFocused: () => true }));

const mockStopNarration = jest.fn();
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    __esModule: true,
    default: { View, createAnimatedComponent: (component: unknown) => component },
    useReducedMotion: () => false,
    useSharedValue: (value: unknown) => ({ value }),
    useAnimatedStyle: (factory: () => unknown) => {
      try {
        return factory();
      } catch {
        return {};
      }
    },
    withTiming: (value: unknown, _config?: unknown, callback?: (finished: boolean) => void) => {
      callback?.(true);
      return value;
    },
    withSpring: (value: unknown) => value,
    cancelAnimation: jest.fn(),
    runOnJS: (fn: (...args: unknown[]) => unknown) => fn,
    Easing: { bezier: () => (value: number) => value, out: (easing: unknown) => easing, in: (easing: unknown) => easing, inOut: (easing: unknown) => easing, cubic: (value: number) => value },
  };
});
jest.mock('@/hooks/useGlobalAudioPlayer', () => ({
  useGlobalAudioPlayer: () => ({ stopAudio: mockStopNarration }),
  invalidateNarrationAudioSession: jest.fn(),
}));
jest.mock('@/lib/ambient-audio', () => ({
  pauseAmbientSound: jest.fn(),
  playAmbientSound: jest.fn(),
  previewAmbientVolume: jest.fn(),
  setAmbientShuffle: jest.fn(),
  setAmbientTimer: jest.fn(),
  setAmbientVolume: jest.fn(),
  stopAmbientSound: jest.fn(),
}));
jest.mock('@/lib/mmkv-storage', () => ({
  mmkvStorage: {
    getItem: () => null,
    setItem: jest.fn(),
    removeItem: jest.fn(),
  },
}));
jest.mock('@/lib/ambient-audio-catalog', () => ({
  AMBIENT_TRACKS: [
    { id: 'river-thread', title: 'Still Waters', duration: 195, source: 1 },
    { id: 'silent-warmth', title: 'Under Your Wings', duration: 120, source: 2 },
  ],
  formatTrackDuration: (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`,
  isAmbientTrackId: (value: unknown) =>
    ['river-thread', 'silent-warmth'].includes(String(value)),
}));
jest.mock('@/lib/theme', () => ({
  useTheme: () => ({
    colors: {
      background: '#0a0a0a',
      backgroundElevated: '#141210',
      text: '#f5f0eb',
      textMuted: '#aaa',
      accent: '#c8a55c',
      border: '#333',
      borderFocused: '#444',
      borderStrong: '#555',
    },
  }),
}));
jest.mock('@react-native-community/slider', () => {
  const ReactLib = require('react') as typeof import('react');
  const { Pressable } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    __esModule: true,
    default: ({
      onValueChange,
      onSlidingComplete,
    }: {
      onValueChange?: (value: number) => void;
      onSlidingComplete?: (value: number) => void;
    }) =>
      ReactLib.createElement(
        ReactLib.Fragment,
        null,
        ReactLib.createElement(Pressable, {
          testID: 'ambient-volume-drag',
          onPress: () => onValueChange?.(0.4),
        }),
        ReactLib.createElement(Pressable, {
          testID: 'ambient-volume-commit',
          onPress: () => onSlidingComplete?.(0.4),
        }),
      ),
  };
});
jest.mock('@/components/icons', () => {
  const View = jest.requireActual<typeof import('react-native')>('react-native').View;
  return {
    CaretLeftIcon: View,
    CaretRightIcon: View,
    CheckIcon: View,
    ClockIcon: View,
    MusicNotesIcon: View,
    PauseIcon: View,
    PlayIcon: View,
    ShuffleIcon: View,
    SpeakerHighIcon: View,
    SkipBackIcon: View,
    SkipForwardIcon: View,
  };
});
jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 40, bottom: 20, left: 0, right: 0 }),
}));

describe('native sound controls', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useAmbientAudioState.setState({
      ...AMBIENT_AUDIO_INITIAL_STATE,
      selectedTrackId: 'river-thread',
    });
    endAmbientVoiceInterruption();
  });

  it('offers music from the top entry without starting playback', () => {
    render(<AmbientMusicEntry />);
    expect(playAmbientSound).not.toHaveBeenCalled();
    fireEvent.press(screen.getByLabelText('Open music and timer'));
    expect(playAmbientSound).not.toHaveBeenCalled();
  });

  it('keeps the same player from one song to the next, so its strings can turn into the new ones', () => {
    useAmbientAudioState.setState({ status: 'playing' });
    render(<AmbientSoundSheet visible onClose={jest.fn()} />);
    act(() => useAmbientAudioState.setState({ selectedTrackId: 'silent-warmth' }));
    expect(mockPlayerCame).toHaveBeenCalledTimes(1);
  });

  it.each([false, true])('has a root for its gestures, in a window of its own or not (contained: %s)', (contained) => {
    render(<AmbientSoundSheet visible contained={contained} onClose={jest.fn()} />);
    expect(screen.UNSAFE_getAllByType('GestureRoot' as never)).toHaveLength(1);
  });

  it('stops narration before a deliberate sound choice', () => {
    render(<AmbientSoundSheet visible onClose={jest.fn()} />);
    fireEvent.press(screen.getByLabelText('Play Still Waters'));
    expect(mockStopNarration).toHaveBeenCalledTimes(1);
    expect(playAmbientSound).toHaveBeenCalledWith('river-thread');
  });

  it('pauses the selected track without starting another audio session', () => {
    useAmbientAudioState.setState({
      hasUsed: true,
      selectedTrackId: 'river-thread',
      status: 'playing',
    });
    render(<AmbientSoundSheet visible onClose={jest.fn()} />);
    fireEvent.press(screen.getByLabelText('Pause Still Waters'));
    expect(pauseAmbientSound).toHaveBeenCalledTimes(1);
    expect(playAmbientSound).not.toHaveBeenCalled();
  });

  it('keeps recording ownership when someone attempts playback', () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    beginAmbientVoiceInterruption();
    render(<AmbientSoundSheet visible onClose={jest.fn()} />);
    fireEvent.press(screen.getByLabelText('Play Under Your Wings'));
    expect(alert).toHaveBeenCalledWith('Recording in progress', expect.any(String));
    expect(playAmbientSound).not.toHaveBeenCalled();
    alert.mockRestore();
  });

  it('toggles shuffle from the sounds sheet', () => {
    render(<AmbientSoundSheet visible onClose={jest.fn()} />);
    fireEvent.press(screen.getByLabelText('Shuffle'));
    expect(setAmbientShuffle).toHaveBeenCalledWith(true);
  });

  it('starts the chosen timer from the timer panel', () => {
    render(<AmbientSoundSheet visible onClose={jest.fn()} />);
    fireEvent.press(screen.getByLabelText('Timer. Off'));
    fireEvent.press(screen.getByLabelText('30 minutes'));
    fireEvent.press(screen.getByText('Start 30-minute timer'));
    expect(setAmbientTimer).toHaveBeenCalledWith(30);
  });

  it('says whether a timer runs, and offers one way to finish', () => {
    render(<AmbientSoundSheet visible initialPanel="timer" onClose={jest.fn()} />);
    expect(screen.getByText('Music stops when the timer ends.')).toBeTruthy();
    expect(screen.queryByText('Done')).toBeNull();
    act(() => useAmbientAudioState.setState({ timerStatus: 'running', remainingSeconds: 600 }));
    expect(screen.queryByText('Music stops when the timer ends.')).toBeNull();
    expect(screen.getByText('Restart for 15 minutes')).toBeTruthy();
    expect(screen.getByText('Stop')).toBeTruthy();
  });

  it.each([['sounds', 'Music'], ['timer', 'Timer']] as const)('names the %s panel', (panel, title) => {
    render(<AmbientSoundSheet visible initialPanel={panel} onClose={jest.fn()} />);
    expect(screen.getByText(title).props.accessibilityRole).toBe('header');
  });

  it('dismisses through the native sheet close path', async () => {
    const close = jest.fn();
    render(<AmbientSoundSheet visible onClose={close} />);
    fireEvent.press(screen.getByText('Done'));
    await waitFor(() => expect(close).toHaveBeenCalledTimes(1));
  });

  it('reserves the floating timer slot before a countdown starts', () => {
    render(<AmbientMusicEntry placement="floating" />);
    expect(screen.getByTestId('ambient-timer-countdown-slot')).toHaveTextContent('30:00');
    expect(screen.getByLabelText('Set a timer')).toBeTruthy();
  });

  it('keeps a header to one control until a timer runs', () => {
    render(<AmbientMusicEntry />);
    expect(screen.queryByTestId('ambient-timer-open')).toBeNull();
    expect(screen.getByLabelText('Open music and timer')).toBeTruthy();
    act(() => useAmbientAudioState.setState({ timerStatus: 'running', remainingSeconds: 600 }));
    expect(screen.getByLabelText('10:00 remaining. Change timer')).toBeTruthy();
  });

  it('keeps a local volume draft until the slider settles', () => {
    render(<AmbientSoundSheet visible onClose={jest.fn()} />);
    fireEvent.press(screen.getByTestId('ambient-volume-drag'));
    expect(previewAmbientVolume).toHaveBeenCalledWith(0.4);
    expect(setAmbientVolume).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('ambient-volume-commit'));
    expect(setAmbientVolume).toHaveBeenCalledWith(0.4);
  });

  it('restores the saved volume when a drag ends by closing the sheet', () => {
    const savedVolume = useAmbientAudioState.getState().volume;
    const { unmount } = render(<AmbientSoundSheet visible onClose={jest.fn()} />);
    fireEvent.press(screen.getByTestId('ambient-volume-drag'));
    unmount();
    expect(previewAmbientVolume).toHaveBeenLastCalledWith(savedVolume);
    expect(setAmbientVolume).not.toHaveBeenCalled();
  });
});
