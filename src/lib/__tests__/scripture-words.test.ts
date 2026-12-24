import { scriptureWords } from '../scripture-words';

const mockLocal = jest.fn();
const mockRemote = jest.fn();
jest.mock('@/lib/bible-api', () => ({
  fetchVerseLocal: (...args: unknown[]) => mockLocal(...args),
  fetchVerse: (...args: unknown[]) => mockRemote(...args),
}));

const local = (first: number, ...texts: string[]) => ({
  text: texts.join(' '),
  passage: { verses: texts.map((text, i) => ({ verse: first + i, text })) },
});
const verses = (count: number) => ({
  text: 'Verse.',
  passage: { verses: Array.from({ length: count }, (_, i) => ({ verse: i + 1, text: 'Verse.' })) },
});

describe('scriptureWords', () => {
  beforeEach(() => {
    mockLocal.mockReset().mockResolvedValue(null);
    mockRemote.mockReset().mockResolvedValue(null);
  });

  it('reads the reader’s translation first, without verse numbers', async () => {
    mockLocal.mockResolvedValue(local(16, 'For God so loved', 'the world'));
    await expect(scriptureWords('John 3:16-17', 'KJV')).resolves.toEqual({ text: 'For God so loved the world', translation: 'KJV' });
    expect(mockLocal).toHaveBeenCalledWith('John 3:16-17', 'KJV');
    expect(mockRemote).not.toHaveBeenCalled();
  });

  it('falls back to the remote text, unless told to stay on the device', async () => {
    mockRemote.mockResolvedValue({ text: '¹ In the beginning' });
    await expect(scriptureWords('Genesis 1:1', 'BSB')).resolves.toEqual({ text: 'In the beginning', translation: 'WEB' });
    await expect(scriptureWords('Genesis 1:1', 'BSB', { localOnly: true })).resolves.toBeNull();
    expect(mockRemote).toHaveBeenCalledTimes(1);
  });

  it('leaves a long related passage to the reading’s own excerpt', async () => {
    mockLocal.mockResolvedValue(verses(9));
    await expect(scriptureWords('Psalm 23', 'BSB')).resolves.toBeNull();
    await expect(scriptureWords('Psalm 23', 'BSB', { maxVerses: Infinity })).resolves.toMatchObject({ text: expect.stringContaining('Verse.') });
  });

  it('reads a list of verses and a range over two chapters from the device', async () => {
    const stored: Record<string, ReturnType<typeof local>> = {
      'Psalm 23:1-3': local(1, 'One.', 'Two.', 'Three.'),
      'Psalm 23:6': local(6, 'Six.'),
      'John 3': local(1, ...Array.from({ length: 36 }, (_, i) => `V${i + 1}.`)),
      'John 4:1-2': local(1, 'Next one.', 'Next two.'),
    };
    mockLocal.mockImplementation(async (reference: string) => stored[reference] ?? null);
    await expect(scriptureWords('Psalm 23:1-3, 6', 'BSB')).resolves.toMatchObject({ text: 'One. Two. Three. Six.' });
    await expect(scriptureWords('John 3:35-4:2', 'BSB')).resolves.toMatchObject({ text: 'V35. V36. Next one. Next two.' });
    expect(mockRemote).not.toHaveBeenCalled();
    // One part is missing, so the reading keeps its own text.
    await expect(scriptureWords('Psalm 23:1-3, 9', 'BSB', { localOnly: true })).resolves.toBeNull();
  });

  it('gives words that a caller can put in quote marks, on one line', async () => {
    mockLocal.mockResolvedValue(local(28, '“Come to Me, all you who are weary,', 'and I will give you rest.”'));
    await expect(scriptureWords('Matthew 11:28-29', 'BSB')).resolves.toMatchObject({ text: 'Come to Me, all you who are weary, and I will give you rest.' });
    mockLocal.mockResolvedValue(null);
    mockRemote.mockResolvedValue({ text: '¹ God is\n our refuge' });
    await expect(scriptureWords('Psalm 46:1', 'BSB')).resolves.toMatchObject({ text: 'God is our refuge' });
  });

  it('never throws', async () => {
    mockLocal.mockRejectedValue(new Error('db closed'));
    mockRemote.mockRejectedValue(new Error('offline'));
    await expect(scriptureWords('John 3:16', 'BSB')).resolves.toBeNull();
  });
});
