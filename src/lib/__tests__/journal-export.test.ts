const mockFiles = new Map<string, string>();
const mockPrint = jest.fn(async (_: { html: string }) => ({ uri: 'print.pdf' }));
const mockShare = jest.fn(async (uri: string, _: unknown) => { if (!mockFiles.has(uri)) throw new Error('no file'); });
const mockAvailable = jest.fn(async () => true);
jest.mock('expo-print', () => ({ printToFileAsync: (options: { html: string }) => mockPrint(options) }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: () => mockAvailable(), shareAsync: (uri: string, options: unknown) => mockShare(uri, options) }));
jest.mock('expo-file-system', () => ({
  Paths: { cache: 'cache' },
  File: class {
    uri: string;
    constructor(...parts: string[]) { this.uri = parts.join('/'); }
    get exists() { return mockFiles.has(this.uri); }
    delete() { mockFiles.delete(this.uri); }
    create() { if (this.exists) throw new Error('exists'); mockFiles.set(this.uri, ''); }
    write(text: string) { mockFiles.set(this.uri, text); }
    async move(to: { uri: string }) { await Promise.resolve(); if (this.uri === 'stuck.pdf') throw new Error('stuck'); if (mockFiles.has(to.uri)) throw new Error('exists'); mockFiles.set(to.uri, 'moved'); }
  },
}));
jest.mock('@/lib/store', () => ({}));

import { exportedPages, hasPages } from '@/lib/exported-pages';
import { journalHtml, journalMarkdown, shareJournal } from '@/lib/journal-export';
import type { Devotional, JournalEntry, Note } from '@/lib/store';

const at = (year: number, month: number, day: number) => new Date(year, month - 1, day, 8).toISOString();
const entry = (over: Partial<JournalEntry>) => ({ id: 'e', devotionalId: 's', dayNumber: 3, content: '', createdAt: at(2026, 12, 24), updatedAt: at(2026, 12, 25), ...over }) as JournalEntry;
const note = (over: Partial<Note>) => ({ id: 'n', title: '', content: '', tags: [], scriptureRefs: [], createdAt: at(2026, 11, 2), updatedAt: at(2026, 12, 25), ...over }) as unknown as Note;
const series = [{ id: 's', title: 'Ruth', days: [{ dayNumber: 3, title: 'The Harvest' }] }] as unknown as Devotional[];
const NOW = new Date(2026, 11, 25, 9);

