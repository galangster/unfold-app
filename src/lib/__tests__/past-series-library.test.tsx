import { Alert } from 'react-native';
import { act, fireEvent, render, within } from '@testing-library/react-native';
import StudyYourSkyScreen from '@/app/(tabs)/(study)/your-sky';
import TodayYourSkyScreen from '@/app/(tabs)/(today)/your-sky';
import { PastSeriesLibraryScreen } from '@/app/(tabs)/(you)/past-devotionals';
import YourSkyScreen from '@/app/(tabs)/(you)/your-sky';
import { SKY_FIGURES, skyFigureFor } from '../sky-figures';
import type { Devotional, DevotionalDay } from '../store';

const mockPush = jest.fn();
const mockNavigate = jest.fn();
const mockExport = jest.fn(async (..._args: unknown[]) => true);
const mockShare = jest.fn();
let mockPolicy = 'granted';
let mockState: Record<string, unknown> & { removeDevotional: jest.Mock };

jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, navigate: mockNavigate, back: jest.fn() }) }));
jest.mock('react-native-reanimated', () => {
  const { ScrollView, View } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: { ScrollView, View },
    runOnJS: (run: unknown) => run, useAnimatedReaction: jest.fn(), useAnimatedScrollHandler: () => jest.fn(), useAnimatedStyle: () => ({}),
    useDerivedValue: (read: () => unknown) => ({ value: read() }), useSharedValue: (value: unknown) => ({ value }), withTiming: (value: unknown) => value,
    Easing: { bezier: () => () => 0, in: () => undefined, out: () => undefined, inOut: () => undefined },
  };
});
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: jest.requireActual('react-native').View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@shopify/flash-list', () => ({ FlashList: jest.requireActual('react-native').FlatList }));
jest.mock('@/components/light/LightField', () => ({ LightField: () => null }));
jest.mock('@/components/light/useFlow', () => ({ useFlow: () => ({ value: 0 }) }));
jest.mock('@/components/library/library-sky-shader', () => ({ librarySkyEffect: () => null }));
jest.mock('@/components/library/SeriesShareSheet', () => ({ SeriesShareSheet: (props: object) => { mockShare(props); return null; } }));
jest.mock('@/components/ui/ActionSheet', () => ({
  ActionSheet: ({ visible, actions }: { visible: boolean; actions: { id: string; title: string; onPress: () => void }[] }) => {
    const { Text } = jest.requireActual('react-native');
    return visible ? actions.map(({ id, title, onPress }) => <Text key={id} testID={`option-${id}`} onPress={onPress}>{title}</Text>) : null;
  },
}));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: true }) }));
jest.mock('@/hooks/useCrossTabBack', () => ({ useCrossTabBack: () => ({ handleBack: jest.fn(), isFromHome: false }) }));
jest.mock('@/hooks/usePremiumAccessPolicy', () => ({ usePremiumAccessPolicy: () => mockPolicy }));
jest.mock('@/lib/haptics', () => ({ Touch: { tap: jest.fn(), select: jest.fn(), soft: jest.fn() } }));
jest.mock('@/lib/sentry', () => ({ addAppBreadcrumb: jest.fn() }));
jest.mock('@/lib/pdf-export', () => ({ exportDevotionalToPDF: (...args: unknown[]) => mockExport(...args), isPDFExportSupported: () => true }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: jest.requireActual('@/constants/colors').DarkColors }) }));
jest.mock('@/lib/store', () => ({
  useUnfoldStore: Object.assign((pick: (state: object) => unknown) => pick(mockState), { getState: () => mockState }),
}));

const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
const series = (id: string, total: number, read: number, last: number) => ({
  id, title: `Series ${id}`, totalDays: total, currentDay: Math.min(total, read + 1), createdAt: ago(last + total), generationMode: 'progressive',
  days: Array.from({ length: Math.min(total, read + 1) }, (_, i) => ({
    dayNumber: i + 1, title: `Title ${i + 1}`, isRead: i < read, readAt: i < read ? ago(last + read - i) : undefined,
  }) as DevotionalDay),
}) as Devotional;
const open = (devotionals: Devotional[], over: object = {}, Screen = PastSeriesLibraryScreen) => {
  mockState = { devotionals, currentDevotionalId: 'now', journalEntries: [], checkIns: [], bibleReaderSettings: { translation: 'BSB' }, removeDevotional: jest.fn(), ...over };
  return render(<Screen />);
};
const now = series('now', 7, 3, 1);
const past = series('past', 4, 4, 30);

