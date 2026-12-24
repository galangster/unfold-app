import React from 'react';
import * as ReactNative from 'react-native';
import { cssInterop } from 'react-native-css-interop';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import FeelingsScreen from '@/app/feelings';
import { addFeeling, FEELINGS, sayFeeling } from '@/constants/feelings';
import { referenceToRoute } from '@/lib/bible-constants';

const mockClose = jest.fn();
const mockScrollTo = jest.fn();
const mockStartNewSeries = jest.fn();
const mockUseStartNewSeries = jest.fn((..._args: unknown[]) => mockStartNewSeries);
const mockReplace = jest.fn();
const mockDismissTo = jest.fn();
let mockWayBack: { kind: string; title: string; href: unknown } | null;
let mockParams: { feeling?: string | string[] };

jest.mock('expo-router', () => ({ useLocalSearchParams: () => mockParams, useRouter: () => ({ replace: mockReplace, dismissTo: mockDismissTo }) }));
jest.mock('@/hooks/useGuardedBack', () => ({ useGuardedBack: () => mockClose }));
jest.mock('@/hooks/useStartNewSeries', () => ({ useStartNewSeries: (...args: unknown[]) => mockUseStartNewSeries(...args) }));
jest.mock('@/hooks/useWayBack', () => ({ useWayBack: () => mockWayBack }));
jest.mock('@/hooks/useCreationGate', () => ({
  useCreationGate: () => ({ gate: () => true, showExclusiveOffer: false, dismissOffer: jest.fn(), handleOfferVerifiedExit: jest.fn() }),
}));
jest.mock('@/components/ExclusiveOfferSheet', () => ({ ExclusiveOfferSheet: () => null }));
// The real Button, without the barrel's sheet and gesture imports.
jest.mock('@/components/ui', () => ({ Button: jest.requireActual('@/components/ui/Button').Button }));
jest.mock('@/components/icons', () => ({ ArrowClockwiseIcon: () => null, BookOpenIcon: () => null, CaretLeftIcon: () => null, XIcon: () => null }));
jest.mock('@/lib/theme', () => ({
  useTheme: () => ({ colors: jest.requireActual('@/constants/colors').DarkColors, isDark: true }),
}));
jest.mock('@/lib/useReadingFont', () => ({ useReadingFont: () => ({ body: 'SourceSerifPro_400Regular' }) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: { Light: 'light' },
  impactAsync: jest.fn(),
  selectionAsync: jest.fn(),
}));
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  const builder: Record<string, unknown> = {};
  for (const method of ['delay', 'duration', 'easing', 'reduceMotion', 'withInitialValues']) builder[method] = () => builder;
  return {
    __esModule: true,
    default: { View },
    FadeIn: builder,
    FadeInDown: builder,
    FadeOut: builder,
    ReduceMotion: { System: 'system' },
    Easing: { bezier: () => (value: number) => value, cubic: 'cubic', in: (e: unknown) => e, inOut: (e: unknown) => e, out: (e: unknown) => e },
  };
});

// On device React Native 0.86's ScrollView is a function component behind
// NativeWind's interop; the preset mock is a class. This stand-in sits behind
// the interop, as on device, and records scrollTo.
jest.mock('react-native/Libraries/Components/ScrollView/ScrollView', () => {
  const { createElement, useImperativeHandle } = jest.requireActual('react');
  function ScrollView({ ref, children }: { ref?: unknown; children?: unknown }) {
    useImperativeHandle(ref, () => ({ scrollTo: mockScrollTo }));
    return createElement('RCTScrollView', null, children);
  }
  return { __esModule: true, default: ScrollView };
});
cssInterop(ReactNative.ScrollView, { className: 'style' });

const pressButton = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));
const expectList = () => expect(screen.getByRole('header', { name: 'How are you?' })).toBeTruthy();

