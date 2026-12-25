/**
 * The reader's own profile, kept from the first sync until they choose to
 * carry on. The pull brings it with the library, and nothing else on a fresh
 * install holds the name, writing style or reminder time the server uses for
 * the days still to come. A made-up profile would replace it there.
 */
import { ACCENT_THEMES } from '@/constants/colors';
import { resolveCompanionMemory } from './companion-notes';
import { resolveCompanionPersonality } from './companion-personality';
import { mmkvStorage } from './mmkv-storage';
import {
  BIBLE_TRANSLATIONS,
  FONT_SIZE_VALUES,
  READING_FONTS,
  useUnfoldStore,
  type BibleFrequency,
  type RelationshipWithGod,
  type UserProfile,
} from './store';
import { asArray, asNumber, asRecord, asString } from './sync-row-values';
import type { SyncPulledRecord } from './sync-types';

export const PULLED_PROFILE_KEY = 'pulled-reader-profile-v1';

export type RestoredProfile = { user: UserProfile; updatedAt: string };

function oneOf<T extends string | number>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.find((item) => item === value) ?? fallback;
}

function strings(value: unknown): string[] {
  return asArray(value).filter((item): item is string => typeof item === 'string');
}

/** Null without a name-bearing row: a profile of defaults must never stand in for the reader's. */
export function profileFromPulledRow(record: SyncPulledRecord | undefined): RestoredProfile | null {
  if (!record || record.deleted) return null;
  const row = asRecord(record.data);
  const settings = asRecord(row.settings);
  const style = asRecord(settings.writingStyle);
  const name = asString(row.name);
  if (!name) return null;

  const user: UserProfile = {
    name,
    aboutMe: asString(row.aboutMe) ?? '',
    personaTraits: strings(row.personaTraits),
    currentSituation: asString(row.currentSituation) ?? '',
    emotionalState: asString(row.emotionalState) ?? '',
    faithImpact: '',
    spiritualSeeking: asString(row.spiritualSeeking) ?? '',
    growthGoals: strings(row.growthGoals),
    obstacles: strings(row.obstacles),
    relationshipWithGod: asString(row.relationshipWithGod) as RelationshipWithGod | undefined,
    bibleFrequency: asString(row.bibleFrequency) as BibleFrequency | undefined,
    companionName: asString(row.companionName),
    hasCompletedOnboarding: true,
    hasCompletedStyleOnboarding: row.hasCompletedStyleOnboarding !== false,
    // The store account answers this, not the profile.
    isPremium: false,
    readingDuration: oneOf(asNumber(settings.readingDuration), [5, 15, 30] as const, 15),
    devotionalLength: (asNumber(settings.devotionalLength) ?? 7) as UserProfile['devotionalLength'],
    reminderTime: asString(settings.reminderTime) ?? '8:00 AM',
    dailyReminderEnabled: settings.dailyReminderEnabled !== false,
    newsNotifications: typeof settings.newsNotifications === 'boolean' ? settings.newsNotifications : undefined,
    // Stays as the server has it until this phone schedules its own reminder,
    // so the change is noticed and sent.
    localDailyReminderScheduled: typeof settings.localDailyReminderScheduled === 'boolean'
      ? settings.localDailyReminderScheduled
      : undefined,
    writingStyle: {
      tone: oneOf(style.tone, ['warm', 'direct', 'poetic'] as const, 'warm'),
      depth: oneOf(style.depth, ['simple', 'balanced', 'theological'] as const, 'balanced'),
      faithBackground: oneOf(style.faithBackground, ['new', 'growing', 'mature'] as const, 'growing'),
      ...(asString(style.lifeStage)
        ? { lifeStage: oneOf(style.lifeStage, ['student', 'building', 'midlife', 'reflective'] as const, 'building') }
        : {}),
    },
    bibleTranslation: oneOf(settings.bibleTranslation, BIBLE_TRANSLATIONS.map((item) => item.value), 'BSB'),
    fontSize: oneOf(settings.fontSize, Object.keys(FONT_SIZE_VALUES) as UserProfile['fontSize'][], 'medium'),
    themeMode: oneOf(settings.themeMode, ['dark', 'light', 'system'] as const, 'dark'),
    accentTheme: oneOf(settings.accentTheme, ACCENT_THEMES.map((item) => item.id), 'gold'),
    readingFont: oneOf(settings.readingFont, READING_FONTS.map((item) => item.id), 'source-serif'),
    preferredVoice: asString(settings.preferredVoice) ?? 'arman',
    selectedTheme: asString(settings.selectedTheme) as UserProfile['selectedTheme'],
    selectedType: asString(settings.selectedType) as UserProfile['selectedType'],
    selectedStudySubject: asString(settings.selectedStudySubject),
    companionPersonality: resolveCompanionPersonality(settings.companionPersonality),
    companionMemory: settings.companionMemory === undefined ? undefined : resolveCompanionMemory(settings.companionMemory),
  };
  return { user, updatedAt: asString(row.clientUpdatedAt) ?? record.updatedAt };
}

/** Called with every pull. Keeps the row only while this phone has no finished reader. */
export function rememberPulledProfile(records: SyncPulledRecord[] | undefined): void {
  if (useUnfoldStore.getState().user?.hasCompletedOnboarding || !records?.length) return;
  const newest = [...records].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  try {
    if (profileFromPulledRow(newest)) mmkvStorage.setItem(PULLED_PROFILE_KEY, JSON.stringify(newest));
    else mmkvStorage.removeItem(PULLED_PROFILE_KEY);
  } catch {
    // Without it the reader answers the questions, as before.
  }
}

export function readPulledProfile(): RestoredProfile | null {
  try {
    const raw = mmkvStorage.getItem(PULLED_PROFILE_KEY);
    return typeof raw === 'string' ? profileFromPulledRow(JSON.parse(raw) as SyncPulledRecord) : null;
  } catch {
    return null;
  }
}

export function forgetPulledProfile(): void {
  try {
    mmkvStorage.removeItem(PULLED_PROFILE_KEY);
  } catch {
    // Best-effort. Nothing reads it once onboarding is finished.
  }
}
