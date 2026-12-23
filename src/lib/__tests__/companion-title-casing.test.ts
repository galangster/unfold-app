import {
  deriveConversationTitleFromText,
  sentenceCaseTitle,
} from '@/lib/companion-chat-store';

jest.mock('@/lib/mmkv-storage', () => ({
  mmkvStorage: {
    getItem: jest.fn(() => null),
    setItem: jest.fn(),
    removeItem: jest.fn(),
  },
}));

describe('deriveConversationTitleFromText', () => {
  it('produces sentence case, preserving the user’s own casing', () => {
    expect(deriveConversationTitleFromText('how do I trust God with my future')).toBe(
      'Trust God with my future',
    );
  });

  it('no longer machine-Title-Cases every word', () => {
    const title = deriveConversationTitleFromText('tell me about dealing with anxiety');
    expect(title).toBe('Tell me about dealing with anxiety');
  });

  it.each([
    ['About Psalm 27:13-14: Was he really afraid?', 'Psalm 27:13-14: Was he really afraid'],
    ['About Psalm 27:13-14: How does it fit the whole chapter?', 'Psalm 27:13-14: How does it fit the whole chapter'],
    ['About 1 Corinthians 13:4\u20137: Help me turn this into a prayer', '1 Corinthians 13:4\u20137: Turn this into a prayer'],
    ['About Song of Solomon 2: who is speaking?', 'Song of Solomon 2: Who is speaking'],
  ])('names a chat opened from a verse by the verse and the question: %s', (message, title) => {
    const derived = deriveConversationTitleFromText(message);
    expect(derived).toBe(title);
    expect(sentenceCaseTitle(derived!)).toBe(title);
  });

  it('leaves a message that only starts with "About" alone', () => {
    expect(deriveConversationTitleFromText('About my brother: we fought again')).toBe('About my brother: we fought again');
  });
});

describe('sentenceCaseTitle', () => {
  it('de-slops machine Title Case from stored/AI titles', () => {
    expect(sentenceCaseTitle('Dealing With Anxiety And Fear')).toBe(
      'Dealing with anxiety and fear',
    );
  });

  it('keeps faith proper nouns and I', () => {
    expect(sentenceCaseTitle('Trusting God When I Doubt')).toBe('Trusting God when I doubt');
    expect(sentenceCaseTitle("Resting In God's Promises")).toBe("Resting in God's promises");
    expect(sentenceCaseTitle('Walking With Jesus Daily')).toBe('Walking with Jesus daily');
  });

  it('keeps Bible book names and verse-shaped words', () => {
    expect(sentenceCaseTitle('Understanding Psalm 23 Today')).toBe('Understanding Psalm 23 today');
    expect(sentenceCaseTitle('Questions About John 3:16')).toBe('Questions about John 3:16');
    expect(sentenceCaseTitle('Studying 1 Corinthians 13 Together')).toBe(
      'Studying 1 Corinthians 13 together',
    );
  });

  it('keeps names, days and seasons', () => {
    expect(sentenceCaseTitle('Nervous about Thursday')).toBe('Nervous about Thursday');
    expect(sentenceCaseTitle('Praying for Sarah')).toBe('Praying for Sarah');
    expect(sentenceCaseTitle('Preparing My Heart For Lent')).toBe('Preparing my heart for Lent');
  });

  it('keeps a name the reader wrote, even in Title Case', () => {
    const written = 'I keep praying for Dana and nothing changes.';
    expect(sentenceCaseTitle('Praying For Dana At Work', written)).toBe('Praying for Dana at work');
  });

  it('leaves acronyms and mixed-case words untouched', () => {
    expect(sentenceCaseTitle('Reading The NIV Translation')).toBe('Reading the NIV translation');
  });

  it('is a no-op on already-sentence-case titles', () => {
    const s = 'A quiet morning with scripture';
    expect(sentenceCaseTitle(s)).toBe(s);
  });
});
