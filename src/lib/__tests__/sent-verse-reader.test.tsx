import React from 'react';
import { act, render } from '@testing-library/react-native';

type Seen = Record<string, never> & {
  target: { verse: number; found: boolean; key: string } | null;
  onPressVerse: (verse: number) => void;
  onReadTo: (number: number, verse: number) => void;
  number: number;
};
const mockPush = jest.fn();
let mockLoaded = true;
let mockParams: Record<string, string> = {};
let mockPage: Seen;
let mockTurn: (turningTo: number, from: number) => void;
let mockShare: () => void;
let mockTeaches: boolean;
let mockPeeks: boolean;
let mockReducedMotion = true;
const mockSave = jest.fn();
let mockToast: string | null = null;
const mockVerses = Array.from({ length: 22 }, (_, i) => ({ verse: i + 1, text: `Verse ${i + 1}.` }));

// The reader itself is what is tested, so the parts it is made of are left out.
jest.mock('react-native-reanimated', () => {
  const anim: unknown = new Proxy(() => anim, { get: () => anim });
  return { __esModule: true, default: { View: require('react-native').View, createAnimatedComponent: (part: unknown) => part }, Easing: anim, FadeIn: anim, FadeInDown: anim, FadeOut: anim, FadeOutDown: anim };
});
jest.mock('expo-router', () => ({ useIsFocused: () => true, useRouter: () => ({ push: mockPush, setParams: jest.fn() }), useLocalSearchParams: () => mockParams }));
jest.mock('expo-clipboard', () => ({}));
const mockHints = new Map<string, boolean>();
jest.mock('react-native-mmkv', () => ({ MMKV: class { getBoolean(key: string) { return mockHints.get(key); } set(key: string, value: boolean) { mockHints.set(key, value); } } }));
jest.mock('@/lib/haptics');
jest.mock('@/components/icons', () => new Proxy({}, { get: () => () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) }));
jest.mock('@/components/ui/Toast', () => ({ Toast: ({ message }: { message: string | null }) => { mockToast = message; return null; } }));
jest.mock('@/components/ui', () => ({ Sheet: () => null }));
jest.mock('@/components/bible/ChapterPager', () => ({
  ChapterPager: ({ number, onTurn, peeks, renderPage }: { number: number; onTurn: typeof mockTurn; peeks: boolean; renderPage: (page: object) => React.ReactNode }) => {
    mockTurn = onTurn;
    mockPeeks = peeks;
    return renderPage({ number, active: true, settled: true });
  },
}));
jest.mock('@/components/bible/ChapterPage', () => ({ ChapterPage: (props: Seen) => { mockPage = props; return null; } }));
jest.mock('@/components/bible/VerseActions', () => ({ VerseActions: ({ onShare }: { onShare: () => void }) => { mockShare = onShare; return null; } }));
jest.mock('@/components/bible/study/StudySheet', () => ({ Study: () => null }));
jest.mock('@/components/bible/WayBack', () => ({ WayBack: () => null }));
jest.mock('@/components/bible/ReaderHeader', () => ({ ReaderHeader: () => null }));
jest.mock('@/components/bible/ReadingSettingsSheet', () => ({ ReadingSettingsSheet: () => null }));
jest.mock('@/components/bible/PlacePicker', () => ({ PlacePicker: ({ teaches }: { teaches: boolean }) => { mockTeaches = teaches; return null; } }));
jest.mock('@/components/bible/useReaderStory', () => ({ useReaderStory: () => ({ back: null }) }));
jest.mock('@/components/bible/DownloadBibleSheet', () => ({ DownloadBibleSheet: () => null }));
jest.mock('@/components/bible/BibleNoteSheet', () => ({ BibleNoteSheet: () => null }));
jest.mock('@/components/PremiumFeatureSheet', () => ({ PremiumFeatureSheet: () => null }));
jest.mock('@/components/ScriptureExplainSheet', () => ({ ScriptureExplainSheet: () => null }));
jest.mock('@/components/SideRail', () => ({ SideRailButton: () => null, SideRailGroup: () => null, SideRailTools: () => null }));
jest.mock('@/hooks/useSideRail', () => ({ useSideRail: () => null, useTabBarContentHeight: () => 0 }));
jest.mock('@/hooks/useReaderBars', () => ({ useReaderBars: () => ({ chrome: { progress: {}, offset: {} }, away: {}, isAway: false, bringBack: jest.fn() }) }));
jest.mock('@/hooks/useIdleKeepAwake', () => ({ useIdleKeepAwake: () => jest.fn() }));
jest.mock('@/hooks/useScreenReaderEnabled', () => ({ useScreenReaderEnabled: () => false }));
jest.mock('@/hooks/useGuardedBack', () => ({ useGuardedBack: () => jest.fn() }));
jest.mock('@/hooks/useAccessibility', () => ({ ...jest.requireActual('@/hooks/useAccessibility'), useAccessibleAnimation: () => ({ reducedMotion: mockReducedMotion }) }));
jest.mock('@/hooks/usePremiumAccessPolicy', () => ({ usePremiumAccessPolicy: () => ({}) }));
jest.mock('@/hooks/useBibleDb', () => ({ useBibleDb: () => ({ isReady: mockLoaded }) }));
jest.mock('@/hooks/useBibleChapter', () => ({ useBibleChapter: () => ({ verses: mockVerses, data: mockVerses }) }));
let mockSettings = { translation: 'BSB', fontSize: 18, lineHeight: 1.6, showVerseNumbers: true };
jest.mock('@/lib/store', () => {
  const state = {
    user: null, bibleHighlights: [], bibleReadingHistory: [], get bibleReaderSettings() { return mockSettings; },
    recordBibleReading: (at: unknown) => mockSave(at), getNotesForScripture: () => [], notes: [],
  };
  return { useUnfoldStore: Object.assign((pick: (all: typeof state) => unknown) => pick(state), { getState: () => state }) };
});
jest.mock('@/lib/journal-lock', () => ({ isJournalLocked: () => false, useJournalLock: () => ({}) }));
jest.mock('@/lib/ask-companion', () => ({ beginQuestionAbout: jest.fn() }));
jest.mock('@/lib/useReadingFont', () => ({ useReadingFont: () => ({ body: 'serif' }) }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: jest.requireActual('@/constants/colors').DarkColors }) }));

