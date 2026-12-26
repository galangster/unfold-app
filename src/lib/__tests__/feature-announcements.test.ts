import {
  FEATURE_ANNOUNCEMENT_CATALOG,
  FEATURE_ANNOUNCEMENTS_KEY,
  RETIRED_ANNOUNCEMENT_IDS,
  WELCOME_ID,
  canAnnounceFeatures,
  dismissAnnouncementPages,
  hasSeenAnnouncement,
  isKnownAnnouncementId,
  listPendingAnnouncementPages,
  recordAnnouncement,
  settleAnnouncementsForNewReader,
} from '../feature-announcements';

const mockValues = new Map<string, string>();
let mockWritesFail = false;

jest.mock('../mmkv-storage', () => ({
  mmkvStorage: {
    getItem: (name: string) => mockValues.get(name) ?? null,
    setItem: (name: string, value: string) => {
      if (mockWritesFail) throw new Error('storage unavailable');
      mockValues.set(name, value);
    },
    removeItem: (name: string) => {
      mockValues.delete(name);
    },
  },
}));

const shipped = [...FEATURE_ANNOUNCEMENT_CATALOG];
const [FIRST, SECOND, THIRD] = ['first-v1', 'second-v1', 'third-v1'];
const pages = [FIRST, SECOND, THIRD].map((id) => ({ id, title: id, body: 'What changed.' }));
const pending = () => listPendingAnnouncementPages().map((page) => page.id);
const stored = () => JSON.parse(mockValues.get(FEATURE_ANNOUNCEMENTS_KEY) ?? '{}');

const openGate = {
  hasSeenTodayTour: true,
  isTodayHome: true,
  todayReadingAvailable: true,
  soundOff: true,
  timerIdle: true,
  voiceActive: false,
  keyboardVisible: false,
  appActive: true,
  pendingCount: 1,
};

it('gives every page an id of its own, and none from an earlier version', () => {
  const ids = [WELCOME_ID, ...shipped.map((page) => page.id), ...RETIRED_ANNOUNCEMENT_IDS];
  expect(new Set(ids).size).toBe(ids.length);
});

describe('feature announcements', () => {
  beforeEach(() => {
    mockValues.clear();
    FEATURE_ANNOUNCEMENT_CATALOG.splice(0, Infinity, ...pages);
  });
  afterAll(() => {
    FEATURE_ANNOUNCEMENT_CATALOG.splice(0, Infinity, ...shipped);
  });

  it('has nothing to say without pages', () => {
    FEATURE_ANNOUNCEMENT_CATALOG.splice(0, Infinity);
    expect(pending()).toEqual([]);
    settleAnnouncementsForNewReader();
    // Only the welcome, which has a screen of its own.
    expect(Object.keys(stored())).toEqual([WELCOME_ID]);
  });

  it('records a known announcement once and ignores private text', () => {
    expect(hasSeenAnnouncement(FIRST)).toBe(false);
    recordAnnouncement(FIRST, 'seen');
    expect(hasSeenAnnouncement(FIRST)).toBe(true);
    recordAnnouncement('private-note', 'seen');
    recordAnnouncement(FIRST, 'secret-status');
    const raw = mockValues.get(FEATURE_ANNOUNCEMENTS_KEY) ?? '';
    expect(raw).toContain(FIRST);
    expect(raw).not.toContain('private-note');
    expect(raw).not.toContain('secret-status');
  });

  it('keeps unseen pages eligible and treats seen or dismissed as settled', () => {
    expect(pending()).toEqual([FIRST, SECOND, THIRD]);
    recordAnnouncement(FIRST, 'seen');
    dismissAnnouncementPages([THIRD]);
    expect(pending()).toEqual([SECOND]);
    expect(stored()[THIRD].status).toBe('dismissed');
  });

  it('still shows a new page to a reader who saw the pages of earlier versions', () => {
    mockValues.set(FEATURE_ANNOUNCEMENTS_KEY, JSON.stringify(
      Object.fromEntries(RETIRED_ANNOUNCEMENT_IDS.map((id) => [id, { status: 'seen', at: 1_700_000_000_000 }])),
    ));
    expect(pending()).toEqual([FIRST, SECOND, THIRD]);
    expect(isKnownAnnouncementId(RETIRED_ANNOUNCEMENT_IDS[0])).toBe(false);
  });

  it('keeps the announcement gates', () => {
    expect(canAnnounceFeatures(openGate)).toBe(true);
    expect(canAnnounceFeatures({ ...openGate, pendingCount: 0 })).toBe(false);
    expect(canAnnounceFeatures({ ...openGate, keyboardVisible: true })).toBe(false);
    expect(canAnnounceFeatures({ ...openGate, voiceActive: true })).toBe(false);
    expect(canAnnounceFeatures({ ...openGate, isTodayHome: false })).toBe(false);
    expect(canAnnounceFeatures({ ...openGate, todayReadingAvailable: false })).toBe(false);
    expect(canAnnounceFeatures({ ...openGate, appActive: false })).toBe(false);
    expect(canAnnounceFeatures({ ...openGate, soundOff: false })).toBe(false);
  });

  it('waits for the Today tour, so a fresh install goes straight to the tour', () => {
    expect(canAnnounceFeatures({ ...openGate, hasSeenTodayTour: false })).toBe(false);
  });

  it('keeps settled pages closed for this visit when storage writes fail', () => {
    mockWritesFail = true;
    try {
      // A fresh module copy, so the remembered records end with this test.
      jest.isolateModules(() => {
        const announcements = jest.requireActual('../feature-announcements') as typeof import('../feature-announcements');
        announcements.FEATURE_ANNOUNCEMENT_CATALOG.push(...pages);
        announcements.settleAnnouncementsForNewReader();

        expect(announcements.listPendingAnnouncementPages()).toEqual([]);
        expect(announcements.hasSeenAnnouncement(SECOND)).toBe(true);
      });
    } finally {
      mockWritesFail = false;
    }
    expect(mockValues.has(FEATURE_ANNOUNCEMENTS_KEY)).toBe(false);
  });

  it('settles every current page for a new reader and keeps what was already seen', () => {
    recordAnnouncement(SECOND, 'seen');
    settleAnnouncementsForNewReader();
    expect(pending()).toEqual([]);
    expect([FIRST, SECOND, THIRD].map((id) => stored()[id].status)).toEqual(['dismissed', 'seen', 'dismissed']);
  });
});
