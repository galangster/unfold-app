import React from 'react';
import { Dimensions, Share } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

const mockStore = new Map<string, string>();
const mockReplace = jest.fn();
const mockPlay = { begin: jest.fn(), lift: jest.fn(), gone: jest.fn(), leave: jest.fn() };
let mockVerses: { verse: number; text: string }[] | undefined;
let mockParams: Record<string, string> = {};

jest.mock('react-native-reanimated', () => {
  const { View, Text } = require('react-native');
  const { useRef } = require('react');
  const anim: unknown = new Proxy(() => anim, { get: (_target, name) => (name === 'toJSON' ? undefined : anim) });
  return {
    __esModule: true,
    default: { View, Text, createAnimatedComponent: (component: unknown) => component },
    Easing: anim, FadeIn: anim, FadeInUp: anim, FadeOut: anim, Keyframe: function Keyframe() { return anim; },
    interpolate: (at: number, [from, to]: number[]) => Math.min(1, Math.max(0, (at - from) / (to - from))),
    interpolateColor: () => 'transparent',
    runOnJS: (work: unknown) => work,
    useAnimatedStyle: () => ({}),
    useDerivedValue: (read: () => unknown) => ({ get value() { return read(); } }),
    useSharedValue: (first: unknown) => useRef({ value: first }).current,
    withDelay: (_wait: number, value: unknown) => value,
    withTiming: (value: unknown) => value,
  };
});
// The gesture itself, with its handlers kept so a test can move the finger.
const mockPan: Record<string, (...args: unknown[]) => void> = {};
jest.mock('react-native-gesture-handler', () => {
  const pan: unknown = new Proxy({}, { get: (_target, name: string) => (value: unknown) => {
    if (typeof value === 'function') mockPan[name] = value as never;
    return pan;
  } });
  return { Gesture: { Pan: () => pan }, State: { CANCELLED: 'CANCELLED' }, GestureDetector: ({ children }: { children: React.ReactNode }) => children };
});
jest.mock('@/lib/haptics');
jest.mock('@/lib/dialog', () => ({ showDialog: jest.fn() }));
jest.mock('@/lib/pass-sound', () => ({ passSound: { begin: () => mockPlay.begin(), lift: () => mockPlay.lift(), gone: () => mockPlay.gone(), leave: (rings: boolean) => mockPlay.leave(rings) } }));
jest.mock('@/components/icons', () => new Proxy({}, { get: () => () => null }));
jest.mock('expo-router', () => ({ useRouter: () => ({ replace: mockReplace, canDismiss: () => false }), useLocalSearchParams: () => mockParams }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) }));
jest.mock('@/lib/mmkv-storage', () => ({ mmkvStorage: { getItem: (k: string) => mockStore.get(k) ?? null, setItem: (k: string, v: string) => { mockStore.set(k, v); } } }));
jest.mock('@/hooks/useBibleChapter', () => ({ useBibleChapter: () => ({ data: mockVerses, isError: false }) }));
jest.mock('@/hooks/useAccessibility', () => ({ ...jest.requireActual('@/hooks/useAccessibility'), useAccessibleAnimation: () => ({ reducedMotion: true }) }));
jest.mock('@/lib/store', () => ({ useUnfoldStore: (pick: (state: unknown) => unknown) => pick({ user: { name: 'Sam Rivera' } }) }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: jest.requireActual('@/constants/colors').DarkColors }), AlwaysDarkTheme: ({ children }: { children: React.ReactNode }) => children }));

import PassLightScreen from '@/app/pass-light';
import { PassLight } from '@/constants/light';
import { showDialog } from '@/lib/dialog';

const share = jest.spyOn(Share, 'share');
const send = async () => {
  fireEvent(screen.getByTestId('pass-light-hold'), 'accessibilityTap');
  await act(async () => { jest.runOnlyPendingTimers(); });
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockStore.clear();
  mockVerses = [{ verse: 17, text: 'The righteous cry out.' }, { verse: 18, text: 'The LORD is near to the brokenhearted.' }];
  mockParams = { bookId: '19', chapter: '34', verses: '18', text: 'The LORD is nigh.', translation: 'KJV' };
});
afterEach(() => jest.useRealTimers());

