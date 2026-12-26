import { AccessibilityInfo, BackHandler } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { LampItem } from '@/components/navigation/Lamp';
import { settleWelcome, WELCOME_CHAPTERS } from '@/lib/whats-new';
import { WhatsNew } from '../WhatsNew';

const mockRouter = { replace: jest.fn(), dismissTo: jest.fn() };
const mockBack = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('@/hooks/useGuardedBack', () => ({ useGuardedBack: () => mockBack }));
jest.mock('react-native-reanimated', () => {
  const { View, Text } = jest.requireActual('react-native');
  const curve = () => (t: number) => t;
  return {
    __esModule: true,
    default: { View, Text, createAnimatedComponent: (part: unknown) => part },
    Easing: { bezier: curve, inOut: curve, out: curve, in: curve, ease: curve(), quad: curve(), linear: curve() },
    cancelAnimation: () => {},
    interpolateColor: (_at: number, _from: number[], shades: string[]) => shades[0],
    runOnJS: (run: unknown) => run,
    useAnimatedStyle: (make: () => unknown) => make(),
    useSharedValue: (start: unknown) => jest.requireActual('react').useRef({ value: start }).current,
    withDelay: (_wait: number, to: unknown) => to,
    withTiming: (to: unknown) => to,
  };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 59, bottom: 34, left: 0, right: 0 }) }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: jest.requireActual('@/constants/colors').DarkColors }) }));
jest.mock('@/components/ui/Button', () => {
  const { Text } = jest.requireActual('react-native');
  return { Button: ({ label, onPress }: { label: string; onPress: () => void }) => <Text onPress={onPress}>{label}</Text> };
});
jest.mock('@/lib/mmkv-storage', () => ({ mmkvStorage: { getItem: () => null, setItem: jest.fn(), removeItem: jest.fn() } }));
jest.mock('@/components/light/DaysOfLight', () => ({ DaysOfLight: () => null }));
jest.mock('@/components/onboarding/Tour', () => ({ TourDots: () => null }));
let mockRail: object | null = null;
jest.mock('@/hooks/useSideRail', () => ({ useSideRail: () => mockRail }));
let mockStill = true;
jest.mock('@/hooks/useAccessibility', () => ({
  useAccessibleAnimation: () => ({ reducedMotion: mockStill, entering: () => undefined, exiting: () => undefined }),
}));
let mockUser: object | null = null;
jest.mock('@/lib/store', () => ({
  useUnfoldStore: (select: (state: object) => unknown) => select({ user: mockUser, devotionals: [{ days: [{ isRead: true }, { isRead: true }, { isRead: false }] }] }),
}));
jest.mock('@/lib/whats-new', () => ({ ...jest.requireActual('@/lib/whats-new'), settleWelcome: jest.fn() }));
jest.mock('@/lib/first-run-sound', () => ({ soundPage: jest.fn(), ringOutFirstRun: jest.fn() }));
jest.mock('@/lib/haptics');
let mockLamp: { items: LampItem[]; gone: boolean } | null = null;
jest.mock('@/components/navigation/Lamp', () => ({ Lamp: (props: { items: LampItem[]; gone: boolean }) => { mockLamp = props; return null; } }));
const mockScenes: Record<string, object> = {};
function mockScene(name: string) {
  const { Text } = jest.requireActual('react-native');
  const Scene = (props: { onSay?: (words: object | null) => void }) => {
    mockScenes[name] = props;
    return <Text testID="scene" onPress={() => props.onSay?.({ title: 'Ruth 1:16', line: 'Your people will be my people.' })}>{name}</Text>;
  };
  return { [name]: Scene, companionNeeds: () => 280 };
}
jest.mock('../TodayScene', () => mockScene('TodayScene'));
jest.mock('../SeriesScene', () => mockScene('SeriesScene'));
jest.mock('../VerseScene', () => mockScene('VerseScene'));
jest.mock('../CompanionScene', () => mockScene('CompanionScene'));
jest.mock('../JournalScene', () => mockScene('JournalScene'));
jest.mock('../SkyScene', () => mockScene('SkyScene'));

const press = (label: string) => act(() => { fireEvent.press(screen.getByText(label)); });
const scene = () => screen.getByTestId('scene').props.children;
const SCENES = ['TodayScene', 'SeriesScene', 'VerseScene', 'CompanionScene', 'JournalScene', 'SkyScene'];

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
  mockRail = null;
  mockUser = { hasCompletedOnboarding: true };
  mockLamp = null;
  mockStill = true;
});
afterEach(() => jest.useRealTimers());

/** From the opening to the first chapter. */
const begin = () => {
  render(<WhatsNew />);
  press('See what’s new');
  act(() => { jest.runOnlyPendingTimers(); });
};

it('says how much came along, and can be put off for good', () => {
  render(<WhatsNew />);
  expect(screen.getByText('All 2 days you’ve read are here too.')).toBeTruthy();
  expect(mockLamp).toBeNull();
  press('Not now');
  expect(settleWelcome).toHaveBeenCalledWith('dismissed');
  expect(mockBack).toHaveBeenCalledTimes(1);
});

