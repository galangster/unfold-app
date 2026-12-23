import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { ReaderOutlineSheet } from '../ReaderOutlineSheet';
import type { DevotionalDay } from '@/lib/store';

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: jest.requireActual('react-native').View },
  useAnimatedStyle: () => ({}),
  useSharedValue: (value: unknown) => ({ value }),
  withTiming: (value: unknown) => value,
  Easing: new Proxy({}, { get: () => () => (value: number) => value }),
}));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: true }) }));
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn(), impactAsync: jest.fn(), ImpactFeedbackStyle: { Light: 'light' } }));
jest.mock('@/components/icons', () => new Proxy({}, { get: () => () => null }));
jest.mock('@/components/ui', () => ({ Sheet: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('@/components/ui/Button', () => ({ Button: () => null }));
jest.mock('@/lib/store', () => ({ HIGHLIGHT_COLOR_LABELS: { yellow: 'Yellow' } }));
jest.mock('@/lib/theme', () => ({
  useTheme: () => ({ colors: jest.requireActual('@/constants/colors').Colors, isDark: true }),
}));

const day = { dayNumber: 2, title: 'The Middle Hour', scriptureReference: 'Isaiah 30:15', reflectionQuestions: ['One?'], closingPrayer: 'Amen.' } as unknown as DevotionalDay;
const onJumpToSection = jest.fn();
const sheet = (currentSection: 'devotional' | 'prayer' | null) => render(
  <ReaderOutlineSheet
    visible
    onClose={jest.fn()}
    day={day}
    availableSections={new Set(['scripture', 'devotional', 'reflection'])}
    currentSection={currentSection}
    highlights={[]}
    entries={[]}
    onJumpToSection={onJumpToSection}
    onJumpToHighlight={jest.fn()}
    onOpenEntry={jest.fn()}
    onWriteReflection={jest.fn()}
  />,
);

it('marks only the part on the page, in words as well as for VoiceOver', () => {
  const view = sheet('devotional');
  expect(view.getAllByText('You are here')).toHaveLength(1);
  expect(view.getByLabelText('Devotional, The Middle Hour, You are here').props.accessibilityState).toEqual(expect.objectContaining({ selected: true }));
  expect(view.getByLabelText('Scripture, Isaiah 30:15').props.accessibilityState).toEqual(expect.objectContaining({ selected: false }));
});

it('still jumps to the marked part, so its start is one tap away', () => {
  fireEvent.press(sheet('devotional').getByLabelText(/You are here/));
  expect(onJumpToSection).toHaveBeenCalledWith('devotional');
});

it('marks nothing when the place is unknown or that part has not loaded', () => {
  expect(sheet(null).queryByText('You are here')).toBeNull();
  expect(sheet('prayer').queryByText('You are here')).toBeNull();
});
