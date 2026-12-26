import type { FontSize as ReadingSize } from './reading-size';
// Stays above the other imports: some of them load this file again before it finishes.
export { FONT_SIZE_VALUES } from './reading-size';
import type { DevotionalLength } from './series-length';
import { useState, useEffect } from 'react';
import { AppState } from 'react-native';
import { InterFontFamily, SourceSerifFontFamily, FontSize } from '@/constants/fonts';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ReadingMargin } from './reading-margins';
import type { ThemeCategory, DevotionalType } from '../constants/devotional-types';
import type { CompanionMemory } from './companion-notes';
import type { CompanionPersonality } from './companion-personality';
import { logBugError, logBugEvent } from './bug-logger';
import { logger } from './logger';
import { getRecentReviewRequests } from './review-prompt-policy';
import { DEFAULT_READING_PAGES, type ReadingPages, type ReadingPagesChoice, type WindowHold } from './reading-pages';
import { applyUndoActionsWithSync } from './journal-undo';
import { mmkvStorage } from './mmkv-storage';
import { askForEverythingOnNextSync, hasLostSyncedSlice, LIBRARY_CHANGES_KEY, setDamagedLibraryAside } from './damaged-library';
import { createDebouncedJSONStorage } from './debounced-persist-storage';
import { instrumentMigrate, instrumentPersistRead, logColdStartHydrationCost } from './store-hydration-metrics';
import { shouldFlushAutosaveOnAppState } from './autosave-controller';
import { migrateUnfoldStore } from './store-migrations';
import { normalizeDevotionalIdentity, normalizeGeneratedDayIdentity, normalizeGeneratedDaysIdentity } from './generation-reconciliation';
import { canonicalGeneratedDayId } from './devotional-canonical-days';
import {
  clampCurrentDayToSeriesBoundary,
  filterDaysWithinSeriesBoundary,
  getSeriesArcTotalDays,
  getServerOwnedSeriesTotalDays,
} from './devotional-series-boundary';
import { newId } from './sync-ids';
import { recordReplacedSeries } from './series-replacement';
import { allocateBibleReadingId } from './bible-reading-ids';
import {
  dropSeriesDrafts, readWritingDrafts, settleWritingDrafts, type JournalDraft, type WritingDrafts,
} from './writing-drafts';
import { EMPTY_SOAP_RESPONSES, SOAP_FIELDS } from './journal-entry-state';
import { parkJournalPages } from './kept-journal-pages';
import { asOwnNote, DAYS_KEPT, mergeNoteThreeWay, newNoteId, parkNote, type DeletedNote } from './note-merge';
import { clockAfter } from './clock-after';
import { restoreWritingSyncBase } from './writing-sync-base';
import { hasMeaningfulNoteContent } from './note-html';
import { answerDecidedAt, canonicalJournalEntryId, rebaseJournalDraft } from './journal-entry-merge';
import { holdsWholeWords } from './text-merge';
import type { NudgeType, NudgeImpression } from './nudges';
import { NUDGE_INITIAL_STATE } from './nudges';
import { applyStreakRead, getWeekStart, reconcileStreakState } from './streak-helpers';
import { getEffectivePremiumAccessPolicy } from './premium-state';
import { canEarnPremiumMilestone } from './premium-access-policy';
import { repairRehydratedState } from './store-rehydrate-repair';
import { drainSyncChange, enqueueSyncChanges, peekSyncOutbox } from './sync-outbox';
import { rememberDeletedSeries, wasSeriesDeleted } from './deleted-series';
import { finishConfirmedResume, forgetConfirmedResume, forgetConfirmedResumeUnlessTo } from './confirmed-series-resume';
import type { SyncPushChange, SyncTable } from './sync-types';
import type { WordStudy } from './word-study';
import { flushCheckInToServer } from './check-in-flush';
import { isOnboardingFirstReading, isOnboardingSampleDevotionalId, withOnboardingFirstReadingArc } from './auto-trial-series';
import { isUsableSampleDevotionalDay } from './onboarding-sample-day-shape';
import {
  applyArchiveIntent,
  applyArchiveLifecycle,
  devotionalLifecycleSyncFields,
  isDevotionalArchived,
  lifecycleTimestampMs,
} from './devotional-lifecycle';
import { selectSyncedCurrentDevotionalId, type ResumeSelectionSeries } from './devotional-resume-selection';
import { isSeriesComplete } from './book-of-seasons';
import { isProgressiveSeriesCandidate, isStrictActiveSeriesWinner } from './devotional-active-selection';
import { bookmarkIdentityEquals, type BookmarkIdentity, type BookmarkKind } from './bookmark-identity';
import {
  bibleHighlightSyncData,
  bibleReadingPositionSyncData,
  bookmarkSyncData,
  buildPersonalDataSyncChange,
  checkInSyncData,
  devotionalHighlightSyncData,
  devotionalSyncData,
  enqueueJournalEntry,
  enqueueNote,
  enqueuePersonalDataSyncChange,
  methodUsageSyncData,
  noteFolderSyncData,
  noteSyncBase,
  queuedJournalEntries,
  queuedNotes,
  seriesPersonaSyncData,
  usedScriptureSyncData,
} from './personal-data-sync-records';
import {
  beginRitualSessionRecord,
  type RitualSessionIdentity,
  type RitualSessionKind,
  type RitualSessions,
} from './ritual-session';
import { getDeviceTimezone } from './device-timezone';
import {
  ACCENT_THEMES as ACCENT_PALETTE,
  type AccentTheme,
  type AccentThemeId,
} from '@/constants/colors';

// Types
export type FontSize = ReadingSize;
export type ThemeMode = 'dark' | 'light' | 'system';

// Accent color themes (premium feature) live with the other colors.
export type { AccentTheme, AccentThemeId } from '@/constants/colors';
export const ACCENT_THEMES: AccentTheme[] = ACCENT_PALETTE;

// Reading font options (premium feature)
export type ReadingFontId = 'source-serif' | 'garamond' | 'lora' | 'crimson' | 'merriweather' | 'inter';

export interface ReadingFont {
  id: ReadingFontId;
  name: string;
  preview: string;
  regular: string;
  italic: string;
  medium: string;
  bold: string;
}

export const READING_FONTS: ReadingFont[] = [
  { id: 'source-serif', name: 'Source Serif', preview: 'Classic & warm', ...SourceSerifFontFamily },
  { id: 'garamond', name: 'Garamond', preview: 'Elegant & timeless', regular: 'EBGaramond_400Regular', italic: 'EBGaramond_400Regular_Italic', medium: 'EBGaramond_600SemiBold', bold: 'EBGaramond_700Bold' },
  { id: 'lora', name: 'Lora', preview: 'Refined & modern', regular: 'Lora_400Regular', italic: 'Lora_400Regular_Italic', medium: 'Lora_600SemiBold', bold: 'Lora_700Bold' },
  { id: 'inter', name: 'Inter', preview: 'Clean & minimal', regular: InterFontFamily.regular, italic: InterFontFamily.italic, medium: InterFontFamily.semiBold, bold: InterFontFamily.bold },
  { id: 'crimson', name: 'Crimson', preview: 'Literary & poetic', regular: 'CrimsonText_400Regular', italic: 'CrimsonText_400Regular_Italic', medium: 'CrimsonText_600SemiBold', bold: 'CrimsonText_700Bold' },
  { id: 'merriweather', name: 'Merriweather', preview: 'Strong & readable', regular: 'Merriweather_400Regular', italic: 'Merriweather_400Regular_Italic', medium: 'Merriweather_700Bold', bold: 'Merriweather_900Black' },
];

// Re-export for convenience
export type { ThemeCategory, DevotionalType };

// Bible translation preferences
export type BibleTranslation = 'BSB' | 'KJV';

export const BIBLE_TRANSLATIONS: { value: BibleTranslation; label: string; description: string }[] = [
  { value: 'BSB', label: 'BSB', description: 'Berean Standard Bible - modern, clear, and free' },
  { value: 'KJV', label: 'KJV', description: 'King James Version - classic and traditional' },
];

// Writing style preferences
export type WritingTone = 'warm' | 'direct' | 'poetic';
export type ContentDepth = 'simple' | 'balanced' | 'theological';
export type FaithBackground = 'new' | 'growing' | 'mature';
export type LifeStage = 'student' | 'building' | 'midlife' | 'reflective';

export type RelationshipWithGod = 'close' | 'ups-and-downs' | 'distant' | 'starting';
export type BibleFrequency = 'daily' | 'few-times-week' | 'weekly' | 'couple-times-month' | 'rarely' | 'never';

export interface WritingStylePreferences {
  tone: WritingTone;
  depth: ContentDepth;
  faithBackground: FaithBackground;
  lifeStage?: LifeStage;
}

// ---- Bible Reader Types ----
export type BibleHighlightColor = 'yellow' | 'green' | 'blue' | 'purple' | 'red';

export interface BibleHighlight {
  id: string;
  bookId: number;
  bookName: string;
  chapter: number;
  verseStart: number;
  verseEnd: number;
  text: string;
  // null = note-only entry (no visual highlight, just a marker)
  color: BibleHighlightColor | null;
  note?: string;
  translation: string;
  createdAt: string;
  updatedAt?: string; // ISO timestamp
}

export interface BibleReadingPosition {
  bookId: number;
  bookName: string;
  chapter: number;
  verse?: number;
  translation: string;
  lastReadAt: string;
  id?: string; // Added for sync — composite from bookId:translation
  updatedAt?: string; // ISO timestamp
}

export interface BibleReaderSettings {
  fontSize: number;
  lineHeightMultiplier: number;
  showVerseNumbers: boolean;
  paragraphMode: boolean;
  translation: 'BSB' | 'KJV';
  /** How the chapter is set. Paragraphs, unless the reader chose otherwise. */
  pageLayout?: 'paragraphs' | 'verses';
  /** The space beside the words. Medium, unless the reader chose otherwise. */
  margin?: ReadingMargin;
  /** The words of Jesus in red. On, unless the reader turned it off. */
  redLetters?: boolean;
}

export interface UserProfile {
  name: string;
  aboutMe: string;
  personaTraits: string[];
  currentSituation: string;
  emotionalState: string;
  faithImpact: string;
  spiritualSeeking: string;
  readingDuration: 5 | 15 | 30;
  devotionalLength: DevotionalLength;
  reminderTime: string;
  dailyReminderEnabled: boolean;
  /** The reader asked for news from Unfold. Nothing is sent until they do. */
  newsNotifications?: boolean;
  /** ISO time the backend last confirmed it holds this device's push token. */
  pushRegisteredAt?: string;
  /**
   * Whether the local queue holds the morning the next day opens. Mirrored
   * to the backend, which skips its ready push only then, so that morning
   * never gets two banners. A handed-off morning keeps later local mornings
   * queued; those do not count.
   */
  localDailyReminderScheduled?: boolean;
  /** A reminder-time suggestion the reader turned down ("h:mm AM"). */
  reminderTimeSuggestionDismissed?: string;
  hasCompletedOnboarding: boolean;
  hasCompletedStyleOnboarding: boolean;
  isPremium: boolean;
  fontSize: FontSize;
  writingStyle: WritingStylePreferences;
  bibleTranslation: BibleTranslation;
  themeMode: ThemeMode;
  accentTheme: AccentThemeId;
  readingFont: ReadingFontId;
  preferredVoice: string;
  // New: Theme and type preferences for next devotional
  selectedTheme?: ThemeCategory;
  selectedType?: DevotionalType;
  selectedStudySubject?: string;
  // Profile picture (local file URI)
  profilePicture?: string | null;
  // Onboarding redesign fields
  relationshipWithGod?: RelationshipWithGod;
  bibleFrequency?: BibleFrequency;
  growthGoals?: string[];
  obstacles?: string[];
  companionName?: string;
  companionPersonality?: CompanionPersonality;
  /** What the companion remembers about them. Nothing stored means on, with no notes yet. */
  companionMemory?: CompanionMemory;
  // Onboarding personalization inputs (mirror-back v2, diagnostic round, key people, upcoming event)
  keyPeople?: { name: string; relationship: string }[];
  upcomingEvent?: { label: string; date: string };
  diagnosticAnswers?: { question: string; answer: string }[];
  /** The mirror-back "working read" shown to the user (for ratify/correct), stored whenever displayed. */
  mirrorWorkingRead?: string;
  /** What the user said the mirror-back working read got wrong, if they corrected it. */
  mirrorCorrection?: string;
}

export interface Quote {
  text: string;
  author: string;
}

export interface CrossReference {
  reference: string;
  text: string;
}

export interface NextPick {
  theme: string;
  themeName: string;
  type: string;
  suggestedLength: 7 | 14;
  line: string;
}

export interface DevotionalDay {
  dayNumber: number;
  title: string;
  scriptureReference: string;
  scriptureText: string;
  bodyText: string;
  quotableLine: string;
  isRead: boolean;
  readAt?: string;
  isRevealed?: boolean;
  // Enhanced content fields
  quotes?: Quote[];
  crossReferences?: CrossReference[];
  reflectionQuestions?: string[];
  contextNote?: string;
  /** Backend prose or the legacy structured mobile shape. */
  wordStudy?: WordStudy;
  closingPrayer?: string;
  /** One concrete same-day act of obedience (named time window, observable). */
  act?: string;
  /** When the act asks to be done; generation may set it, the client infers otherwise. */
  actSlot?: import('./act-reminder').ActSlot;
  /** One generated line for the afternoon that names something from the reader's life. */
  companionNudge?: string;
  /** How the reader answered the act reminder. Local-only for now. */
  actOutcome?: 'done' | 'skipped';
  /** 6-12 word recall line for the afternoon; also used by the midday check-in notification. */
  carryLine?: string;
  shapedByCheckIn?: true;
  nextPickLine?: string;
  nextPick?: NextPick;
  // Phase 2: Midday check-in question + chips (generated with devotional)
  checkInQuestion?: string;
  checkInChips?: string[];
  // Phase 5: Evening scripture reference for wind-down
  eveningScriptureRef?: string;
  // Study method used for this day
  studyMethod?: string;
  /** What that method needs to be read by hand, as it came. Read it through lib/method-experience, never directly. */
  experience?: unknown;
  // Progressive generation metadata
  generatedAt?: string;
  contextSignals?: string[];
  // Deferred generation metadata
  storyId?: string;
  seriesReflectionSummary?: string;
  closureArchetype?: string;
  // Sync fields
  devotionalId?: string; // Canonical parent devotional id for generated-day reconciliation/sync
  id?: string; // Added for sync — composite from devotionalId:dayNumber
  updatedAt?: string; // ISO timestamp
}

export interface Devotional {
  id: string;
  title: string;
  totalDays: number;
  currentDay: number;
  days: DevotionalDay[];
  createdAt: string;
  userContext: {
    name: string;
    aboutMe: string;
    currentSituation: string;
    emotionalState: string;
    faithImpact?: string;
  };
  // Theme and type categorization
  themeCategory?: ThemeCategory;
  devotionalType?: DevotionalType;
  studySubject?: string;
  // Progressive generation fields
  seriesArc?: SeriesArc;
  progressiveMemory?: ProgressiveMemory;
  generationMode: 'batch' | 'progressive';
  // Story deduplication
  usedStoryIds?: string[];
  // Calendar-based day progression anchor
  seriesStartDate?: string; // ISO timestamp — set when day 1 is generated
  // Sync fields
  updatedAt?: string; // ISO timestamp
  // Archive/resume clocks. archivedAt ends the series for generation without
  // deleting history. archivedStateAt is the intent clock the backend CAS
  // compares; a later resume writes archivedAt: null with a newer state time.
  archivedAt?: string | null;
  archivedStateAt?: string;
}

