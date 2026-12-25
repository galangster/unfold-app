import { fireEvent, render } from '@testing-library/react-native';
import YouScreen from '@/app/(tabs)/(you)/index';

const mockPush = jest.fn();
const mockNavigate = jest.fn();
let mockFrom: string | undefined;
let mockRead = false;
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, navigate: mockNavigate }), useLocalSearchParams: () => ({ from: mockFrom }) }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: jest.requireActual('react-native').View }));
jest.mock('react-native-reanimated', () => {
  const { View, ScrollView } = jest.requireActual('react-native');
  return { __esModule: true, default: { View, ScrollView }, Easing: new Proxy({}, { get: () => () => 0 }), useReducedMotion: () => true, useSharedValue: (value: unknown) => ({ value }), useAnimatedScrollHandler: () => undefined, useAnimatedStyle: () => ({}) };
});
jest.mock('@/lib/arrive', () => ({ Arrive: {} }));
jest.mock('@/lib/haptics', () => ({ Touch: { tap: jest.fn(), select: jest.fn() } }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: jest.requireActual('@/constants/colors').DarkColors, isDark: true }) }));
let mockWidth = 393;
jest.mock('@/hooks/useAdaptiveLayout', () => ({ useAdaptiveLayout: () => jest.requireActual('@/lib/adaptive-layout').resolveAdaptiveLayout({ width: mockWidth, height: 852, fontScale: 1 }) }));
jest.mock('@/hooks/useCrossTabBack', () => ({ FROM_TO_ROUTE: { journal: '/(tabs)/(journal)' } }));
jest.mock('@/components/StreakDisplay', () => ({ StreakDisplay: () => null }));
jest.mock('@/components/ProfileAvatar', () => ({ ProfileAvatar: () => null }));
jest.mock('@/components/ui/WritingField', () => ({ WritingField: () => null }));
jest.mock('@/components/ui/GesturePressFade', () => ({ GesturePressFade: jest.requireActual('react-native').Pressable }));
jest.mock('@/components/light/SeriesPicture', () => ({ SeriesPicture: () => null }));
let mockNew = false;
let mockBookmarks: object[] = [];
const mockLock = { enabled: false, opened: false };
jest.mock('@/lib/journal-lock', () => ({ isJournalLocked: (lock: typeof mockLock) => lock.enabled && !lock.opened, useJournalLock: (pick: (lock: typeof mockLock) => unknown) => pick(mockLock) }));
jest.mock('@/components/settings/PremiumDoor', () => ({ PremiumDoor: () => null }));
jest.mock('@/components/settings/SettingsDoors', () => ({ SettingsDoors: ({ beside }: { beside?: { shown: string } }) => { const { Text } = jest.requireActual('react-native'); return <Text testID="doors">{beside?.shown ?? 'pages'}</Text>; } }));
jest.mock('@/components/settings/ProfileSettingsSections', () => ({
  ProfileSettingsSections: ({ only }: { only: string }) => { const { Text } = jest.requireActual('react-native'); return <Text testID="group">{only}</Text>; },
}));
jest.mock('@/lib/store', () => ({
  useUnfoldStore: (pick: (state: unknown) => unknown) => pick({
    user: { name: 'Sam' },
    bookmarks: mockBookmarks,
    highlights: [],
    bibleHighlights: [],
    currentDevotionalId: 'one',
    devotionals: mockNew ? [] : [{ id: 'one', title: 'One', totalDays: 7, currentDay: 1, createdAt: '2026-12-01T08:00:00.000Z', days: [{ dayNumber: 1, isRead: mockRead }] }],
  }),
}));

it('opens the library from You, which holds the sky as well', () => {
  expect(render(<YouScreen />).getByText('1 series')).toBeTruthy();
  mockRead = true;
  const view = render(<YouScreen />);
  expect(view.queryByText('Your sky')).toBeNull();
  expect(view.getByText('1 series · 1 day')).toBeTruthy();
  fireEvent.press(view.getByText('Your library'));
  expect(mockPush).toHaveBeenCalledWith('/(tabs)/(you)/past-devotionals');
});

it('opens Saved in the Journal from You', () => {
  fireEvent.press(render(<YouScreen />).getByText('Saved'));
  expect(mockPush).toHaveBeenLastCalledWith(expect.objectContaining({
    pathname: '/(tabs)/(journal)',
    params: expect.objectContaining({ segment: 'saved', source: 'all', type: 'all' }),
  }));
});

it('shows a group of settings beside the reader on a wide window, and leaves it to its own page on a phone', () => {
  const phone = render(<YouScreen />);
  expect(phone.getByTestId('doors').props.children).toBe('pages');
  expect(phone.queryByTestId('group')).toBeNull();
  phone.unmount();
  mockWidth = 1210;
  const wide = render(<YouScreen />);
  mockWidth = 393;
  expect(wide.getByTestId('doors').props.children).toBe('reminders');
  expect(wide.getByTestId('group').props.children).toBe('reminders');
});

it('shows the last words kept, and keeps them back while the Journal is locked', () => {
  const kept = (id: string, scriptureText: string, savedAt: string) => ({ id, devotionalId: 'one', dayNumber: 1, dayTitle: 'Day', scriptureReference: 'Psalm 119:105', scriptureText, savedAt });
  mockBookmarks = [kept('a', 'Older words.', '2026-12-01T08:00:00.000Z'), kept('b', 'A lamp to my feet.', '2026-12-02T08:00:00.000Z')];
  const view = render(<YouScreen />);
  expect(view.getByText('A lamp to my feet.')).toBeTruthy();
  expect(view.getByText('2 saved')).toBeTruthy();
  expect(view.getByLabelText('Saved').props.accessibilityValue).toEqual({ text: '2 saved. A lamp to my feet.' });
  mockLock.enabled = true;
  view.unmount();
  const locked = render(<YouScreen />);
  expect(locked.queryByText('A lamp to my feet.')).toBeNull();
  expect(locked.getByText('Locked with your journal')).toBeTruthy();
  expect(locked.getByLabelText('Saved').props.accessibilityValue).toEqual({ text: '2 saved. Locked with your journal' });
  mockLock.enabled = false;
  mockBookmarks = [];
});

it('says what will stand there for a reader who has just begun', () => {
  mockNew = true;
  const view = render(<YouScreen />);
  mockNew = false;
  expect(view.getByText('No series yet')).toBeTruthy();
  expect(view.getByText('Nothing yet')).toBeTruthy();
});

it('has a way back only when a page led here', () => {
  expect(render(<YouScreen />).queryByLabelText('Go back')).toBeNull();
  mockFrom = 'journal';
  fireEvent.press(render(<YouScreen />).getByLabelText('Go back'));
  expect(mockNavigate).toHaveBeenCalledWith('/(tabs)/(journal)');
  mockFrom = undefined;
});