describe('your library', () => {
  beforeEach(() => { jest.clearAllMocks(); mockPolicy = 'granted'; });

  it('puts the series being read first, in the sky and in the list, whatever is newer', () => {
    const view = open([series('newer', 4, 4, 0), past, now]);
    const ids = (kind: string) => view.getAllByTestId(new RegExp(`^library-${kind}-`)).map((item) => item.props.testID.replace(`library-${kind}-`, ''));
    expect([...new Set(ids('picture'))]).toEqual(['now', 'newer', 'past']);
    expect([...new Set(ids('row'))]).toEqual(['now', 'newer', 'past']);
    expect(view.getByText('Reading now · 3 of 7 days')).toBeTruthy();
    expect(view.getByText(`${new Set([past, series('newer', 4, 4, 0)].map(({ id, createdAt }) => skyFigureFor(id, createdAt).key)).size} of ${SKY_FIGURES.length} pictures from scripture`)).toBeTruthy();
  });

  it('names a picture only once every day of it was read', () => {
    const view = open([now, past]);
    expect(view.getByTestId('library-picture-past').props.accessibilityLabel).toContain(`Its days drew ${skyFigureFor('past', past.createdAt).name}`);
    expect(view.getByTestId('library-picture-now').props.accessibilityLabel).toBe('Series now. Reading now · 3 of 7 days');
  });

  it.each([
    ['(study)', StudyYourSkyScreen], ['(today)', TodayYourSkyScreen], ['(you)', YourSkyScreen],
  ])('opens where Your sky used to be, and keeps the reader in %s', (tab, Screen) => {
    const view = open([now, past], {}, Screen);
    fireEvent.press(view.getByTestId('library-picture-past'));
    fireEvent.press(view.getByTestId('library-row-now'));
    expect(mockPush.mock.calls).toEqual(['past', 'now'].map((id) => [{ pathname: `/(tabs)/${tab}/series-detail`, params: { id } }]));
  });

  it('brings searching and filtering with the seventh series', () => {
    const many = (count: number) => Array.from({ length: count }, (_, i) => series(`s${i}`, 4, 4, i + 1));
    const few = open(many(6), { currentDevotionalId: null });
    expect(few.queryByLabelText('Search series')).toBeNull();
    few.unmount();
    const view = open(many(7), { currentDevotionalId: null });
    fireEvent.press(view.getByText('In progress'));
    expect(view.getByText('Nothing in progress')).toBeTruthy();
    fireEvent.press(view.getByText('Show all series'));
    fireEvent.press(view.getByLabelText('Search series'));
    fireEvent.changeText(view.getByPlaceholderText('Title, reading, or scripture'), 'series s4');
    expect(view.getAllByTestId(/^library-row-/).every((row) => row.props.testID === 'library-row-s4')).toBe(true);
  });

  it('leads a reader with no series to Today', () => {
    fireEvent.press(open([]).getByText('Go to Today'));
    expect(mockNavigate).toHaveBeenCalledWith('/(tabs)/(today)');
  });
});

describe('what can be done with a series', () => {
  beforeEach(() => { jest.clearAllMocks(); mockPolicy = 'granted'; });
  const options = (over: object = {}) => {
    const view = open([now, past], over);
    fireEvent.press(view.getByLabelText('Options for Series past'));
    return view;
  };

  it('offers all of it by a tap, and by holding the picture', () => {
    const view = options();
    expect(['share', 'export', 'delete'].map((id) => within(view.getByTestId(`option-${id}`)) && view.getByTestId(`option-${id}`).props.children)).toEqual(['Share its picture', 'Keep it as a book', 'Delete series']);
    view.unmount();
    const held = open([now, past]);
    fireEvent(held.getByTestId('library-picture-now'), 'longPress');
    fireEvent.press(held.getByTestId('option-share'));
    expect(mockShare).toHaveBeenCalledWith(expect.objectContaining({ series: now }));
  });

  it('makes a book with everything the reader wrote in that series', async () => {
    const mine = { devotionalId: 'past', dayNumber: 1, content: 'Mine' };
    const view = options({ journalEntries: [mine, { ...mine, devotionalId: 'now' }], checkIns: [{ devotionalId: 'past', dayNumber: 2, moodLabel: 'Okay' }] });
    await act(async () => fireEvent.press(view.getByTestId('option-export')));
    expect(mockExport).toHaveBeenCalledWith(past, expect.objectContaining({ translation: 'BSB', journalEntries: [mine], checkIns: [expect.objectContaining({ dayNumber: 2 })] }));
  });

  it('says so when no book came of it', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    mockExport.mockResolvedValueOnce(false);
    const view = options();
    await act(async () => fireEvent.press(view.getByTestId('option-export')));
    expect(alert.mock.calls[0][0]).toBe('That didn’t export');
  });

  it('keeps the book for Premium', async () => {
    mockPolicy = 'denied';
    const view = options();
    await act(async () => fireEvent.press(view.getByTestId('option-export')));
    expect(mockPush).toHaveBeenCalledWith('/paywall');
    expect(mockExport).not.toHaveBeenCalled();
  });

  it.each([['', false], ['Words from day one.', true]])('asks before it deletes a series, and says where its pages go (%p)', (content, saysSo) => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    alert.mockClear();
    const view = options({ journalEntries: [{ devotionalId: 'past', content }] });
    fireEvent.press(view.getByTestId('option-delete'));
    expect(alert.mock.calls[0][0]).toBe('Delete this series?');
    expect(alert.mock.calls[0][1]?.includes('Recently deleted')).toBe(saysSo);
    expect(mockState.removeDevotional).not.toHaveBeenCalled();
    alert.mock.calls[0][2]?.[1].onPress?.();
    expect(mockState.removeDevotional).toHaveBeenCalledWith('past');
  });
});
