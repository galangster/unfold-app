/** The boxes on Today: what is there for whom, where they lead, and that nothing changes under a reader's eyes. */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ComponentProps } from 'react';
import type { DevotionalDay } from '@/lib/store';
import { TodayBoxes } from '../TodayBoxes';

const mockPush = jest.fn();
let mockLocked = false;
let mockState: Record<string, unknown>;
const mockChats = { conversations: [] as unknown[], setActiveConversation: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('expo-image', () => ({ Image: 'Image' }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
jest.mock('react-native-reanimated', () => ({ __esModule: true, default: { View: require('react-native').View }, Easing: { bezier: () => 0, out: () => 0, in: () => 0, inOut: () => 0, linear: 0, cubic: 0, quad: 0, sin: 0, ease: 0 } }));
jest.mock('@/lib/arrive', () => ({ Arrive: { rise: () => undefined, page: () => undefined, soft: () => undefined } }));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ entering: () => undefined, reducedMotion: false }) }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: { accent: '#C8A55C', background: '#0A0A0A', text: '#FFFFFF', textMuted: '#999999' } }), AlwaysDarkTheme: ({ children }: { children: unknown }) => children }));
let mockForegrounded = true;
jest.mock('@/hooks/useAppForegrounded', () => ({ useAppForegrounded: () => mockForegrounded }));
jest.mock('@/lib/haptics');
jest.mock('@/lib/mmkv-storage', () => ({ mmkvStorage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined }, getDeviceId: () => 'install-a' }));
jest.mock('@/lib/journal-lock', () => ({ isJournalLocked: 'locked', useJournalLock: () => mockLocked }));
jest.mock('@/lib/ask-companion', () => ({ beginQuestionAbout: jest.fn() }));
jest.mock('@/lib/companion-chat-store', () => ({ useCompanionChatStore: Object.assign((pick: (state: unknown) => unknown) => pick(mockChats), { getState: () => mockChats }) }));
jest.mock('@/lib/store', () => ({ useUnfoldStore: (pick: (state: unknown) => unknown) => pick(mockState) }));
jest.mock('@/lib/prayers', () => ({ gatherPrayers: () => [{ id: 'p', text: 'Dad’s surgery', isAnswered: false }] }));
jest.mock('@/lib/doors/reader', () => ({ doorReader: () => ({}) }));
jest.mock('@/lib/doors/pictures', () => ({ DOOR_PICTURES: { hope: 1 } }));
jest.mock('@/lib/doors/suggest', () => ({ suggestDoors: () => [{ place: 'hope', name: 'Hope', line: 'For when it is dark.' }] }));
jest.mock('@/components/ui/Button', () => ({
  Button: ({ label, accessibilityLabel, onPress, testID }: Record<string, never>) => {
    const { Text } = require('react-native');
    return <Text testID={testID} accessibilityLabel={accessibilityLabel} onPress={onPress}>{label}</Text>;
  },
}));
jest.mock('@/components/ui/Chip', () => ({
  Chip: ({ label, onPress }: Record<string, never>) => {
    const { Text } = require('react-native');
    return <Text onPress={onPress}>{label}</Text>;
  },
}));
jest.mock('@/components/ui/PressScale', () => ({ PressScale: require('react-native').TouchableOpacity }));
jest.mock('@/components/ui/Sheet', () => ({ Sheet: ({ visible, children }: { visible: boolean; children: (close: () => void) => unknown }) => (visible ? children(() => undefined) : null) }));

const day = {
  dayNumber: 3, isRead: true, title: 'Be still', scriptureReference: 'Psalm 46:10', scriptureText: 'Be still.',
  contextNote: 'The city drank from one spring. It ran under the wall.', reflectionQuestions: ['What are you ready to put down?'],
} as unknown as DevotionalDay;
const props = (over: Partial<ComponentProps<typeof TodayBoxes>> = {}): ComponentProps<typeof TodayBoxes> => ({
  width: 402, focused: true, hour: 'before', now: new Date(2026, 11, 28, 9), variation: { seed: 'install-a', dayIndex: 20_815 },
  lastRead: { day, devotionalId: 'a' }, resume: null, onResume: jest.fn(), remembered: null, onRemembered: jest.fn(), hasEvening: false, offersEvening: false, onEvening: jest.fn(), onNewSeries: jest.fn(),
  ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  mockLocked = false;
  mockForegrounded = true;
  mockState = { devotionals: [], currentDevotionalId: 'a', journalEntries: [], bibleReadingHistory: [], highlights: [], bibleHighlights: [], checkIns: [] };
});

it('leads on from the reading, and shows what came with it whole', () => {
  render(<TodayBoxes {...props()} />);
  fireEvent.press(screen.getByTestId('today-box-question'));
  expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/(tabs)/(today)/journal', params: { devotionalId: 'a', dayNumber: '3', focusQuestion: '0' } });
  fireEvent.press(screen.getByTestId('today-box-context'));
  expect(screen.getByText('The city drank from one spring. It ran under the wall.')).toBeTruthy();
  fireEvent.press(screen.getByText('Open Psalm 46:10'));
  expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/(tabs)/(bible)/reader', params: { bookId: '19', chapter: '46', verse: '10' } });
});