export type JournalMode = 'freewrite' | 'soap' | 'guided';

export interface SoapResponses {
  scripture: string;
  observation: string;
  application: string;
  prayer: string;
}

export interface PrayerRequest {
  id: string;
  text: string;
  isAnswered: boolean;
  answeredAt?: string;
  /** When the reader last marked it answered or not answered. */
  answerChangedAt?: string;
  /** How it was answered, in the reader's own words. Kept, unseen, if it turns out not to be answered after all. */
  how?: string;
  /** When the reader last wrote that. It has a time of its own, so a phone that only marks the prayer never takes the words along. */
  howChangedAt?: string;
  createdAt: string;
}

export interface JournalEntry {
  id: string;
  devotionalId: string;
  dayNumber: number;
  content: string;
  createdAt: string;
  updatedAt: string;
  journalMode?: JournalMode;
  soapResponses?: SoapResponses;
  prayerRequests?: PrayerRequest[];
  // Phase 4: Per-question responses for Go Deeper
  questionResponses?: { question: string; response: string }[];
  // Persisted "Go Deeper" prompt questions so they don't regenerate on revisit
  deeperQuestions?: string[];
}

// Phase 2: Midday Check-In
export type MoodLevel = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
export type CheckInTimeOfDay = 'morning' | 'midday' | 'evening' | 'companion';

export interface CheckIn {
  id: string;
  devotionalId: string;
  dayNumber: number;
  mood: MoodLevel; // 1=Struggling, 2=Low, 3=Okay, 4=Good, 5=Grateful
  moodLabel: string;
  chipAnswer?: string;
  freeText?: string;
  createdAt: string;
  timeOfDay: CheckInTimeOfDay;
  updatedAt?: string; // ISO timestamp
}

// Scripture tracking for variety
export interface UsedScripture {
  reference: string; // e.g., "John 3:16-17"
  book: string; // e.g., "John"
  usedAt: string; // ISO timestamp
  devotionalId: string;
  id?: string; // Added for sync — composite from reference:devotionalId
  updatedAt?: string; // ISO timestamp
}

// Bookmarks for saved passages and devotional boxes
export interface Bookmark {
  id: string;
  devotionalId: string;
  devotionalTitle: string;
  dayNumber: number;
  dayTitle: string;
  scriptureReference: string;
  scriptureText: string;
  quotedText?: string;
  kind?: BookmarkKind;
  key?: string;
  translation?: string;
  savedAt: string;
  updatedAt?: string; // ISO timestamp
}

// Highlight colors for categorization
export type HighlightColor = 'yellow' | 'green' | 'blue' | 'purple' | 'red';

/** The one place a colour gets its name. The reader picker and My Library
 *  both read from here so they never disagree. */
export const HIGHLIGHT_COLOR_LABELS: Record<HighlightColor, string> = {
  yellow: 'General',
  green: 'Growth',
  blue: 'Prayer',
  purple: 'Questions',
  red: 'Important',
};

/** Position key for a rangy serial `start$end$id$className$containerId`.
 *  Ignores the per-session rangy id so the same span matches across
 *  sessions. Null for a missing or malformed serial. */
export function highlightPosKey(serialized?: string): string | null {
  if (!serialized) return null;
  const parts = serialized.split('$');
  if (parts.length < 4) return null;
  return `${parts[0]}-${parts[1]}-${parts[3]}`;
}

/** A highlight as the reader document reports it (rangy serial + text). */
export interface LiveHighlight {
  serial: string;
  text: string;
  color: HighlightColor;
  context?: string;
}

export interface HighlightDayMeta {
  devotionalId: string;
  devotionalTitle: string;
  dayNumber: number;
  dayTitle: string;
}

// Highlights for saved quotes from devotional text
export interface Highlight {
  id: string;
  devotionalId: string;
  devotionalTitle: string;
  dayNumber: number;
  dayTitle: string;
  highlightedText: string;
  serializedRange?: string; // Rangy serialization for precise restoration
  color?: HighlightColor; // Color coding for categorization
  contextBefore?: string;
  contextAfter?: string;
  createdAt: string;
  updatedAt?: string; // ISO timestamp
}

// ---------------------------------------------------------------------------
// Progressive Generation Types
// ---------------------------------------------------------------------------

/** Lightweight per-day hint generated as part of the series arc */
export interface SeriesArcDay {
  dayNumber: number;
  themeHint: string;
  scriptureRegion: string;
  narrativeRole: 'foundation' | 'deepening' | 'tension' | 'turning' | 'resolution' | 'interlude';
  /** Bible study method ID assigned by arc generator (e.g., 'word_study', 'lectio_divina') */
  studyMethod?: string;
  dayTitle?: string;
  /** "outline": a one-line plan from the start. "full" or absent: planned in detail. */
  planDetail?: 'outline' | 'full';
}

/** One week of a chaptered series. Server-owned; read through series-weeks.ts. */
export interface SeriesArcChapterPlan {
  /** 1-based. */
  index: number;
  fromDay: number;
  toDay: number;
  status: 'planned' | 'outline' | 'preparing' | 'outline_only';
  plannedAt?: string;
  /** Set with status "preparing". The app reads a value older than 24 h as "outline". */
  preparingSince?: string;
  /** Fresh planning rounds started, at most 2. */
  rounds?: number;
}

/** Present only on a chaptered series. Absent means a legacy arc. */
export interface SeriesArcPlanning {
  mode: 'chapters';
  version: 1;
  chapters: SeriesArcChapterPlan[];
}

/** High-level series plan generated at onboarding (not the content itself) */
export interface SeriesArc {
  totalDaysPlanned: number;
  overarchingTheme: string;
  narrativeShape: string;
  dayHints: SeriesArcDay[];
  isOpenEnded: boolean;
  createdAt: string;
  lastExtendedAt?: string;
  /** Server-derived root diagnosis (never displayed; synced wholesale). */
  rootThesis?: string;
  thesisRationale?: string;
  thesisRevisedAt?: string;
  /** Named movements for series >= 14 days; groups the series-detail day list. */
  acts?: { name: string; fromDay: number; toDay: number; function: string }[];
  /** Who started the series: a free trial, or setup, whose first reading goes on as three free days. */
  seriesKind?: 'auto_trial' | 'first_days';
  /** Durable first-reading mark. Synced inside seriesArc, not inferred from title or length. */
  origin?: 'onboarding_first';
  promise?: string;
  planning?: SeriesArcPlanning;
}

/** Full context snapshot for a recently completed day (Layer 1) */
export interface MemoryLayerFull {
  dayNumber: number;
  devotionalTitle: string;
  scriptureReference: string;
  journalContent?: string;
  soapResponses?: SoapResponses;
  questionResponses?: { question: string; response: string }[];
  prayerRequests?: PrayerRequest[];
  checkInMood?: MoodLevel;
  checkInMoodLabel?: string;
  checkInChipAnswer?: string;
  readAt?: string;
  readingDurationMs?: number;
  completionStatus?: import('./completion-status').CompletionStatus;
}

/** Compressed summary of a range of days (Layer 2) */
export interface MemoryLayerSummary {
  dayRange: string;
  startDay: number;
  endDay: number;
  summary: string;
  dominantMoods: string[];
  keyPrayerThemes: string[];
  spiritualMovement: string;
  createdAt: string;
}

/** Narrative of the entire journey so far (Layer 3) */
export interface MemoryLayerNarrative {
  narrative: string;
  totalDaysCovered: number;
  lastUpdatedAt: string;
  version: number;
}

/** Three-layer memory system for progressive generation */
export interface ProgressiveMemory {
  fullDays: MemoryLayerFull[];
  summaries: MemoryLayerSummary[];
  narrative: MemoryLayerNarrative | null;
}

// ---------------------------------------------------------------------------

// Cross-series persona tracking for content freshness
export interface SeriesPersonaRecord {
  devotionalId: string;
  primaryTrait: string;
  secondaryTrait: string;
  templateSeed: number;
  createdAt: string;
  id?: string; // Added for sync — composite from devotionalId
  updatedAt?: string; // ISO timestamp
}

// Cross-series method usage tracking
export interface MethodUsageRecord {
  methodId: string;
  devotionalId: string;
  dayNumber: number;
  usedAt: string;
  id?: string; // Added for sync — composite from methodId:devotionalId:dayNumber
  updatedAt?: string; // ISO timestamp
}

// ---------------------------------------------------------------------------
// Notebook Types
// ---------------------------------------------------------------------------

export interface ScriptureRef {
  reference: string;       // "John 3:16" (display string)
  bookId: number;          // For navigation
  chapter: number;
  verse?: number;
  verseEnd?: number;
}

export type NoteCategory = 'sermon' | 'quiet-time' | 'study' | 'prayer' | 'general';

export interface Note {
  id: string;                    // UUID
  title: string;                 // User-set or auto-generated from first line
  content: string;               // Plain text content
  createdAt: string;             // ISO timestamp
  updatedAt: string;             // ISO timestamp
  category: NoteCategory;        // Default: 'general'
  tags: string[];                // Free-form tags
  isFavorite: boolean;           // Star/pin
  scriptureRefs: ScriptureRef[]; // Linked verses
  devotionalId?: string;         // If linked to a devotional
  dayNumber?: number;            // If linked to a devotional day
  bibleBookId?: number;          // If created from Bible reader
  bibleChapter?: number;         // If created from Bible reader
  folderId?: string;             // If organized into a folder
}

export interface NoteFolder {
  id: string;
  name: string;
  color?: string;
  parentId?: string;            // If nested inside another folder
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------

export type GenerationSessionStatus = 'idle' | 'running' | 'error' | 'complete';

export interface GenerationSession {
  status: GenerationSessionStatus;
  devotionalId: string | null;
  totalDays: number;
  generatedDayNumbers: number[];
  title?: string;
  error?: string;
  startedAt?: string;
  updatedAt?: string;
}

export type ResumeRoute = 'reading' | 'journal';

export interface ResumeContext {
  route: ResumeRoute;
  devotionalId: string;
  dayNumber: number;
  devotionalTitle?: string;
  /** null when the day exists but has no locally generated title yet. */
  dayTitle?: string | null;
  /** Only set by reveal.tsx to trigger auto-navigate in index.tsx. Do NOT set from reading/journal screens. */
  touchedAt?: string;
}

interface UnfoldState {
  // User profile
  lifeContextDraft: string | null;
  setLifeContextDraft: (text: string | null) => void;
  /** The unsent life answer of the new-series intake in progress. Never "Share an update"'s draft. */
  newSeriesLifeDraft: string | null;
  setNewSeriesLifeDraft: (text: string | null) => void;
  user: UserProfile | null;
  setUser: (user: UserProfile) => void;
  updateUser: (updates: Partial<UserProfile>) => void;

  // Devotionals
  devotionals: Devotional[];
  currentDevotionalId: string | null;
  addDevotional: (devotional: Devotional) => void;
  removeDevotional: (devotionalId: string) => void;
  retireOnboardingSamples: (opts: { keepId?: string }) => void;
  updateDevotionalDays: (devotionalId: string, days: DevotionalDay[], title?: string) => void;
  setCurrentDevotional: (id: string) => void;
  activateAcknowledgedDevotionalResume: (id: string, expectedActiveId: string | null, previousClock: string | undefined, acknowledgedClock: string) => boolean;
  /**
   * "Start a new series": records the current series as the one the new
   * series replaces. It stays current, and the server keeps writing it, until
   * the new series lands (series-replacement.ts).
   */
  archiveCurrentDevotional: () => void;
  /**
   * Ends a replaced series once its replacement has landed. Never a series
   * already ended. When it was current, a replacement already in the store
   * (a sync pull landed it first) takes its place on Today. `endedAt` dates
   * the end; it defaults to now.
   */
  archiveReplacedDevotional: (id: string, replacementId?: string, endedAt?: string) => void;
  hasEverCreatedDevotional: boolean;
  isReturningUser: () => boolean;
  markDayAsRead: (devotionalId: string, dayNumber: number, readAt?: string) => void;
  setActOutcome: (devotionalId: string, dayNumber: number, outcome: 'done' | 'skipped') => void;
  markDayAsRevealed: (devotionalId: string, dayNumber: number) => void;
  advanceDay: (devotionalId: string) => void;

  // Journal entries
  journalEntries: JournalEntry[];
  /** Returns the entry's id — the existing one when this day already has an entry. */
  addJournalEntry: (entry: Omit<JournalEntry, 'id' | 'createdAt' | 'updatedAt'>) => string;
  updateJournalEntry: (id: string, content: string) => void;
  updateJournalMode: (id: string, mode: JournalMode) => void;
  updateSoapResponse: (id: string, field: keyof SoapResponses, value: string) => void;
  addPrayerRequest: (entryId: string, text: string) => void;
  togglePrayerAnswered: (entryId: string, prayerId: string) => void;
  /** A line on how a prayer was answered. '' takes it away. */
  setPrayerHow: (entryId: string, prayerId: string, how: string) => void;
  updateQuestionResponse: (entryId: string, question: string, response: string) => void;
  setDeeperQuestions: (entryId: string, questions: string[]) => void;
  getJournalEntry: (devotionalId: string, dayNumber: number) => JournalEntry | undefined;

  // Scripture tracking for variety
  usedScriptures: UsedScripture[];
  addUsedScriptures: (scriptures: UsedScripture[]) => void;
  getRecentScriptures: (limit?: number) => UsedScripture[];

  // Highlights (saved quotes from devotional text)
  highlights: Highlight[];
  addHighlight: (highlight: Omit<Highlight, 'id' | 'createdAt'>) => void;
  removeHighlight: (id: string) => void;
  /** Apply a document diff for one day in a single write: drop the records
   *  whose span (or, for range-less legacy records, text + colour) was
   *  removed, add the new spans, dedupe by position. */
  reconcileDayHighlights: (meta: HighlightDayMeta, removed: LiveHighlight[], added: LiveHighlight[]) => void;

  // Bookmarks
  bookmarks: Bookmark[];
  addBookmark: (bookmark: Omit<Bookmark, 'id' | 'savedAt'>) => void;
  removeBookmark: (id: string) => void;
  isBookmarked: (identity: BookmarkIdentity) => boolean;

  // Generation session (persisted for crash/restart recovery)
  generationSession: GenerationSession;
  startGenerationSession: (payload: { devotionalId: string; totalDays: number }) => void;
  updateGenerationSessionProgress: (payload: { dayNumber?: number; dayNumbers?: number[]; title?: string }) => void;
  completeGenerationSession: (payload?: { title?: string }) => void;
  failGenerationSession: (errorMessage: string) => void;
  clearGenerationSession: () => void;

  // Resume context (persisted for quick re-entry)
  resumeContext: ResumeContext | null;
  setResumeContext: (context: ResumeContext) => void;
  clearResumeContext: () => void;

