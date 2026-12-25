import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

let mockSection: string | undefined;
// The route keeps what the page writes to it, and a link writes to it too.
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ section: mockSection }),
  useRouter: () => ({ setParams: ({ section }: { section: string }) => { mockSection = section; } }),
}));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: jest.requireActual('react-native').View }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: new Proxy({}, { get: () => '#888888' }) }) }));
let mockLayout: object = {};
jest.mock('@/hooks/useAdaptiveLayout', () => ({ useAdaptiveLayout: () => mockLayout }));
jest.mock('react-native-reanimated', () => ({ __esModule: true, default: { View: jest.requireActual('react-native').View }, useReducedMotion: () => true }));
jest.mock('@/lib/arrive', () => ({ Arrive: {} }));
jest.mock('@/components/settings/SettingsDoors', () => {
  const { Text } = jest.requireActual('react-native');
  return { SettingsDoors: ({ beside }: { beside: { shown: string; onShow: (section: string) => void } }) => <Text testID="list" onPress={() => beside.onShow('support')}>{beside.shown}</Text> };
});
jest.mock('@/hooks/useCrossTabBack', () => ({ useCrossTabBack: () => ({ handleBack: jest.fn() }) }));
jest.mock('@/components/ui/ScreenHeader', () => {
  const { Text } = jest.requireActual('react-native');
  return { ScreenHeader: ({ title }: { title: string }) => <Text testID="title">{title}</Text> };
});
const mockMounted = jest.fn();
jest.mock('@/components/settings/ProfileSettingsSections', () => {
  const { Text } = jest.requireActual('react-native');
  const { useEffect } = jest.requireActual('react');
  return {
    ProfileSettingsSections: ({ only }: { only?: string }) => {
      useEffect(() => { mockMounted(); }, []);
      return <Text testID="shown">{only ?? 'every group'}</Text>;
    },
  };
});

import SettingsScreen from '@/app/(tabs)/(you)/settings';
import { resolveAdaptiveLayout } from '@/lib/adaptive-layout';

const phone = resolveAdaptiveLayout({ width: 393, height: 852, fontScale: 1 });
const iPad = resolveAdaptiveLayout({ width: 1210, height: 834, fontScale: 1 });
beforeEach(() => { mockLayout = phone; mockMounted.mockClear(); });

it.each([
  ['reminders', 'Reminders', 'reminders'],
  ['readings', 'Your readings', 'readings'],
  ['data', 'Privacy and your data', 'data'],
  [undefined, 'Settings', 'every group'],
  ['unknown', 'Settings', 'every group'],
])('for section %s it is called %s and shows %s', (section, title, shown) => {
  mockSection = section;
  render(<SettingsScreen />);
  expect(screen.getByTestId('title').props.children).toBe(title);
  expect(screen.getByTestId('shown').props.children).toBe(shown);
});

describe('with room for two pages', () => {
  it.each([['reminders', 'reminders'], [undefined, 'reminders'], ['unknown', 'reminders']])('for section %s it keeps the list beside %s', (section, shown) => {
    mockLayout = iPad;
    mockSection = section;
    render(<SettingsScreen />);
    expect(screen.getByTestId('title').props.children).toBe('Settings');
    expect(screen.getByTestId('list').props.children).toBe(shown);
    expect(screen.getByTestId('shown').props.children).toBe(shown);
  });

  const open = (section: string | undefined) => {
    mockLayout = iPad;
    mockSection = section;
    const { rerender } = render(<SettingsScreen />);
    const again = () => rerender(<SettingsScreen />);
    return {
      again,
      choose: () => { fireEvent.press(screen.getByTestId('list')); again(); },
      turnTo: (layout: object) => { mockLayout = layout; again(); },
    };
  };
  const shown = () => screen.getByTestId('shown').props.children;

  it('opens another group beside the list, under its own name', () => {
    open('reminders').choose();
    expect(shown()).toBe('support');
    expect(screen.getByRole('header', { name: 'Help and feedback' })).toBeTruthy();
  });

  it.each(['data', 'reminders'])('goes to %s when a later link asks for it, whatever was open', (section) => {
    const page = open('reminders');
    page.choose();
    mockSection = section;
    page.again();
    expect(shown()).toBe(section);
  });

  it('keeps the open group, and whatever is open on it, when the window becomes narrow and wide again', () => {
    const page = open('reminders');
    page.choose();
    mockMounted.mockClear();
    page.turnTo(phone);
    expect(screen.queryByTestId('list')).toBeNull();
    expect(screen.getByTestId('title').props.children).toBe('Help and feedback');
    expect(shown()).toBe('support');
    page.turnTo(iPad);
    expect(shown()).toBe('support');
    expect(mockMounted).not.toHaveBeenCalled();
  });
});
