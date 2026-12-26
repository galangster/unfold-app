import { useTodayTour } from '@/lib/today-tour';
import React from 'react';
import { StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AmbientSoundOverlay } from '../AmbientSoundOverlay';
import { FeatureAnnouncement } from '../FeatureAnnouncement';
import { canAnnounceFeatures, listPendingAnnouncementPages } from '@/lib/feature-announcements';
import {
  AMBIENT_AUDIO_INITIAL_STATE,
  useAmbientAudioState,
} from '@/lib/ambient-audio-state';
import { useAmbientSoundChrome } from '@/lib/ambient-sound-chrome';
import { interruptAmbientSound, letAmbientSoundSleep, setAmbientTimer, stopAmbientSound } from '@/lib/ambient-audio';

jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { __esModule: true, default: { View }, Easing: new Proxy({}, { get: () => () => (t: number) => t }), useAnimatedStyle: (make: () => object) => make(), withTiming: (to: number) => to };
});
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: false }) }));
const mockRouter = { push: jest.fn() };
let mockWelcomeWaits = false;
jest.mock('@/lib/whats-new', () => ({ isWelcomeWaiting: () => mockWelcomeWaits }));
jest.mock('expo-router', () => ({
  usePathname: () => '/',
  useRouter: () => mockRouter,
}));
jest.mock('@/hooks/useAmbientSoundVisibility', () => ({
  useAmbientSoundVisibility: () => ({
    headerVisible: false,
    playerVisible: false,
    todayHome: false,
    inTabs: true,
    keyboardVisible: false,
    appActive: true,
  }),
}));
jest.mock('@/lib/ambient-audio-feature', () => ({
  isAmbientAudioEnabled: () => true,
}));
jest.mock('@/lib/ambient-audio', () => ({
  initializeAmbientAudio: () => () => undefined,
  interruptAmbientSound: jest.fn(),
  letAmbientSoundSleep: jest.fn(),
  setAmbientPlaybackGuard: jest.fn(),
  setAmbientTimer: jest.fn(),
  stopAmbientSound: jest.fn(),
}));
let mockRegisteredLifecycle: {
  interrupt: (reason: string) => void;
  stop: () => void | Promise<void>;
  finish?: () => void | Promise<void>;
  sleep?: (minutes: number) => void;
} | null = null;
jest.mock('@/lib/ambient-audio-coordination', () => ({
  canStartAmbientPlayback: () => true,
  isAmbientVoiceActive: () => false,
  registerAmbientLifecycle: (next: NonNullable<typeof mockRegisteredLifecycle>) => {
    mockRegisteredLifecycle = next;
    return () => {
      if (mockRegisteredLifecycle === next) mockRegisteredLifecycle = null;
    };
  },
  subscribeAmbientVoiceActivity: () => () => undefined,
}));
jest.mock('@/lib/feature-announcements', () => ({
  hasSeenAnnouncement: () => true,
  recordAnnouncement: jest.fn(),
  listPendingAnnouncementPages: jest.fn(() => []),
  canAnnounceFeatures: jest.fn(() => false),
  dismissAnnouncementPages: jest.fn(),
}));
jest.mock('@/lib/qa-tools', () => ({ isQaToolsEnabled: () => false }));
let mockHasSeenHomeTooltips = true;
let mockReadAloud = 'idle';
jest.mock('@/lib/listening/player', () => ({ useListening: (pick: (voice: { status: string }) => unknown) => pick({ status: mockReadAloud }) }));
jest.mock('@/lib/store', () => ({
  useUnfoldStore: (select: (state: { hasSeenHomeTooltips: boolean }) => unknown) =>
    select({ hasSeenHomeTooltips: mockHasSeenHomeTooltips }),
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
jest.mock('@/lib/mmkv-storage', () => ({
  mmkvStorage: {
    getItem: () => null,
    setItem: jest.fn(),
    removeItem: jest.fn(),
  },
}));
jest.mock('../AmbientSoundControls', () => ({
  AmbientMusicEntry: () => null,
  AmbientSoundSheet: () => null,
}));
jest.mock('../AmbientSoundPlayer', () => ({
  AmbientSoundPlayer: () => null,
}));
jest.mock('../FeatureAnnouncement', () => ({
  FeatureAnnouncement: jest.fn(() => null),
}));
jest.mock('@/components/icons', () => {
  const View = jest.requireActual<typeof import('react-native')>('react-native').View;
  return { XIcon: View };
});
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => mockInsets,
}));
let mockInsets = { top: 40, bottom: 34, left: 0, right: 0 };
let mockWindow = { width: 390, height: 844 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ ...mockWindow, scale: 3, fontScale: 1 }),
}));