  // Review prompt tracking
  reviewPromptLastDate: string | null;
  reviewPromptCount: number;
  reviewPromptDates: string[];
  hasReviewed: boolean;
  hasSeenDay1Review: boolean;
  reviewPromptDaysAtLast: number;
  recordReviewPrompt: (daysCompleted: number) => void;
  markAsReviewed: () => void;
  setHasSeenDay1Review: () => void;
  appFeedbackDraft: string;
  appFeedbackPromptLastDate: string | null;
  appFeedbackReadingsAtLast: number;
  appFeedbackSeriesAtLast: number;
  setAppFeedbackDraft: (draft: string) => void;
  recordAppFeedbackPrompt: (readings: number, series: number) => void;

  // Streak tracking
  streakLastReadDate: string | null;
  streakCurrent: number;
  streakLongest: number;
  streakGraceDaysUsedThisWeek: number;
  streakWeekStart: string | null; // ISO date of current week start (Sunday)
  streakWeekendAmnesty: boolean;
  streakFreezes: number;
  recordStreakRead: (at?: Date) => void;
  reconcileStreakState: () => void;
  resetStreakGraceDays: () => void;
  toggleWeekendAmnesty: () => void;

  // Cross-series persona tracking
  seriesPersonaHistory: SeriesPersonaRecord[];
  addSeriesPersonaRecord: (record: SeriesPersonaRecord) => void;

  // Cross-series method usage tracking
  methodUsageHistory: MethodUsageRecord[];
  recordMethodUsage: (methodId: string, devotionalId: string, dayNumber: number) => void;

  // Check-ins (Phase 2)
  checkIns: CheckIn[];
  addCheckIn: (checkIn: Omit<CheckIn, 'id' | 'createdAt'> & { createdAt?: string }) => void;
  getCheckIn: (devotionalId: string, dayNumber: number, timeOfDay: CheckInTimeOfDay) => CheckIn | undefined;
  getRecentCheckIns: (count: number) => CheckIn[];

  // Companion orb state
  hasSeenCompanionIntro: boolean;
  setHasSeenCompanionIntro: (seen: boolean) => void;
  lastCompanionCheckInDate: string | null;
  setLastCompanionCheckInDate: (date: string) => void;
  companionName: string | null;
  setCompanionName: (name: string | null) => void;
  recentCompanionCheckIns: { mood: string; moodLabel: string; date: string; chipAnswer?: string }[];
  addRecentCompanionCheckIn: (checkIn: { mood: string; moodLabel: string; chipAnswer?: string }) => void;

  // Home onboarding tooltips
  hasSeenHomeTooltips: boolean;
  setHasSeenHomeTooltips: (seen: boolean) => void;

  // Feature onboarding carousel (shown once after first devotional generated)
  hasSeenFeatureOnboarding: boolean;
  setHasSeenFeatureOnboarding: (seen: boolean) => void;

  // One-time Scripture verse-selection hint
  hasSeenScriptureHighlightHint: boolean;
  setHasSeenScriptureHighlightHint: () => void;

  // Card dismiss tracking (date strings — reset daily)
  dismissedMiddayCardDate: string | null;
  dismissedEveningCardDate: string | null;
  dismissedBridgeCardDate: string | null;
  dismissedRememberThisCardDate: string | null;
  setDismissedMiddayCardDate: (date: string) => void;
  setDismissedEveningCardDate: (date: string) => void;
  setDismissedBridgeCardDate: (date: string) => void;
  setDismissedRememberThisCardDate: (date: string) => void;

  // Premium nudge system
  nudgeImpressions: NudgeImpression[];
  nudgeShownThisSession: boolean;
  nudgeDismissals: { type: NudgeType; dismissedAt: string }[];
  recordNudgeImpression: (type: NudgeType) => void;
  recordNudgeDismissal: (type: NudgeType) => void;
  resetNudgeSession: () => void;
  /** Flag set when streak transitions from >0 to 0 */
  streakJustReset: boolean;
  clearStreakJustReset: () => void;
  /** Title of a series the user just completed (set from reading screen) */
  justCompletedSeriesTitle: string | null;
  clearJustCompletedSeriesTitle: () => void;

  // Server-side generation tracking
  pendingJobId: string | null;
  setPendingJobId: (id: string | null) => void;

  // Series arc management
  setSeriesArc: (devotionalId: string, arc: SeriesArc) => void;
  extendSeriesArc: (devotionalId: string, newDayHints: SeriesArcDay[], additionalDays: number) => void;

  // Progressive memory management
  pushFullDayMemory: (devotionalId: string, dayMemory: MemoryLayerFull) => void;
  addMemorySummary: (devotionalId: string, summary: MemoryLayerSummary) => void;
  setNarrativeMemory: (devotionalId: string, narrative: MemoryLayerNarrative) => void;

  // Single-day addition (appends to devotional.days)
  addGeneratedDay: (devotionalId: string, day: DevotionalDay) => void;

  // Bible Reader
  bibleHighlights: BibleHighlight[];
  bibleReadingHistory: BibleReadingPosition[];
  /** Chapters read to the end, by their number in `bible-chapter-order`. Kept on this phone. */
  bibleChaptersRead: number[];
  bibleReaderSettings: BibleReaderSettings;
  readerBrightness: number | null;
  /** One page or two in a devotional, for each way this device is held. Kept on this device. */
  readingPages: ReadingPagesChoice;

  // Bible Reader Actions
  addBibleHighlight: (highlight: Omit<BibleHighlight, 'id' | 'createdAt'>) => void;
  removeBibleHighlight: (id: string) => void;
  updateBibleHighlightNote: (id: string, note: string) => void;
  getBibleHighlightsForChapter: (bookId: number, chapter: number) => BibleHighlight[];
  recordBibleReading: (position: Omit<BibleReadingPosition, 'lastReadAt'>) => void;
  finishBibleChapter: (chapterNumber: number) => void;
  getLastBiblePosition: () => BibleReadingPosition | null;
  updateBibleReaderSettings: (updates: Partial<BibleReaderSettings>) => void;
  setReaderBrightness: (value: number | null) => void;
  setReadingPages: (hold: WindowHold, pages: ReadingPages) => void;

  // Notebook
  notes: Note[];
  /** Recently Deleted retention (WR-15): soft-kept locally for DAYS_KEPT days. */
  deletedNotes: DeletedNote[];
  addNote: (note: Omit<Note, 'id' | 'createdAt' | 'updatedAt'>) => string;
  updateNote: (
    id: string,
    updates: Partial<Pick<Note, 'title' | 'content' | 'category' | 'tags' | 'isFavorite' | 'scriptureRefs' | 'folderId'>>,
  ) => void;
  deleteNote: (id: string) => void;
  restoreNote: (id: string) => void;
  getNotesForScripture: (bookId: number, chapter: number) => Note[];
  getNotesForDevotional: (devotionalId: string, dayNumber?: number) => Note[];

  // Folders
  folders: NoteFolder[];
  addFolder: (name: string, color?: string, parentId?: string) => string;
  updateFolder: (id: string, updates: Partial<Pick<NoteFolder, 'name' | 'color' | 'sortOrder' | 'parentId'>>) => void;
  getSubfolders: (parentId: string | undefined) => NoteFolder[];
  getDescendantFolderIds: (folderId: string) => string[];
  getFolderBreadcrumbs: (folderId: string) => NoteFolder[];
  deleteFolder: (id: string, deleteNotes?: boolean) => void;
  moveNoteToFolder: (noteId: string, folderId: string | null) => void;
  reorderFolders: (orderedIds: string[]) => void;

  // Check-in notification scheduling toggles
  middayCheckInEnabled: boolean;
  eveningWindDownEnabled: boolean;
  setMiddayCheckInEnabled: (enabled: boolean) => void;
  setEveningWindDownEnabled: (enabled: boolean) => void;

  // Custom check-in times (HH:mm format, e.g. "12:30")
  // Default time used when customByDay is false or a day has no override
  middayCheckInTime: string;
  eveningWindDownTime: string;
  // Per-day overrides: { Mon: "13:00", Sat: null (skip) } — null = skip that day
  middayCheckInByDay: Record<string, string | null> | null;
  eveningWindDownByDay: Record<string, string | null> | null;
  setMiddayCheckInTime: (time: string) => void;
  setEveningWindDownTime: (time: string) => void;
  setMiddayCheckInByDay: (schedule: Record<string, string | null> | null) => void;
  setEveningWindDownByDay: (schedule: Record<string, string | null> | null) => void;

  // Completion tracking (local device YYYY-MM-DD of the last completed check-in).
  //
  // Current design: these fields track completion but do NOT drive scheduling.
  // We always DAILY-schedule regardless of today's completion — the DAILY
  // trigger recurs tomorrow on its own. This accepts the "scenario A" false
  // positive (a user who completes the check-in before today's fire time
  // still receives today's reminder once) in exchange for preserving
  // recurrence. Imperative "cancel and reschedule for tomorrow" was the old
  // approach and silently downgraded DAILY triggers into one-shot DATE
  // triggers — see ~/vault/gotchas/expo-reschedule-helpers-silent-one-shot-downgrade.md
  //
  // If we ever want a "skip today only" mode that truly suppresses today's
  // notification after completion, wire these fields into the fingerprint in
  // useCheckInNotifications and have the hook re-schedule with a filtered
  // trigger. Right now the hook deliberately excludes them from its
  // fingerprint to avoid spurious re-runs on every completion.
  lastMiddayCompletedDate: string | null;
  lastEveningCompletedDate: string | null;
  markMiddayCheckInCompleted: (localYmd?: string) => void;
  markEveningWindDownCompleted: (localYmd?: string) => void;
  ritualSessions: RitualSessions;
  beginRitualSession: (identity: RitualSessionIdentity) => void;
  clearRitualSession: (kind: RitualSessionKind) => void;

  // Story deduplication
  addUsedStoryId: (devotionalId: string, storyId: string) => void;

  // Sync tracking
  userUpdatedAt?: string; // ISO timestamp for user profile sync

