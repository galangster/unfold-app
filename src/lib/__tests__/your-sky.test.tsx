import { Dimensions } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';
import StudyYourSkyScreen from '@/app/(tabs)/(study)/your-sky';
import TodayYourSkyScreen from '@/app/(tabs)/(today)/your-sky';
import YourSkyScreen from '@/app/(tabs)/(you)/your-sky';
import { SKY_FIGURES, skyFigureFor } from '../sky-figures';
import type { Devotional, DevotionalDay } from '../store';
import { drawingLine, picturesLine, yourSky, yourSkyLabel } from '../your-sky';

const mockPush = jest.fn();
const mockNavigate = jest.fn();
const mockSky = jest.fn();
const mockStars = jest.fn();
let mockState: { devotionals: Devotional[]; currentDevotionalId: string | null } = { devotionals: [], currentDevotionalId: null };
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, navigate: mockNavigate }) }));
jest.mock('@/hooks/useCrossTabBack', () => ({ useCrossTabBack: () => ({ handleBack: jest.fn() }) }));
jest.mock('@/lib/haptics', () => ({ Touch: { tap: jest.fn() } }));
jest.mock('@shopify/flash-list', () => ({ FlashList: jest.requireActual('react-native').FlatList }));
const mockInsets = { top: 0, right: 0, bottom: 34, left: 0 };
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: jest.requireActual('react-native').View, useSafeAreaInsets: () => ({ ...mockInsets }) }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: jest.requireActual('@/constants/colors').DarkColors, isDark: true }) }));
jest.mock('@/components/light/DaySky', () => ({ DaySky: (props: object) => { mockSky(props); return null; } }));
jest.mock('@/components/light/StarTouch', () => ({ StarTouch: (props: object) => { mockStars(props); return null; } }));
jest.mock('@/components/WayBackRow', () => ({ WayBackRow: () => null }));
jest.mock('@/components/ui/ScreenHeader', () => ({ ScreenHeader: () => null }));
jest.mock('@/lib/store', () => ({ useUnfoldStore: (pick: (state: unknown) => unknown) => pick(mockState) }));

const series = (id: string, total: number, readOn: (string | null)[]): Devotional => ({
  id,
  title: `Series ${id}`,
  totalDays: total,
  currentDay: 1,
  createdAt: '2026-12-01T08:00:00.000Z',
  days: readOn.map((readAt, i) => ({ id: `${id}-${i + 1}`, dayNumber: i + 1, title: 'A day', isRead: readAt !== null, readAt: readAt ?? undefined }) as DevotionalDay),
}) as Devotional;

const early = series('early', 2, ['2026-12-02T08:00:00.000Z', '2026-12-03T08:00:00.000Z']);
const late = series('late', 1, ['2026-12-10T08:00:00.000Z']);
const skipped = series('skipped', 3, ['2026-12-12T08:00:00.000Z', null, '2026-12-14T08:00:00.000Z']);

describe('what the reader’s days have drawn', () => {
  it('keeps every finished series, the last finished first, and the one being drawn apart', () => {
    const sky = yourSky([early, skipped, late], 'skipped');
    expect(sky.drawn.map((picture) => picture.series.id)).toEqual(['late', 'early']);
    expect(sky.drawn[0].figure).toBe(skyFigureFor('late', late.createdAt));
    expect(sky.drawing).toMatchObject({ kept: [true, false, true], read: 2 });
  });

  it('has nothing being drawn once the current series is finished', () => {
    expect(yourSky([late], 'late')).toMatchObject({ drawing: null, drawn: [{ series: late }] });
  });

  it('counts a picture that two series drew once', () => {
    const { key } = skyFigureFor('early', early.createdAt);
    const twin = Array.from({ length: 200 }, (_, i) => `twin-${i}`).find((id) => skyFigureFor(id, early.createdAt).key === key)!;
    expect(yourSky([early, { ...early, id: twin }], null)).toMatchObject({ drawn: { length: 2 }, different: 1 });
  });

  it.each([
    ['no series', [], null, null],
    ['a series not begun', [series('new', 7, [null])], 'new', null],
    ['a first series', [skipped], 'skipped', '2 of 3 stars in your first picture'],
    ['one picture', [late, skipped], 'skipped', 'One picture so far'],
    ['two pictures', [late, early], null, '2 pictures so far'],
    ['the same picture twice', [late, { ...early, id: 'late' }], null, 'One picture so far'],
  ])('says so on You: %s', (_case, devotionals, current, label) => {
    expect(yourSkyLabel(yourSky(devotionals, current))).toBe(label);
  });

  it('leads on to the last day without giving the picture away', () => {
    expect(drawingLine(0, 7)).toBe('7 days will draw this one.');
    expect(drawingLine(0, 1)).toBe('One day will draw this one.');
    expect(drawingLine(3, 7)).toBe('3 of 7 stars.\nThe last one shows what they draw.');
    expect(drawingLine(6, 7)).toBe('One more day and you see what it is.');
    expect(picturesLine(3)).toBe(`3 of ${SKY_FIGURES.length} pictures from scripture`);
    expect(picturesLine(SKY_FIGURES.length)).toBe(`All ${SKY_FIGURES.length} pictures are in your sky`);
  });
});

