import React from 'react';
import type { ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';

const renderer = require('react-test-renderer');
const { act } = renderer;
const { StyleSheet } = require('react-native');

let mockLayout: object = {};
const mockSetAsleep = jest.fn();
const mockWords: { lights: { label: string; own?: boolean; title: string; words: string }[]; closingLine: string | null } = {
  lights: [
    { label: 'Gratitude', title: 'Gratitude', words: 'Thank you for this day.' },
    { label: 'Rest', title: 'Rest', words: 'Keep me through the night.' },
  ],
  closingLine: 'Amen.',
};

jest.mock('expo-router', () => ({
  useFocusEffect: (run: () => void) => require('react').useEffect(run, [run]),
  useLocalSearchParams: () => ({}),
  useRouter: () => ({ replace: jest.fn(), push: jest.fn() }),
}));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: 'SafeAreaView', useSafeAreaInsets: () => ({ top: 59, right: 0, bottom: 34, left: 0 }) }));
jest.mock('react-native-reanimated', () => {
  const chain: object = new Proxy({}, { get: () => () => chain });
  return {
    __esModule: true,
    default: { View: 'Animated.View', ScrollView: 'Animated.ScrollView' },
    FadeIn: chain,
    FadeInDown: chain,
    useSharedValue: (value: unknown) => require('react').useRef({ value }).current,
    useAnimatedStyle: (factory: () => unknown) => factory(),
    useAnimatedScrollHandler: (handlers: { onScroll: (event: unknown) => void }) => handlers.onScroll,
    withRepeat: (value: unknown) => value,
    withTiming: (value: unknown) => value,
    withDelay: (_delay: number, value: unknown) => value,
    interpolate: () => 0,
    Easing: { out: () => undefined, in: () => undefined, inOut: () => undefined, bezier: () => undefined, ease: undefined, cubic: undefined },
    useReducedMotion: () => true,
  };
});
jest.mock('@/hooks/useTonight', () => ({ useTonight: ({ evening, begins }: { evening: object; begins: boolean }) => ({ evening, begun: begins, words: mockWords, loading: false, verse: undefined, verseLoading: false }) }));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
}));
jest.mock('@/components/icons', () => new Proxy({}, { get: () => 'Icon' }));
jest.mock('@/components/ambient/AmbientMusicEntry', () => ({ AmbientMusicEntry: 'AmbientMusicEntry' }));
jest.mock('@/components/ambient/AmbientQuietEnding', () => ({ AmbientQuietEnding: 'AmbientQuietEnding' }));
jest.mock('@/lib/ambient-audio-coordination', () => ({ endAmbientReflection: jest.fn(), letAmbientSleep: jest.fn() }));
jest.mock('@/lib/ambient-audio-feature', () => ({ isAmbientAudioEnabled: () => false }));
jest.mock('@/lib/ambient-sound-chrome', () => ({ useAmbientPlayerScrollPadding: () => 100, useAmbientSoundChrome: { getState: () => ({ setAsleep: mockSetAsleep }) } }));
const mockPauseReading = jest.fn();
jest.mock('@/lib/listening/player', () => ({ pauseListening: () => mockPauseReading() }));
jest.mock('@/hooks/useAdaptiveLayout', () => ({ useAdaptiveLayout: () => mockLayout }));
jest.mock('@/hooks/useFloatingPlace', () => ({ useFloatingPlace: () => ({ left: 16, right: 16, bottom: 190 }) }));
jest.mock('@/lib/theme', () => ({
  useTheme: () => ({
    colors: {
      accent: '#C8A55C',
      background: '#111111',
      text: '#F6EFE3',
      textMuted: '#B8AA96',
      textSubtle: '#8D806D',
      border: '#3A3328',
    },
  }),
}));
jest.mock('@/hooks/useGuardedBack', () => ({ useGuardedBack: () => jest.fn() }));
// A test that needs a reader and a series puts them here and restores it after.
const mockStoreState: {
  user: object | null;
  devotionals: object[];
  currentDevotionalId: string | null;
  checkIns: object[];
  journalEntries: object[];
  ritualSessions: object;
  clearRitualSession: jest.Mock;
  addCheckIn: jest.Mock;
  markEveningWindDownCompleted: jest.Mock;
  beginRitualSession: jest.Mock;
} = {
  user: null,
  devotionals: [],
  currentDevotionalId: null,
  checkIns: [],
  journalEntries: [],
  ritualSessions: {},
  clearRitualSession: jest.fn(),
  addCheckIn: jest.fn(),
  markEveningWindDownCompleted: jest.fn(),
  beginRitualSession: jest.fn(),
};
jest.mock('@/lib/useReadingFont', () => ({ useReadingFont: () => ({ body: 'Body' }) }));
jest.mock('@/lib/store', () => {
  const useUnfoldStore = (selector: (s: typeof mockStoreState) => unknown) => selector(mockStoreState);
  useUnfoldStore.getState = () => mockStoreState;
  return { useUnfoldStore };
});
jest.mock('@/lib/evening-words', () => ({ eveningWords: jest.fn(), eveningVerse: jest.fn(), openPrayerOf: () => undefined }));
jest.mock('@/lib/journal-lock', () => ({ useJournalLock: () => false }));
let mockScreenReader = false;
jest.mock('@/hooks/useScreenReaderEnabled', () => ({ useScreenReaderEnabled: () => mockScreenReader }));
// Most of these tests are about the page that scrolls, which a phone that can't draw the sky also has.
let mockSky: object | null = null;
jest.mock('@/components/evening/kept-shader', () => ({ keptSkyEffect: () => mockSky }));
jest.mock('@/components/evening/KeptEvening', () => ({ KeptEvening: 'KeptEvening' }));
jest.mock('@/components/EveningCelebration', () => ({ EveningCelebration: 'EveningCelebration' }));
jest.mock('@/components/ExclusiveOfferSheet', () => ({ ExclusiveOfferSheet: 'ExclusiveOfferSheet' }));
jest.mock('@/hooks/useCreationGate', () => ({
  useCreationGate: () => ({
    gate: () => true,
    policy: 'granted',
    showExclusiveOffer: false,
    dismissOffer: jest.fn(),
    handleOfferVerifiedExit: jest.fn(),
  }),
}));