describe('sending a verse as a light', () => {
  it('sends only the link to the verse, signed with the first name', async () => {
    share.mockResolvedValue({ action: Share.sharedAction, activityType: 'com.apple.UIKit.activity.Message' });
    render(<PassLightScreen />);
    expect(screen.getByLabelText('The LORD is near to the brokenhearted.')).toBeTruthy();
    expect(screen.getByText('Psalm 34:18 BSB')).toBeTruthy();
    await send();
    expect(share.mock.calls).toEqual([[{ url: 'https://unfoldapp.co/v#psalms-34.18&from=Sam' }]]);
    expect(screen.getByText('It opens Psalm 34:18.')).toBeTruthy();
    expect(mockPlay.gone).toHaveBeenCalledTimes(1);
  });

  it('opens one share sheet when it is asked twice', async () => {
    share.mockReturnValue(new Promise(() => {}));
    render(<PassLightScreen />);
    const light = screen.getByTestId('pass-light-hold');
    act(() => {
      light.props.onAccessibilityTap();
      light.props.onAccessibilityTap();
    });
    await act(async () => { jest.runOnlyPendingTimers(); });
    expect(share).toHaveBeenCalledTimes(1);
  });

  it('leaves the name out, and remembers that', async () => {
    share.mockReturnValue(new Promise(() => {}));
    const { unmount } = render(<PassLightScreen />);
    fireEvent.press(screen.getByText('Leave my name out'));
    unmount();
    render(<PassLightScreen />);
    expect(screen.getByText('They see the verse, and not who sent it.')).toBeTruthy();
    await send();
    expect(share).toHaveBeenCalledWith({ url: 'https://unfoldapp.co/v#psalms-34.18' });
  });

  it('gives the words back when nothing was sent, and can send again', async () => {
    share.mockResolvedValue({ action: Share.dismissedAction });
    render(<PassLightScreen />);
    await send();
    expect(screen.queryByText('Done')).toBeNull();
    expect(mockPlay.gone).not.toHaveBeenCalled();
    await send();
    expect(share).toHaveBeenCalledTimes(2);
  });

  it('says so when the link was only copied', async () => {
    share.mockResolvedValue({ action: Share.sharedAction, activityType: 'com.apple.UIKit.activity.CopyToPasteboard' });
    render(<PassLightScreen />);
    await send();
    expect(screen.getByText('The link is copied.')).toBeTruthy();
  });

  it("goes out as a picture in the reader's own translation when asked, or when the verse is not in the BSB", () => {
    const card = { pathname: '/share-card', params: { text: 'The LORD is nigh.', reference: 'Psalm 34:18', translation: 'KJV', type: 'verse' } };
    const { unmount } = render(<PassLightScreen />);
    fireEvent.press(screen.getByText('Send a picture'));
    expect(mockReplace.mock.calls).toEqual([[card]]);
    unmount();
    mockVerses = [{ verse: 17, text: 'The righteous cry out.' }, { verse: 18, text: '' }];
    render(<PassLightScreen />);
    expect(mockReplace.mock.calls).toEqual([[card], [card]]);
  });

  describe('by hand', () => {
    const { height } = Dimensions.get('window');
    const way = height * (PassLight.rests - PassLight.lifted);
    const upTo = (taken: number) => -(PassLight.slack + (way - PassLight.slack) * taken);
    const lift = async (moves: number[], state: string, ended: boolean) => {
      act(() => {
        mockPan.onBegin();
        for (const translationY of moves) mockPan.onUpdate({ translationX: 0, translationY });
        mockPan.onFinalize({ state }, ended);
      });
      await act(async () => { jest.runOnlyPendingTimers(); });
    };
    it.each([
      ['let go with enough of the words in it', [upTo(PassLight.enough + 0.02)], 'END', true, 1],
      ['let go just before that', [upTo(PassLight.enough - 0.02)], 'END', true, 0],
      ['carried up and put back where it was', [upTo(0.9), -3], 'END', true, 0],
      ['touched by a finger that shook a little', [-3], 'END', true, 1],
      ['only touched, by a finger that never moved', [], 'FAILED', false, 1],
      ['touched when the phone takes the touch away', [], 'CANCELLED', false, 0],
      ['high up when the phone takes the touch away', [upTo(0.9)], 'CANCELLED', false, 0],
    ])('%s', async (_name, moves, state, ended, times) => {
      share.mockReturnValue(new Promise(() => {}));
      render(<PassLightScreen />);
      await lift(moves, state, ended);
      expect(share).toHaveBeenCalledTimes(times);
    });
  });

  it('still sends at a touch after the light was put back once', async () => {
    share.mockReturnValue(new Promise(() => {}));
    render(<PassLightScreen />);
    await act(async () => {
      mockPan.onBegin();
      mockPan.onUpdate({ translationX: 0, translationY: -60 });
      mockPan.onFinalize({ state: 'END' }, true);
      jest.runOnlyPendingTimers();
    });
    expect(share).not.toHaveBeenCalled();
    await act(async () => {
      mockPan.onBegin();
      mockPan.onFinalize({ state: 'FAILED' }, false);
      jest.runOnlyPendingTimers();
    });
    expect(share).toHaveBeenCalledTimes(1);
  });

  it('opens no share sheet over the page someone went back to while the light still rose', async () => {
    const { unmount } = render(<PassLightScreen />);
    fireEvent(screen.getByTestId('pass-light-hold'), 'accessibilityTap');
    unmount();
    await act(async () => { jest.runOnlyPendingTimers(); });
    expect(share).not.toHaveBeenCalled();
  });

  it('says so when the share sheet failed, and can send again', async () => {
    share.mockRejectedValueOnce(new Error('no sheet')).mockReturnValue(new Promise(() => {}));
    render(<PassLightScreen />);
    await send();
    expect(showDialog).toHaveBeenCalledWith('That didn’t share', 'Try again.');
    await send();
    expect(share).toHaveBeenCalledTimes(2);
  });

  it('says and plays nothing once the page was closed under the share sheet', async () => {
    let answer: (result: { action: 'sharedAction' }) => void = () => {};
    share.mockReturnValue(new Promise((done) => { answer = done; }));
    const { unmount } = render(<PassLightScreen />);
    await send();
    unmount();
    await act(async () => { answer({ action: 'sharedAction' }); });
    expect(mockPlay.leave).toHaveBeenCalledWith(false);
    expect(mockPlay.gone).not.toHaveBeenCalled();
  });

  it('waits while the chapter is still opening', async () => {
    mockVerses = undefined;
    render(<PassLightScreen />);
    await send();
    expect(share).not.toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
  });
});
