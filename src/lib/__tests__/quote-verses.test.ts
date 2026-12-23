import { quoteVerses } from '../bible-constants';

const text = (verse: number) => `Verse ${verse}.`;

describe('quoteVerses', () => {
  it('quotes one verse and a run of verses as before', () => {
    expect(quoteVerses('John', 3, [16], text)).toEqual({ text: 'Verse 16.', reference: 'John 3:16' });
    expect(quoteVerses('Psalms', 23, new Set([3, 1, 2]), text)).toEqual({
      text: 'Verse 1. Verse 2. Verse 3.', reference: 'Psalm 23:1-3',
    });
  });

  it('does not claim the verses in between', () => {
    expect(quoteVerses('John', 3, new Set([8, 2]), text)).toEqual({
      text: 'Verse 2. … Verse 8.', reference: 'John 3:2, 8',
    });
    expect(quoteVerses('John', 3, new Set([1, 2, 3, 7, 9, 10]), text)).toEqual({
      text: 'Verse 1. Verse 2. Verse 3. … Verse 7. … Verse 9. Verse 10.', reference: 'John 3:1-3, 7, 9-10',
    });
  });

  it('leaves no stray spaces for a verse without words', () => {
    expect(quoteVerses('John', 5, [3, 4, 5], (verse) => (verse === 4 ? '' : ` Verse ${verse}. `)).text).toBe('Verse 3. Verse 5.');
  });
});
