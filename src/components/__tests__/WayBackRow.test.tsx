import { fireEvent, render, screen } from '@testing-library/react-native';
import { WayBackRow } from '../WayBackRow';
import type { WayBack } from '@/lib/way-back';

const mockNavigate = jest.fn();
const mockWayBack = { value: null as WayBack | null };

jest.mock('expo-router', () => ({ useRouter: () => ({ navigate: mockNavigate }) }));
jest.mock('@/hooks/useWayBack', () => ({ useWayBack: () => mockWayBack.value }));

jest.mock('@/lib/theme', () => ({
  useTheme: () => ({ colors: { accent: '#c9a15a', text: '#ffffff', textMuted: '#999999', backgroundElevated: '#1a1a1a', border: '#333333' } }),
}));

describe('WayBackRow', () => {
  it('draws nothing while no reading waits', () => {
    mockWayBack.value = null;
    render(<WayBackRow />);
    expect(screen.queryByTestId('way-back-row')).toBeNull();
  });

  it('reads as one button and opens the reading it names', () => {
    const href = { pathname: '/(tabs)/(today)/reading' as const, params: { devotionalId: 'dev-1', dayNumber: '3' } };
    mockWayBack.value = { kind: 'ready', note: 'Today’s reading', title: 'Learning to Return', action: 'Opens day 3', href };
    render(<WayBackRow />);
    fireEvent.press(screen.getByRole('button', { name: 'Today’s reading. Learning to Return' }));
    expect(mockNavigate).toHaveBeenCalledWith(href);
  });
});
