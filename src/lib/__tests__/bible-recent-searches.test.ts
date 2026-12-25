import { mmkvStorage } from '@/lib/mmkv-storage';
import { forgetSearches, keepSearch, recentSearches, RECENT_SEARCHES_KEY } from '@/lib/bible-recent-searches';

beforeEach(forgetSearches);

it('keeps the last six, newest first, and the same words once', () => {
  ['love', 'hope', 'peace', 'joy', 'faith', 'grace', ' Love ', ''].forEach(keepSearch);
  expect(recentSearches()).toEqual(['Love', 'grace', 'faith', 'joy', 'peace', 'hope']);
});

it('forgets them when asked', () => {
  keepSearch('love');
  forgetSearches();
  expect(recentSearches()).toEqual([]);
});

it('starts empty when what was kept can’t be read', () => {
  mmkvStorage.setItem(RECENT_SEARCHES_KEY, '{oops');
  expect(recentSearches()).toEqual([]);
});