import BibleReaderScreen from '@/app/(tabs)/(bible)/reader';

const sent = (chapter: number, verse: number, at: string, from = 'Sam') => ({
  bookId: '19', chapter: String(chapter), verse: String(verse), passed: String(verse), passedBy: from, at,
});

beforeEach(() => { mockHints.clear(); mockPush.mockClear(); mockSave.mockClear(); mockReducedMotion = true; mockSettings = { ...mockSettings, translation: 'BSB' }; mockToast = null; mockLoaded = true; });

describe('a verse someone sent, in the Bible reader', () => {
  it('opens at the verse with light on it, and says who it is from', () => {
    mockParams = sent(34, 1, '100');
    render(<BibleReaderScreen />);
    expect(mockPage.target).toMatchObject({ verse: 1, found: true });
    expect(mockToast).toBe('Psalm 34:1, from Sam');
  });

  it('waits with the name until the Bible is on the phone', () => {
    mockLoaded = false;
    mockParams = sent(34, 18, '100');
    const { rerender } = render(<BibleReaderScreen />);
    expect(mockToast).toBeNull();
    mockLoaded = true;
    rerender(<BibleReaderScreen />);
    expect(mockToast).toBe('Psalm 34:18, from Sam');
  });

  it("doesn't give the name to another page turned to while the Bible loads", () => {
    mockLoaded = false;
    mockParams = sent(34, 18, '100');
    const { rerender } = render(<BibleReaderScreen />);
    mockParams = { ...mockParams, bookId: '43', chapter: '4', verse: '1' };
    rerender(<BibleReaderScreen />);
    mockLoaded = true;
    rerender(<BibleReaderScreen />);
    expect(mockToast).toBeNull();
  });

  it('goes there again when the light is touched again', () => {
    mockParams = sent(34, 18, '100');
    const { rerender } = render(<BibleReaderScreen />);
    const first = mockPage.target?.key;
    mockParams = sent(34, 18, '200', '');
    rerender(<BibleReaderScreen />);
    expect(mockPage.target).toMatchObject({ verse: 18, found: true });
    expect(mockPage.target?.key).not.toBe(first);
    expect(mockToast).toBe('Psalm 34:18');
  });

  it('says it once, and not of the page turned to afterwards', () => {
    mockParams = sent(34, 18, '100');
    const { rerender } = render(<BibleReaderScreen />);
    mockParams = { ...mockParams, chapter: '35', verse: '1' };
    rerender(<BibleReaderScreen />);
    expect(mockToast).toBe('Psalm 34:18, from Sam');
    expect(mockPage.target?.found).not.toBe(true);
  });

  it('holds back the tip about the place button while it says who it is from', () => {
    mockParams = { bookId: '19', chapter: '34' };
    render(<BibleReaderScreen />);
    expect(mockTeaches).toBe(true);
    mockParams = sent(34, 18, '100');
    render(<BibleReaderScreen />);
    expect(mockTeaches).toBe(false);
  });

  it("leaves the reader's own place alone until they read on from it", () => {
    mockParams = sent(34, 18, '100');
    render(<BibleReaderScreen />);
    const { number } = mockPage;
    act(() => mockPage.onReadTo(number, 18));
    // A small nudge shows the verses that stood above it.
    act(() => mockPage.onReadTo(number, 16));
    expect(mockSave).not.toHaveBeenCalled();
    act(() => mockPage.onReadTo(number, 20));
    act(() => mockPage.onReadTo(number, 18));
    expect(mockSave.mock.calls.map(([at]) => at.verse)).toEqual([20, 18]);
  });

  it('keeps that place through one light after another, and through a change of translation', () => {
    mockParams = { bookId: '19', chapter: '34', verse: '3' };
    const { rerender } = render(<BibleReaderScreen />);
    act(() => mockPage.onReadTo(mockPage.number, 3));
    mockSave.mockClear();
    for (const params of [sent(35, 5, '100'), sent(34, 18, '200')]) {
      mockParams = params;
      rerender(<BibleReaderScreen />);
      act(() => mockPage.onReadTo(mockPage.number, Number(params.verse)));
    }
    mockSettings = { ...mockSettings, translation: 'KJV' };
    rerender(<BibleReaderScreen />);
    expect(mockSave).not.toHaveBeenCalled();
  });

  it('shows that pages turn on the next page opened after it', () => {
    mockReducedMotion = false;
    mockParams = sent(34, 18, '100');
    const { rerender } = render(<BibleReaderScreen />);
    expect(mockPeeks).toBe(false);
    mockParams = { bookId: '43', chapter: '3', verse: '16', at: '100' };
    rerender(<BibleReaderScreen />);
    expect(mockPeeks).toBe(true);
  });

  it('no longer shows it to a reader who has turned a page', () => {
    mockReducedMotion = false;
    mockParams = { bookId: '19', chapter: '34' };
    const { rerender } = render(<BibleReaderScreen />);
    expect(mockPeeks).toBe(true);
    mockParams = sent(34, 18, '100');
    rerender(<BibleReaderScreen />);
    expect(mockPeeks).toBe(false);
    act(() => mockTurn(mockPage.number + 1, mockPage.number));
    mockParams = { ...mockParams, chapter: '35', verse: '1' };
    rerender(<BibleReaderScreen />);
    expect(mockPage.target).toBeNull();
    expect(mockPeeks).toBe(false);
  });

  it("moves the reader's place when the page is turned from it", () => {
    mockParams = sent(34, 18, '100');
    const { rerender } = render(<BibleReaderScreen />);
    act(() => mockTurn(mockPage.number + 1, mockPage.number));
    mockParams = { ...mockParams, chapter: '35', verse: '1' };
    rerender(<BibleReaderScreen />);
    expect(mockSave).toHaveBeenLastCalledWith(expect.objectContaining({ chapter: 35, verse: 1 }));
  });

  it('saves the place of any other verse that is opened', () => {
    mockParams = { bookId: '19', chapter: '34', verse: '18' };
    render(<BibleReaderScreen />);
    expect(mockSave).toHaveBeenCalledWith(expect.objectContaining({ chapter: 34, verse: 18 }));
  });
});

describe('Share, on verses picked in the reader', () => {
  const share = (...verses: number[]) => {
    mockParams = { bookId: '19', chapter: '34' };
    render(<BibleReaderScreen />);
    for (const verse of verses) act(() => mockPage.onPressVerse(verse));
    act(() => mockShare());
    return mockPush.mock.calls[0][0];
  };
  it('sends a verse as a light', () => {
    expect(share(18)).toEqual({ pathname: '/pass-light', params: { bookId: '19', chapter: '34', verses: '18', text: 'Verse 18.', translation: 'BSB' } });
  });
  it('sends a long passage as a picture', () => {
    expect(share(1, 2, 3, 4, 5, 6, 7, 8, 9)).toMatchObject({ pathname: '/share-card', params: { reference: 'Psalm 34:1-9' } });
  });
});
