import { BIBLE_BOOKS } from '@/lib/bible-constants';
import { canPass, firstName, lightLink, MOST_VERSES, readLightLink } from '@/lib/light-link';

describe('the link that carries a verse', () => {
  it('names the verse and the sender after the #, where no server sees them', () => {
    const link = lightLink({ bookId: 19, chapter: 34, verses: [18], from: 'Sam Rivera' });
    expect(link).toBe('https://unfoldapp.co/v#psalms-34.18&from=Sam');
    expect(new URL(link).pathname + new URL(link).search).toBe('/v');
  });

  it('comes back as it was sent, from every book', () => {
    for (const { id, chapterCount } of BIBLE_BOOKS) {
      const sent = { bookId: id, chapter: chapterCount, verses: [1, 2], from: 'Zoë' };
      expect(readLightLink(lightLink(sent))).toEqual(sent);
    }
  });

  it('writes verses in order and once, whatever order they were picked in', () => {
    expect(lightLink({ bookId: 43, chapter: 3, verses: [18, 16, 17, 21, 16] })).toBe('https://unfoldapp.co/v#john-3.16-18,21');
  });

  it('opens with or without the slash, and without a name', () => {
    expect(readLightLink('https://unfoldapp.co/v/#john-3.16')).toEqual({ bookId: 43, chapter: 3, verses: [16] });
    expect(readLightLink('https://unfoldapp.co/v?fbclid=abc#john-3.16,16')).toEqual({ bookId: 43, chapter: 3, verses: [16] });
    expect(readLightLink('https://unfoldapp.co/v#john-3.16&from=')).toEqual({ bookId: 43, chapter: 3, verses: [16] });
    expect(readLightLink('https://unfoldapp.co/v#john-3.16&from=%E0%A4%A')).toEqual({ bookId: 43, chapter: 3, verses: [16] });
  });

  it('still opens when an app rewrote the link or added to it', () => {
    expect(readLightLink('https://unfoldapp.co/v#john-3.16%2C18&utm_source=x&from=Sam&n=1')).toEqual({ bookId: 43, chapter: 3, verses: [16, 18], from: 'Sam' });
    expect(readLightLink('https://unfoldapp.co/v#john-3.16%E0%A4%A')).toBeNull();
  });

  it.each([
    'https://unfoldapp.co/v',
    'https://unfoldapp.co/v#',
    'https://unfoldapp.co/v#john-3',
    'https://unfoldapp.co/v#john-0.1',
    'https://unfoldapp.co/v#john-22.1',
    'https://unfoldapp.co/v#john-3.0',
    'https://unfoldapp.co/v#john-3.37',
    'https://unfoldapp.co/v#john-3.18-16',
    'https://unfoldapp.co/v#john-3.1-999',
    'https://unfoldapp.co/v#john-3.1,3,5,7,9,11,13,15,17',
    'https://unfoldapp.co/v#enoch-1.1',
    'https://unfoldapp.co/vault#john-3.16',
    'http://unfoldapp.co/v#john-3.16',
    'https://unfoldapp.co.example.com/v#john-3.16',
    'https://example.com/https://unfoldapp.co/v#john-3.16',
  ])('does not open %s', (link) => expect(readLightLink(link)).toBeNull());
});

describe('the name in a link', () => {
  it('is only a first name, and short', () => {
    expect(firstName('  Ana Lucía  Ortiz')).toBe('Ana');
    expect(firstName("D'Arcy <b>")).toBe("D'Arcy");
    expect(firstName('x'.repeat(80))).toHaveLength(24);
    expect(firstName(undefined)).toBe('');
    expect(readLightLink(`https://unfoldapp.co/v#john-3.16&from=${encodeURIComponent('<script>alert(1)</script>')}`)?.from).toBe('scriptalertscript');
  });
});

describe('what can go out as a light', () => {
  it('is a verse or a few, not a passage', () => {
    expect(canPass(new Set([18]), 'The LORD is near to the brokenhearted')).toBe(true);
    expect(canPass(new Set(Array.from({ length: MOST_VERSES + 1 }, (_, i) => i + 1)), 'Praise Him')).toBe(false);
    expect(canPass(new Set([1]), 'word '.repeat(120).trim())).toBe(false);
  });
});
