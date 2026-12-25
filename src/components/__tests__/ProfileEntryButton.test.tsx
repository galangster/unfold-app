import { fireEvent, render } from '@testing-library/react-native';
import { ProfileEntryButton } from '@/components/ProfileEntryButton';
import { FROM_TO_ROUTE } from '@/hooks/useCrossTabBack';

const mockPush = jest.fn();
let mockName: string | undefined;
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useNavigation: jest.fn(),
  useLocalSearchParams: jest.fn(),
  useSegments: jest.fn(),
}));
jest.mock('@/components/ProfileAvatar', () => ({ ProfileAvatar: () => null }));
jest.mock('@/components/light/LitRing', () => ({ LitRing: () => null }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: jest.requireActual('@/constants/colors').DarkColors }) }));
jest.mock('@/lib/store', () => ({ useUnfoldStore: (pick: (state: unknown) => unknown) => pick({ user: { name: mockName } }) }));

const windowOf = (width: number, fontScale = 1) => jest.spyOn(require('react-native'), 'useWindowDimensions').mockReturnValue({ width, height: 852, scale: 3, fontScale });
const hidden = { includeHiddenElements: true };
beforeEach(() => { mockName = 'Sam Rivers'; windowOf(393); });
afterEach(() => jest.restoreAllMocks());

it.each(['home', 'bible', 'companion', 'journal', 'study'] as const)(
  'tells You it was opened from %s, a tab You can lead back to',
  (from) => {
    mockPush.mockClear();
    const screen = render(<ProfileEntryButton from={from} />);
    fireEvent.press(screen.getByLabelText('Sam, your profile'));
    expect(mockPush).toHaveBeenCalledWith(`/(tabs)/(you)?from=${from}`);
    expect(FROM_TO_ROUTE[from]).toBeDefined();
  },
);

it('says You until there is a name', () => {
  mockName = '  ';
  const screen = render(<ProfileEntryButton from="home" />);
  expect(screen.getByText('You', hidden)).toBeTruthy();
  expect(screen.getByLabelText('You, your profile')).toBeTruthy();
});

it.each([[320, 1], [393, 1.4]])('leaves the picture alone at %s points wide with text at %s, and still says whose it is', (width, fontScale) => {
  windowOf(width, fontScale);
  const screen = render(<ProfileEntryButton from="journal" />);
  expect(screen.queryByText('Sam', hidden)).toBeNull();
  expect(screen.getByLabelText('Sam, your profile')).toBeTruthy();
});
