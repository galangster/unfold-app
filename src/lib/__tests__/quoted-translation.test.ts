import { quotationBeside } from '../quotation-beside';
import { quotedTranslation } from '../quoted-translation';

const BIBLE: Record<string, string> = {
  BSB: 'The LORD is my shepherd; I shall not want. He makes me lie down in green pastures; He leads me beside quiet waters.',
  KJV: 'The LORD is my shepherd; I shall not want. He maketh me to lie down in green pastures: he leadeth me beside the still waters.',
};
const mockWords = jest.fn();
jest.mock('@/lib/scripture-words', () => ({ scriptureWords: (...args: unknown[]) => mockWords(...args) }));

describe('quotedTranslation', () => {
  beforeEach(() => {
    mockWords.mockReset().mockImplementation(async (_reference: string, translation: string) => ({ text: BIBLE[translation], translation }));
  });
  const find = (words: string, preferred: 'BSB' | 'KJV' = 'BSB') => quotedTranslation(words, 'Psalm 23:1-2', preferred);

  it('names the Bible that has the words, whatever the quote marks, capitals and gaps', async () => {
    await expect(find('“he leads me beside quiet waters”')).resolves.toBe('BSB');
    await expect(find('He leadeth me beside the still waters')).resolves.toBe('KJV');
    await expect(find('The Lord is my shepherd… beside quiet waters')).resolves.toBe('BSB');
  });

  it('takes the reader’s own Bible when both have the words', async () => {
    await expect(find('The LORD is my shepherd', 'KJV')).resolves.toBe('KJV');
    await expect(find('The LORD is my shepherd', 'BSB')).resolves.toBe('BSB');
  });

  it('names nothing for other words, a word or two, or a Bible that is not here', async () => {
    await expect(find('God is my shepherd and guide')).resolves.toBeNull();
    await expect(find('my shepherd')).resolves.toBeNull();
    await expect(find('shepherd… green… waters')).resolves.toBeNull();
    mockWords.mockResolvedValue(null);
    await expect(find('The LORD is my shepherd')).resolves.toBeNull();
    mockWords.mockRejectedValue(new Error('db closed'));
    await expect(find('The LORD is my shepherd')).resolves.toBeNull();
  });
});

describe('quotationBeside', () => {
  it('finds the words on either side of their reference', () => {
    expect(quotationBeside('David wrote, “The LORD is my shepherd” (', ').')).toBe('The LORD is my shepherd');
    expect(quotationBeside('In ', ' David says, “The LORD is my shepherd.”')).toBe('The LORD is my shepherd.');
  });

  it('leaves the reference to a writer who names the Bible', () => {
    for (const after of [', KJV).', ' (NIV)', ' kjv)', ' (NASB95)', ' (NASB1995)', ' (NIV84)', ', King James Version']) {
      expect(quotationBeside('“The LORD is my shepherd” (', after)).toBeNull();
    }
    expect(quotationBeside('In the KJV, “The LORD is my shepherd” (', ')')).toBeNull();
    expect(quotationBeside('A net full of fish. “The LORD is my shepherd” (', ')')).toBe('The LORD is my shepherd');
  });

  it('leaves a reference alone when nothing beside it is quoted', () => {
    expect(quotationBeside('Try reading ', ' tonight.')).toBeNull();
    expect(quotationBeside('You said “I feel lost.” I hear you. Try ', '.')).toBeNull();
    expect(quotationBeside('Read ', '. Then ask, “What is this for?”')).toBeNull();
  });
});
