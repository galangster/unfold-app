import { repairRehydratedState } from '../store-rehydrate-repair';

// Build a minimal valid state for testing
function makeValidState(): Record<string, any> {
  return {
    devotionals: [],
    journalEntries: [],
    bookmarks: [],
    highlights: [],
    usedScriptures: [],
    checkIns: [],
    notes: [],
    folders: [],
    bibleHighlights: [],
    bibleReadingHistory: [],
    bibleChaptersRead: [],
    generationSession: { status: 'idle', devotionalId: null, totalDays: 0, generatedDayNumbers: [] },
    currentDevotionalId: null,
    resumeContext: null,
    user: { id: 'u1' },
  };
}

const initialState: Record<string, any> = {
  devotionals: [],
  journalEntries: [],
  bookmarks: [],
  highlights: [],
  usedScriptures: [],
  checkIns: [],
  notes: [],
  folders: [],
  bibleHighlights: [],
  bibleReadingHistory: [],
  bibleChaptersRead: [],
  generationSession: { status: 'idle', devotionalId: null, totalDays: 0, generatedDayNumbers: [] },
  currentDevotionalId: null,
  resumeContext: null,
  user: null,
};

describe('repairRehydratedState', () => {
  it('resets only the corrupt slice', () => {
    const state = makeValidState();
    state.usedScriptures = 'corrupt';
    const journalRef = [{ id: 'j1' }];
    state.journalEntries = journalRef;

    const { repairedKeys } = repairRehydratedState(state, initialState);

    expect(state.usedScriptures).toEqual([]);
    expect(state.journalEntries).toBe(journalRef); // reference identity preserved
    expect(repairedKeys).toEqual(['usedScriptures']);
  });

  it('validates the notebook and bible slices', () => {
    const state = makeValidState();
    state.notes = 42;
    state.folders = null;
    state.bibleHighlights = {};
    state.bibleReadingHistory = 'x';
    state.bibleChaptersRead = 'x';

    const { repairedKeys } = repairRehydratedState(state, initialState);

    expect(state.notes).toEqual([]);
    expect(state.folders).toEqual([]);
    expect(state.bibleHighlights).toEqual([]);
    expect(state.bibleReadingHistory).toEqual([]);
    expect(state.bibleChaptersRead).toEqual([]);
    expect(repairedKeys).toHaveLength(5);
  });

  it('resetting devotionals also resets its dependents', () => {
    const state = makeValidState();
    state.devotionals = null;
    state.currentDevotionalId = 'd1';
    state.resumeContext = { x: 1 };
    const journalRef = [{ id: 'j1' }];
    state.journalEntries = journalRef;
    const checkInsRef: any[] = [];
    state.checkIns = checkInsRef;
    const notesRef: any[] = [];
    state.notes = notesRef;

    const { repairedKeys } = repairRehydratedState(state, initialState);

    expect(state.devotionals).toEqual([]);
    expect(state.currentDevotionalId).toBeNull();
    expect(state.resumeContext).toBeNull(); // initialState.resumeContext === null
    // Non-dependent slices untouched
    expect(state.journalEntries).toBe(journalRef);
    expect(state.checkIns).toBe(checkInsRef);
    expect(state.notes).toBe(notesRef);
    expect(repairedKeys).toContain('devotionals');
    expect(repairedKeys).toContain('currentDevotionalId');
    expect(repairedKeys).toContain('resumeContext');
  });

  it('valid state is untouched', () => {
    const state = makeValidState();
    const originalKeys = Object.keys(state);
    const snapshots: Record<string, any> = {};
    for (const k of originalKeys) snapshots[k] = state[k];

    const { repairedKeys } = repairRehydratedState(state, initialState);

    expect(repairedKeys).toEqual([]);
    // Every slice keeps reference identity
    for (const k of originalKeys) {
      expect(state[k]).toBe(snapshots[k]);
    }
  });

  it('accepts a valid signed-out user state', () => {
    const state = makeValidState();
    state.user = null;

    const { repairedKeys } = repairRehydratedState(state, initialState);

    expect(repairedKeys).toEqual([]);
    expect(state.user).toBeNull();
  });

  it('repairs a non-null primitive user state', () => {
    const state = makeValidState();
    state.user = 'invalid';

    const { repairedKeys } = repairRehydratedState(state, initialState);

    expect(repairedKeys).toEqual(['user']);
    expect(state.user).toBeNull();
  });

  it('repairs invalid scripture practice slices without touching valid neighbors', () => {
    const state = makeValidState();
    const journalRef = [{ id: 'j1' }];
    state.journalEntries = journalRef;
    state.scripturePracticeSessions = {
      'dev-1:2:lectio_divina': { step: 1, answers: { first: 'kept' }, completed: false, readingMode: 'physical' },
      bad: 'nope',
    };
    state.scripturePracticeReturn = 'stale';

    const { repairedKeys } = repairRehydratedState(state, {
      ...initialState,
      scripturePracticeSessions: {},
      scripturePracticeReturn: null,
    });

    expect(state.scripturePracticeSessions).toEqual({
      'dev-1:2:lectio_divina': { step: 1, answers: { first: 'kept' }, completed: false, readingMode: 'physical' },
    });
    expect(state.scripturePracticeReturn).toBeNull();
    expect(state.journalEntries).toBe(journalRef);
    expect(repairedKeys).toEqual(expect.arrayContaining(['scripturePracticeSessions', 'scripturePracticeReturn']));
  });

  it('invalid generationSession resets only generationSession', () => {
    const state = makeValidState();
    state.generationSession = null;

    const { repairedKeys } = repairRehydratedState(state, initialState);

    expect(repairedKeys).toEqual(['generationSession']);
    expect(state.generationSession).toEqual(initialState.generationSession);
  });

  it('drops malformed highlight records but keeps the valid ones', () => {
    const good = { id: 'hl_1', devotionalId: 'dev-1', dayNumber: 1, highlightedText: 'grace', createdAt: '2026-09-10T00:00:00.000Z' };
    const goodBible = { id: 'bh_1', bookId: 1, chapter: 1, verseStart: 1, verseEnd: 2, text: 'In the beginning', color: 'yellow', translation: 'bsb', createdAt: '2026-09-10T00:00:00.000Z' };
    const state: any = {
      devotionals: [], journalEntries: [], bookmarks: [], usedScriptures: [], checkIns: [], notes: [], folders: [], bibleReadingHistory: [], bibleChaptersRead: [],
      highlights: [good, { id: 'hl_2', devotionalId: 'dev-1', dayNumber: 1, highlightedText: 'no date' }, null, 'junk'],
      bibleHighlights: [goodBible, { id: 'bh_2', bookId: '1', chapter: 1, verseStart: 1, verseEnd: 1, createdAt: 'x' }],
      generationSession: {}, user: {},
    };
    const { repairedKeys } = repairRehydratedState(state, { highlights: [], bibleHighlights: [] } as any);
    expect(repairedKeys.sort()).toEqual(['bibleHighlights', 'highlights']);
    expect(state.highlights).toEqual([good]);
    expect(state.bibleHighlights).toEqual([goodBible]);
  });
});
