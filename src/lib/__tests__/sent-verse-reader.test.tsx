import React from 'react';
import { act, render } from '@testing-library/react-native';

type Seen = Record<string, never> & {
  target: { verse: number; found: boolean; key: string } | null;
  onPressVerse: (verse: number) => void;
};
const mockPush = jest.fn();
let mockLoaded = true;
let mockParams: Record<string, string> = {};
let mockPage: Seen;
let mockShare: () => void;
let mockToast: string | null = null;
const mockVerses = Array.from({ length: 22 }, (_, i) => ({ verse: i + 1, text: `Verse ${i + 1}.` }));

// The reader itself is what is tested, so the parts it is made of are left out.
jest.mock('react-native-reanimated', () => {
  const anim: unknown = new Proxy(() => anim, { get: () => anim });
  return { __esModule: true, default: { View: require('react-native').View, createAnimatedComponent: (part: unknown) => part }, Easing: anim, FadeIn: anim, FadeInDown: anim, FadeOut: anim, FadeOutDown: anim };
});
jest.mock('expo-router', () => ({ useIsFocused: () => true, useRouter: () => ({ push: mockPush, setParams: jest.fn() }), useLocalSearchParams: () => mockParams }));
jest.mock('expo-clipboard', () => ({}));
jest.mock('@/lib/haptics');
jest.mock('@/components/icons', () => new Proxy({}, { get: () => () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) }));
jest.mock('@/components/ui/Toast', () => ({ Toast: ({ message }: { message: string | null }) => { mockToast = message; return null; } }));
jest.mock('@/components/ui', () => ({ Sheet: () => null }));
jest.mock('@/components/bible/ChapterPager', () => ({
  ChapterPager: ({ number, renderPage }: { number: number; renderPage: (page: object) => React.ReactNode }) => renderPage({ number, active: true, settled: true }),
}));
jest.mock('@/components/bible/ChapterPage', () => ({ ChapterPage: (props: Seen) => { mockPage = props; return null; } }));
jest.mock('@/components/bible/VerseActions', () => ({ VerseActions: ({ onShare }: { onShare: () => void }) => { mockShare = onShare; return null; } }));
jest.mock('@/components/bible/study/StudySheet', () => ({ Study: () => null }));
jest.mock('@/components/bible/WayBack', () => ({ WayBack: () => null }));
jest.mock('@/components/bible/ReaderHeader', () => ({ ReaderHeader: () => null }));
jest.mock('@/components/bible/ReadingSettingsSheet', () => ({ ReadingSettingsSheet: () => null }));
jest.mock('@/components/bible/PlacePicker', () => ({ PlacePicker: () => null }));
jest.mock('@/components/bible/useReaderStory', () => ({ useReaderStory: () => ({}) }));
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
jest.mock('@/hooks/useAccessibility', () => ({ ...jest.requireActual('@/hooks/useAccessibility'), useAccessibleAnimation: () => ({ reducedMotion: true }) }));
jest.mock('@/hooks/usePremiumAccessPolicy', () => ({ usePremiumAccessPolicy: () => ({}) }));
jest.mock('@/hooks/useBibleDb', () => ({ useBibleDb: () => ({ isReady: mockLoaded }) }));
jest.mock('@/hooks/useBibleChapter', () => ({ useBibleChapter: () => ({ verses: mockVerses, data: mockVerses }) }));
jest.mock('@/lib/store', () => {
  const state = {
    user: null, bibleHighlights: [], bibleReadingHistory: [], bibleReaderSettings: { translation: 'BSB', fontSize: 18, lineHeight: 1.6, showVerseNumbers: true },
    recordBibleReading: jest.fn(), getNotesForScripture: () => [], notes: [],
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

beforeEach(() => { mockPush.mockClear(); mockToast = null; mockLoaded = true; });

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
