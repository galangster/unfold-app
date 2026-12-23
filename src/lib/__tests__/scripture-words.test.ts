import { scriptureWords } from '../scripture-words';

const mockLocal = jest.fn();
const mockRemote = jest.fn();
jest.mock('@/lib/bible-api', () => ({
  fetchVerseLocal: (...args: unknown[]) => mockLocal(...args),
  fetchVerse: (...args: unknown[]) => mockRemote(...args),
}));

const verses = (count: number) => ({
  text: Array.from({ length: count }, (_, i) => `¹${i % 2 ? '²' : ''} Verse.`).join(' '),
  passage: { verses: Array.from({ length: count }, (_, i) => ({ verse: i + 1, text: 'Verse.' })) },
});

describe('scriptureWords', () => {
  beforeEach(() => {
    mockLocal.mockReset().mockResolvedValue(null);
    mockRemote.mockReset().mockResolvedValue(null);
  });

  it('reads the reader’s translation first, without verse numbers', async () => {
    mockLocal.mockResolvedValue({ text: '¹⁶ For God so loved ¹⁷ the world' });
    await expect(scriptureWords('John 3:16-17', 'KJV')).resolves.toBe('For God so loved the world');
    expect(mockLocal).toHaveBeenCalledWith('John 3:16-17', 'KJV');
    expect(mockRemote).not.toHaveBeenCalled();
  });

  it('falls back to the remote text, unless told to stay on the device', async () => {
    mockRemote.mockResolvedValue({ text: '¹ In the beginning' });
    await expect(scriptureWords('Genesis 1:1', 'BSB')).resolves.toBe('In the beginning');
    await expect(scriptureWords('Genesis 1:1', 'BSB', { localOnly: true })).resolves.toBeNull();
    expect(mockRemote).toHaveBeenCalledTimes(1);
  });

  it('leaves a long related passage to the reading’s own excerpt', async () => {
    mockLocal.mockResolvedValue(verses(9));
    await expect(scriptureWords('Psalm 23', 'BSB')).resolves.toBeNull();
    await expect(scriptureWords('Psalm 23', 'BSB', { maxVerses: Infinity })).resolves.toContain('Verse.');
  });

  it('never throws', async () => {
    mockLocal.mockRejectedValue(new Error('db closed'));
    mockRemote.mockRejectedValue(new Error('offline'));
    await expect(scriptureWords('John 3:16', 'BSB')).resolves.toBeNull();
  });
});
