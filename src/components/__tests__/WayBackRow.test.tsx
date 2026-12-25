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

  it('leads to the place it is given, whether or not a reading waits', () => {
    mockWayBack.value = null;
    const href = { pathname: '/(tabs)/(today)/reading' as const, params: { devotionalId: 'dev-1', dayNumber: '2' } };
    const onUsed = jest.fn();
    const clock = jest.spyOn(Date, 'now').mockReturnValueOnce(1).mockReturnValueOnce(2);
    render(<WayBackRow to={{ kind: 'left', note: 'Back to your reading', title: 'A slower yes', action: 'Opens day 2', href }} onUsed={onUsed} />);
    const row = screen.getByRole('button', { name: 'Back to your reading. A slower yes' });
    mockNavigate.mockClear();
    fireEvent.press(row);
    fireEvent.press(row);
    clock.mockRestore();
    expect(onUsed).toHaveBeenCalledTimes(2);
    // Each tap is a new request, or a reading that was swiped to another day would stay there.
    expect(mockNavigate.mock.calls.map(([to]) => to)).toEqual(['1', '2'].map((dayRequest) => ({ ...href, params: { ...href.params, dayRequest } })));
  });
});
