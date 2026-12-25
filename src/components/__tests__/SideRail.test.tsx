import { fireEvent, render, screen } from '@testing-library/react-native';
import { SideRailTools } from '@/components/SideRail';
import { SideRailTabs, type SideRailTab } from '@/components/SideRailTabs';
import { StyleSheet, Text, View } from 'react-native';
import { Size } from '@/constants/spacing';
import { SIDE_RAIL_TAB_HEIGHT } from '@/lib/side-rail';

const mockWindow = { width: 466, height: 678 };
const mockInsets = { top: 0, bottom: 34, left: 0, right: 84 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ ...mockWindow, scale: 3, fontScale: 1 }) }));
jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  const chain = { duration: () => chain, easing: () => chain };
  return {
    __esModule: true,
    default: { View },
    Easing: new Proxy({}, { get: () => () => 'easing' }),
    FadeIn: chain,
    FadeOut: chain,
    Keyframe: function Keyframe() { return chain; },
    useAnimatedStyle: (style: () => object) => style(),
    useReducedMotion: () => true,
    useSharedValue: (value: number) => ({ value }),
    withTiming: (value: number) => value,
  };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => mockInsets }));
jest.mock('@/components/ambient/AmbientMusicEntry', () => ({ AmbientMusicEntry: () => null }));
jest.mock('@/lib/ambient-audio-feature', () => ({ isAmbientAudioEnabled: () => false }));
const mockSigns = jest.fn();
jest.mock('@/components/navigation/PlaceSigns', () => ({ PlaceSigns: (props: object) => { mockSigns(props); return null; } }));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), ImpactFeedbackStyle: { Light: 'light' } }));
jest.mock('@/lib/theme', () => ({
  useTheme: () => ({ colors: new Proxy({}, { get: () => '#222222' }), isDark: false }),
}));

const rail = { top: 168, right: 14, bottom: 34, width: 68 };
const openTab = jest.fn();
const tabs: SideRailTab[] = ['Today', 'Journal'].map((label, index) => ({
  key: label,
  label,
  accessibilityLabel: `${label} tab`,
  testID: `bottom-tab-${label.toLowerCase()}`,
  selected: index === 0,
  onPress: () => openTab(label),
  onLongPress: jest.fn(),
}));
const renderTabs = (props: { folded?: boolean; hidden?: boolean } = {}) => (
  <SideRailTabs rail={rail} tabs={tabs} folded={props.folded ?? false} hidden={props.hidden ?? false} onRowRect={jest.fn()} />
);

beforeEach(() => {
  mockSigns.mockClear();
  openTab.mockClear();
  mockInsets.right = 84;
});

it('shows every tab by name and opens one in a single tap', () => {
  render(renderTabs());
  expect(screen.getByText('Today')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Journal tab'));
  expect(openTab).toHaveBeenCalledWith('Journal');
  expect(screen.queryByTestId('side-rail-menu')).toBeNull();
});

it('lights the sign of the place the reader is in, and draws one small light while they read', () => {
  const { rerender } = render(renderTabs());
  expect(mockSigns).toHaveBeenLastCalledWith(expect.objectContaining({ lit: 0, row: SIDE_RAIL_TAB_HEIGHT, height: SIDE_RAIL_TAB_HEIGHT * 2 }));
  rerender(renderTabs({ folded: true }));
  expect(mockSigns).toHaveBeenLastCalledWith(expect.objectContaining({ folded: true, lit: -1 }));
  fireEvent.press(screen.getByLabelText('Menu'));
  expect(mockSigns).toHaveBeenCalledWith(expect.objectContaining({ folded: true, lit: 0 }));
  expect(mockSigns).toHaveBeenCalledWith(expect.objectContaining({ lit: 0, row: Size.large, height: Size.large * 2 }));
  expect(screen.getByText('Close', { includeHiddenElements: true })).toBeTruthy();
});

it('folds the tabs into a menu while reading, and closes it on a choice or a tap outside', () => {
  render(renderTabs({ folded: true }));
  expect(screen.queryByText('Journal')).toBeNull();
  fireEvent.press(screen.getByLabelText('Menu'));
  fireEvent.press(screen.getByTestId('side-rail-backdrop', { includeHiddenElements: true }));
  expect(screen.queryByText('Journal')).toBeNull();

  fireEvent.press(screen.getByLabelText('Menu'));
  fireEvent.press(screen.getByLabelText('Journal tab'));
  expect(openTab).toHaveBeenCalledWith('Journal');
  expect(screen.queryByText('Journal')).toBeNull();
});

it('keeps a long name on one line and the menu inside the window', () => {
  render(renderTabs({ folded: true }));
  fireEvent.press(screen.getByLabelText('Menu'));
  expect(screen.getByText('Journal').props).toMatchObject({ numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.8 });
  const menu = screen.UNSAFE_getAllByType(View).find((view) => view.props.accessibilityViewIsModal)!;
  const { right, maxWidth } = StyleSheet.flatten(menu.props.style);
  expect(maxWidth).toBeGreaterThan(208);
  expect(mockWindow.width - right - maxWidth).toBe(16);
});

it('does not reopen the menu after a sheet hid the rail', () => {
  const { rerender } = render(renderTabs({ folded: true }));
  fireEvent.press(screen.getByLabelText('Menu'));
  rerender(renderTabs({ folded: true, hidden: true }));
  rerender(renderTabs({ folded: true }));
  expect(screen.queryByText('Journal')).toBeNull();
  expect(screen.getByLabelText('Menu')).toBeTruthy();
});

it('renders rail tools where the window has the side strip', () => {
  render(<SideRailTools><Text>tool</Text></SideRailTools>);
  expect(screen.getByText('tool')).toBeTruthy();
});

it('renders no rail tools on a phone without the strip', () => {
  mockInsets.right = 0;
  render(<View testID="phone"><SideRailTools><Text>tool</Text></SideRailTools></View>);
  expect(screen.getByTestId('phone')).toBeTruthy();
  expect(screen.queryByText('tool')).toBeNull();
});