const EveningWindDownScreen = require('@/app/(tabs)/(today)/evening-wind-down').default;
const { resolveAdaptiveLayout } = jest.requireActual('@/lib/adaptive-layout');

// Reported iPhone Duo inner display, open and wider than tall.
const duoOpen = resolveAdaptiveLayout({ width: 951, height: 669, insetTop: 24, insetBottom: 20 });
// Reported iPhone Duo inner display, open and turned upright.
const duoUpright = resolveAdaptiveLayout({ width: 669, height: 951, insetTop: 50, insetBottom: 20 });
const phone = resolveAdaptiveLayout({ width: 393, height: 852, insetTop: 59, insetBottom: 34 });

function textOf(node: ReactTestInstance): string {
  return node
    .findAll((child) => typeof child.props.children === 'string')
    .map((child) => child.props.children as string)
    .join('|');
}

function flatStyle(node: ReactTestInstance): Record<string, unknown> {
  const style = node.props.style;
  const list = (Array.isArray(style) ? style : [style]) as Array<Record<string, unknown> | undefined>;
  return Object.assign({}, ...list.filter(Boolean));
}

function render(): ReactTestRenderer {
  let tree!: ReactTestRenderer;
  act(() => { tree = renderer.create(React.createElement(EveningWindDownScreen)); });
  return tree;
}

