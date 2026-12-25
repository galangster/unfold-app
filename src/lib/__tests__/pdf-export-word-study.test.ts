import type { Devotional } from '@/lib/store';
import type { WordStudy } from '@/lib/word-study';
import * as Print from 'expo-print';
import { exportDevotionalToPDF } from '@/lib/pdf-export';
import { seriesBookHTML } from '@/lib/series-book';

const mockScriptureWords = jest.fn(async (..._args: unknown[]): Promise<{ text: string; translation: string } | null> => null);
jest.mock('@/lib/scripture-words', () => ({
  MAX_RELATED_VERSES: 8,
  scriptureWords: (...args: unknown[]) => mockScriptureWords(...args),
}));
jest.mock('react-native-reanimated', () => ({ Easing: { bezier: () => () => 0, in: () => undefined, out: () => undefined, inOut: () => undefined } }));
jest.mock('expo-print', () => ({ printToFileAsync: jest.fn() }));
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(),
  shareAsync: jest.fn(),
}));
jest.mock('expo-file-system', () => ({
  File: class MockFile {},
  Paths: { cache: 'file:///cache' },
}));

function makeDevotional(wordStudy: WordStudy): Devotional {
  return {
    id: 'devotional-1',
    title: 'A Safe Export',
    totalDays: 1,
    currentDay: 1,
    createdAt: '2026-07-21T00:00:00.000Z',
    generationMode: 'batch',
    userContext: {
      name: 'Reader',
      aboutMe: '',
      currentSituation: '',
      emotionalState: '',
    },
    days: [{
      dayNumber: 1,
      title: 'Day One',
      scriptureReference: 'Matthew 11:28',
      scriptureText: 'Come to me, all who are weary.',
      bodyText: 'Rest is received.',
      quotableLine: 'Grace carries the load.',
      isRead: true,
      wordStudy,
    }],
  };
}

describe('PDF word-study rendering', () => {
  it('renders and escapes backend prose word studies', () => {
    const html = seriesBookHTML(
      makeDevotional('The <Greek> word & "burden\'s" meaning.'),
    );

    expect(html).toContain('A word</h3>');
    expect(html).toContain(
      'The &lt;Greek&gt; word &amp; <span class="word-pair">&quot;burden&#39;s&quot; meaning.</span>',
    );
    expect(html).not.toContain('The <Greek> word');
  });

  it('keeps legacy structured word studies readable', () => {
    const html = seriesBookHTML(makeDevotional({
      term: 'rest',
      original: 'anapausis',
      meaning: 'Relief and restoration.',
    }));

    expect(html).toContain(
      '<strong>rest</strong> (anapausis)',
    );
    expect(html).toContain('Relief <span class="word-pair">and restoration.</span></p>');
  });
});

describe('PDF passage words', () => {
  it('prints the Bible’s own words, and the reading’s words when the device has no match', async () => {
    mockScriptureWords.mockImplementation(async (reference) => (reference === 'Matthew 11:28' ? { text: 'The real passage.', translation: 'KJV' } : null));
    const print = (Print.printToFileAsync as jest.Mock).mockResolvedValue({ uri: 'file:///x.pdf' });
    const devotional = makeDevotional('A word.');
    devotional.days[0].crossReferences = [
      { reference: 'Matthew 11:28', text: 'MISQUOTED' },
      { reference: 'Tobit 1:1', text: '“Only here.”' },
    ];

    await exportDevotionalToPDF(devotional, { translation: 'KJV' });

    const html = print.mock.calls[0][0].html as string;
    expect(html).toContain('real');
    expect(html).toContain('Matthew 11:28 KJV');
    expect(html).toContain('>Tobit 1:1<');
    expect(html).toContain('King James Version (KJV)');
    expect(html).toContain('Only');
    expect(html).not.toContain('““');
    expect(html).not.toContain('MISQUOTED');
    expect(html).not.toContain('all who are weary');
    expect(mockScriptureWords).toHaveBeenCalledWith('Matthew 11:28', 'KJV', { localOnly: true, maxVerses: Infinity });
  });

  it('prints no notice when no passage came from the Bible on the phone', async () => {
    mockScriptureWords.mockResolvedValue(null);
    const print = (Print.printToFileAsync as jest.Mock).mockClear().mockResolvedValue({ uri: 'file:///x.pdf' });

    await exportDevotionalToPDF(makeDevotional('A word.'), { translation: 'KJV' });

    expect(print.mock.calls[0][0].html).not.toContain('King James Version');
  });
});

