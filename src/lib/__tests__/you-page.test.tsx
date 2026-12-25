import { fireEvent, render } from '@testing-library/react-native';
import YouScreen from '@/app/(tabs)/(you)/index';

const mockPush = jest.fn();
let mockRead = false;
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, navigate: jest.fn() }), useLocalSearchParams: () => ({}) }));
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
jest.mock('@/hooks/useCrossTabBack', () => ({ FROM_TO_ROUTE: {} }));
jest.mock('@/hooks/useSavedHighlights', () => ({ useSavedHighlights: () => ({ count: { all: 0 } }) }));
jest.mock('@/components/WayBackRow', () => ({ WayBackRow: () => null }));
jest.mock('@/components/StreakDisplay', () => ({ StreakDisplay: () => null }));
jest.mock('@/components/ProfileAvatar', () => ({ ProfileAvatar: () => null }));
jest.mock('@/components/ui/WritingField', () => ({ WritingField: () => null }));
jest.mock('@/components/ui/GesturePressFade', () => ({ GesturePressFade: jest.requireActual('react-native').Pressable }));
jest.mock('@/components/settings/PremiumDoor', () => ({ PremiumDoor: () => null }));
jest.mock('@/components/settings/SettingsDoors', () => ({ SettingsDoors: ({ beside }: { beside?: { shown: string } }) => { const { Text } = jest.requireActual('react-native'); return <Text testID="doors">{beside?.shown ?? 'pages'}</Text>; } }));
jest.mock('@/components/settings/ProfileSettingsSections', () => ({
  ProfileSettingsSections: ({ only }: { only: string }) => { const { Text } = jest.requireActual('react-native'); return <Text testID="group">{only}</Text>; },
}));
jest.mock('@/lib/store', () => ({
  useUnfoldStore: (pick: (state: unknown) => unknown) => pick({
    user: { name: 'Sam' },
    bookmarks: [],
    currentDevotionalId: 'one',
    devotionals: [{ id: 'one', title: 'One', totalDays: 7, currentDay: 1, createdAt: '2026-12-01T08:00:00.000Z', days: [{ dayNumber: 1, isRead: mockRead }] }],
  }),
}));

it('opens the library from You, which holds the sky as well', () => {
  expect(render(<YouScreen />).getByText('1 series')).toBeTruthy();
  mockRead = true;
  const view = render(<YouScreen />);
  expect(view.queryByText('Your sky')).toBeNull();
  expect(view.getByText('1 series · 1 day read')).toBeTruthy();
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
  expect(wide.getByTestId('doors').props.children).toBe('readings');
  expect(wide.getByTestId('group').props.children).toBe('readings');
});
