import type { Devotional } from '@/lib/store';
import type { WordStudy } from '@/lib/word-study';
import * as Print from 'expo-print';
import { exportDevotionalToPDF, generateDevotionalHTML } from '@/lib/pdf-export';

const mockScriptureWords = jest.fn(async (..._args: unknown[]): Promise<{ text: string; translation: string } | null> => null);
jest.mock('@/lib/scripture-words', () => ({
  MAX_RELATED_VERSES: 8,
  scriptureWords: (...args: unknown[]) => mockScriptureWords(...args),
}));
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
      isRead: false,
      wordStudy,
    }],
  };
}

describe('PDF word-study rendering', () => {
  it('renders and escapes backend prose word studies', () => {
    const html = generateDevotionalHTML(
      makeDevotional('The <Greek> word & "burden\'s" meaning.'),
    );

    expect(html).toContain('<h4>Word Study</h4>');
    expect(html).toContain(
      'The &lt;Greek&gt; word &amp; <span class="word-pair">&quot;burden&#39;s&quot; meaning.</span>',
    );
    expect(html).not.toContain('The <Greek> word');
  });

  it('keeps legacy structured word studies readable', () => {
    const html = generateDevotionalHTML(makeDevotional({
      term: 'rest',
      original: 'anapausis',
      meaning: 'Relief and restoration.',
    }));

    expect(html).toContain(
      '<strong>rest</strong> <em class="export-emphasis">(anapausis)</em>',
    );
    expect(html).toContain('<p>Relief <span class="word-pair">and restoration.</span></p>');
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
