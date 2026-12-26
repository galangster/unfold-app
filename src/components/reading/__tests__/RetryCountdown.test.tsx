import { Text } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import { RetryCountdown } from '../RetryCountdown';

it('counts down to the next try, and never below zero', () => {
  jest.useFakeTimers();
  render(<Text testID="line"><RetryCountdown at={Date.now() + 3000} /></Text>);
  expect(screen.getByTestId('line')).toHaveTextContent('Trying again in 3s');
  act(() => { jest.advanceTimersByTime(1000); });
  expect(screen.getByTestId('line')).toHaveTextContent('Trying again in 2s');
  act(() => { jest.advanceTimersByTime(5000); });
  expect(screen.getByTestId('line')).toHaveTextContent('Trying again in 0s');
  jest.useRealTimers();
});
