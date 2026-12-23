import { fireEvent, render } from '@testing-library/react-native';
import { ProfileEntryButton } from '@/components/ProfileEntryButton';
import { FROM_TO_ROUTE } from '@/hooks/useCrossTabBack';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useNavigation: jest.fn(),
  useLocalSearchParams: jest.fn(),
  useSegments: jest.fn(),
}));
jest.mock('@/components/ProfileAvatar', () => ({ ProfileAvatar: () => null }));

it.each(['bible', 'companion', 'journal', 'study'] as const)(
  'tells You it was opened from %s, a tab You can lead back to',
  (from) => {
    mockPush.mockClear();
    const screen = render(<ProfileEntryButton from={from} />);
    fireEvent.press(screen.getByLabelText('Open profile'));
    expect(mockPush).toHaveBeenCalledWith(`/(tabs)/(you)?from=${from}`);
    expect(FROM_TO_ROUTE[from]).toBeDefined();
  },
);
