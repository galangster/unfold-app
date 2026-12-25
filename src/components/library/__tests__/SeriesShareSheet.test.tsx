import { act, fireEvent, render } from '@testing-library/react-native';
import { Alert, ScrollView } from 'react-native';
import { SeriesShareSheet } from '../SeriesShareSheet';
import type { Devotional } from '@/lib/store';

const mockShare = jest.fn(async (_title: string, _capture: () => Promise<string>) => 'shared');
const mockCapture = jest.fn(async (..._args: unknown[]) => 'file:///picture.png');
const mockXml = jest.fn();
const mockKept: Record<string, string> = {};
jest.mock('react-native-reanimated', () => ({ Easing: { bezier: () => () => 0, in: () => undefined, out: () => undefined, inOut: () => undefined } }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
jest.mock('react-native-svg', () => ({ SvgXml: (props: { xml: string }) => { mockXml(props.xml); return null; } }));
jest.mock('react-native-view-shot', () => ({ captureRef: (...args: unknown[]) => mockCapture(...args) }));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { initialWindowMetrics: null, SafeAreaProvider: View, SafeAreaView: View };
});
jest.mock('@/components/icons', () => ({ ExportIcon: () => null, XIcon: () => null }));
jest.mock('@/components/ui/CloseButton', () => ({ CloseButton: () => null }));
jest.mock('@/components/ui/Button', () => ({
  Button: ({ label, loading, onPress, testID }: { label: string; loading: boolean; onPress: () => void; testID: string }) => {
    const { Text } = jest.requireActual('react-native');
    return <Text testID={testID} onPress={loading ? undefined : onPress}>{label}</Text>;
  },
}));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: true }) }));
jest.mock('@/lib/share-series-picture', () => ({ shareSeriesPicture: (title: string, capture: () => Promise<string>) => mockShare(title, capture) }));
jest.mock('@/lib/mmkv-storage', () => ({ mmkvStorage: { getItem: (key: string) => mockKept[key] ?? null, setItem: (key: string, value: string) => { mockKept[key] = value; } } }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: jest.requireActual('@/constants/colors').DarkColors }) }));

const series = (read: number) => ({
  id: 's1', title: 'The quiet', totalDays: 2, currentDay: 2, createdAt: '2026-12-01T08:00:00.000Z',
  days: [1, 2].map((dayNumber) => ({ dayNumber, title: 'A day', isRead: dayNumber <= read, readAt: '2026-12-03T08:00:00.000Z' })),
}) as unknown as Devotional;

const open = async (read = 2) => {
  jest.useFakeTimers();
  const view = render(<SeriesShareSheet series={series(read)} onClose={jest.fn()} />);
  const page = view.UNSAFE_getByType(ScrollView);
  await act(async () => page.props.onLayout({ nativeEvent: { layout: { width: 390, height: 520 } } }));
  await act(async () => { jest.advanceTimersByTime(100); });
  return view;
};

describe('sharing a series’ picture', () => {
  beforeEach(() => { jest.clearAllMocks(); Object.keys(mockKept).forEach((key) => delete mockKept[key]); });
  afterEach(() => jest.useRealTimers());

  it('says what the days drew only once they all were read', async () => {
    const whole = await open();
    expect(whole.getByText(/^2 days drew /)).toBeTruthy();
    whole.unmount();
    const begun = await open(1);
    expect(begun.queryByText(/drew/)).toBeNull();
    expect(begun.getByText('1 of 2 days')).toBeTruthy();
  });

  it('shares it at one size from every phone, and remembers the background', async () => {
    const view = await open();
    fireEvent.press(view.getByLabelText('Paper'));
    await act(async () => { jest.advanceTimersByTime(100); });
    await act(async () => fireEvent.press(view.getByTestId('share-series-picture')));
    expect(mockShare).toHaveBeenCalledWith('The quiet', expect.any(Function));
    await mockShare.mock.calls[0][1]();
    const { width, height } = mockCapture.mock.calls[0][1] as { width: number; height: number };
    expect(height / width).toBeCloseTo(1.25);
    view.unmount();
    expect((await open()).getByLabelText('Paper').props.accessibilityState.selected).toBe(true);
  });

  it('says so when it could not be shared, and stays quiet when the reader changed their mind', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const view = await open();
    mockShare.mockRejectedValueOnce(new Error('User cancelled'));
    await act(async () => fireEvent.press(view.getByTestId('share-series-picture')));
    expect(alert).not.toHaveBeenCalled();
    mockShare.mockRejectedValueOnce(new Error('No room'));
    await act(async () => fireEvent.press(view.getByTestId('share-series-picture')));
    expect(alert.mock.calls[0][0]).toBe('That didn’t share');
  });
});
