import { mmkvStorage } from './mmkv-storage';

export const FEATURE_ANNOUNCEMENTS_KEY = 'feature-announcements';

export type FeatureAnnouncementPage = {
  /** Kept for good, and never used again for another page. */
  id: string;
  title: string;
  body: string;
};

/** What the pop-up on Today tells a reader who has updated, one page each. */
export const FEATURE_ANNOUNCEMENT_CATALOG: FeatureAnnouncementPage[] = [];

/** The welcome to the new Unfold (`lib/whats-new.ts`), which has a screen of its own. */
export const WELCOME_ID = 'new-unfold-v1';

/** Pages of earlier versions. Their ids stay taken. */
export const RETIRED_ANNOUNCEMENT_IDS = [
  'bookshelf-v1',
  'bookshelf-library-v1',
  'companion-v1',
  'background-music-v1',
  'reflection-navigation-v1',
] as const;

const KNOWN_STATUSES = new Set(['seen', 'dismissed']);

export type FeatureAnnouncementRecord = {
  status: string;
  at: number;
};

export type FeatureAnnouncementGateInput = {
  /**
   * True once the reader has finished the Today tour. "What's new" is for
   * readers who used an earlier version. A fresh install meets the tour first.
   */
  hasSeenTodayTour: boolean;
  isTodayHome: boolean;
  todayReadingAvailable: boolean;
  soundOff: boolean;
  timerIdle: boolean;
  voiceActive: boolean;
  keyboardVisible: boolean;
  appActive: boolean;
  pendingCount: number;
};

// Records a failed storage write could not keep. They hold for this app
// session, so a page settled while storage is unavailable stays closed.
const unsavedRecords: Record<string, FeatureAnnouncementRecord> = {};

function readRecords(): Record<string, FeatureAnnouncementRecord> {
  return { ...readRaw(), ...unsavedRecords };
}

function readRaw(): Record<string, FeatureAnnouncementRecord> {
  try {
    const value = mmkvStorage.getItem(FEATURE_ANNOUNCEMENTS_KEY);
    if (!value || typeof value !== 'string') return {};
    const parsed = JSON.parse(value) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    const next: Record<string, FeatureAnnouncementRecord> = {};
    for (const [id, record] of Object.entries(parsed as Record<string, unknown>)) {
      if (!isKnownAnnouncementId(id) || !record || typeof record !== 'object') continue;
      const item = record as Record<string, unknown>;
      if (typeof item.status !== 'string' || !KNOWN_STATUSES.has(item.status)) continue;
      if (typeof item.at !== 'number' || !Number.isFinite(item.at)) continue;
      next[id] = { status: item.status, at: item.at };
    }
    return next;
  } catch {
    return {};
  }
}

export function isKnownAnnouncementId(id: string): boolean {
  return id === WELCOME_ID || FEATURE_ANNOUNCEMENT_CATALOG.some((page) => page.id === id);
}

export function hasSeenAnnouncement(id: string): boolean {
  return !!readRecords()[id];
}

export function recordAnnouncement(id: string, status: string): void {
  if (!isKnownAnnouncementId(id) || !KNOWN_STATUSES.has(status)) return;
  const record = { status, at: Date.now() };
  const next = {
    ...readRecords(),
    [id]: record,
  };
  try {
    mmkvStorage.setItem(FEATURE_ANNOUNCEMENTS_KEY, JSON.stringify(next));
  } catch {
    // This visit still remembers the record when storage is unavailable.
    unsavedRecords[id] = record;
  }
}

export function listPendingAnnouncementPages(): FeatureAnnouncementPage[] {
  const records = readRecords();
  return FEATURE_ANNOUNCEMENT_CATALOG.filter((page) => !records[page.id]);
}

export function dismissAnnouncementPages(ids: readonly string[]): void {
  for (const id of ids) {
    if (!isKnownAnnouncementId(id) || hasSeenAnnouncement(id)) continue;
    recordAnnouncement(id, 'dismissed');
  }
}

/**
 * A reader who meets the Today tour is new to this version. Records every
 * current page and the welcome as settled without showing them, so only pages
 * added in a later version can announce to this reader.
 */
export function settleAnnouncementsForNewReader(): void {
  dismissAnnouncementPages([WELCOME_ID, ...FEATURE_ANNOUNCEMENT_CATALOG.map((page) => page.id)]);
}

export function canAnnounceFeatures(input: FeatureAnnouncementGateInput): boolean {
  return (
    input.hasSeenTodayTour
    && input.todayReadingAvailable
    && input.isTodayHome
    && input.soundOff
    && input.timerIdle
    && !input.voiceActive
    && !input.keyboardVisible
    && input.appActive
    && input.pendingCount > 0
  );
}