describe('a copy of the journal', () => {
  beforeEach(() => { mockFiles.clear(); mockPrint.mockClear(); mockShare.mockClear(); });

  it('holds every page with words, the oldest first, under its month', () => {
    const pages = exportedPages(
      [entry({ id: 'b', content: 'Second.' }), entry({ id: 'empty' }), entry({ id: 'a', devotionalId: 'gone', content: 'First.', createdAt: at(2025, 1, 5) })],
      [note({ title: 'Psalm *notes*', content: '<h1>Rest</h1><p>He leads me.</p>', tags: ['calm'], scriptureRefs: [{ reference: 'Psalm 23:1' }] as Note['scriptureRefs'] })],
      series,
    );
    expect(journalMarkdown(pages)).toBe([
      '# My journal',
      '## January 2025', '### Sunday, January 5, 2025', 'Day 3', 'First.',
      '## November 2026', '### Monday, November 2, 2026: Psalm \\*notes\\*', 'Note · Psalm 23:1 · #calm', '#### Rest', 'He leads me.',
      '## December 2026', '### Thursday, December 24, 2026: The Harvest', 'Day 3 of Ruth', 'Second.',
    ].join('\n\n') + '\n');
  });

  it('holds all the parts of an entry', () => {
    const pages = exportedPages([entry({
      content: 'My own words.\nOn two lines.',
      soapResponses: { scripture: 'Ruth 2', observation: '', application: 'Glean', prayer: 'Help me' },
      questionResponses: [{ question: 'What did you leave?', response: 'Fear' }, { question: 'Skipped?', response: '' }],
      prayerRequests: [{ id: 'p', text: 'For Ana', isAnswered: true, how: 'She slept.', createdAt: '' }, { id: 'q', text: 'For rain', isAnswered: false, how: 'Taken back', createdAt: '' }],
    } as Partial<JournalEntry>)], [], series);
    expect(journalMarkdown(pages)).toContain([
      'My own words.', 'On two lines.', '#### Scripture', 'Ruth 2', '#### Application', 'Glean', '#### Prayer', 'Help me',
      '#### What did you leave?', 'Fear', '#### Prayer requests', '- For Ana *(answered: She slept.)*\n- For rain',
    ].join('\n\n'));
    expect(journalMarkdown(pages)).not.toMatch(/Skipped|Observation|Taken back/);
  });

  it('leaves out no note that holds something', () => {
    const pages = exportedPages([], [
      note({ tags: ['rest'] }), note({ scriptureRefs: [{ reference: 'Ruth 2' }] as Note['scriptureRefs'] }), note({ title: 'Later' }),
      note({ content: '<p><img src="x"></p>' }), note({ content: '<p>\u200b</p>' }),
    ], []);
    expect([hasPages([], [note({ tags: ['rest'] })]), hasPages([entry({})], [note({ content: '<p>\u200b</p>' })])]).toEqual([true, false]);
    expect(pages.map(({ origin, title, blocks }) => [origin, title, blocks.length])).toEqual([
      ['Note · #rest', undefined, 0], ['Note · Ruth 2', undefined, 0], ['Note', 'Later', 0], ['Note', undefined, 1],
    ]);
  });

  it('keeps a page whose date is damaged', () => {
    expect(journalMarkdown(exportedPages([entry({ content: 'Still here.', createdAt: 'x' })], [], series))).toContain('## Undated\n\n### Undated: The Harvest\n\nDay 3 of Ruth\n\nStill here.');
  });

  it('prints titles and words as words, never as code', () => {
    const printed = journalHtml(exportedPages([], [note({ title: '<script>x', content: '<p>&lt;script&gt;</p>', tags: ['<b>'] })], []));
    expect(printed).toContain('<h3>&lt;script&gt;x</h3>');
    expect(printed).not.toMatch(/<script|<b>/);
  });

  it('offers a PDF or a text file under a clean name, also twice in a day', async () => {
    const pages = exportedPages([entry({ content: 'Words.' })], [], series);
    for (const _ of [1, 2]) {
      await shareJournal(pages, 'pdf', NOW, () => true);
      await shareJournal(pages, 'markdown', NOW, () => true);
    }
    expect(mockPrint.mock.calls[0][0].html).toBe(journalHtml(pages));
    expect(mockFiles.get('cache/Unfold journal 2026-12-25.md')).toBe(journalMarkdown(pages));
    expect(mockShare.mock.calls.slice(0, 2).map(([uri]) => uri)).toEqual(['cache/Unfold journal 2026-12-25.pdf', 'cache/Unfold journal 2026-12-25.md']);
  });

  it('leaves no print behind when it cannot be moved', async () => {
    mockPrint.mockImplementationOnce(async () => { mockFiles.set('stuck.pdf', 'print'); return { uri: 'stuck.pdf' }; });
    await expect(shareJournal([], 'pdf', NOW, () => true)).rejects.toThrow('stuck');
    expect(mockFiles.has('stuck.pdf')).toBe(false);
  });

  it('keeps nothing when the journal was locked while the copy was being made', async () => {
    mockShare.mockClear();
    await shareJournal([], 'markdown', NOW, () => false);
    expect(mockShare).not.toHaveBeenCalled();
    expect(mockFiles.has('cache/Unfold journal 2026-12-25.md')).toBe(false);
  });

  it('says so when the phone cannot share', async () => {
    mockAvailable.mockResolvedValueOnce(false);
    await expect(shareJournal([], 'pdf', NOW, () => true)).rejects.toThrow('Sharing');
    expect(mockPrint).not.toHaveBeenCalled();
  });
});