  // Helpers
  getCurrentDevotional: () => Devotional | undefined;
  reset: () => void;
}

const initialState = {
  lifeContextDraft: null as string | null,
  newSeriesLifeDraft: null as string | null,
  user: null as UserProfile | null,
  devotionals: [],
  currentDevotionalId: null,
  hasEverCreatedDevotional: false,
  journalEntries: [],
  usedScriptures: [] as UsedScripture[],
  highlights: [] as Highlight[],
  bookmarks: [] as Bookmark[],
  generationSession: {
    status: 'idle' as GenerationSessionStatus,
    devotionalId: null,
    totalDays: 0,
    generatedDayNumbers: [],
  },
  resumeContext: null as ResumeContext | null,
  reviewPromptLastDate: null as string | null,
  reviewPromptCount: 0,
  reviewPromptDates: [] as string[],
  hasReviewed: false,
  hasSeenDay1Review: false,
  reviewPromptDaysAtLast: 0,
  appFeedbackDraft: '',
  appFeedbackPromptLastDate: null as string | null,
  appFeedbackReadingsAtLast: 0,
  appFeedbackSeriesAtLast: 0,
  streakLastReadDate: null as string | null,
  streakCurrent: 0,
  streakLongest: 0,
  streakGraceDaysUsedThisWeek: 0,
  streakWeekStart: null as string | null,
  streakWeekendAmnesty: true,
  streakFreezes: 0,
  seriesPersonaHistory: [] as SeriesPersonaRecord[],
  methodUsageHistory: [] as MethodUsageRecord[],
  checkIns: [] as CheckIn[],
  hasSeenCompanionIntro: false,
  lastCompanionCheckInDate: null as string | null,
  companionName: null as string | null,
  recentCompanionCheckIns: [] as { mood: string; moodLabel: string; date: string; chipAnswer?: string }[],
  hasSeenHomeTooltips: false,
  hasSeenFeatureOnboarding: false,
  hasSeenScriptureHighlightHint: false,
  dismissedMiddayCardDate: null as string | null,
  dismissedEveningCardDate: null as string | null,
  dismissedBridgeCardDate: null as string | null,
  dismissedRememberThisCardDate: null as string | null,
  // Server-side generation tracking
  pendingJobId: null as string | null,
  // Premium nudge system
  ...NUDGE_INITIAL_STATE,
  streakJustReset: false,
  justCompletedSeriesTitle: null as string | null,
  // Check-in notification toggles & custom times
  middayCheckInEnabled: true,
  eveningWindDownEnabled: true,
  middayCheckInTime: '12:30',
  eveningWindDownTime: '20:30',
  middayCheckInByDay: null,
  eveningWindDownByDay: null,
  lastMiddayCompletedDate: null as string | null,
  lastEveningCompletedDate: null as string | null,
  ritualSessions: {} as RitualSessions,
  // Notebook
  notes: [] as Note[],
  deletedNotes: [] as DeletedNote[],
  folders: [] as NoteFolder[],
  // Bible Reader
  bibleHighlights: [] as BibleHighlight[],
  bibleReadingHistory: [] as BibleReadingPosition[],
  bibleChaptersRead: [] as number[],
  bibleReaderSettings: {
    fontSize: FontSize.xl,
    lineHeightMultiplier: 1.8,
    showVerseNumbers: true,
    paragraphMode: false,
    translation: 'BSB' as const,
  } as BibleReaderSettings,
  readerBrightness: null as number | null,
  readingPages: DEFAULT_READING_PAGES,
};

// WR-23: session-scoped flags are reset on every launch (see
// onRehydrateStorage) — no reason to serialize them on every write.
type PersistedUnfoldState = Omit<UnfoldState, 'nudgeShownThisSession' | 'streakJustReset'>;
const UNFOLD_STORE_NAME = 'unfold-storage';
const UNFOLD_STORE_VERSION = 44; // v44: ritual session start clocks for midnight-crossing completions

function partializeUnfoldState(state: UnfoldState): PersistedUnfoldState {
  const { nudgeShownThisSession, streakJustReset, ...persisted } = state;
  return persisted;
}

// WR-23: coalesces persist writes so a burst of store updates (autosave
// while typing) serializes the full state once per window instead of on
// every set(). Flushed when the app backgrounds (listener below).
// The `instrumentPersistRead` wrapper is DEV-only measurement (payload size +
// read/parse/migrate cost on cold start) and is the identity function in
// production — persistence structure is unchanged.
const reportFailedSave = (error: unknown) => {
  logger.error('[store] The library could not be saved:', error);
  void logBugError('store-save', error, { timestamp: new Date().toISOString() });
};
const unfoldPersistStorage = createDebouncedJSONStorage<PersistedUnfoldState>(
  instrumentPersistRead(mmkvStorage),
  {
    changesKey: LIBRARY_CHANGES_KEY,
    onChangesLost: (error) => {
      logger.error('[store] The latest changes could not be read:', error);
      void logBugError('store-changes', error, { timestamp: new Date().toISOString() });
      // The sync position can be past rows that only the changes had.
      askForEverythingOnNextSync();
    },
    onSaveFailed: reportFailedSave,
  },
);
// A failed recovery write stays pending even if rehydration sees repaired memory.
let journalRecoveryNeedsCheckpoint = false;
// Loads that failed since launch. The first is tried again, since a read can
// fail once; the second sets the library aside; later ones stop.
let failedLibraryLoads = 0;

/**
 * Reconcile pulled content and its current-series selection. The updater
 * gets the current series id. `pulledSeries` is every series row the pull
 * returned, including rows this device does not hold yet.
 */
export function updateSyncedDevotionals(
  updater: (devotionals: Devotional[], currentDevotionalId: string | null) => Devotional[],
  pulledSeries?: readonly ResumeSelectionSeries[],
): void {
  useUnfoldStore.setState((state) => {
    const devotionals = updater(state.devotionals, state.currentDevotionalId);
    return {
      devotionals,
      currentDevotionalId: selectSyncedCurrentDevotionalId({
        previousCurrentId: state.currentDevotionalId,
        previous: state.devotionals,
        next: devotionals,
        pulled: pulledSeries,
        isFinished: isSeriesComplete,
      }),
    };
  });
  finishConfirmedResume(pulledSeries);
}

/**
 * Selection never changes a series' lifecycle. An archived series comes back
 * only through the confirmed continuation (createPausedSeriesResume), so an
 * incidental open cannot outrank the reader's live series on the server. A
 * missing id would leave Today pointing at nothing.
 */
function logRefusedSeriesSelection(reason: 'archived' | 'missing'): void {
  void logBugEvent(
    'store-set-current-devotional-refused',
    'Refused to make an archived or missing series current',
    { reason },
    'warn',
  );
}

/** A prayer toggle's time: now, or just past the copy's last decision when this clock is behind it. */
function laterDecisionTime(previous: string | undefined, now: string): string {
  if (!previous || previous < now) return now;
  return new Date(Date.parse(previous) + 1).toISOString();
}

/**
 * The clock for a write to a journal entry or a note: now, or just after its
 * own clock when that is later. A pulled row can be dated ahead of this
 * phone, and a merge repair is stamped past the rows it folds. A write
 * stamped before either would lose to it in the outbox and on the server.
 */
function writingClock(clock: string | undefined, now: string): string {
  return clock && clock >= now ? clockAfter(clock) ?? now : now;
}

/** The later of a journal row's clock and the clock of a change still queued for it. */
function latestJournalClock(rowClock: string | undefined, queuedClock: string | undefined): string | undefined {
  return queuedClock && queuedClock > (rowClock ?? '') ? queuedClock : rowClock;
}

/**
 * The clock for the reader's write to a journal entry: past the entry's own
 * clock and past any change still queued for it, live or a delete, as the
 * series delete stamps its journal tombstones. A change reaches the outbox
 * before the store reaches disk, so it can be the newer of the two.
 */
function journalEditClock(entry: { id: string; updatedAt?: string }, now: string): string {
  const queued = peekSyncOutbox()
    .find((change) => change.table === 'journal_entries' && change.id === entry.id)?.clientUpdatedAt;
  return writingClock(latestJournalClock(entry.updatedAt, queued), now);
}

/**
 * One change to a journal entry: stamped, queued for the server, and put in
 * place. Every edit goes through here, so none reaches the store alone.
 */
function changeJournalEntry(
  state: { journalEntries: JournalEntry[] },
  id: string,
  patch: (entry: JournalEntry, now: string) => Partial<JournalEntry>,
): { journalEntries?: JournalEntry[] } {
  const entry = state.journalEntries.find((item) => item.id === id);
  if (!entry) return {};
  const now = new Date().toISOString();
  const next: JournalEntry = { ...entry, ...patch(entry, now), updatedAt: journalEditClock(entry, now) };
  enqueueJournalEntry(entry, next);
  return { journalEntries: state.journalEntries.map((item) => (item.id === id ? next : item)) };
}

/** One prayer the reader just wrote. */
function newPrayer(text: string, now: string): PrayerRequest {
  return { id: `prayer-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`, text, isAnswered: false, createdAt: now };
}

/** An entry's answers with one of them changed or added. */
function withAnswer(entry: JournalEntry, question: string, response: string): JournalEntry['questionResponses'] {
  const existing = entry.questionResponses ?? [];
  return existing.some((qr) => qr.question === question)
    ? existing.map((qr) => (qr.question === question ? { question, response } : qr))
    : [...existing, { question, response }];
}

/** The same for a note. Its clock moves past the note's own, which another device can have dated ahead. */
function changeNote(state: { notes: Note[] }, id: string, patch: Partial<Note>): Note | null {
  const note = state.notes.find((item) => item.id === id);
  if (!note) return null;
  const now = new Date().toISOString();
  const next: Note = { ...note, ...patch, updatedAt: writingClock(note.updatedAt, now) };
  enqueueNote(note, next);
  return next;
}

/**
 * The journal rows with each newer live change still queued for them. The
 * outbox takes a change at once and the store's disk a moment later, so a
 * crash in between leaves the disk with an older row, or none. Every screen
 * loads its draft from the store and every write builds on it, so the queued
 * copy goes back in before a screen reads the day. It keeps the row's
 * createdAt. A day keeps one entry, and an entry needs its series.
 */
function restoreQueuedJournalEntries(entries: JournalEntry[], devotionals: readonly { id: string }[]): JournalEntry[] {
  const devotionalIds = new Set(devotionals.map((devotional) => devotional.id));
  const dayKey = (entry: JournalEntry) => `${entry.devotionalId}:${entry.dayNumber}`;
  const indexById = new Map<string, number>();
  const entriesPerDay = new Map<string, number>();
  const countDay = (entry: JournalEntry, delta: number) => {
    entriesPerDay.set(dayKey(entry), (entriesPerDay.get(dayKey(entry)) ?? 0) + delta);
  };
  entries.forEach((entry, index) => {
    if (!indexById.has(entry.id)) indexById.set(entry.id, index);
    countDay(entry, 1);
  });
  const result = [...entries];
  let restored = false;
  for (const queued of queuedJournalEntries()) {
    if (!devotionalIds.has(queued.devotionalId)) continue;
    const index = indexById.get(queued.id);
    if (index !== undefined) {
      const current = result[index];
      if ((current.updatedAt ?? current.createdAt ?? '') >= queued.updatedAt) continue;
      result[index] = { ...queued, createdAt: current.createdAt };
      countDay(current, -1);
    } else {
      if (entriesPerDay.get(dayKey(queued))) continue;
      indexById.set(queued.id, result.length);
      result.push(queued);
    }
    countDay(queued, 1);
    restored = true;
  }
  return restored ? result : entries;
}

/** The same for notes. A note deleted since stays deleted. */
function restoreQueuedNotes(notes: Note[]): Note[] {
  let result = notes;
  for (const queued of queuedNotes()) {
    const current = result.find((note) => note.id === queued.id);
    if (!current) result = [queued, ...result];
    else if (current.updatedAt < queued.updatedAt) {
      result = result.map((note) => (note === current ? { ...queued, createdAt: current.createdAt } : note));
    }
  }
  return result;
}

/** A deletion reaches the outbox at once and the store's disk a moment later. After a crash in between, it is finished here. */
function finishQueuedNoteDeletes(state: Pick<UnfoldState, 'notes' | 'deletedNotes'>): boolean {
  const deletes = peekSyncOutbox().filter((change) => change.table === 'notes' && change.deleted);
  // A note another device wrote in since is live again.
  const gone = state.notes.filter((note) => (
    deletes.some((change) => change.id === note.id && change.clientUpdatedAt > note.updatedAt)
  ));
  if (gone.length === 0) return false;
  state.notes = state.notes.filter((note) => !gone.includes(note));
  for (const note of gone) state.deletedNotes = withDeletedNote(state.deletedNotes, note, new Date().toISOString());
  return true;
}

/** WR-15: keeps a note recoverable for DAYS_KEPT days. A blank one has nothing to recover. */
function withDeletedNote(deletedNotes: DeletedNote[], note: Note, deletedAt: string): DeletedNote[] {
  return hasMeaningfulNoteContent({ title: note.title, html: note.content })
    ? parkNote(deletedNotes, { note, deletedAt })
    : deletedNotes;
}

/** Drafts from the last run whose series or note is not on this phone. */
let heldDrafts: WritingDrafts = { journal: {}, notes: {} };

/**
 * Puts back what was typed when the app last stopped and no save picked up. A
 * draft whose series or note is not on this phone waits for a pull to bring it.
 * One whose series was deleted goes to Recently Deleted.
 */
function recoverWritingDrafts(
  state: Pick<UnfoldState, 'journalEntries' | 'notes' | 'deletedNotes' | 'devotionals'>,
  drafts = readWritingDrafts(),
): boolean {
  const settled: WritingDrafts = { journal: {}, notes: {} };
  heldDrafts = { journal: {}, notes: {} };
  const ofDeletedSeries: JournalDraft[] = [];
  for (const [key, draft] of Object.entries(drafts.journal)) {
    const isHere = state.devotionals.some((devotional) => devotional.id === draft.devotionalId);
    if (!isHere && !wasSeriesDeleted(draft.devotionalId)) {
      heldDrafts.journal[key] = draft;
      continue;
    }
    settled.journal[key] = draft;
    const existing = state.journalEntries
      .find((entry) => entry.devotionalId === draft.devotionalId && entry.dayNumber === draft.dayNumber);
    if (!isHere && !existing) {
      ofDeletedSeries.push(draft);
      continue;
    }
    if (!existing && !draft.text.trim()) continue;
    const now = new Date().toISOString();
    const entry: JournalEntry = existing ?? {
      id: canonicalJournalEntryId(draft.devotionalId, draft.dayNumber),
      devotionalId: draft.devotionalId, dayNumber: draft.dayNumber, content: '', createdAt: now, updatedAt: now,
    };
    const patch = journalDraftPatch(entry, draft, now);
    if (!patch) continue;
    const next: JournalEntry = { ...entry, ...patch, updatedAt: journalEditClock(entry, now) };
    enqueueJournalEntry(existing, next);
    state.journalEntries = existing
      ? state.journalEntries.map((item) => (item === existing ? next : item))
      : [...state.journalEntries, next];
  }
  // Another device deleted the series in the middle of a sentence.
  for (const id of new Set(ofDeletedSeries.map((draft) => draft.devotionalId))) {
    const now = new Date().toISOString();
    state.deletedNotes = parkJournalPages(state.deletedNotes, withJournalDrafts([], id, ofDeletedSeries, now), [], now);
  }
  for (const draft of Object.values(drafts.notes)) {
    const note = state.notes.find((item) => item.id === draft.id);
    const deleted = state.deletedNotes.find((entry) => entry.note.id === draft.id)?.note;
    if (!note && !deleted) {
      heldDrafts.notes[draft.id] = draft;
      continue;
    }
    settled.notes[draft.id] = draft;
    const hasNewWords = draft.title !== draft.baseTitle || draft.content !== draft.base;
    if (!note && deleted && hasNewWords && hasMeaningfulNoteContent({ title: draft.title, html: draft.content })) {
      // Deleted on another device in the middle of a sentence. As in the open
      // editor, the words go in a note of their own.
      const own = asOwnNote({ ...deleted, title: draft.title, content: draft.content, updatedAt: draft.typedAt });
      enqueueNote(undefined, own);
      state.notes = [own, ...state.notes];
    }
    if (!note || (note.title === draft.title && note.content === draft.content)) continue;
    const base: Note = { ...note, title: draft.baseTitle, content: draft.base };
    const typed: Note = { ...base, title: draft.title, content: draft.content, updatedAt: draft.typedAt };
    const { note: merged, otherCopy } = mergeNoteThreeWay(base, typed, note);
    const recovered = changeNote(state, note.id, { title: merged.title, content: merged.content });
    if (recovered) state.notes = state.notes.map((item) => (item === note ? recovered : item));
    if (otherCopy) {
      enqueueNote(undefined, otherCopy);
      state.notes = [otherCopy, ...state.notes];
    }
  }
  settleWritingDrafts(settled);
  return Object.keys(settled.journal).length + Object.keys(settled.notes).length > 0;
}

/** After a pull: it may have brought the series or the note a draft waits for. */
export function recoverHeldDrafts(): void {
  if (Object.keys(heldDrafts.journal).length + Object.keys(heldDrafts.notes).length === 0) return;
  const { journalEntries, notes, deletedNotes, devotionals } = useUnfoldStore.getState();
  const next = { journalEntries, notes, deletedNotes, devotionals };
  if (recoverWritingDrafts(next, heldDrafts)) {
    useUnfoldStore.setState({ journalEntries: next.journalEntries, notes: next.notes, deletedNotes: next.deletedNotes });
  }
}

/** A series' journal pages with the words typed in them and not saved yet. A day without a page gets one for its words. */
function withJournalDrafts(entries: readonly JournalEntry[], devotionalId: string, drafts: readonly JournalDraft[], now: string): JournalEntry[] {
  return drafts.reduce((pages, draft) => {
    if (draft.devotionalId !== devotionalId) return pages;
    const onDay = (entry: JournalEntry) => entry.dayNumber === draft.dayNumber;
    const page = pages.find(onDay);
    const from = page ?? {
      id: canonicalJournalEntryId(devotionalId, draft.dayNumber),
      devotionalId, dayNumber: draft.dayNumber, content: '', createdAt: now, updatedAt: now,
    };
    // Without the saved text it was typed over, a draft is all there is.
    const patch = journalDraftPatch(from, entries.some(onDay) ? draft : { ...draft, base: '' }, now);
    return [...pages.filter((entry) => entry !== page), { ...from, ...patch }];
  }, [...entries]);
}

/** What a draft changes in its entry, or null when the entry already holds it. */
function journalDraftPatch(entry: JournalEntry, draft: JournalDraft, now: string): Partial<JournalEntry> | null {
  const recovered = (saved: string) => {
    const text = rebaseJournalDraft(draft.base, saved, draft.text);
    return text === saved ? null : text;
  };
  if (draft.field === 'content') {
    const content = recovered(entry.content);
    return content === null ? null : { content };
  }
  if (draft.field === 'prayer' || draft.field === 'prayer:wall') {
    const text = draft.text.trim();
    if (!text || entry.prayerRequests?.some((prayer) => prayer.text === text)) return null;
    return { prayerRequests: [...(entry.prayerRequests ?? []), newPrayer(text, now)] };
  }
  const name = draft.field.slice(draft.field.indexOf(':') + 1);
  if (draft.field.startsWith('how:')) {
    const about = entry.prayerRequests?.find((prayer) => prayer.id === name);
    // Its prayer is gone, so the words stay on the page.
    if (!about) return draft.text.trim() && !holdsWholeWords(entry.content, draft.text.trim()) ? { content: [entry.content, draft.text.trim()].filter(Boolean).join('\n\n') } : null;
    const how = recovered(about.how ?? '');
    return how !== null
      ? { prayerRequests: entry.prayerRequests?.map((prayer) => (prayer === about ? { ...prayer, how, howChangedAt: laterDecisionTime(prayer.howChangedAt, now) } : prayer)) }
      : null;
  }
  if (draft.field.startsWith('soap:')) {
    const field = SOAP_FIELDS.find((item) => item === name);
    const saved = entry.soapResponses ?? EMPTY_SOAP_RESPONSES;
    const text = field ? recovered(saved[field] ?? '') : null;
    return field && text !== null ? { soapResponses: { ...saved, [field]: text } } : null;
  }
  const response = recovered(entry.questionResponses?.find((qr) => qr.question === name)?.response ?? '');
  return response === null ? null : { questionResponses: withAnswer(entry, name, response) };
}

function enqueueDevotionalRow(devotional: Devotional): void {
  const clientUpdatedAt = [devotional.updatedAt, devotional.archivedStateAt]
    .filter((value): value is string => typeof value === 'string' && value.length > 0)
    .reduce((latest, value) => (value > latest ? value : latest), '')
    || new Date().toISOString();
  enqueueSyncChanges([
    buildPersonalDataSyncChange('devotionals', devotional.id, devotionalSyncData(devotional), clientUpdatedAt),
  ]);
}

/**
 * Queues an archive or resume decision without promoting the row's content.
 * The server sets archivedStateAt by compare-and-set, apart from content
 * last-write-wins, so the change keeps the content clock and newer progress
 * from another device stays newer. The outbox holds one change per row and
 * drops an older one, so a write still waiting for this row carries the
 * decision on its own clock. Returns the queued change, or null when a delete
 * still waiting for this row stays as it is.
 */
function enqueueDevotionalLifecycle(devotional: Devotional): SyncPushChange | null {
  const lifecycle = devotionalLifecycleSyncFields(devotional);
  const pending = peekSyncOutbox().find((change) => change.table === 'devotionals' && change.id === devotional.id);
  if (pending?.deleted) return null;
  const change = pending
    ? { ...pending, data: { ...pending.data, ...lifecycle } }
    : buildPersonalDataSyncChange('devotionals', devotional.id, lifecycle, devotional.updatedAt ?? devotional.createdAt);
  enqueueSyncChanges([change]);
  return change;
}

/**
 * Patches one day of one devotional, stamping `updatedAt` on both so sync
 * last-write-wins sees the change.
 */
function updateDay(
  state: { devotionals: Devotional[] },
  devotionalId: string,
  dayNumber: number,
  patch: (now: string) => Partial<DevotionalDay>,
): { devotionals: Devotional[] } {
  const now = new Date().toISOString();
  return {
    devotionals: state.devotionals.map((d) =>
      d.id === devotionalId
        ? {
            ...d,
            updatedAt: now,
            days: d.days.map((day) =>
              day.dayNumber === dayNumber ? { ...day, ...patch(now), updatedAt: now } : day
            ),
          }
        : d
    ),
  };
}

export const useUnfoldStore = create<UnfoldState>()(
  persist(
    (set, get) => ({
      ...initialState,

      // User actions
      setLifeContextDraft: (text) => set({ lifeContextDraft: text }),
      setNewSeriesLifeDraft: (text) => set({ newSeriesLifeDraft: text }),
      setUser: (user) => set({ user, userUpdatedAt: new Date().toISOString() }),
      updateUser: (updates) => {
        const current = get().user;
        if (!current) {
          // The guard is correct — there is nothing to merge into. But the
          // write is genuinely lost, and onboarding callers (the paywall
          // writing isPremium after a purchase) run before the record exists.
          // Log KEYS ONLY: values carry personal data.
          const droppedKeys = Object.keys(updates);
          logger.warn(
            '[store] updateUser dropped a write: no user record. Keys:',
            droppedKeys.join(', '),
          );
          void logBugEvent(
            'store-update-user-dropped',
            'updateUser called with no user record; update discarded',
            { keys: droppedKeys },
            'warn',
          );
          return;
        }
        // Skip update if all values are already identical (prevents infinite re-render loops)
        const hasChange = Object.entries(updates).some(
          ([key, val]) => current[key as keyof typeof current] !== val
        );
        if (!hasChange) return;
        set((state) => ({
          user: state.user ? { ...state.user, ...updates } : null,
          userUpdatedAt: new Date().toISOString(),
        }));
      },

      // Devotional actions
      addDevotional: (devotional) =>
        set((state) => {
          const existing = state.devotionals.find((d) => d.id === devotional.id);
          if (existing) {
            if (isDevotionalArchived(existing)) {
              logRefusedSeriesSelection('archived');
              return state;
            }
            return { currentDevotionalId: existing.id, hasEverCreatedDevotional: true };
          }

          const normalizedDevotional = normalizeDevotionalIdentity(devotional);
          return {
            devotionals: [{ ...normalizedDevotional, updatedAt: new Date().toISOString() }, ...state.devotionals],
            currentDevotionalId: devotional.id,
            hasEverCreatedDevotional: true,
          };
        }),

      removeDevotional: (devotionalId) => {
        set((state) => {
          // The UI promises "This cannot be undone", so the server rows must
          // die with the local ones. Without tombstones a later pull (second
          // device, reinstall, account restore) resurrects the series and the
          // journal text under it. What the reader wrote waits in Recently
          // Deleted, as notes.
          const devotional = state.devotionals.find((d) => d.id === devotionalId);
          const now = new Date().toISOString();
          const written = state.journalEntries.filter((entry) => entry.devotionalId === devotionalId);
          const pages = withJournalDrafts(
            restoreQueuedJournalEntries(written, [{ id: devotionalId }]), devotionalId, Object.values(readWritingDrafts().journal), now,
          );
          rememberDeletedSeries(devotionalId, now);
          dropSeriesDrafts(devotionalId);
          // A delete carries no data: buildPersonalDataSyncChange drops it for
          // tombstones, so the sibling pattern of passing *SyncData(row) here
          // would only be discarded.
          const tombstone = (table: SyncTable, id: string) =>
            buildPersonalDataSyncChange(table, id, {}, now, true);
          const ownedBy = <T extends { id: string; devotionalId: string }>(rows: T[]) =>
            rows.filter((row) => row.devotionalId === devotionalId);
          // A journal write can sit in the outbox ahead of its row on disk:
          // with no row after a crash before the store reached disk, or newer
          // than the row (a clock-ahead repair). Every journal delete is
          // stamped past both the row and its queued write, so the delete is
          // what goes out.
          const queuedJournalWrites = peekSyncOutbox()
            .filter((change) => change.table === 'journal_entries'
              && !change.deleted
              && (change.data as { devotionalId?: unknown } | undefined)?.devotionalId === devotionalId);
          const queuedClockById = new Map(queuedJournalWrites.map((change) => [change.id, change.clientUpdatedAt]));
          const journalDelete = (id: string, rowUpdatedAt?: string) => buildPersonalDataSyncChange(
            'journal_entries',
            id,
            {},
            writingClock(latestJournalClock(rowUpdatedAt, queuedClockById.get(id)), now),
            true,
          );
          const queuedOnlyJournalDeletes = queuedJournalWrites
            .filter((change) => !state.journalEntries.some((row) => row.id === change.id))
            .map((change) => journalDelete(change.id));
          enqueueSyncChanges([
            ...(devotional ? [tombstone('devotionals', devotionalId)] : []),
            ...(devotional?.days ?? []).flatMap((day) => (day.id ? [tombstone('devotional_days', day.id)] : [])),
            ...queuedOnlyJournalDeletes,
            // A journal entry can be dated ahead of this phone (a pulled row, or
            // a merge repair). Its delete is stamped past it, or the outbox and
            // the server keep the live writing.
            ...ownedBy(state.journalEntries).map((row) => journalDelete(row.id, row.updatedAt)),
            ...ownedBy(state.checkIns).map((row) => tombstone('check_ins', row.id)),
            ...ownedBy(state.highlights).map((row) => tombstone('highlights', row.id)),
            ...ownedBy(state.bookmarks).map((row) => tombstone('bookmarks', row.id)),
          ]);
          return {
            devotionals: state.devotionals.filter((d) => d.id !== devotionalId),
            currentDevotionalId:
              state.currentDevotionalId === devotionalId ? null : state.currentDevotionalId,
            // Clean up all associated data
            journalEntries: state.journalEntries.filter((j) => j.devotionalId !== devotionalId),
            deletedNotes: parkJournalPages(state.deletedNotes, pages, state.devotionals, now),
            checkIns: state.checkIns.filter((c) => c.devotionalId !== devotionalId),
            highlights: state.highlights.filter((h) => h.devotionalId !== devotionalId),
            bookmarks: state.bookmarks.filter((b) => b.devotionalId !== devotionalId),
          };
        });
        // The deletes are queued already. The pages they take must be on disk too.
        flushUnfoldStorePersist();
      },

      retireOnboardingSamples: ({ keepId }) =>
        set((state) => {
          const now = new Date().toISOString();
          let changed = false;
          const nextCurrent = (
            state.currentDevotionalId && state.currentDevotionalId !== keepId
              && (
                isOnboardingSampleDevotionalId(state.currentDevotionalId)
                || state.devotionals.some((row) => (
                  row.id === state.currentDevotionalId && isOnboardingFirstReading(row)
                ))
              )
          ) ? (keepId ?? null) : state.currentDevotionalId;

          const genuineUnmarked = state.devotionals.filter((row) => (
            row.id !== keepId
            && !isOnboardingFirstReading(row)
            && isOnboardingSampleDevotionalId(row.id)
            && isUsableSampleDevotionalDay(row.days.find((day) => day.dayNumber === 1))
          ));
          const displacedId = state.currentDevotionalId === keepId && genuineUnmarked.length === 1
            ? genuineUnmarked[0].id
            : null;

          const devotionals = state.devotionals.flatMap((row) => {
            if (row.id === keepId) return [row];
            const retain = isOnboardingFirstReading(row)
              || row.id === displacedId
              || (
                isOnboardingSampleDevotionalId(row.id)
                && row.id === state.currentDevotionalId
                && isUsableSampleDevotionalDay(row.days.find((day) => day.dayNumber === 1))
              );
            if (retain) {
              const stamped = isOnboardingFirstReading(row)
                ? row
                : {
                    ...row,
                    seriesArc: withOnboardingFirstReadingArc(row.seriesArc, row.createdAt),
                  };
              if (isDevotionalArchived(stamped)) {
                if (stamped !== row) {
                  changed = true;
                  const synced = { ...stamped, updatedAt: now };
                  enqueueSyncChanges([
                    buildPersonalDataSyncChange('devotionals', synced.id, devotionalSyncData(synced), now),
                  ]);
                  return [synced];
                }
                return [stamped];
              }
              changed = true;
              const archived = applyArchiveIntent(stamped, now);
              enqueueDevotionalRow(archived);
              return [archived];
            }
            if (isOnboardingSampleDevotionalId(row.id)) {
              changed = true;
              return [];
            }
            return [row];
          });

          if (!changed && nextCurrent === state.currentDevotionalId) return state;
          return {
            devotionals,
            currentDevotionalId: nextCurrent,
          };
        }),

      updateDevotionalDays: (devotionalId, days, title) =>
        set((state) => {
          const now = new Date().toISOString();
          return {
            devotionals: state.devotionals.map((d) => {
              if (d.id !== devotionalId) return d;

              const normalizedIncomingDays = normalizeGeneratedDaysIdentity(devotionalId, days);
              const seriesArcTotalDays = getSeriesArcTotalDays(d);
              const incomingDaysWithinBoundary = seriesArcTotalDays > 0
                ? filterDaysWithinSeriesBoundary(normalizedIncomingDays, d)
                : normalizedIncomingDays;

              // Merge incoming days with existing days by dayNumber.
              // Preserve read status/readAt from existing entries so late generation updates
              // never reset a day the user already completed.
              const existingDaysWithinBoundary = seriesArcTotalDays > 0
                ? filterDaysWithinSeriesBoundary(d.days, d)
                : d.days;
              const existingByDay = new Map(existingDaysWithinBoundary.map((day) => [day.dayNumber, day]));
              const incomingByDay = new Map(incomingDaysWithinBoundary.map((day) => [day.dayNumber, day]));
              const mergedByDay = new Map<number, DevotionalDay>();

              for (const [dayNumber, existingDay] of existingByDay.entries()) {
                const incomingDay = incomingByDay.get(dayNumber);
                if (!incomingDay) {
                  mergedByDay.set(dayNumber, existingDay);
                  continue;
                }

                mergedByDay.set(dayNumber, {
                  ...incomingDay,
                  id: incomingDay.id ?? existingDay.id ?? canonicalGeneratedDayId(devotionalId, dayNumber),
                  devotionalId,
                  isRead: existingDay.isRead || incomingDay.isRead,
                  readAt: existingDay.isRead ? existingDay.readAt : incomingDay.readAt,
                  isRevealed: (existingDay.isRevealed ?? false) || (incomingDay.isRevealed ?? false),
                  // Local-only: a pulled row never carries the reader's act answer.
                  actOutcome: existingDay.actOutcome ?? incomingDay.actOutcome,
                  updatedAt: now,
                });
              }

              for (const [dayNumber, incomingDay] of incomingByDay.entries()) {
                if (!mergedByDay.has(dayNumber)) {
                  mergedByDay.set(dayNumber, {
                    ...incomingDay,
                    id: incomingDay.id ?? canonicalGeneratedDayId(devotionalId, dayNumber),
                    devotionalId,
                    updatedAt: now,
                  });
                }
              }

              const mergedDays = [...mergedByDay.values()].sort((a, b) => a.dayNumber - b.dayNumber);
              const nextTotalDays = seriesArcTotalDays > 0
                ? seriesArcTotalDays
                : Math.max(d.totalDays, mergedDays.length);

              return {
                ...d,
                days: mergedDays,
                // Server-owned progressive arcs define the hard series length.
                totalDays: nextTotalDays,
                currentDay: clampCurrentDayToSeriesBoundary(d.currentDay, {
                  totalDays: nextTotalDays,
                  seriesArc: d.seriesArc,
                }),
                ...(title ? { title } : {}),
                updatedAt: now,
              };
            }),
          };
        }),

      setCurrentDevotional: (id) => {
        set((state) => {
          const existing = state.devotionals.find((d) => d.id === id);
          if (!existing || isDevotionalArchived(existing)) {
            logRefusedSeriesSelection(existing ? 'archived' : 'missing');
            return state;
          }
          // Opening the current series again is no new choice, so a switch still waiting for its answer stays.
          if (id !== state.currentDevotionalId) forgetConfirmedResumeUnlessTo(id);
          return { currentDevotionalId: id };
        });
      },
      activateAcknowledgedDevotionalResume: (id, expectedActiveId, previousClock, acknowledgedClock) => {
        let activated = false;
        let pause = null as SyncPushChange | null;
        set((state) => {
          const existing = state.devotionals.find((d) => d.id === id);
          const exactApplied = existing?.archivedAt === null && existing.archivedStateAt === acknowledgedClock;
          if ((state.currentDevotionalId !== expectedActiveId && !(state.currentDevotionalId === id && exactApplied)) || !existing
            || (existing.archivedStateAt !== previousClock && !exactApplied)
            || lifecycleTimestampMs(acknowledgedClock) <= lifecycleTimestampMs(previousClock)) return state;
          // Commit the accepted lifecycle clock without minting another intent.
          // Content/progress may have changed while the push was pending.
          const resumed = {
            ...existing,
            archivedAt: null,
            archivedStateAt: acknowledgedClock,
          };
          if (!isStrictActiveSeriesWinner(id, state.devotionals.map((series) => series.id === id ? resumed : series))) return state;
          activated = true;
          // The reader confirmed that the previous series "will be paused".
          // Archive it on the same clock: left unarchived it stays a live
          // server candidate and takes generation back when this one ends.
          const previous = expectedActiveId && expectedActiveId !== id
            ? state.devotionals.find((d) => d.id === expectedActiveId)
            : undefined;
          const paused = previous && !isDevotionalArchived(previous) && isProgressiveSeriesCandidate(previous)
            ? applyArchiveLifecycle(previous, acknowledgedClock)
            : null;
          if (paused) pause = enqueueDevotionalLifecycle(paused);
          return {
            devotionals: state.devotionals.map((d) => (d.id === id ? resumed : d.id === paused?.id ? paused : d)),
            currentDevotionalId: id,
          };
        });
        // The resume already reached the server. A pause left for the next
        // launch, reconnect or Today focus lets a second device keep this
        // series until then, so send it now. The outbox keeps it on failure.
        if (pause) void drainSyncChange(pause);
        if (activated) forgetConfirmedResume();
        return activated;
      },
      archiveCurrentDevotional: () => {
        const { currentDevotionalId: currentId, devotionals } = get();
        if (!currentId) return;
        if (!devotionals.some((d) => d.id === currentId)) {
          set({ currentDevotionalId: null });
          return;
        }
        const current = devotionals.find((d) => d.id === currentId);
        recordReplacedSeries(currentId, current?.archivedStateAt ?? '');
      },
      archiveReplacedDevotional: (id, replacementId, endedAt) => {
        let ended = null as SyncPushChange | null;
        set((state) => {
          const existing = state.devotionals.find((d) => d.id === id);
          if (!existing || isDevotionalArchived(existing)) return state;
          // Only the archive clock moves: this device's copy can hold older
          // progress than another device saved, and a full row with a fresh
          // content clock would win over it.
          const archived = applyArchiveLifecycle(existing, endedAt ?? new Date().toISOString());
          ended = enqueueDevotionalLifecycle(archived);
          const devotionals = state.devotionals.map((d) => (d.id === existing.id ? archived : d));
          // The replacement becomes current only as the strict active winner,
          // the series the server writes. Beside a newer live series (one
          // another device started or resumed) Today holds no series rather
          // than the wrong one. A replacement ended elsewhere stays off too.
          const replacement = devotionals.find((d) => d.id === replacementId && !isDevotionalArchived(d));
          const nextCurrentId = replacement && isStrictActiveSeriesWinner(replacement.id, devotionals)
            ? replacement.id
            : null;
          return {
            devotionals,
            ...(state.currentDevotionalId === id
              ? { currentDevotionalId: nextCurrentId }
              : {}),
          };
        });
        // A change left for the next launch, reconnect or Today focus lets a
        // second device keep showing the replaced series until then, so send
        // it now. The outbox keeps it on failure.
        if (ended) void drainSyncChange(ended);
      },
      isReturningUser: () => get().hasEverCreatedDevotional || get().devotionals.length > 0,

      markDayAsRead: (devotionalId, dayNumber, readAt) =>
        set((state) => updateDay(state, devotionalId, dayNumber, (now) => ({
          isRead: true,
          readAt: readAt ?? now,
          isRevealed: true,
        }))),

      setActOutcome: (devotionalId, dayNumber, outcome) =>
        set((state) => updateDay(state, devotionalId, dayNumber, () => ({ actOutcome: outcome }))),

      markDayAsRevealed: (devotionalId, dayNumber) =>
        set((state) => updateDay(state, devotionalId, dayNumber, () => ({ isRevealed: true }))),

      advanceDay: (devotionalId) =>
        set((state) => ({
          devotionals: state.devotionals.map((d) => {
            if (d.id !== devotionalId) return d;
            const effectiveTotal = getServerOwnedSeriesTotalDays(d);
            return effectiveTotal > 0 && d.currentDay < effectiveTotal
              ? { ...d, currentDay: d.currentDay + 1, updatedAt: new Date().toISOString() }
              : d;
          }),
        })),

      // Journal actions
      // One entry per (devotionalId, dayNumber): the id is derived from the
      // day, so two devices writing the same day converge on one row instead
      // of creating two that only ever resolve to the first match. An entry
      // that already exists for the day (including one pulled from another
      // device under its own id) is returned untouched.
      addJournalEntry: (entry) => {
        let resolvedId = canonicalJournalEntryId(entry.devotionalId, entry.dayNumber);
        set((state) => {
          const existing = state.journalEntries.find(
            (e) => e.devotionalId === entry.devotionalId && e.dayNumber === entry.dayNumber,
          );
          if (existing) {
            resolvedId = existing.id;
            return {};
          }
          const now = new Date().toISOString();
          const newEntry: JournalEntry = {
            ...entry,
            id: resolvedId,
            createdAt: now,
            updatedAt: journalEditClock({ id: resolvedId }, now),
          };
          enqueueJournalEntry(undefined, newEntry);
          return { journalEntries: [...state.journalEntries, newEntry] };
        });
        return resolvedId;
      },

      updateJournalEntry: (id, content) =>
        set((state) => changeJournalEntry(state, id, () => ({ content }))),

      updateJournalMode: (id, mode) =>
        set((state) => changeJournalEntry(state, id, () => ({ journalMode: mode }))),

      updateSoapResponse: (id, field, value) =>
        set((state) => changeJournalEntry(state, id, (entry) => ({
          soapResponses: { ...(entry.soapResponses ?? EMPTY_SOAP_RESPONSES), [field]: value },
        }))),

      addPrayerRequest: (entryId, text) =>
        set((state) => changeJournalEntry(state, entryId, (entry, now) => ({
          prayerRequests: [...(entry.prayerRequests ?? []), newPrayer(text, now)],
        }))),

      togglePrayerAnswered: (entryId, prayerId) =>
        set((state) => changeJournalEntry(state, entryId, (entry, now) => ({
          prayerRequests: (entry.prayerRequests ?? []).map((p) =>
            p.id === prayerId
              ? {
                ...p,
                isAnswered: !p.isAnswered,
                answeredAt: !p.isAnswered ? now : undefined,
                answerChangedAt: laterDecisionTime(answerDecidedAt(p), now),
              }
              : p
          ),
        }))),

      setPrayerHow: (entryId, prayerId, how) =>
        set((state) => changeJournalEntry(state, entryId, (entry, now) => ({
          prayerRequests: (entry.prayerRequests ?? []).map((p) => (
            p.id === prayerId ? { ...p, how, howChangedAt: laterDecisionTime(p.howChangedAt, now) } : p
          )),
        }))),

      updateQuestionResponse: (entryId, question, response) =>
        set((state) => changeJournalEntry(state, entryId, (entry) => ({
          questionResponses: withAnswer(entry, question, response),
        }))),

      setDeeperQuestions: (entryId, questions) =>
        set((state) => changeJournalEntry(state, entryId, () => ({ deeperQuestions: questions }))),

      getJournalEntry: (devotionalId, dayNumber) => {
        const state = get();
        return state.journalEntries.find(
          (e) => e.devotionalId === devotionalId && e.dayNumber === dayNumber
        );
      },

      // Scripture tracking actions
      addUsedScriptures: (scriptures) =>
        set((state) => {
          const now = new Date().toISOString();
          const timestamped = scriptures.map((s) => ({
            ...s,
            id: s.id ?? `us_${s.devotionalId}_${s.reference}`.replace(/[^a-zA-Z0-9_-]/g, '_'),
            updatedAt: now,
          }));
          timestamped.forEach((scripture) => {
            if (scripture.id) enqueuePersonalDataSyncChange('used_scriptures', scripture.id, usedScriptureSyncData(scripture), now);
          });
          const combined = [...state.usedScriptures, ...timestamped];
          // Cap at 200 most recent scriptures to prevent unbounded growth
          const MAX_SCRIPTURES = 200;
          if (combined.length > MAX_SCRIPTURES) {
            // Sort by date and keep only the most recent
            const sorted = combined.sort(
              (a, b) => new Date(b.usedAt).getTime() - new Date(a.usedAt).getTime()
            );
            return { usedScriptures: sorted.slice(0, MAX_SCRIPTURES) };
          }
          return { usedScriptures: combined };
        }),

      getRecentScriptures: (limit = 100) => {
        const state = get();
        // Return most recent scriptures, sorted by date
        return [...state.usedScriptures]
          .sort((a, b) => new Date(b.usedAt).getTime() - new Date(a.usedAt).getTime())
          .slice(0, limit);
      },

      // Bookmark actions
      addBookmark: (bookmark) =>
        set((state) => {
          if (state.bookmarks.some((existing) => bookmarkIdentityEquals(existing, bookmark))) {
            return state;
          }
          const now = new Date().toISOString();
          const newBookmark: Bookmark = { ...bookmark, id: `bm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, savedAt: now, updatedAt: now };
          enqueuePersonalDataSyncChange('bookmarks', newBookmark.id, bookmarkSyncData(newBookmark), now);
          return {
            bookmarks: [
              newBookmark,
              ...state.bookmarks,
            ],
          };
        }),

      removeBookmark: (id) =>
        set((state) => {
          const existing = state.bookmarks.find((b) => b.id === id);
          if (!existing) return state;
          const matches = state.bookmarks.filter((bookmark) =>
            bookmarkIdentityEquals(bookmark, existing)
          );
          const now = new Date().toISOString();
          matches.forEach((bookmark) => {
            enqueuePersonalDataSyncChange('bookmarks', bookmark.id, bookmarkSyncData(bookmark), now, true);
          });
          return {
            bookmarks: state.bookmarks.filter((bookmark) =>
              !bookmarkIdentityEquals(bookmark, existing)
            ),
          };
        }),

      isBookmarked: (identity) => {
        const state = get();
        return state.bookmarks.some((bookmark) => bookmarkIdentityEquals(bookmark, identity));
      },

      // Highlight actions
      addHighlight: (highlight) => {
        set((state) => {
          // Dedupe: if a highlight with the same devotional+day+serializedRange
          // (or legacy text+color on the same day) already exists, don't add
          // a duplicate. Prevents store bloat when the user re-highlights the
          // same text or when a sync retry replays a creation event.
          const newPosKey = highlightPosKey(highlight.serializedRange);
          const existing = state.highlights.find((h) => {
            if (h.devotionalId !== highlight.devotionalId) return false;
            if (h.dayNumber !== highlight.dayNumber) return false;
            if (highlight.serializedRange && h.serializedRange === highlight.serializedRange) return true;
            if (newPosKey && highlightPosKey(h.serializedRange) === newPosKey) return true;
            if (!highlight.serializedRange && h.highlightedText === highlight.highlightedText && h.color === highlight.color) return true;
            return false;
          });
          if (existing) {
            // Already have this exact highlight — no-op
            return state;
          }
          const now = new Date().toISOString();
          const newHighlight = { ...highlight, id: `hl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, createdAt: now, updatedAt: now };
          enqueuePersonalDataSyncChange('highlights', newHighlight.id, devotionalHighlightSyncData(newHighlight), now);
          return {
            highlights: [newHighlight, ...state.highlights],
          };
        });
      },

      reconcileDayHighlights: (meta, removed, added) =>
        set((state) => {
          const now = new Date().toISOString();
          const isDay = (h: Highlight) => h.devotionalId === meta.devotionalId && h.dayNumber === meta.dayNumber;
          const removedKeys = new Set(removed.map((r) => highlightPosKey(r.serial)).filter(Boolean) as string[]);
          const matchesRemoved = (h: Highlight) => {
            const key = highlightPosKey(h.serializedRange);
            if (key) return removedKeys.has(key);
            // Ghosts and legacy records have no usable range; match on text.
            return removed.some((r) => r.text === h.highlightedText && r.color === h.color);
          };
          const kept: Highlight[] = [];
          for (const h of state.highlights) {
            if (isDay(h) && matchesRemoved(h)) {
              enqueuePersonalDataSyncChange('highlights', h.id, devotionalHighlightSyncData(h), now, true);
            } else {
              kept.push(h);
            }
          }
          const keptKeys = new Set(kept.filter(isDay).map((h) => highlightPosKey(h.serializedRange)));
          const created: Highlight[] = [];
          for (const a of added) {
            const key = highlightPosKey(a.serial);
            if (key && keptKeys.has(key)) continue;
            if (key) keptKeys.add(key);
            const record: Highlight = {
              ...meta,
              id: `hl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
              highlightedText: a.text,
              serializedRange: a.serial,
              color: a.color || 'yellow',
              contextBefore: (a.context || '').substring(0, 100),
              createdAt: now,
              updatedAt: now,
            };
            enqueuePersonalDataSyncChange('highlights', record.id, devotionalHighlightSyncData(record), now);
            created.push(record);
          }
          if (created.length === 0 && kept.length === state.highlights.length) return state;
          return { highlights: [...created, ...kept] };
        }),

      removeHighlight: (id) =>
        set((state) => {
          const existing = state.highlights.find((h) => h.id === id);
          if (existing) enqueuePersonalDataSyncChange('highlights', id, devotionalHighlightSyncData(existing), new Date().toISOString(), true);
          return { highlights: state.highlights.filter((h) => h.id !== id) };
        }),

      // Generation session actions
      startGenerationSession: ({ devotionalId, totalDays }) =>
        set(() => ({
          generationSession: {
            status: 'running',
            devotionalId,
            totalDays,
            generatedDayNumbers: [],
            startedAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            error: undefined,
          },
        })),

      updateGenerationSessionProgress: ({ dayNumber, dayNumbers, title }) =>
        set((state) => {
          const existing = state.generationSession;
          const mergedDays = Array.from(
            new Set([
              ...existing.generatedDayNumbers,
              ...(typeof dayNumber === 'number' ? [dayNumber] : []),
              ...(dayNumbers ?? []),
            ])
          ).sort((a, b) => a - b);

          return {
            generationSession: {
              ...existing,
              status: 'running',
              generatedDayNumbers: mergedDays,
              ...(title ? { title } : {}),
              updatedAt: new Date().toISOString(),
              error: undefined,
            },
          };
        }),

      completeGenerationSession: (payload) =>
        set((state) => ({
          generationSession: {
            ...state.generationSession,
            status: 'complete',
            ...(payload?.title ? { title: payload.title } : {}),
            updatedAt: new Date().toISOString(),
            error: undefined,
          },
        })),

      failGenerationSession: (errorMessage) =>
        set((state) => ({
          generationSession: {
            ...state.generationSession,
            status: 'error',
            error: errorMessage,
            updatedAt: new Date().toISOString(),
          },
        })),

      clearGenerationSession: () =>
        set(() => ({
          generationSession: {
            status: 'idle',
            devotionalId: null,
            totalDays: 0,
            generatedDayNumbers: [],
          },
        })),

      // Resume context actions
      setResumeContext: (context) => set({ resumeContext: context }),
      clearResumeContext: () => set({ resumeContext: null }),

      // Review prompt actions
      recordReviewPrompt: (daysCompleted) =>
        set((state) => {
          const now = new Date();
          const dates = [...getRecentReviewRequests(state, now), now.toISOString()];
          return {
            reviewPromptLastDate: now.toISOString(),
            reviewPromptCount: dates.length,
            reviewPromptDates: dates,
            reviewPromptDaysAtLast: daysCompleted,
          };
        }),
      markAsReviewed: () => set({ hasReviewed: true }),
      setHasSeenDay1Review: () => set({ hasSeenDay1Review: true }),
      setAppFeedbackDraft: (draft) => set({ appFeedbackDraft: draft }),
      recordAppFeedbackPrompt: (readings, series) => set({
        appFeedbackPromptLastDate: new Date().toISOString(),
        appFeedbackReadingsAtLast: readings,
        appFeedbackSeriesAtLast: series,
      }),

      // Streak actions
      recordStreakRead: (at) =>
        set((state) => {
          const result = applyStreakRead(
            {
              streakCurrent: state.streakCurrent,
              streakLastReadDate: state.streakLastReadDate,
              streakGraceDaysUsedThisWeek: state.streakGraceDaysUsedThisWeek,
              streakWeekStart: state.streakWeekStart,
              streakWeekendAmnesty: state.streakWeekendAmnesty,
              streakFreezes: state.streakFreezes,
              // Freeze earning follows the premium policy the UI shows (RevenueCat
              // confirmed, dev/QA overrides included), not the persisted mirror.
              // 'unknown' is the exception: the milestone fires once and cannot
              // be earned again, and 'unknown' can last a whole session when the
              // identity sync fails, so it falls back to the mirror rather than
              // silently burning a paying user's freeze.
              isPremium: canEarnPremiumMilestone(
                getEffectivePremiumAccessPolicy(),
                state.user?.isPremium,
              ),
              streakLongest: state.streakLongest,
            },
            at ?? new Date()
          );
          // null = already read today — no change.
          return result ?? state;
        }),
      reconcileStreakState: () =>
        set((state) =>
          reconcileStreakState({
            streakCurrent: state.streakCurrent,
            streakLastReadDate: state.streakLastReadDate,
            streakGraceDaysUsedThisWeek: state.streakGraceDaysUsedThisWeek,
            streakWeekStart: state.streakWeekStart,
            streakWeekendAmnesty: state.streakWeekendAmnesty,
            streakFreezes: state.streakFreezes,
            isPremium: getEffectivePremiumAccessPolicy() === 'granted',
            streakJustReset: state.streakJustReset,
          })
        ),
      resetStreakGraceDays: () =>
        set({
          streakGraceDaysUsedThisWeek: 0,
          streakWeekStart: getWeekStart(new Date()).toISOString(),
        }),
      toggleWeekendAmnesty: () =>
        set((state) => ({
          streakWeekendAmnesty: !state.streakWeekendAmnesty,
        })),

      // Cross-series persona tracking
      addSeriesPersonaRecord: (record) =>
        set((state) => {
          const now = new Date().toISOString();
          const MAX_HISTORY = 10;
          const updatedRecord = { ...record, id: record.id ?? `persona_${record.devotionalId}`, updatedAt: now };
          enqueuePersonalDataSyncChange('series_persona_history', updatedRecord.id, seriesPersonaSyncData(updatedRecord), now);
          const updated = [updatedRecord, ...state.seriesPersonaHistory].slice(0, MAX_HISTORY);
          return { seriesPersonaHistory: updated };
        }),

      // Cross-series method usage tracking
      methodUsageHistory: [],
      recordMethodUsage: (methodId, devotionalId, dayNumber) =>
        set((state) => {
          // Avoid duplicate entries for the same day
          const exists = state.methodUsageHistory.some(
            (r) => r.devotionalId === devotionalId && r.dayNumber === dayNumber,
          );
          if (exists) return state;
          const now = new Date().toISOString();
          const MAX_HISTORY = 200;
          const newRecord = { methodId, devotionalId, dayNumber, usedAt: now, id: `method_${methodId}_${devotionalId}_${dayNumber}`, updatedAt: now };
          enqueuePersonalDataSyncChange('method_usage_history', newRecord.id, methodUsageSyncData(newRecord), now);
          return {
            methodUsageHistory: [
              newRecord,
              ...state.methodUsageHistory,
            ].slice(0, MAX_HISTORY),
          };
        }),

      // Check-ins (Phase 2)
      addCheckIn: (checkIn) => {
        const now = checkIn.createdAt ?? new Date().toISOString();
        const { createdAt: _ignored, ...fields } = checkIn;
        const newCheckIn: CheckIn = { ...fields, id: newId(), createdAt: now, updatedAt: now };
        set((state) => {
          enqueuePersonalDataSyncChange('check_ins', newCheckIn.id, checkInSyncData(newCheckIn), now);
          return {
            checkIns: [
              newCheckIn,
              ...state.checkIns,
            ].slice(0, 200), // Cap at 200 entries
          };
        });
        void flushCheckInToServer(newCheckIn.id);
      },
      getCheckIn: (devotionalId, dayNumber, timeOfDay) => {
        return get().checkIns.find(
          (c) => c.devotionalId === devotionalId && c.dayNumber === dayNumber && c.timeOfDay === timeOfDay
        );
      },
      getRecentCheckIns: (count) => {
        return get().checkIns.slice(0, count);
      },

      // Companion orb state
      setHasSeenCompanionIntro: (seen) => set({ hasSeenCompanionIntro: seen }),
      setLastCompanionCheckInDate: (date) => set({ lastCompanionCheckInDate: date }),
      setCompanionName: (name) => set({ companionName: name }),
      addRecentCompanionCheckIn: (checkIn) =>
        set((state) => ({
          recentCompanionCheckIns: [
            { ...checkIn, date: new Date().toISOString() },
            ...state.recentCompanionCheckIns,
          ].slice(0, 7),
        })),

      // Home onboarding tooltips
      setHasSeenHomeTooltips: (seen) => set({ hasSeenHomeTooltips: seen }),

      // Feature onboarding carousel
      setHasSeenFeatureOnboarding: (seen) => set({ hasSeenFeatureOnboarding: seen }),

      // One-time Scripture verse-selection hint
      setHasSeenScriptureHighlightHint: () => set({ hasSeenScriptureHighlightHint: true }),

      // Card dismiss tracking
      setDismissedMiddayCardDate: (date) => set({ dismissedMiddayCardDate: date }),
      setDismissedEveningCardDate: (date) => set({ dismissedEveningCardDate: date }),
      setDismissedBridgeCardDate: (date) => set({ dismissedBridgeCardDate: date }),
      setDismissedRememberThisCardDate: (date) => set({ dismissedRememberThisCardDate: date }),

      // Premium nudge system
      recordNudgeImpression: (type) =>
        set((state) => ({
          nudgeImpressions: [
            ...state.nudgeImpressions,
            { type, shownAt: new Date().toISOString() },
          ].slice(-50), // Cap at 50 entries to prevent unbounded growth
          nudgeShownThisSession: true,
        })),
      recordNudgeDismissal: (type) =>
        set((state) => ({
          nudgeDismissals: [
            ...state.nudgeDismissals,
            { type, dismissedAt: new Date().toISOString() },
          ].slice(-20),
        })),
      resetNudgeSession: () => set({ nudgeShownThisSession: false }),
      clearStreakJustReset: () => set({ streakJustReset: false }),
      clearJustCompletedSeriesTitle: () => set({ justCompletedSeriesTitle: null }),

      // Check-in notification toggles & custom times
      setMiddayCheckInEnabled: (enabled) => set({ middayCheckInEnabled: enabled }),
      setEveningWindDownEnabled: (enabled) => set({ eveningWindDownEnabled: enabled }),
      setMiddayCheckInTime: (time) => set({ middayCheckInTime: time }),
      setEveningWindDownTime: (time) => set({ eveningWindDownTime: time }),
      setMiddayCheckInByDay: (schedule) => set({ middayCheckInByDay: schedule }),
      setEveningWindDownByDay: (schedule) => set({ eveningWindDownByDay: schedule }),

      // Check-in completion tracking. Persisted for future skip-today support,
      // NOT currently read by scheduling. See the field declaration above for
      // the design rationale. Use `en-CA` locale to get YYYY-MM-DD format in
      // the device's local timezone (NOT UTC — notifications are scheduled
      // against local calendar, so the completion date must also be local).
      markMiddayCheckInCompleted: (localYmd) =>
        set({ lastMiddayCompletedDate: localYmd ?? new Date().toLocaleDateString('en-CA') }),
      markEveningWindDownCompleted: (localYmd) =>
        set({ lastEveningCompletedDate: localYmd ?? new Date().toLocaleDateString('en-CA') }),
      beginRitualSession: (identity) =>
        set((state) => ({
          ritualSessions: {
            ...state.ritualSessions,
            [identity.kind]: beginRitualSessionRecord(state.ritualSessions[identity.kind], {
              ...identity,
              timeZone: getDeviceTimezone(),
            }),
          },
        })),
      clearRitualSession: (kind) =>
        set((state) => {
          if (!state.ritualSessions[kind]) return state;
          const next = { ...state.ritualSessions };
          delete next[kind];
          return { ritualSessions: next };
        }),

      // Deferred generation
      addUsedStoryId: (devotionalId, storyId) => set((state) => ({
        devotionals: state.devotionals.map((d) =>
          d.id === devotionalId ? { ...d, usedStoryIds: [...(d.usedStoryIds ?? []), storyId] } : d),
      })),

      // Server-side generation tracking
      setPendingJobId: (id) => set({ pendingJobId: id }),

      // Series arc management
      setSeriesArc: (devotionalId, arc) =>
        set((state) => ({
          devotionals: state.devotionals.map((d) =>
            d.id === devotionalId ? { ...d, seriesArc: arc, title: arc.overarchingTheme ? d.title : d.title, updatedAt: new Date().toISOString() } : d
          ),
        })),

      extendSeriesArc: (devotionalId, newDayHints, _additionalDays) =>
        set((state) => ({
          devotionals: state.devotionals.map((d) => {
            if (d.id !== devotionalId || !d.seriesArc) return d;
            // Use actual hint count, not the requested count — LLM may return fewer/more
            const actualAdded = newDayHints.length;
            const now = new Date().toISOString();
            return {
              ...d,
              totalDays: d.totalDays + actualAdded,
              updatedAt: now,
              seriesArc: {
                ...d.seriesArc,
                totalDaysPlanned: d.seriesArc.totalDaysPlanned + actualAdded,
                dayHints: [...d.seriesArc.dayHints, ...newDayHints],
                isOpenEnded: true,
                lastExtendedAt: now,
              },
            };
          }),
        })),

      // Progressive memory management
      pushFullDayMemory: (devotionalId, dayMemory) =>
        set((state) => ({
          devotionals: state.devotionals.map((d) => {
            if (d.id !== devotionalId) return d;
            const memory = d.progressiveMemory ?? { fullDays: [], summaries: [], narrative: null };
            // FIFO: keep only last 3 full-day records
            const updatedFull = [dayMemory, ...memory.fullDays].slice(0, 3);
            return { ...d, progressiveMemory: { ...memory, fullDays: updatedFull } };
          }),
        })),

      addMemorySummary: (devotionalId, summary) =>
        set((state) => ({
          devotionals: state.devotionals.map((d) => {
            if (d.id !== devotionalId) return d;
            const memory = d.progressiveMemory ?? { fullDays: [], summaries: [], narrative: null };
            // Cap at 10 summaries (~30 days of coverage)
            const updatedSummaries = [summary, ...memory.summaries].slice(0, 10);
            return { ...d, progressiveMemory: { ...memory, summaries: updatedSummaries } };
          }),
        })),

      setNarrativeMemory: (devotionalId, narrative) =>
        set((state) => ({
          devotionals: state.devotionals.map((d) => {
            if (d.id !== devotionalId) return d;
            const memory = d.progressiveMemory ?? { fullDays: [], summaries: [], narrative: null };
            return { ...d, progressiveMemory: { ...memory, narrative } };
          }),
        })),

      // Single-day addition for progressive generation
      addGeneratedDay: (devotionalId, day) =>
        set((state) => {
          const now = new Date().toISOString();
          const normalizedDay = normalizeGeneratedDayIdentity(devotionalId, day, day.dayNumber);
          return {
            devotionals: state.devotionals.map((d) => {
              if (d.id !== devotionalId) return d;
              const seriesTotalDays = getServerOwnedSeriesTotalDays(d);
              if (seriesTotalDays > 0 && normalizedDay.dayNumber > seriesTotalDays) return d;
              // Don't duplicate if day already exists
              if (d.days.some((existing) => existing.dayNumber === normalizedDay.dayNumber)) return d;
              const updatedDays = [...d.days, { ...normalizedDay, updatedAt: now }].sort((a, b) => a.dayNumber - b.dayNumber);
              return { ...d, days: updatedDays, updatedAt: now };
            }),
          };
        }),

      // Bible Reader actions
      addBibleHighlight: (highlight) =>
        set((state) => {
          const now = new Date().toISOString();
          const newHighlight: BibleHighlight = {
            ...highlight,
            id: `bh_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            createdAt: now,
            updatedAt: now,
          };
          enqueuePersonalDataSyncChange('bible_highlights', newHighlight.id, bibleHighlightSyncData(newHighlight), now);
          return {
            bibleHighlights: [
              ...state.bibleHighlights,
              newHighlight,
            ],
          };
        }),

      removeBibleHighlight: (id) =>
        set((state) => {
          const existing = state.bibleHighlights.find((h) => h.id === id);
          if (existing) enqueuePersonalDataSyncChange('bible_highlights', id, bibleHighlightSyncData(existing), new Date().toISOString(), true);
          return { bibleHighlights: state.bibleHighlights.filter((h) => h.id !== id) };
        }),

      updateBibleHighlightNote: (id, note) =>
        set((state) => {
          const now = new Date().toISOString();
          let changed: BibleHighlight | null = null;
          const bibleHighlights = state.bibleHighlights.map((h) => {
            if (h.id !== id) return h;
            changed = { ...h, note, updatedAt: now };
            return changed;
          });
          const changedHighlight = changed as BibleHighlight | null;
          if (changedHighlight) enqueuePersonalDataSyncChange('bible_highlights', changedHighlight.id, bibleHighlightSyncData(changedHighlight), now);
          return { bibleHighlights };
        }),

      getBibleHighlightsForChapter: (bookId, chapter) => {
        return get().bibleHighlights.filter(
          (h) => h.bookId === bookId && h.chapter === chapter,
        );
      },

      recordBibleReading: (position) =>
        set((state) => {
          const now = new Date().toISOString();
          const newEntry: BibleReadingPosition = {
            ...position,
            id: allocateBibleReadingId(position, state.bibleReadingHistory),
            lastReadAt: now,
            updatedAt: now,
          };
          if (newEntry.id) enqueuePersonalDataSyncChange('bible_reading_positions', newEntry.id, bibleReadingPositionSyncData(newEntry), now);
          // Keep last 100 entries, most recent first
          const history = [
            newEntry,
            ...state.bibleReadingHistory.filter(
              (h) => !(h.bookId === position.bookId && h.chapter === position.chapter),
            ),
          ].slice(0, 100);
          return { bibleReadingHistory: history };
        }),

      finishBibleChapter: (chapterNumber) =>
        set((state) => (state.bibleChaptersRead.includes(chapterNumber)
          ? state
          : { bibleChaptersRead: [...state.bibleChaptersRead, chapterNumber] })),

      getLastBiblePosition: () => {
        const history = get().bibleReadingHistory;
        return history.length > 0 ? history[0] : null;
      },

      updateBibleReaderSettings: (updates) =>
        set((state) => ({
          bibleReaderSettings: { ...state.bibleReaderSettings, ...updates },
        })),

      setReaderBrightness: (value) => set({ readerBrightness: value }),

      setReadingPages: (hold, pages) => set((state) => ({ readingPages: { ...state.readingPages, [hold]: pages } })),

      // Notebook actions
      addNote: (note) => {
        const id = newNoteId();
        const now = new Date().toISOString();
        const newNote: Note = { ...note, id, createdAt: now, updatedAt: now };
        enqueueNote(undefined, newNote);
        set((state) => ({ notes: [newNote, ...state.notes] }));
        return id;
      },

      updateNote: (id, updates) =>
        set((state) => {
          const changed = changeNote(state, id, updates);
          return changed ? { notes: state.notes.map((n) => (n.id === id ? changed : n)) } : {};
        }),

      deleteNote: (id) => {
        set((state) => {
          const existing = state.notes.find((n) => n.id === id);
          const now = new Date().toISOString();
          if (existing) {
            // Until the deletion is sent, a restore merges from here.
            restoreWritingSyncBase('notes', id, noteSyncBase(existing));
            enqueuePersonalDataSyncChange('notes', id, {}, writingClock(existing.updatedAt, now), true);
          }
          return {
            notes: state.notes.filter((n) => n.id !== id),
            deletedNotes: existing ? withDeletedNote(state.deletedNotes, existing, now) : state.deletedNotes,
          };
        });
        // Until now an unsent change held the newest words. The deletion took its
        // place, so Recently Deleted goes to disk at once.
        flushUnfoldStorePersist();
      },

      restoreNote: (id) => {
        set((state) => {
          const entry = state.deletedNotes.find((d) => d.note.id === id);
          if (!entry) return state;
          // Restored on another device already, with other words: these come
          // back as a note of their own.
          const live = state.notes.find((note) => note.id === id);
          const isLive = live?.title === entry.note.title && live.content === entry.note.content;
          const note = live && !isLive ? asOwnNote(entry.note) : entry.note;
          // Reuse the WR-04 restore path: puts the note back AND re-enqueues a
          // non-deleted sync change so the restore wins LWW server-side.
          const restored = applyUndoActionsWithSync(
            { notes: state.notes, folders: state.folders },
            [{ type: 'note', note }],
            new Date().toISOString(),
          );
          return {
            notes: restored.notes,
            folders: restored.folders,
            deletedNotes: state.deletedNotes.filter((d) => d !== entry),
          };
        });
        // The outbox has it now. A crash must not leave it in Recently Deleted as well.
        flushUnfoldStorePersist();
      },

      getNotesForScripture: (bookId, chapter) => {
        return get().notes.filter(
          (n) =>
            (n.bibleBookId === bookId && n.bibleChapter === chapter) ||
            n.scriptureRefs.some((ref) => ref.bookId === bookId && ref.chapter === chapter),
        );
      },

      getNotesForDevotional: (devotionalId, dayNumber) => {
        return get().notes.filter(
          (n) =>
            n.devotionalId === devotionalId &&
            (dayNumber === undefined || n.dayNumber === dayNumber),
        );
      },

      // Folder actions
      addFolder: (name, color, parentId) => {
        const id = `folder_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
        const now = new Date().toISOString();
        set((state) => {
          const siblings = state.folders.filter((f) => (f.parentId ?? undefined) === parentId);
          const newFolder: NoteFolder = {
            id,
            name,
            color,
            parentId,
            sortOrder: siblings.length,
            createdAt: now,
            updatedAt: now,
          };
          enqueuePersonalDataSyncChange('note_folders', id, noteFolderSyncData(newFolder), now);
          return {
            folders: [
              ...state.folders,
              newFolder,
            ],
          };
        });
        return id;
      },

      updateFolder: (id, updates) =>
        set((state) => {
          const now = new Date().toISOString();
          let changed: NoteFolder | null = null;
          const folders = state.folders.map((f) => {
            if (f.id !== id) return f;
            changed = { ...f, ...updates, updatedAt: now };
            return changed;
          });
          const changedFolder = changed as NoteFolder | null;
          if (changedFolder) enqueuePersonalDataSyncChange('note_folders', id, noteFolderSyncData(changedFolder), now);
          return { folders };
        }),

      deleteFolder: (id, deleteNotes = false) =>
        set((state) => {
          // Collect this folder + all descendant folder IDs
          const idsToDelete = new Set<string>([id]);
          let changed = true;
          while (changed) {
            changed = false;
            for (const f of state.folders) {
              if (f.parentId && idsToDelete.has(f.parentId) && !idsToDelete.has(f.id)) {
                idsToDelete.add(f.id);
                changed = true;
              }
            }
          }
          const now = new Date().toISOString();
          state.folders
            .filter((f) => idsToDelete.has(f.id))
            .forEach((folder) => enqueuePersonalDataSyncChange('note_folders', folder.id, noteFolderSyncData(folder), now, true));

          const notes = deleteNotes
            ? state.notes.filter((n) => {
                const shouldDelete = !!n.folderId && idsToDelete.has(n.folderId);
                if (shouldDelete) enqueuePersonalDataSyncChange('notes', n.id, {}, writingClock(n.updatedAt, now), true);
                return !shouldDelete;
              })
            : state.notes.map((n) => {
                if (!n.folderId || !idsToDelete.has(n.folderId)) return n;
                return changeNote(state, n.id, { folderId: undefined }) ?? n;
              });

          return {
            folders: state.folders.filter((f) => !idsToDelete.has(f.id)),
            notes,
          };
        }),

      moveNoteToFolder: (noteId, folderId) =>
        set((state) => {
          const moved = changeNote(state, noteId, { folderId: folderId ?? undefined });
          return moved ? { notes: state.notes.map((n) => (n.id === noteId ? moved : n)) } : {};
        }),

      reorderFolders: (orderedIds) => {
        set((state) => {
          const now = new Date().toISOString();
          const folders = state.folders.map((folder) => {
            const sortOrder = orderedIds.indexOf(folder.id);
            if (sortOrder === -1) return folder;
            const updatedFolder = { ...folder, sortOrder, updatedAt: now };
            enqueuePersonalDataSyncChange('note_folders', updatedFolder.id, noteFolderSyncData(updatedFolder), now);
            return updatedFolder;
          });
          return { folders };
        });
      },

      getSubfolders: (parentId) => {
        return get().folders
          .filter((f) => (f.parentId ?? undefined) === parentId)
          .sort((a, b) => a.sortOrder - b.sortOrder);
      },

      getDescendantFolderIds: (folderId) => {
        const all = get().folders;
        const ids: string[] = [];
        const queue = [folderId];
        while (queue.length > 0) {
          const current = queue.shift()!;
          for (const f of all) {
            if (f.parentId === current) {
              ids.push(f.id);
              queue.push(f.id);
            }
          }
        }
        return ids;
      },

      getFolderBreadcrumbs: (folderId) => {
        const all = get().folders;
        const crumbs: NoteFolder[] = [];
        let current = all.find((f) => f.id === folderId);
        while (current) {
          crumbs.unshift(current);
          current = current.parentId ? all.find((f) => f.id === current!.parentId) : undefined;
        }
        return crumbs;
      },

      // Helpers
      getCurrentDevotional: () => {
        const state = get();
        return state.devotionals.find((d) => d.id === state.currentDevotionalId);
      },

      reset: () => {
        heldDrafts = { journal: {}, notes: {} };
        set(initialState);
      },
    }),
    {
      name: UNFOLD_STORE_NAME,
      storage: unfoldPersistStorage,
      version: UNFOLD_STORE_VERSION,
      // WR-23: drop session-scoped flags from the persisted blob.
      partialize: partializeUnfoldState,
      // Validate and migrate persisted state. Migrations work on the loose
      // legacy shape (Record<string, any>); the repaired result is merged
      // into the typed state on rehydrate.
      migrate: instrumentMigrate(
        migrateUnfoldStore as (persistedState: unknown, version: number) => PersistedUnfoldState,
      ),

      // Validate state on rehydration
      onRehydrateStorage: () => {
        let wasRead = false;
        return (state, error) => {
          if (state) wasRead = true;
          // DEV-only: one-shot report of what reading + parsing + migrating the
          // persisted blob cost on this cold start. No-op in production.
          logColdStartHydrationCost();

          if (error) {
            logger.error('[store] Rehydration error:', error);
            // Log to bug tracking
            void logBugError('store-rehydration', error, {
              timestamp: new Date().toISOString(),
            });
            // A step below that fails after the read leaves a good library: keep it.
            if (!wasRead && failedLibraryLoads < 2) {
              failedLibraryLoads += 1;
              // Before any sync can start: one that read the old position would
              // save it again and skip everything set aside below.
              askForEverythingOnNextSync();
              if (failedLibraryLoads === 2) {
                try {
                  setDamagedLibraryAside(UNFOLD_STORE_NAME);
                } catch (readError) {
                  logger.warn('[store] library could not be read; left in place', readError);
                }
              }
              // After this load ends: the store may still be being created.
              queueMicrotask(() => { void useUnfoldStore.persist.rehydrate(); });
            }
          }

          if (state) {
            if (hasLostSyncedSlice(state, initialState)) askForEverythingOnNextSync();
            const { repairedKeys } = repairRehydratedState(state, initialState);
            const restoredJournalEntries = restoreQueuedJournalEntries(state.journalEntries, state.devotionals);
            journalRecoveryNeedsCheckpoint ||= restoredJournalEntries !== state.journalEntries;
            state.journalEntries = restoredJournalEntries;
            const restoredNotes = restoreQueuedNotes(state.notes);
            journalRecoveryNeedsCheckpoint ||= restoredNotes !== state.notes;
            state.notes = restoredNotes;
            journalRecoveryNeedsCheckpoint = finishQueuedNoteDeletes(state) || journalRecoveryNeedsCheckpoint;
            journalRecoveryNeedsCheckpoint = recoverWritingDrafts(state) || journalRecoveryNeedsCheckpoint;
            if (repairedKeys.length > 0) {
              logger.warn('[store] Repaired invalid persisted slices:', repairedKeys.join(', '));
              void logBugError('store-validation', new Error('Invalid persisted state (repaired per-slice)'), {
                repairedKeys,
                stateKeys: Object.keys(state),
              });
            }

            // Reset session-scoped state on app launch (not persisted across sessions)
            state.nudgeShownThisSession = false;
            state.streakJustReset = false;

            // WR-15: purge Recently Deleted entries past their days.
            if (Array.isArray(state.deletedNotes) && state.deletedNotes.length > 0) {
              const cutoff = Date.now() - DAYS_KEPT * 24 * 60 * 60 * 1000;
              const kept = state.deletedNotes.filter(
                (d) => new Date(d.deletedAt).getTime() > cutoff,
              );
              if (kept.length !== state.deletedNotes.length) {
                state.deletedNotes = kept;
              }
            }

            // One-time cleanup: remove duplicate highlights introduced by an
            // earlier bug where deserialize was broken and users re-created
            // the same highlight multiple times. Dedupe by
            // devotional+day+position (start-end-className), keeping the
            // earliest entry.
            if (Array.isArray(state.highlights) && state.highlights.length > 0) {
              const posKey = highlightPosKey;
              const seen = new Set<string>();
              const deduped: typeof state.highlights = [];
              // Iterate oldest-first so the earliest created entry wins
              const sortedOldestFirst = [...state.highlights].sort((a, b) => {
                const at = a.createdAt ? new Date(a.createdAt).getTime() : 0;
                const bt = b.createdAt ? new Date(b.createdAt).getTime() : 0;
                return at - bt;
              });
              for (const h of sortedOldestFirst) {
                const pk = posKey(h.serializedRange);
                const key = pk
                  ? `${h.devotionalId}|${h.dayNumber}|${pk}`
                  : `${h.devotionalId}|${h.dayNumber}|${h.highlightedText}|${h.color}`;
                if (seen.has(key)) continue;
                seen.add(key);
                deduped.push(h);
              }
              if (deduped.length !== state.highlights.length) {
                logger.log(`[store] Deduped highlights: ${state.highlights.length} → ${deduped.length}`);
                // Restore original (newest-first) order after dedupe
                state.highlights = deduped.sort((a, b) => {
                  const at = a.createdAt ? new Date(a.createdAt).getTime() : 0;
                  const bt = b.createdAt ? new Date(b.createdAt).getTime() : 0;
                  return bt - at;
                });
              }
            }
            if (journalRecoveryNeedsCheckpoint) {
              // MMKV writes synchronously. Finish the repair before hydration succeeds.
              unfoldPersistStorage.setItem(UNFOLD_STORE_NAME, {
                state: partializeUnfoldState(state), version: UNFOLD_STORE_VERSION,
              });
              if (!unfoldPersistStorage.flushPendingWrites()) {
                throw new Error('Journal recovery checkpoint did not write');
              }
              journalRecoveryNeedsCheckpoint = false;
            }
          }
        };
      },
    }
  )
);

// WR-23: a coalesced persist write can be pending for up to its debounce
// window — land it before iOS suspends the app. Covers the app switcher on
// the way to a force-kill; only a hard crash can lose the window.
AppState.addEventListener('change', (status) => {
  // Whole while nobody is looking, so an older version of the app would find
  // everything too, and the changes start small again.
  // A full disk must not keep the listeners after this one, such as the privacy
  // cover, from hearing that the app was left. The words wait for the next save.
  try {
    if (status === 'background') unfoldPersistStorage.writeWhole();
    else if (shouldFlushAutosaveOnAppState(status)) unfoldPersistStorage.flushPendingWrites();
  } catch (error) {
    reportFailedSave(error);
  }
});

/** Test/maintenance hook: force any pending coalesced persist write to disk. */
export const flushUnfoldStorePersist = () => unfoldPersistStorage.flushPendingWrites();

/**
 * The same for a screen's AppState listener. Nobody catches there: a throw
 * would keep the listeners after it from hearing that the app was left.
 */
export const flushUnfoldStoreOnLeaving = () => {
  try {
    unfoldPersistStorage.flushPendingWrites();
  } catch (error) {
    reportFailedSave(error);
  }
};

/**
 * Puts everything under the library's own key now, where an older version of
 * the app reads it too. For what could not be had again if it were missed there.
 */
export const saveUnfoldStoreWhole = () => unfoldPersistStorage.writeWhole();

/** Await the concrete storage write before presenting a durable-save confirmation. */
export const flushUnfoldStorePersistAsync = () => unfoldPersistStorage.flushPendingWritesAsync();

// Hydration tracking — components can check if persisted state has been loaded
export const useHasHydrated = () => {
  const [hasHydrated, setHasHydrated] = useState(useUnfoldStore.persist.hasHydrated());

  useEffect(() => {
    const unsub = useUnfoldStore.persist.onFinishHydration(() => setHasHydrated(true));
    // A second load can finish between the first render and this subscription.
    if (useUnfoldStore.persist.hasHydrated()) setHasHydrated(true);
    return () => unsub();
  }, []);

  return hasHydrated;
};
