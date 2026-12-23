import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { AppText } from '../AppText';
import { EmptyState } from '../EmptyState';

jest.mock('expo-haptics', () => ({ ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' }, impactAsync: jest.fn() }));
jest.mock('@/lib/theme', () => ({
  useTheme: () => ({ colors: jest.requireActual('@/constants/colors').DarkColors, isDark: true }),
}));

const Icon = (() => null) as unknown as React.ComponentProps<typeof EmptyState>['icon'];

it('says what happened and gives one way on', () => {
  const onAction = jest.fn();
  const view = render(<EmptyState icon={Icon} title="Nothing here." message="Notes you delete come here." actionLabel="Go back" onAction={onAction} />);
  expect(view.getByRole('header')).toHaveTextContent('Nothing here.');
  fireEvent.press(view.getByText('Go back'));
  expect(onAction).toHaveBeenCalledTimes(1);
});

it('shows no button without a label, and keeps quieter ways on', () => {
  const view = render(
    <EmptyState icon={Icon} title="No matches" onAction={jest.fn()}>
      <AppText>Try another word</AppText>
    </EmptyState>,
  );
  expect(view.queryByRole('button')).toBeNull();
  expect(view.getByText('Try another word')).toBeTruthy();
});
