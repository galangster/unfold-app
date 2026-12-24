const mockWords = jest.fn();
const mockStatus = jest.fn();
jest.mock('@/lib/scripture-words', () => ({ scriptureWords: (...args: unknown[]) => mockWords(...args) }));
jest.mock('@/lib/bible-db', () => ({ getBibleDbStatus: () => mockStatus() }));

const DAY = { scriptureReference: 'Psalm 23:1', scriptureText: 'The day’s own text.' };
const PLAIN = { reference: 'Psalm 23:1', text: 'The day’s own text.' };

describe('dayScripture', () => {
  let words: typeof import('../day-words') & typeof import('../load-day-words');
  beforeEach(() => {
    jest.isolateModules(() => { words = { ...require('../day-words'), ...require('../load-day-words') }; });
    mockStatus.mockReturnValue({ status: 'ready' });
    mockWords.mockReset().mockImplementation(async (_reference: string, translation: string) => ({ text: `${translation} words.`, translation }));
  });

  it('keeps the day’s text and a plain reference until the Bible’s words are here', async () => {
    expect(words.dayScripture(DAY)).toEqual(PLAIN);
    mockStatus.mockReturnValue({ status: 'downloading' });
    await expect(words.loadDayWords(['Psalm 23:1'], 'BSB')).resolves.toBe(false);
    expect(words.dayScripture(DAY)).toEqual(PLAIN);
    expect(words.dayScripture(null)).toEqual({ reference: '', text: '' });
  });

  it('gives the Bible’s words with their label, and says once that they changed', async () => {
    await expect(words.loadDayWords(['Psalm 23:1', 'Psalm 23:1'], 'BSB')).resolves.toBe(true);
    expect(words.dayScripture(DAY)).toEqual({ reference: 'Psalm 23:1 BSB', text: 'BSB words.' });
    await expect(words.loadDayWords(['Psalm 23:1'], 'BSB')).resolves.toBe(false);
    expect(mockWords).toHaveBeenCalledTimes(1);
  });

  it('follows the reader to another translation', async () => {
    await words.loadDayWords(['Psalm 23:1'], 'BSB');
    await expect(words.loadDayWords(['Psalm 23:1'], 'KJV')).resolves.toBe(true);
    expect(words.dayScripture(DAY)).toEqual({ reference: 'Psalm 23:1 KJV', text: 'KJV words.' });
  });

  it('keeps the widgets’ words when the reminder asks for another day, at the same time too', async () => {
    const NEXT = { scriptureReference: 'Psalm 24:1', scriptureText: 'Its own text.' };
    await expect(Promise.all([words.loadDayWords(['Psalm 23:1'], 'BSB'), words.loadDayWords(['Psalm 24:1'], 'BSB')])).resolves.toEqual([true, true]);
    expect(words.dayScripture(DAY).reference).toBe('Psalm 23:1 BSB');
    expect(words.dayScripture(NEXT).reference).toBe('Psalm 24:1 BSB');
  });

  it('drops a lookup in the translation the reader has just left', async () => {
    const left = words.loadDayWords(['Psalm 23:1'], 'BSB');
    const chosen = words.loadDayWords(['Psalm 23:1'], 'KJV');
    await expect(left).resolves.toBe(false);
    await expect(chosen).resolves.toBe(true);
    expect(words.dayScripture(DAY).reference).toBe('Psalm 23:1 KJV');
  });

  it('never labels a passage the Bible does not have', async () => {
    mockWords.mockResolvedValue(null);
    await expect(words.loadDayWords(['Psalm 23:1'], 'BSB')).resolves.toBe(false);
    expect(words.dayScripture(DAY)).toEqual(PLAIN);
  });
});