describe('ambient overlay timer notice', () => {
  beforeEach(() => {
    mockInsets = { top: 40, bottom: 34, left: 0, right: 0 };
    mockWindow = { width: 390, height: 844 };
    mockHasSeenHomeTooltips = true;
    mockWelcomeWaits = false;
    mockRouter.push.mockClear();
    jest.mocked(listPendingAnnouncementPages).mockReturnValue([]);
    jest.mocked(canAnnounceFeatures).mockReturnValue(false);
    useAmbientAudioState.setState({
      ...AMBIENT_AUDIO_INITIAL_STATE,
      selectedTrackId: 'river-thread',
    });
    useAmbientSoundChrome.setState({
      sheet: null,
      returnFocusRef: null,
      todayReadingAvailable: false,
      playerDockHeight: 0,
    });
    mockRegisteredLifecycle = null;
    (setAmbientTimer as jest.Mock).mockImplementation((minutes: number) => {
      if (minutes === 0) {
        useAmbientAudioState.setState({
          timerMinutes: 0,
          timerStatus: 'idle',
          remainingSeconds: 0,
          deadline: null,
        });
      }
    });
  });

  it('places the ended-timer notice in the bottom dock and clears reserved height', () => {
    useAmbientAudioState.setState({ timerStatus: 'ended' });
    render(<AmbientSoundOverlay />);

    expect(screen.getByTestId('ambient-bottom-dock')).toBeTruthy();
    const notice = screen.getByTestId('ambient-ended-timer-notice');
    expect(notice).toBeTruthy();

    fireEvent(notice, 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 320, height: 64 } },
    });
    expect(useAmbientSoundChrome.getState().playerDockHeight).toBe(64);

    fireEvent.press(screen.getByLabelText('Dismiss timer notice'));
    expect(setAmbientTimer).toHaveBeenCalledWith(0);
    expect(screen.queryByTestId('ambient-ended-timer-notice')).toBeNull();
    expect(useAmbientSoundChrome.getState().playerDockHeight).toBe(0);
  });

  it('shows nothing at the foot of the dark page after goodnight, and keeps its place', () => {
    useAmbientAudioState.setState({ timerStatus: 'ended' });
    render(<AmbientSoundOverlay />);
    mockRegisteredLifecycle?.sleep?.(15);
    expect(letAmbientSoundSleep).toHaveBeenCalledWith(15);
    act(() => useAmbientSoundChrome.getState().setAsleep(true));
    expect(screen.queryByTestId('ambient-bottom-dock')).toBeNull();
    expect(screen.getByTestId('ambient-bottom-dock', { includeHiddenElements: true }).props.pointerEvents).toBe('none');
    act(() => useAmbientSoundChrome.getState().setAsleep(false));
    expect(screen.getByTestId('ambient-bottom-dock')).toBeTruthy();
  });

  it('centers the bottom dock between asymmetric side insets', () => {
    // Outer folding display: a side rail inset on one edge only.
    mockWindow = { width: 466, height: 678 };
    mockInsets = { top: 40, bottom: 34, left: 80, right: 0 };
    useAmbientAudioState.setState({ timerStatus: 'ended' });
    render(<AmbientSoundOverlay />);

    const { left, width } = StyleSheet.flatten(screen.getByTestId('ambient-bottom-dock').props.style);
    expect(left).toBeGreaterThanOrEqual(80);
    expect(left - 80).toBeCloseTo(466 - (left + width));
  });

  it('keeps the bottom dock off the window midline in a paired window', () => {
    mockWindow = { width: 951, height: 669 };
    useAmbientAudioState.setState({ timerStatus: 'ended' });
    render(<AmbientSoundOverlay />);

    const { left, width } = StyleSheet.flatten(screen.getByTestId('ambient-bottom-dock').props.style);
    const midline = 951 / 2;
    expect(left > midline || left + width < midline).toBe(true);
  });

  it('yields the ambient session when a reflection ends so a completion cue can play', () => {
    render(<AmbientSoundOverlay />);
    expect(mockRegisteredLifecycle?.finish).toBe(interruptAmbientSound);
    mockRegisteredLifecycle?.finish?.();
    expect(interruptAmbientSound).toHaveBeenCalledTimes(1);
    expect(stopAmbientSound).not.toHaveBeenCalled();
  });

  it('opens the welcome once, before the pop-up and without a reading today', () => {
    mockWelcomeWaits = true;
    jest.mocked(listPendingAnnouncementPages).mockReturnValue([{ id: 'later-v1', title: 'Later', body: 'Later.' }]);
    jest.mocked(canAnnounceFeatures).mockImplementation((input) => input.todayReadingAvailable && input.pendingCount > 0);
    const { rerender } = render(<AmbientSoundOverlay />);
    expect(mockRouter.push).toHaveBeenCalledWith('/whats-new');

    // Left without a record, it still waits for the next visit.
    act(() => useAmbientAudioState.setState({ timerStatus: 'running' }));
    act(() => useAmbientAudioState.setState({ timerStatus: 'idle' }));
    rerender(<AmbientSoundOverlay />);
    expect(mockRouter.push).toHaveBeenCalledTimes(1);
    expect(jest.mocked(FeatureAnnouncement).mock.calls.every(([props]) => !props.visible)).toBe(true);
  });

  it('keeps the welcome back while Today is not free for it', () => {
    mockWelcomeWaits = true;
    render(<AmbientSoundOverlay />);
    expect(mockRouter.push).not.toHaveBeenCalled();
  });

  it('keeps the welcome back while a reading is read aloud', () => {
    mockWelcomeWaits = true;
    mockReadAloud = 'playing';
    jest.mocked(canAnnounceFeatures).mockImplementation((input) => input.soundOff);
    const { rerender } = render(<AmbientSoundOverlay />);
    expect(mockRouter.push).not.toHaveBeenCalled();
    mockReadAloud = 'idle';
    rerender(<AmbientSoundOverlay />);
    expect(mockRouter.push).toHaveBeenCalledWith('/whats-new');
  });

  it('does not reopen this visit when announcement history cannot persist', () => {
    jest.mocked(listPendingAnnouncementPages).mockReturnValue([
      { id: 'bookshelf-v1', title: 'Bookshelf', body: 'Your readings.' },
    ]);
    jest.mocked(canAnnounceFeatures).mockImplementation((input) => input.pendingCount > 0);
    render(<AmbientSoundOverlay />);
    const current = () => jest.mocked(FeatureAnnouncement).mock.calls.at(-1)![0];
    expect(current().visible).toBe(true);
    act(() => current().onClose());
    expect(current().visible).toBe(false);
  });

  it('keeps what is new closed until the reader has finished the Today tour', () => {
    jest.mocked(listPendingAnnouncementPages).mockReturnValue([
      { id: 'companion-v1', title: 'Companion', body: 'Meet your Companion.' },
    ]);
    jest.mocked(canAnnounceFeatures).mockImplementation((input) => input.hasSeenTodayTour && input.pendingCount > 0);
    const current = () => jest.mocked(FeatureAnnouncement).mock.calls.at(-1)![0];

    mockHasSeenHomeTooltips = false;
    const view = render(<AmbientSoundOverlay />);
    expect(jest.mocked(canAnnounceFeatures).mock.calls.at(-1)![0].hasSeenTodayTour).toBe(false);
    expect(current().visible).toBe(false);
    view.unmount();

    mockHasSeenHomeTooltips = true;
    render(<AmbientSoundOverlay />);
    expect(jest.mocked(canAnnounceFeatures).mock.calls.at(-1)![0].hasSeenTodayTour).toBe(true);
    expect(current().visible).toBe(true);
  });

  it('waits for the last light of the tour, though the tour already counts as seen', () => {
    jest.mocked(listPendingAnnouncementPages).mockReturnValue([
      { id: 'companion-v1', title: 'Companion', body: 'Meet your Companion.' },
    ]);
    jest.mocked(canAnnounceFeatures).mockImplementation((input) => input.hasSeenTodayTour && input.pendingCount > 0);
    const current = () => jest.mocked(FeatureAnnouncement).mock.calls.at(-1)![0];
    useTodayTour.getState().start('today');
    render(<AmbientSoundOverlay />);
    expect(current().visible).toBe(false);
    act(() => useTodayTour.getState().stop('today'));
    expect(current().visible).toBe(true);
  });
});
