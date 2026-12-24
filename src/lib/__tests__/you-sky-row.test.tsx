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
jest.mock('@/hooks/useAdaptiveLayout', () => ({ useAdaptiveLayout: () => ({ clusterMaxWidth: 600, availableHeight: 800 }) }));
jest.mock('@/lib/adaptive-layout', () => ({ adaptiveFrameStyle: () => ({}), adaptivePanesFrameStyle: () => ({}), resolveAdaptivePanes: () => null }));
jest.mock('@/hooks/useCrossTabBack', () => ({ FROM_TO_ROUTE: {} }));
jest.mock('@/hooks/useSavedHighlights', () => ({ useSavedHighlights: () => ({ count: { all: 0 } }) }));
jest.mock('@/lib/recap-stats', () => ({ recapOffer: () => null }));
jest.mock('@/components/WayBackRow', () => ({ WayBackRow: () => null }));
jest.mock('@/components/StreakDisplay', () => ({ StreakDisplay: () => null }));
jest.mock('@/components/ProfileAvatar', () => ({ ProfileAvatar: () => null }));
jest.mock('@/components/ui/WritingField', () => ({ WritingField: () => null }));
jest.mock('@/components/ui/GesturePressFade', () => ({ GesturePressFade: jest.requireActual('react-native').Pressable }));
jest.mock('@/components/settings/PremiumDoor', () => ({ PremiumDoor: () => null }));
jest.mock('@/components/settings/SettingsDoors', () => ({ SettingsDoors: () => null }));
jest.mock('@/components/settings/ProfileSettingsSections', () => ({
  ProfileSettingsSections: () => null,
  useSettingsSectionScroll: () => ({ scrollViewRef: null, handleScrollLayout: jest.fn(), handleSectionLayout: jest.fn() }),
}));
jest.mock('@/lib/store', () => ({
  useUnfoldStore: (pick: (state: unknown) => unknown) => pick({
    user: { name: 'Sam' },
    bookmarks: [],
    currentDevotionalId: 'one',
    devotionals: [{ id: 'one', title: 'One', totalDays: 7, currentDay: 1, createdAt: '2026-12-01T08:00:00.000Z', days: [{ dayNumber: 1, isRead: mockRead }] }],
  }),
}));

it('opens Your sky from You once the first star is lit, and not before', () => {
  expect(render(<YouScreen />).queryByText('Your sky')).toBeNull();
  mockRead = true;
  fireEvent.press(render(<YouScreen />).getByText('Your sky'));
  expect(mockPush).toHaveBeenCalledWith('/(tabs)/(you)/your-sky');
});
