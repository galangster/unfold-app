import renderer, { act } from 'react-test-renderer';
import BibleSearchScreen from '../../../app/(tabs)/(bible)/search';

const mockUseBibleSearch = jest.fn((_options: unknown) => ({ query: '' }));
let mockWords: string | undefined;

jest.mock('expo-router', () => ({ useLocalSearchParams: () => ({ q: mockWords }), useRouter: () => ({ push: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: () => null }));
jest.mock('@/components/bible/DownloadBibleSheet', () => ({ DownloadBibleSheet: () => null }));
jest.mock('@/components/bible/search/SearchPrompt', () => ({ SearchPrompt: () => null }));
jest.mock('@/components/bible/search/SearchResults', () => ({ SearchResults: () => null }));
jest.mock('@/components/icons', () => ({ MagnifyingGlassIcon: () => null }));
jest.mock('@/components/ui/Input', () => ({ Input: () => null }));
jest.mock('@/components/ui/ScreenHeader', () => ({ ScreenHeader: () => null }));
jest.mock('@/hooks/useBibleDb', () => ({ useBibleDb: () => ({ isReady: true }) }));
jest.mock('@/hooks/useBibleSearch', () => ({ useBibleSearch: (options: unknown) => mockUseBibleSearch(options) }));
jest.mock('@/hooks/useGuardedBack', () => ({ useGuardedBack: () => jest.fn() }));
jest.mock('@/lib/ambient-sound-chrome', () => ({ useAmbientPlayerScrollPadding: () => 0 }));
jest.mock('@/lib/store', () => ({ useUnfoldStore: (pick: (state: unknown) => unknown) => pick({ bibleReaderSettings: { translation: 'KJV' } }) }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: {} }) }));

it('looks for the words that the companion sends along', () => {
  mockWords = 'steadfast love';
  act(() => { renderer.create(<BibleSearchScreen />); });
  expect(mockUseBibleSearch).toHaveBeenLastCalledWith({ translation: 'KJV', opensWith: 'steadfast love', databaseReady: true });
});
