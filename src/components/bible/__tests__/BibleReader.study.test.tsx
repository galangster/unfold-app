import type { ComponentProps } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import BibleReaderScreen from '../../../app/(tabs)/(bible)/reader';
import { ChapterPage } from '../ChapterPage';
import { ChapterPager } from '../ChapterPager';
import { Study } from '../study/StudySheet';
import { VerseActions } from '../VerseActions';
import { WayBack } from '../WayBack';

const mockNothing = () => null;
const mockWindow = { width: 1194, height: 834, fontScale: 1, scale: 2 };
let mockParams: Record<string, string> = {};
let mockRedraw = () => {};
const mockRouter = {
  setParams: (next: Record<string, string>) => { mockParams = { ...mockParams, ...next }; mockRedraw(); },
  push: jest.fn(),
};
const mockState = {
  bibleReaderSettings: { translation: 'BSB', fontSize: 20, lineHeightMultiplier: 1.8, showVerseNumbers: true },
  bibleHighlights: [], notes: [], bibleReadingHistory: [], getNotesForScripture: () => [], recordBibleReading: () => {},
};
const mockChapter = { verses: [{ verse: 16, text: 'For God so loved the world.' }] };
const mockBars = { chrome: { offset: {}, progress: {} }, away: { value: 0 }, isAway: false, bringBack: () => {} };
const mockStayAwake = () => {};

jest.mock('@/lib/journal-lock', () => ({ isJournalLocked: () => false, useJournalLock: () => false }));
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockWindow }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 24, right: 0, bottom: 20, left: 0 }) }));
jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useRouter: () => mockRouter,
  useLocalSearchParams: () => {
    const [, set] = jest.requireActual('react').useState(0);
    mockRedraw = () => set((times: number) => times + 1);
    return mockParams;
  },
}));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: jest.requireActual('react-native').View },
  Easing: new Proxy({}, { get: () => () => (value: number) => value }),
}));
jest.mock('react-native-mmkv', () => ({ MMKV: class { getBoolean() { return true; } } }));
jest.mock('expo-clipboard', () => ({}));
jest.mock('@/components/icons', () => new Proxy({}, { get: (_target, name) => (name === '__esModule' ? true : mockNothing) }));
jest.mock('@/lib/store', () => ({
  useUnfoldStore: Object.assign((pick: (state: typeof mockState) => unknown) => pick(mockState), { getState: () => mockState }),
}));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: {}, isDark: true }) }));
jest.mock('@/lib/useReadingFont', () => ({ useReadingFont: () => ({ body: 'Serif' }) }));
jest.mock('@/lib/lamp-read', () => ({ useLampRead: () => {} }));
jest.mock('@/lib/haptics', () => ({ Touch: new Proxy({}, { get: () => () => {} }) }));
jest.mock('@/lib/ask-companion', () => ({}));
jest.mock('@/lib/note-html', () => ({}));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: true }) }));
jest.mock('@/hooks/useGuardedBack', () => ({ useGuardedBack: () => () => {} }));
jest.mock('@/hooks/useIdleKeepAwake', () => ({ useIdleKeepAwake: () => mockStayAwake }));
jest.mock('@/hooks/useReaderBars', () => ({ useReaderBars: () => mockBars }));
jest.mock('@/hooks/useScreenReaderEnabled', () => ({ useScreenReaderEnabled: () => false }));
jest.mock('@/hooks/usePremiumAccessPolicy', () => ({ usePremiumAccessPolicy: () => 'granted' }));
jest.mock('@/hooks/useBibleChapter', () => ({ useBibleChapter: () => mockChapter }));
jest.mock('@/hooks/useBibleDb', () => ({ useBibleDb: () => ({ isReady: true }) }));
jest.mock('@/components/ui', () => ({ Sheet: () => null, alpha: () => '' }));
jest.mock('@/components/ui/AppText', () => ({ AppText: () => null }));
jest.mock('@/components/ui/Toast', () => ({ Toast: () => null }));
jest.mock('@/components/ui/PressFade', () => ({ PressFade: () => null }));
jest.mock('@/components/ui/PressScale', () => ({ PressScale: () => null }));
jest.mock('@/components/SideRail', () => ({ SideRailButton: () => null, SideRailGroup: () => null, SideRailTools: () => null }));
jest.mock('@/components/PremiumFeatureSheet', () => ({ PremiumFeatureSheet: () => null }));
jest.mock('@/components/ScriptureExplainSheet', () => ({ ScriptureExplainSheet: () => null }));
jest.mock('@/components/bible/BibleNoteSheet', () => ({ BibleNoteSheet: () => null }));
jest.mock('@/components/bible/PlacePicker', () => ({ PlacePicker: () => null }));
jest.mock('@/components/bible/ChapterPage', () => ({ ChapterPage: () => null }));
jest.mock('@/components/bible/ChapterPager', () => ({
  ChapterPager: ({ number, renderPage }: ComponentProps<typeof ChapterPager>) =>
    renderPage({ number, active: true, settled: true, scrollGesture: {} as never }),
}));
jest.mock('@/components/bible/DownloadBibleSheet', () => ({ DownloadBibleSheet: () => null }));
jest.mock('@/components/bible/ReaderHeader', () => ({ ReaderHeader: () => null }));
jest.mock('@/components/bible/ReadingSettingsSheet', () => ({ ReadingSettingsSheet: () => null }));
jest.mock('@/components/bible/VerseActions', () => ({ VerseActions: () => null }));
jest.mock('@/components/bible/WayBack', () => ({ WayBack: () => null }));
jest.mock('@/components/bible/study/StudySheet', () => ({ Study: () => null }));