describe('feelings screen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockParams = {};
    mockWayBack = null;
  });

  it('asks how you are and offers all twelve words as buttons', () => {
    render(<FeelingsScreen />);
    expectList();
    expect(screen.getByText('How are you?')).toBeTruthy();
    for (const feeling of FEELINGS) expect(screen.getByRole('button', { name: feeling.word })).toBeTruthy();
  });

  it('answers Weary with its label, Matthew 11:28, and the series button', () => {
    render(<FeelingsScreen />);
    pressButton('Weary');
    expect(screen.getByText('For the weary')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Weary' })).toBeTruthy();
    expect(screen.getByText(/^28 Come to Me, all you who are weary and burdened, and I will give you rest\.$/)).toBeTruthy();
    expect(screen.getByText('Matthew 11:28 · Berean Standard Bible')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Start a series on this' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Anxious' })).toBeNull();
  });

  it('cycles through the feeling\'s passages with Another passage', () => {
    render(<FeelingsScreen />);
    pressButton('Weary');
    expect(screen.getByText('Another passage 1/3')).toBeTruthy();

    pressButton('Another passage, 1 of 3');
    expect(screen.getByText(/He gives power to the faint and increases the strength of the weak\./)).toBeTruthy();
    expect(screen.getByText('Isaiah 40:29 · Berean Standard Bible')).toBeTruthy();
    expect(screen.getByText('Another passage 2/3')).toBeTruthy();

    pressButton('Another passage, 2 of 3');
    expect(screen.getByText('Psalm 116:7 · Berean Standard Bible')).toBeTruthy();
    pressButton('Another passage, 3 of 3');
    expect(screen.getByText('Matthew 11:28 · Berean Standard Bible')).toBeTruthy();
  });

  it('opens straight on the answer the feeling param names', () => {
    mockParams = { feeling: 'grieving' };
    render(<FeelingsScreen />);
    expect(screen.getByText('For the grieving')).toBeTruthy();
    // LORD keeps its letters while the last three are set as small capitals.
    expect(screen.getByText(/^18 The LORD is near to the brokenhearted; He saves the contrite in spirit\.$/)).toBeTruthy();
    expect(screen.getByText('Psalm 34:18 · Berean Standard Bible')).toBeTruthy();
  });

  it.each([['an unknown id', { feeling: 'overjoyed' }], ['no id', {}]])('opens on the list for %s', (_case, params) => {
    mockParams = params;
    render(<FeelingsScreen />);
    expectList();
    expect(screen.queryByText(/Berean Standard Bible/)).toBeNull();
  });

  it('returns to the list from All feelings', () => {
    render(<FeelingsScreen />);
    pressButton('Weary');
    pressButton('All feelings');
    expectList();
    expect(screen.queryByText('For the weary')).toBeNull();
    expect(screen.getByRole('button', { name: 'Weary' })).toBeTruthy();
  });

  it('opens each view at the top after a swap', () => {
    render(<FeelingsScreen />);
    pressButton('Weary');
    expect(mockScrollTo).toHaveBeenLastCalledWith({ y: 0, animated: false });
    pressButton('All feelings');
    expect(mockScrollTo).toHaveBeenCalledTimes(2);
  });

  it('trims a closing quote that opens in an earlier verse', () => {
    mockParams = { feeling: 'alone' };
    render(<FeelingsScreen />);
    expect(screen.getByText(/Do not be afraid or discouraged\.$/)).toBeTruthy();
  });

  it('closes through the guarded back from either state', () => {
    render(<FeelingsScreen />);
    pressButton('Close');
    pressButton('Weary');
    pressButton('Close');
    expect(mockClose).toHaveBeenCalledTimes(2);
  });

  it('starts a new series from the primary button', () => {
    render(<FeelingsScreen />);
    pressButton('Anxious');
    pressButton('Start a series on this');
    expect(mockStartNewSeries).toHaveBeenCalledTimes(1);
    expect(mockUseStartNewSeries.mock.lastCall?.[1]).toBe('anxious');
  });

  it('leads to the reading that waits before it offers a new series', () => {
    const href = { pathname: '/(tabs)/(today)/reading', params: { devotionalId: 'd', dayNumber: '4' } };
    mockWayBack = { kind: 'ready', title: 'Bread for today', href };
    render(<FeelingsScreen />);
    pressButton('Weary');
    expect(screen.queryByRole('button', { name: 'Start a series on this' })).toBeNull();
    pressButton('Open today’s reading');
    expect(mockDismissTo).toHaveBeenCalledWith(href);
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('lifts the curtain on a day the reader has not seen', () => {
    const href = { pathname: '/reveal', params: { devotionalId: 'd', dayNumber: '4' } };
    mockWayBack = { kind: 'ready', title: 'Bread for today', href };
    render(<FeelingsScreen />);
    pressButton('Weary');
    pressButton('Open today’s reading');
    expect(mockReplace).toHaveBeenCalledWith(href);
  });

  it('adds a picked word to what the reader has said, and drops an earlier one', () => {
    expect(addFeeling('', 'I’m feeling weary.')).toBe('I’m feeling weary.');
    const once = addFeeling('My mother is ill.', 'I’m feeling weary.');
    expect(once).toBe('My mother is ill.\n\nI’m feeling weary.');
    expect(addFeeling(once, 'I’m grieving.')).toBe('My mother is ill.\n\nI’m grieving.');
  });

  it.each(['ahead', 'next-series'])('offers a series when no reading is open yet (%s)', (kind) => {
    mockWayBack = { kind, title: 'New every morning', href: '/(tabs)/(today)' };
    render(<FeelingsScreen />);
    pressButton('Weary');
    expect(screen.getByRole('button', { name: 'Start a series on this' })).toBeTruthy();
  });

  it('opens the passage that is showing in the Bible', () => {
    render(<FeelingsScreen />);
    pressButton('Weary');
    pressButton('Another passage, 1 of 3');
    pressButton('Read it in the Bible');
    expect(mockDismissTo).toHaveBeenCalledWith({
      pathname: '/(tabs)/(bible)/reader',
      params: { bookId: '23', chapter: '40', verse: '29' },
    });
  });

  it('knows where every passage stands in the Bible', () => {
    for (const passage of FEELINGS.flatMap((feeling) => feeling.passages)) {
      expect(referenceToRoute(passage.reference)).toMatchObject({ verse: passage.verses[0].number });
    }
  });

  it('says a feeling as the reader would', () => {
    expect(FEELINGS.map(sayFeeling)).toEqual([
      'I’m feeling anxious.', 'I’m feeling weary.', 'I’m feeling alone.', 'I’m feeling grateful.',
      'I’m feeling afraid.', 'I’m grieving.', 'I’m feeling restless.', 'I’m feeling hopeful.',
      'I’m feeling angry.', 'I’m feeling uncertain.', 'I’m feeling ashamed.', 'I’m feeling joyful.',
    ]);
  });

  describe('VoiceOver focus', () => {
    let focus: jest.SpyInstance;
    // The event names the host instance, so a test can read which text took focus.
    const focusedText = (call: number) => (focus.mock.calls[call][0] as { props: { children: unknown } }).props.children;

    beforeEach(() => {
      jest.useFakeTimers();
      focus = jest.spyOn(ReactNative.AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => undefined);
    });

    afterEach(() => {
      jest.useRealTimers();
      jest.restoreAllMocks();
    });

    it.each([['the list', {}], ['an answer', { feeling: 'weary' }]])('leaves focus where it is when the screen opens on %s', (_view, params) => {
      mockParams = params;
      render(<FeelingsScreen />);
      act(() => jest.runOnlyPendingTimers());
      expect(focus).not.toHaveBeenCalled();
    });

    it('moves focus to the answer heading after a word, and to the prompt after All feelings', () => {
      render(<FeelingsScreen />);
      pressButton('Weary');
      act(() => jest.runOnlyPendingTimers());
      expect(focus).toHaveBeenCalledTimes(1);
      expect(focusedText(0)).toBe('Weary');

      pressButton('All feelings');
      act(() => jest.runOnlyPendingTimers());
      expect(focus).toHaveBeenCalledTimes(2);
      expect(focusedText(1)).toBe('How are you?');
    });
  });
});