it('leads from the lamp through every place, and into Today', () => {
  begin();
  expect(mockLamp?.gone).toBe(false);
  press('Start with Today');
  SCENES.forEach((name, index) => {
    expect(scene()).toBe(name);
    if (WELCOME_CHAPTERS[index].first) {
      press('Next');
      act(() => { jest.runOnlyPendingTimers(); });
    }
    expect(screen.getByText(WELCOME_CHAPTERS[index].title)).toBeTruthy();
    expect(mockLamp?.items.map(({ lit }) => lit).indexOf(true)).toBe(index);
    press(index === SCENES.length - 1 ? 'Finish' : 'Next');
  });
  expect(settleWelcome).not.toHaveBeenCalled();
  press('Open Today');
  expect(settleWelcome).toHaveBeenCalledWith('seen');
  expect(mockRouter.dismissTo).toHaveBeenCalledWith('/(tabs)/(today)');
});

it('opens the place that is chosen on the lamp, and then only what is left', () => {
  begin();
  act(() => mockLamp?.items[4].onPress());
  expect(scene()).toBe('JournalScene');
  press('Next');
  expect(scene()).toBe('SkyScene');
  press('Next');
  expect(scene()).toBe('TodayScene');
  ['SeriesScene', 'VerseScene', 'CompanionScene'].forEach((name) => {
    press('Next');
    expect(scene()).toBe(name);
  });
  expect(screen.queryByText('Finish')).toBeNull();
  press('Next');
  act(() => { jest.runOnlyPendingTimers(); });
  expect(scene()).toBe('CompanionScene');
  expect(screen.getByText('Finish')).toBeTruthy();
});

it('lets what was found stand in the place of the words, until the next chapter', () => {
  begin();
  press('Start with Today');
  act(() => { fireEvent.press(screen.getByTestId('scene')); });
  expect(screen.getByText('Ruth 1:16')).toBeTruthy();
  expect(screen.queryByText(WELCOME_CHAPTERS[0].title)).toBeNull();
  press('Next');
  expect(screen.queryByText('Ruth 1:16')).toBeNull();
  expect(screen.getByText(WELCOME_CHAPTERS[1].title)).toBeTruthy();
});

it('counts as seen when it is closed halfway', () => {
  begin();
  press('Close');
  expect(settleWelcome).toHaveBeenCalledWith('seen');
  expect(mockBack).toHaveBeenCalledTimes(1);
});

it('goes straight to the first place where the tabs stand at the side', () => {
  mockRail = {};
  render(<WhatsNew />);
  press('See what’s new');
  expect(scene()).toBe('TodayScene');
  expect(mockLamp).toBeNull();
});

it('leads someone without a profile to setup', () => {
  mockUser = null;
  render(<WhatsNew />);
  press('Not now');
  expect(mockRouter.replace).toHaveBeenCalledWith('/onboarding');
});

it('lets the reader choose the companion’s shape before it says what to ask, under its own name', () => {
  mockUser = { hasCompletedOnboarding: true, companionName: 'Selah' };
  begin();
  const place = WELCOME_CHAPTERS.findIndex((chapter) => chapter.place === '(ask)');
  act(() => mockLamp?.items[place].onPress());
  expect(screen.getByText('Selah is made of light now')).toBeTruthy();
  expect(mockScenes.CompanionScene).toMatchObject({ beat: 'shape' });
  press('Next');
  press('Next');
  act(() => { jest.runOnlyPendingTimers(); });
  expect(scene()).toBe('CompanionScene');
  expect(mockScenes.CompanionScene).toMatchObject({ beat: 'ask' });
  expect(screen.getByText(WELCOME_CHAPTERS[place].title)).toBeTruthy();
});

const pick = (index: number) => act(() => mockLamp?.items[index].onPress());

it('keeps a chapter as it is when its own place is chosen on the lamp again', () => {
  begin();
  pick(3);
  press('Next');
  act(() => { jest.runOnlyPendingTimers(); });
  expect(mockScenes.CompanionScene).toMatchObject({ beat: 'ask' });
  pick(3);
  expect(mockScenes.CompanionScene).toMatchObject({ beat: 'ask' });
});

it('goes where the lamp points, even while the next chapter is on its way', () => {
  begin();
  mockStill = false;
  press('Start with Today');
  act(() => { jest.advanceTimersByTime(5000); });
  expect(scene()).toBe('TodayScene');
  press('Next');
  act(() => { jest.advanceTimersByTime(200); });
  pick(4);
  act(() => { jest.advanceTimersByTime(2000); });
  expect(scene()).toBe('JournalScene');
});

it('changes nothing once it is closed on the way to the next chapter', () => {
  begin();
  pick(0);
  mockStill = false;
  press('Next');
  press('Close');
  screen.unmount();
  act(() => { jest.advanceTimersByTime(2000); });
  expect(settleWelcome).toHaveBeenCalledTimes(1);
  expect(mockBack).toHaveBeenCalledTimes(1);
});

it('closes with the back button', () => {
  let pressed: Parameters<typeof BackHandler.addEventListener>[1] | undefined;
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
    pressed = handler;
    return { remove: jest.fn() };
  });
  begin();
  act(() => { expect(pressed?.({} as never)).toBe(true); });
  expect(settleWelcome).toHaveBeenCalledWith('seen');
  expect(mockBack).toHaveBeenCalledTimes(1);
});

it('brings the lamp when the phone is unfolded on the way, and goes on without it when it is folded shut', () => {
  mockRail = {};
  const folded = render(<WhatsNew />);
  press('See what’s new');
  mockRail = null;
  folded.rerender(<WhatsNew />);
  expect(mockLamp?.gone).toBe(false);
  folded.unmount();

  const open = render(<WhatsNew />);
  press('See what’s new');
  mockRail = {};
  open.rerender(<WhatsNew />);
  act(() => { jest.runOnlyPendingTimers(); });
  expect(scene()).toBe('TodayScene');
});