describe('the book of a series', () => {
  const book = (over: Partial<Devotional>, options: Parameters<typeof seriesBookHTML>[1] = {}) => seriesBookHTML({ ...makeDevotional('A word.'), ...over }, options);
  const read = (count: number) => Array.from({ length: count }, (_, i) => ({ ...makeDevotional('A word.').days[0], dayNumber: i + 1, isRead: true, readAt: '2026-11-02T12:00:00.000Z', reflectionQuestions: ['What did you leave behind?'] }));

  it('names what the days drew only when every one of them was read', () => {
    const drew = /Your days drew/;
    expect(book({ totalDays: 3, days: read(3) }, { pictureWords: 'He said, “Come.”' })).toMatch(drew);
    expect(book({ totalDays: 3, days: read(3) }, { pictureWords: 'He said, “Come.”' })).toContain('‘Come.’');
    const begun = book({ totalDays: 3, days: read(2) }, { pictureWords: 'Hidden' });
    expect(begun).not.toMatch(drew);
    expect(begun).not.toContain('Hidden');
    expect(begun).toContain('2 of 3 days read.');
  });

  it('holds everything the reader wrote, as words and not as the editor’s code', () => {
    const html = book({ totalDays: 1, days: read(1) }, {
      journalEntries: [{
        dayNumber: 1, content: '<p>First &amp; last</p><p>Second line</p>',
        questionResponses: [{ question: 'What did you leave behind?', response: 'The <old> road' }, { question: 'A question asked later', response: 'And its answer' }],
        soapResponses: { scripture: '', observation: 'I noticed', application: '', prayer: 'I prayed' },
        prayerRequests: [{ id: 'p', text: 'For Ana', isAnswered: false, createdAt: '' }],
      }],
      checkIns: [{ dayNumber: 1, moodLabel: 'Grateful' }, { dayNumber: 1, moodLabel: 'Grateful' }],
    });
    const text = html.replace(/<style>[\s\S]*?<\/style>|<script>[\s\S]*?<\/script>/g, '').replace(/<[^>]*>/g, '');
    for (const words of ['First &amp; last', 'Second line', 'The &lt;old&gt; road', 'A question asked later', 'And its answer', 'I noticed', 'I prayed', 'For Ana', 'You felt grateful']) expect(text).toContain(words);
    expect(text).not.toContain('&lt;p&gt;');
  });

  it('leaves out the days still to come, and keeps one the reader wrote on', () => {
    const days = read(4).map((day, at) => ({ ...day, title: `Title ${at + 1}`, isRead: at === 1 }));
    const html = book({ totalDays: 4, days }, { journalEntries: [{ dayNumber: 4, content: 'Early words' }] });
    for (const here of ['Title 1', 'Title 2', 'Title 4', 'Early words']) expect(html).toContain(here);
    expect(html).not.toContain('Title 3');
    expect(html).toContain('1 of 4 days read.');
  });

  it('still makes a book when a day came without its name or an answer without its words', () => {
    const [day] = read(1);
    const html = book({ totalDays: 1, days: [{ ...day, title: undefined as unknown as string }] }, { journalEntries: [{ dayNumber: 1, content: '', questionResponses: [{ question: 'What did you leave behind?', response: null as unknown as string }] }] });
    expect(html).toContain('<h2>Day 1</h2>');
  });

  it('leaves lines to write on only under a question without an answer', () => {
    expect(book({ totalDays: 1, days: read(1) })).toContain('class="ruled"');
    expect(book({ totalDays: 1, days: read(1) }, { journalEntries: [{ dayNumber: 1, content: '', questionResponses: [{ question: 'What did you leave behind?', response: 'Fear' }] }] })).not.toContain('class="ruled"');
  });

  it('is printed to the edges of a letter page', async () => {
    const print = (Print.printToFileAsync as jest.Mock).mockClear().mockResolvedValue({ uri: 'file:///x.pdf' });
    await exportDevotionalToPDF(makeDevotional('A word.'));
    expect(print.mock.calls[0][0]).toMatchObject({ width: 612, height: 792, margins: { top: 0, right: 0, bottom: 0, left: 0 } });
  });
});