describe('Your sky', () => {
  beforeEach(() => jest.clearAllMocks());

  it.each([['(study)', StudyYourSkyScreen], ['(today)', TodayYourSkyScreen], ['(you)', YourSkyScreen]])('shows the picture being drawn without its name, and opens a finished one in %s', (tab, Screen) => {
    mockState = { devotionals: [late, skipped], currentDevotionalId: 'skipped' };
    const view = render(<Screen />);
    expect(mockSky).toHaveBeenCalledWith(expect.objectContaining({ kept: [true, false, true], next: 1 }));
    expect(view.queryByText(new RegExp(`${skyFigureFor('skipped', skipped.createdAt).name}$`, 'i'))).toBeNull();
    const stars = mockStars.mock.calls.at(-1)![0];
    expect(stars.shown).toEqual([true, true, true]);
    stars.onOpen(3);
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: `/(tabs)/${tab === '(you)' ? '(today)' : tab}/reading`, params: { devotionalId: 'skipped', dayNumber: '3' } });
    const { name } = skyFigureFor('late', late.createdAt);
    fireEvent.press(view.getByLabelText(`${name[0].toUpperCase()}${name.slice(1)}, drawn by Series late`));
    expect(mockPush).toHaveBeenCalledWith({ pathname: `/(tabs)/${tab}/series-detail`, params: { id: 'late', inSky: '1' } });
  });

  it('draws the sky no wider than the page beside the side rail', () => {
    const { window, screen } = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
    Dimensions.set({ window: { ...window, width: 466, height: 678 }, screen });
    mockInsets.right = 84;
    mockState = { devotionals: [skipped], currentDevotionalId: 'skipped' };
    render(<YourSkyScreen />).unmount();
    mockInsets.right = 0;
    Dimensions.set({ window, screen });
    expect(mockSky.mock.calls.at(-1)![0].width).toBe(382);
    expect(mockStars.mock.calls.at(-1)![0].width).toBe(382);
  });

  it.each([[393, 852, 393, 2], [834, 1210, 834, 4], [1133, 744, 1040, 5], [1376, 1032, 1040, 5]])('fills a window of %i by %i', (width, height, skyWidth, columns) => {
    const { window, screen } = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
    Dimensions.set({ window: { ...window, width, height, fontScale: 1 }, screen });
    mockState = { devotionals: [late, early, skipped], currentDevotionalId: 'skipped' };
    const view = render(<YourSkyScreen />);
    expect(view.UNSAFE_getByType(jest.requireMock('@shopify/flash-list').FlashList).props.numColumns).toBe(columns);
    view.unmount();
    Dimensions.set({ window, screen });
    const sky = mockSky.mock.calls.at(-1)![0];
    const stars = mockStars.mock.calls.at(-1)![0];
    expect(sky.width).toBe(skyWidth);
    // A finger finds the stars where they are drawn.
    expect([stars.width, stars.height]).toEqual([sky.width, sky.height]);
  });

  it('leads a reader with no series to Today', () => {
    mockState = { devotionals: [], currentDevotionalId: null };
    const view = render(<YourSkyScreen />);
    fireEvent.press(view.getByText('Go to Today'));
    expect(mockNavigate).toHaveBeenCalledWith('/(tabs)/(today)');
  });
});
