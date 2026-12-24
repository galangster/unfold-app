import { fireEvent, render, screen } from '@testing-library/react-native';
import { FeelingDoor } from '../FeelingDoor';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/components/icons', () => ({ CaretRightIcon: () => null }));
jest.mock('@/lib/theme', () => ({
  useTheme: () => ({ colors: jest.requireActual('@/constants/colors').DarkColors, isDark: true }),
}));

it('opens the feelings page', () => {
  render(<FeelingDoor />);
  fireEvent.press(screen.getByRole('button', { name: 'How are you?' }));
  expect(mockPush).toHaveBeenCalledWith('/feelings');
});