it('keeps prayers and kept words off the page while the journal is locked', () => {
  const kept = props({ remembered: { quote: 'He is near', source: 'Psalm 34' } });
  const page = render(<TodayBoxes {...kept} />);
  expect(screen.getByText('He is near')).toBeTruthy();
  expect(screen.getByText('Dad’s surgery')).toBeTruthy();
  mockLocked = true;
  page.rerender(<TodayBoxes {...kept} />);
  expect(screen.queryByText('Dad’s surgery')).toBeNull();
  expect(screen.queryByText('He is near')).toBeNull();
});

it('offers doors and a new series only where one can be started', () => {
  const page = render(<TodayBoxes {...props()} />);
  expect(screen.getByTestId('today-door-hope')).toBeTruthy();
  page.rerender(<TodayBoxes {...props({ onNewSeries: undefined })} />);
  expect(screen.queryByTestId('today-door-hope')).toBeNull();
  expect(screen.queryByText('Start a new series')).toBeNull();
});

it('hands the day over from the first box in the evening', () => {
  const onEvening = jest.fn();
  render(<TodayBoxes {...props({ hour: 'evening', hasEvening: true, offersEvening: true, onEvening })} />);
  fireEvent.press(screen.getByTestId('today-box-evening'));
  expect(onEvening).toHaveBeenCalledTimes(1);
});

it('says nothing of a day read for someone who has read none', () => {
  render(<TodayBoxes {...props({ lastRead: null })} />);
  expect(screen.queryByText(/Go deeper|Stay a while/)).toBeNull();
  expect(screen.getByText('What do you need today?')).toBeTruthy();
});

describe('when the hour or the day turns', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());
  const settle = () => act(() => { jest.advanceTimersByTime(1500); });
  const morning = props({ hour: 'after' });
  const evening = props({ hour: 'evening', hasEvening: true, offersEvening: true });

  it('stays as it was behind another page, and changes once Today is in front', () => {
    const page = render(<TodayBoxes {...props()} />);
    settle();
    page.rerender(<TodayBoxes {...morning} focused={false} />);
    expect(screen.getByText('Go deeper into Psalm 46:10')).toBeTruthy();
    page.rerender(<TodayBoxes {...morning} />);
    expect(screen.getByText('Stay a while with Psalm 46:10')).toBeTruthy();
  });

  it('holds it while someone is looking', () => {
    const page = render(<TodayBoxes {...morning} />);
    settle();
    fireEvent.press(screen.getByTestId('today-box-context'));
    page.rerender(<TodayBoxes {...evening} />);
    expect(screen.getByText('The city drank from one spring. It ran under the wall.')).toBeTruthy();
    expect(screen.queryByTestId('today-box-evening')).toBeNull();
  });

  it('keeps the evening’s box after the evening, until the day is handed over', () => {
    const page = render(<TodayBoxes {...evening} />);
    settle();
    page.rerender(<TodayBoxes {...evening} hour="after" />);
    expect(screen.getByTestId('today-box-evening')).toBeTruthy();
    page.rerender(<TodayBoxes {...evening} hour="after" offersEvening={false} />);
    expect(screen.queryByTestId('today-box-evening')).toBeNull();
  });

  // Today's clock only moves on after the render that brings it back.
  it.each([
    ['the app is opened again', () => { mockForegrounded = false; }, {}],
    ['another page is closed', () => undefined, { focused: false }],
  ])('catches up a moment after %s', (_, leave, away) => {
    const page = render(<TodayBoxes {...morning} />);
    settle();
    leave();
    page.rerender(<TodayBoxes {...morning} {...away} />);
    settle();
    mockForegrounded = true;
    page.rerender(<TodayBoxes {...morning} />);
    page.rerender(<TodayBoxes {...evening} />);
    expect(screen.getByTestId('today-box-evening')).toBeTruthy();
  });
});

it('changes at once when the reading is done in front of them', () => {
  jest.useFakeTimers();
  const page = render(<TodayBoxes {...props()} />);
  act(() => { jest.advanceTimersByTime(1500); });
  jest.useRealTimers();
  page.rerender(<TodayBoxes {...props({ hour: 'after' })} />);
  expect(screen.getByText('Stay a while with Psalm 46:10')).toBeTruthy();
});

it('keeps their sky and story for someone between two series', () => {
  mockState = { ...mockState, devotionals: [{ id: 'old', title: 'Old', totalDays: 1, days: [{ dayNumber: 1, isRead: true }] }] };
  render(<TodayBoxes {...props({ lastRead: null })} />);
  fireEvent.press(screen.getByTestId('today-show-everything'));
  expect(screen.getByTestId('today-thing-sky')).toBeTruthy();
  expect(screen.getByTestId('today-thing-story')).toBeTruthy();
});

it('shows another thing to try, and all there is, when asked', () => {
  render(<TodayBoxes {...props()} />);
  const first = screen.getByTestId('today-try').props.accessibilityLabel;
  fireEvent.press(screen.getByTestId('today-try-another'));
  expect(screen.getByTestId('today-try').props.accessibilityLabel).not.toBe(first);
  const listed = screen.getAllByTestId(/^today-thing-/).length;
  act(() => { fireEvent.press(screen.getByTestId('today-show-everything')); });
  expect(screen.getAllByTestId(/^today-thing-/).length).toBeGreaterThan(listed);
});
