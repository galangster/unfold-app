import { fireEvent, render, screen } from '@testing-library/react-native';
import { PremiumDoor } from '../PremiumDoor';

const mockPush = jest.fn();
let mockPolicy = 'denied';

jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/constants/light', () => ({ Glowing: { behindWords: { dark: 0.1, light: 0.1 } } }));
jest.mock('react-native-gesture-handler', () => ({ TouchableOpacity: jest.requireActual('react-native').TouchableOpacity }));
jest.mock('@/components/icons', () => new Proxy({}, { get: () => () => null }));
jest.mock('@/components/light/LightPool', () => ({ LightPool: () => null }));
jest.mock('@/components/light/useLight', () => ({ useLight: () => ({ light: '#ffffff', mode: 'dark' }) }));
jest.mock('@/hooks/usePremiumAccessPolicy', () => ({ usePremiumAccessPolicy: () => mockPolicy }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: jest.requireActual('@/constants/colors').DarkColors }) }));

describe('PremiumDoor', () => {
  it('opens the Premium page for a reader without Premium', () => {
    render(<PremiumDoor />);
    fireEvent.press(screen.getByTestId('premium-door'));
    expect(mockPush).toHaveBeenCalledWith('/paywall');
  });

  it.each(['granted', 'unknown'])('stays away while access is %s', (policy) => {
    mockPolicy = policy;
    render(<PremiumDoor />);
    expect(screen.queryByTestId('premium-door')).toBeNull();
  });
});