describe('Evening wind-down pages', () => {
  it('puts the moon and title on the first page and the prayer and Done on the second', () => {
    mockLayout = duoOpen;
    const tree = render();
    const hero = textOf(tree.root.findByProps({ testID: 'evening-wind-down-hero-page' }));
    const prayer = textOf(tree.root.findByProps({ testID: 'evening-wind-down-prayer-page' }));

    expect(hero).toContain('Evening wind-down');
    expect(hero).not.toContain('Goodnight');
    expect(prayer).toContain('Thank you for this day.');
    expect(prayer).toContain('Goodnight');
    expect(prayer).not.toContain('Evening wind-down');
  });

  it('starts the two pages lower on an iPad, and at the top of an open folding phone', () => {
    const top = (layout: object) => {
      mockLayout = layout;
      return StyleSheet.flatten(render().root.findByProps({ testID: 'evening-wind-down-pages' }).props.style).paddingTop;
    };
    expect(top(duoOpen)).toBe(0);
    expect(top(resolveAdaptiveLayout({ width: 1210, height: 834, insetTop: 24, insetBottom: 20 }))).toBeGreaterThan(80);
  });

  it('tells VoiceOver which movement of the prayer it is on', () => {
    const headers = render().root.findAll((node) => typeof node.type === 'string' && node.props.accessibilityRole === 'header')
      .map((node) => node.props.accessibilityLabel).filter(Boolean);
    expect(headers).toEqual(mockWords.lights.map(({ title }, index) => `${index + 1} of ${mockWords.lights.length}. ${title}`));
  });

  it('keeps both pages mounted when the device opens and closes', () => {
    mockLayout = phone;
    const tree = render();
    const hero = tree.root.findByProps({ testID: 'evening-wind-down-hero-page' });
    const prayer = tree.root.findByProps({ testID: 'evening-wind-down-prayer-page' });

    mockLayout = duoOpen;
    act(() => { tree.update(React.createElement(EveningWindDownScreen)); });
    expect(tree.root.findByProps({ testID: 'evening-wind-down-hero-page' })).toBe(hero);
    expect(tree.root.findByProps({ testID: 'evening-wind-down-prayer-page' })).toBe(prayer);

    mockLayout = phone;
    act(() => { tree.update(React.createElement(EveningWindDownScreen)); });
    expect(tree.root.findByProps({ testID: 'evening-wind-down-prayer-page' })).toBe(prayer);
    expect(textOf(prayer)).toContain('Goodnight');
  });

  it('keeps the moon and title in view while the prayer page scrolls', () => {
    mockLayout = duoOpen;
    const tree = render();
    const hero = () => tree.root.findByProps({ testID: 'evening-wind-down-hero-page' });
    act(() => { tree.root.findByProps({ testID: 'evening-wind-down-scroll' }).props.onScroll({ contentOffset: { y: 180 } }); });
    act(() => { hero().props.onLayout({ nativeEvent: { layout: { height: 300 } } }); });
    expect(flatStyle(hero()).transform).toEqual([{ translateY: 180 }]);
  });

  it('leaves the phone hero in the scroll, with Goodnight after the prayer', () => {
    mockLayout = phone;
    const tree = render();
    const hero = () => tree.root.findByProps({ testID: 'evening-wind-down-hero-page' });
    act(() => { tree.root.findByProps({ testID: 'evening-wind-down-scroll' }).props.onScroll({ contentOffset: { y: 180 } }); });
    act(() => { hero().props.onLayout({ nativeEvent: { layout: { height: 300 } } }); });
    expect(flatStyle(hero()).transform).toEqual([{ translateY: 0 }]);
    expect(tree.root.findAllByProps({ testID: 'evening-wind-down-lower-pane' })).toHaveLength(0);
  });

  it('scrolls the prayer in the upper pane and pins Goodnight in the lower pane of a stacked window', () => {
    mockLayout = phone;
    const tree = render();
    const hero = tree.root.findByProps({ testID: 'evening-wind-down-hero-page' });
    const prayer = tree.root.findByProps({ testID: 'evening-wind-down-prayer-page' });

    mockLayout = duoUpright;
    act(() => { tree.update(React.createElement(EveningWindDownScreen)); });
    expect(tree.root.findByProps({ testID: 'evening-wind-down-hero-page' })).toBe(hero);
    expect(tree.root.findByProps({ testID: 'evening-wind-down-prayer-page' })).toBe(prayer);

    const upper = textOf(tree.root.findByProps({ testID: 'evening-wind-down-scroll' }));
    expect(upper).toContain('Evening wind-down');
    expect(upper).toContain('Thank you for this day.');
    expect(upper).not.toContain('Goodnight');

    const lower = tree.root.findByProps({ testID: 'evening-wind-down-lower-pane' });
    expect(textOf(lower)).toContain('Goodnight');
    // The lower pane runs from the fold gutter to the bottom of the window.
    expect(flatStyle(lower).height).toBe(duoUpright.height / 2 + 20);
    expect(flatStyle(lower).justifyContent).toBe('flex-end');
    // Goodnight doesn't scroll, so it stands clear of the lamp, a set-aside note and the player.
    expect(flatStyle(lower).paddingBottom).toBeGreaterThan(190);
  });

  it('keeps the prayer on screen when midnight passes while it is open', () => {
    mockLayout = phone;
    const saved = { ...mockStoreState };
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 9, 16, 23, 50));
    try {
      Object.assign(mockStoreState, {
        user: { name: 'Alex', currentSituation: '' },
        currentDevotionalId: 'dev-1',
        devotionals: [{
          id: 'dev-1',
          title: 'Rest',
          currentDay: 3,
          totalDays: 7,
          days: [{
            dayNumber: 3,
            title: 'Bread Under the Broom Tree',
            scriptureReference: '1 Kings 19:5',
            isRead: true,
            readAt: new Date(2026, 9, 16, 23, 40).toISOString(),
          }],
        }],
      });
      const tree = render();
      const prayerText = () => textOf(tree.root.findByProps({ testID: 'evening-wind-down-prayer-page' }));
      expect(prayerText()).toContain('Keep me through the night.');

      // Past midnight the day was read yesterday by the live clock. Any
      // re-render, such as a store update, asks the screen again.
      jest.setSystemTime(new Date(2026, 9, 17, 0, 10));
      act(() => { tree.update(React.createElement(EveningWindDownScreen)); });

      expect(prayerText()).toContain('Keep me through the night.');
      expect(prayerText()).not.toContain('Read it now');
    } finally {
      Object.assign(mockStoreState, saved);
      jest.useRealTimers();
    }
  });

  describe('the sky', () => {
    const { useUIState } = require('@/lib/ui-state');
    const { pretendAway, useWelcomeBack } = require('@/lib/welcome-back');
    const saved = { ...mockStoreState };
    let textSize = 1;
    let width = 393;
    beforeEach(() => {
      mockLayout = phone;
      mockSky = {};
      // Jest's own window has text at twice its size.
      jest.spyOn(require('react-native'), 'useWindowDimensions').mockImplementation(() => ({ width, height: 852, scale: 3, fontScale: textSize }));
      Object.assign(mockStoreState, {
        user: { name: 'Alex Kim', currentSituation: '' },
        currentDevotionalId: 'dev-1',
        devotionals: [{ id: 'dev-1', title: 'Rest', currentDay: 3, totalDays: 7, days: [{ dayNumber: 3, title: 'Bread', scriptureReference: '1 Kings 19:5', isRead: true, readAt: new Date().toISOString() }] }],
      });
    });
    afterEach(() => {
      mockSky = null;
      mockScreenReader = false;
      jest.restoreAllMocks();
      Object.assign(mockStoreState, saved);
    });

    it('takes the place of the page, without the lamp, and keeps the evening at goodnight', () => {
      const tree = render();
      const sky = tree.root.findByType('KeptEvening' as never);
      expect(sky.props).toMatchObject({ name: 'Alex', about: 'Bread', lights: mockWords.lights });
      expect(useUIState.getState().tabBarHidden).toBe(true);
      mockStoreState.addCheckIn.mockClear();
      // Back after days away, and straight to the evening.
      pretendAway(5);
      let ended;
      act(() => { ended = sky.props.onGoodnight(); });
      expect(ended).toBe(true);
      expect(useWelcomeBack.getState().until).toBe(0);
      expect(mockStoreState.addCheckIn).toHaveBeenCalledTimes(1);
      expect(mockStoreState.markEveningWindDownCompleted).toHaveBeenCalled();
      // The page is dark now. Nothing lights it again, and the player is off it until they leave.
      expect(mockSetAsleep).toHaveBeenLastCalledWith(true);
      expect(mockPauseReading).toHaveBeenCalled();
      textSize = 1.6;
      act(() => { tree.update(React.createElement(EveningWindDownScreen)); });
      expect(tree.root.findAllByType('KeptEvening' as never)).toHaveLength(1);
      textSize = 1;
      act(() => tree.unmount());
      expect(mockSetAsleep).toHaveBeenLastCalledWith(false);
      expect(useUIState.getState().tabBarHidden).toBe(false);
    });

    it('gives way to the page that scrolls for a screen reader, very large text, a very narrow window, and words that are too long', () => {
      mockScreenReader = true;
      expect(textOf(render().root.findByProps({ testID: 'evening-wind-down-prayer-page' }))).toContain('Thank you for this day.');
      mockScreenReader = false;
      textSize = 1.6;
      expect(render().root.findAllByType('KeptEvening' as never)).toHaveLength(0);
      textSize = 1;
      width = 320;
      expect(render().root.findAllByType('KeptEvening' as never)).toHaveLength(0);
      width = 393;
      const tree = render();
      act(() => { tree.root.findByType('KeptEvening' as never).props.onTooLong(); });
      expect(textOf(tree.root.findByProps({ testID: 'evening-wind-down-prayer-page' }))).toContain('Goodnight');
    });

    it('asks for the reading first on a day that isn’t read', () => {
      Object.assign(mockStoreState, { devotionals: [{ id: 'dev-1', currentDay: 3, totalDays: 7, days: [{ dayNumber: 3, title: 'Bread', scriptureReference: '1 Kings 19:5', isRead: false }] }] });
      const tree = render();
      expect(tree.root.findAllByType('KeptEvening' as never)).toHaveLength(0);
      expect(textOf(tree.root)).toContain('Today’s reading first?');
    });
  });

  it('shows the reader’s own prayer whole, with the Psalm that answers it', () => {
    mockLayout = phone;
    const [first, last] = mockWords.lights;
    mockWords.lights = [first, { label: 'Dad, before the call on Sunday', own: true, title: 'Psalm 55:22', words: 'Cast your burden upon the LORD.' }];
    try {
      const page = render().root.findByProps({ testID: 'evening-wind-down-prayer-page' });
      expect(textOf(page)).toMatch(/Your prayer.*Dad, before the call on Sunday.*Cast your burden upon the LORD\..*Psalm 55:22/s);
      expect(page.findAll((node) => node.props.accessibilityLabel === '2 of 2. Your prayer')).not.toHaveLength(0);
      expect(page.findAll((node) => node.props.children === 'Dad, before the call on Sunday' && node.props.numberOfLines !== undefined)).toHaveLength(0);
    } finally {
      mockWords.lights = [first, last];
    }
  });

  it("prints the night's closing line under the prayer, or no line", () => {
    mockLayout = phone;
    const prayerText = () => textOf(render().root.findByProps({ testID: 'evening-wind-down-prayer-page' }));
    try {
      mockWords.closingLine = 'Let it be so.';
      expect(prayerText()).toContain('Let it be so.');
      expect(prayerText()).not.toContain('Amen.');

      mockWords.closingLine = null;
      const withoutLine = prayerText();
      expect(withoutLine).not.toContain('Let it be so.');
      expect(withoutLine).toContain('Keep me through the night.');
    } finally {
      mockWords.closingLine = 'Amen.';
    }
  });
});