let tree: ReactTestRenderer;
const study = () => tree.root.findByType(Study).props;
const page = () => tree.root.findByType(ChapterPage).props;
const pager = () => tree.root.findByType(ChapterPager).props;
const tray = () => tree.root.findByType(VerseActions).props;
const wayBack = () => tree.root.findByType(WayBack).props;
const choose = (verse: number) => act(() => page().onPressVerse(verse));
const openStudy = () => {
  choose(16);
  act(() => tray().onStudy!());
};
const turnWindow = (width: number, height: number) => act(() => {
  Object.assign(mockWindow, { width, height });
  mockRedraw();
});

beforeEach(() => {
  Object.assign(mockWindow, { width: 1194, height: 834 });
  mockParams = { bookId: '43', chapter: '3', verse: '16' };
  act(() => { tree = create(<BibleReaderScreen />); });
});
afterEach(() => act(() => tree.unmount()));

it('gives half of a wide window to Study, which follows the chosen verses', () => {
  expect(pager().width).toBe(1194);
  openStudy();
  expect(study()).toMatchObject({ visible: true, beside: { width: 597 } });
  expect(pager().width).toBe(597);
  expect(tray().onStudy).toBeUndefined();
  choose(17);
  expect(study().passage!.reference).toBe('John 3:16-17');
  act(() => study().onClose());
  expect(study().visible).toBe(false);
  expect(pager().width).toBe(1194);
});

it('keeps Study on its verse while a passage is opened, one step from it', () => {
  openStudy();
  act(() => study().onGo({ bookId: 45, chapter: 5, verse: 8 }));
  act(() => study().onGo({ bookId: 62, chapter: 4, verse: 9 }));
  expect(mockParams).toMatchObject({ bookId: '62', chapter: '4', verse: '9' });
  expect(study()).toMatchObject({ visible: true, passage: { reference: 'John 3:16' } });
  expect(wayBack().reference).toBe('John 3:16');
  act(() => wayBack().onBack());
  expect(mockParams).toMatchObject({ bookId: '43', chapter: '3', verse: '16' });
});

it('never studies the chosen verses in another chapter that is opened from outside', () => {
  openStudy();
  act(() => mockRouter.setParams({ bookId: '65', chapter: '1', verse: '3' }));
  expect(page().chosen.size).toBe(0);
  expect(study().passage!.reference).toBe('John 3:16');
  choose(3);
  expect(study().passage!.reference).toBe('Jude 1:3');
});

it('opens over the page where there is room for one, and moves beside it as the window turns', () => {
  turnWindow(834, 1194);
  openStudy();
  expect(study()).toMatchObject({ visible: true, beside: null });
  expect(pager().width).toBe(834);
  expect(tray().onStudy).toBeDefined();
  turnWindow(1194, 834);
  expect(study()).toMatchObject({ visible: true, beside: { width: 597 }, passage: { reference: 'John 3:16' } });
});

it('hands every page the same verse handlers, so choosing a verse or turning a page draws no other verses again', () => {
  const { onPressVerse, onHoldVerse } = page();
  choose(16);
  act(() => page().onHoldVerse(18, true));
  expect([...page().chosen]).toEqual([16, 17, 18]);
  act(() => page().onHoldVerse(17, false));
  expect([...page().chosen]).toEqual([16, 17]);
  act(() => pager().onTurn(1001, 1000));
  expect(page().onPressVerse).toBe(onPressVerse);
  expect(page().onHoldVerse).toBe(onHoldVerse);
  choose(2);
  expect([...page().chosen]).toEqual([2]);
});
