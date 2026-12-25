import { fireEvent, render, screen } from '@testing-library/react-native';
import { FinishedSeries } from '../FinishedSeries';
import type { Devotional } from '@/lib/store';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, navigate: jest.fn() }) }));
jest.mock('@/lib/haptics');
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: new Proxy({}, { get: () => '#222222' }) }) }));
let mockState: Record<string, unknown>;
jest.mock('@/lib/store', () => ({ useUnfoldStore: (select: (state: unknown) => unknown) => select(mockState) }));
jest.mock('@/components/home/StartSeriesAction', () => ({ StartSeriesAction: () => null }));
jest.mock('react-native-reanimated', () => ({ Easing: new Proxy({}, { get: () => () => (value: number) => value }) }));
jest.mock('@/components/library/useSeriesOptions', () => ({ useSeriesOptions: () => ({ share: jest.fn(), keepAsBook: jest.fn(), exportingId: null, canKeepAsBook: false, sheets: null }) }));
jest.mock('@/components/light/SeriesPlate', () => ({ SeriesPlate: () => null }));
jest.mock('@/components/light/StarTouch', () => ({ StarTouch: () => null }));

const series = (length: number) => ({
  id: 'peace', title: 'Peace', totalDays: length, createdAt: '2026-12-01T12:00:00.000Z',
  days: Array.from({ length }, (_, index) => ({
    id: `day-peace-${index + 1}`, devotionalId: 'peace', dayNumber: index + 1, title: `Day ${index + 1}`,
    isRead: true, readAt: '2026-12-10T12:00:00.000Z',
  })),
}) as unknown as Devotional;

const show = (length: number) => {
  const devotional = series(length);
  mockState = { devotionals: [devotional], currentDevotionalId: devotional.id, highlights: [], bookmarks: [], journalEntries: [] };
  render(<FinishedSeries devotional={devotional} onOpenDay={jest.fn()} />);
};

it('offers Your story at the end of a series, once there is something to look back on', () => {
  show(7);
  fireEvent.press(screen.getByText('Your story, 7 days so far'));
  expect(mockPush).toHaveBeenCalledWith('/unfolded');
});

it('leaves it out after a first short series', () => {
  show(3);
  expect(screen.queryByText(/Your story/)).toBeNull();
});
