import React from 'react';
import { render, screen } from '@testing-library/react-native';

let mockSection: string | undefined;
jest.mock('expo-router', () => ({ useLocalSearchParams: () => ({ section: mockSection }) }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: jest.requireActual('react-native').View }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: new Proxy({}, { get: () => '#888888' }) }) }));
jest.mock('@/hooks/useAdaptiveLayout', () => ({ useAdaptiveLayout: () => ({ clusterMaxWidth: 600 }) }));
jest.mock('@/hooks/useCrossTabBack', () => ({ useCrossTabBack: () => ({ handleBack: jest.fn() }) }));
jest.mock('@/components/ui/ScreenHeader', () => {
  const { Text } = jest.requireActual('react-native');
  return { ScreenHeader: ({ title }: { title: string }) => <Text testID="title">{title}</Text> };
});
jest.mock('@/components/settings/ProfileSettingsSections', () => {
  const { Text } = jest.requireActual('react-native');
  return { ProfileSettingsSections: ({ only }: { only?: string }) => <Text testID="shown">{only ?? 'every group'}</Text> };
});

import SettingsScreen from '@/app/(tabs)/(you)/settings';

it.each([
  ['reminders', 'Reminders', 'reminders'],
  ['readings', 'Your readings', 'readings'],
  ['data', 'Your data', 'data'],
  [undefined, 'Settings', 'every group'],
  ['unknown', 'Settings', 'every group'],
])('for section %s it is called %s and shows %s', (section, title, shown) => {
  mockSection = section;
  render(<SettingsScreen />);
  expect(screen.getByTestId('title').props.children).toBe(title);
  expect(screen.getByTestId('shown').props.children).toBe(shown);
});
