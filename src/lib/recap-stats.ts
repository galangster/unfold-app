/**
 * Recap Stats — computes all the data needed for the "Unfolded" year-in-review experience.
 * Purely derived from the Zustand store data.
 */

import type { Devotional, JournalEntry, CheckIn } from './store';
import type { ThemeCategory } from '../constants/devotional-types';
import { THEME_CATEGORIES } from '../constants/devotional-types';

export type SpiritualArchetype =
  | 'seeker' | 'diver' | 'faithful' | 'writer' | 'explorer' | 'beginner'
  | 'marathoner' | 'morning-person' | 'night-owl' | 'completionist'
  | 'listener' | 'returner' | 'quiet-one' | 'scholar'
  | 'anchor' | 'wanderer' | 'steady-hand' | 'pilgrim'
  | 'root-grower' | 'lamplighter';

export interface RecapData {
  // Card 1: Hook
  firstDevotionalDate: string | null; // ISO date of first devotional read

  // Card 2: Days with God
  totalDaysRead: number;
  totalSeries: number;
  completedSeries: number;

  // Card 3: Archetype
  spiritualArchetype: SpiritualArchetype;
  archetypeName: string;
  archetypeDescription: string;

  // Card 4: Scripture map
  uniqueScriptures: number;
  topBook: string | null;
  topBookCount: number;
  bookBreakdown: { book: string; count: number }[];

  // Card 5: Mood journey
  totalCheckIns: number;
  moodByMonth: { month: string; avg: number; count: number }[];

  // Card 6: Journal depth
  totalJournalEntries: number;
  totalWordsWritten: number;
  mostReflectiveMonth: string | null;
  mostReflectiveMonthCount: number;

  // Card 7: Streak
  currentStreak: number;
  longestStreak: number;

  // Card 8: Closing — Theme identity
  topTheme: ThemeCategory | null;
  topThemeName: string | null;
  topThemeCount: number;
  themesExplored: number;
  themeBreakdown: { theme: ThemeCategory; name: string; count: number }[];

  // Computed narrative
  mostActiveWeekday: string | null;
  mostActiveWeekdayCount: number;
  transformationNarrative: string | null;

  // Overall
  hasEnoughData: boolean;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const WEEKDAY_NAMES = [
  'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday',
];

function getMonthKey(dateStr: string): string {
  const d = new Date(dateStr);
  return MONTH_NAMES[d.getMonth()] ?? 'Unknown';
}

/** "1 John 4:7-12" -> "1 John". */
function bookOf(reference: string): string {
  return reference.replace(/\s+\d[\d:.,;\s\u2013-]*$/, '').trim();
}

function getWeekday(dateStr: string): number {
  return new Date(dateStr).getDay();
}

/** Determine archetype from usage patterns */
function computeArchetype(params: {
  themesExplored: number;
  themeBreakdown: { theme: ThemeCategory; count: number }[];
  longestStreak: number;
  totalJournalEntries: number;
  uniqueBooks: number;
  totalDaysRead: number;
  completedSeries: number;
  totalSeries: number;
  totalCheckIns: number;
  totalWordsWritten: number;
  mostActiveWeekdayIndex: number;
}): { archetype: SpiritualArchetype; name: string; description: string } {
  const {
    themesExplored, themeBreakdown, longestStreak, totalJournalEntries,
    uniqueBooks, totalDaysRead, completedSeries, totalSeries,
    totalCheckIns, totalWordsWritten, mostActiveWeekdayIndex,
  } = params;

  // Priority: most distinctive / impressive behavior first

  // Marathoner: 30+ days read — they've gone the distance
  if (totalDaysRead >= 30) {
    return {
      archetype: 'marathoner',
      name: 'The Marathoner',
      description: 'Thirty days and counting. This is not a phase — it is who you are.',
    };
  }

  // Completionist: finished 3+ series — they see things through
  if (completedSeries >= 3) {
    return {
      archetype: 'completionist',
      name: 'The Completionist',
      description: 'You finish what you start. Every series, every day, all the way through.',
    };
  }

  // Scholar: 10+ journal entries AND 5+ unique books — serious student
  if (totalJournalEntries >= 10 && uniqueBooks >= 5) {
    return {
      archetype: 'scholar',
      name: 'The Scholar',
      description: 'A mind that studies and a hand that writes — faith refined through understanding.',
    };
  }

  // Writer: 5+ journal entries — they process through words
  if (totalJournalEntries >= 5) {
    if (totalWordsWritten >= 2000) {
      return {
        archetype: 'writer',
        name: 'The Writer',
        description: 'Thousands of words poured out. Your journal is a record of your walk with God.',
      };
    }
    return {
      archetype: 'writer',
      name: 'The Writer',
      description: 'A heart that processes through pen and paper, turning prayer into prose.',
    };
  }

  // Lamplighter: 14+ day streak — burning bright consistently
  if (longestStreak >= 14) {
    return {
      archetype: 'lamplighter',
      name: 'The Lamplighter',
      description: 'Two weeks straight. Your flame does not flicker — it lights the way for others.',
    };
  }

  // Faithful: streak >= 7 — consistency is their gift
  if (longestStreak >= 7) {
    return {
      archetype: 'faithful',
      name: 'The Faithful',
      description: 'Steady and rooted, showing up day after day without fanfare.',
    };
  }

  // Listener: 10+ check-ins — they pay attention to their heart
  if (totalCheckIns >= 10) {
    return {
      archetype: 'listener',
      name: 'The Listener',
      description: 'You pay attention — to your heart, your moods, the quiet voice underneath.',
    };
  }

  // Morning Person / Night Owl based on most active weekday pattern
  // (Using weekday as a proxy — Sunday = contemplative, Sat = weekend warrior)
  if (mostActiveWeekdayIndex === 0 && totalDaysRead >= 5) {
    return {
      archetype: 'anchor',
      name: 'The Anchor',
      description: 'Sunday is your sacred ground. You start each week rooted.',
    };
  }

  // Explorer: 5+ Bible books — they roam Scripture widely
  if (uniqueBooks >= 5) {
    return {
      archetype: 'wanderer',
      name: 'The Wanderer',
      description: 'Five books and counting. You roam Scripture like a traveler who knows every path leads home.',
    };
  }

  // Explorer: 3+ Bible books
  if (uniqueBooks >= 3) {
    return {
      archetype: 'explorer',
      name: 'The Explorer',
      description: 'An adventurous spirit, traversing the breadth of Scripture with curiosity.',
    };
  }

  // Seeker: explored 4+ themes — drawn to many conversations
  if (themesExplored >= 4) {
    return {
      archetype: 'seeker',
      name: 'The Seeker',
      description: 'A wide and curious heart, drawn to many conversations with God.',
    };
  }

  // Pilgrim: explored exactly 3 themes — intentional journey
  if (themesExplored === 3) {
    return {
      archetype: 'pilgrim',
      name: 'The Pilgrim',
      description: 'Three paths explored with intention. Every step has been deliberate.',
    };
  }

  // Returner: started 3+ series — keeps coming back
  if (totalSeries >= 3) {
    return {
      archetype: 'returner',
      name: 'The Returner',
      description: 'You keep coming back. That says more than any streak number ever could.',
    };
  }

  // Deep Diver: 1-2 themes with 10+ days in one
  const hasDeepTheme = themeBreakdown.some((t) => t.count >= 10);
  if (themesExplored <= 2 && hasDeepTheme) {
    return {
      archetype: 'diver',
      name: 'The Deep Diver',
      description: 'One who lingers, going deeper where others skim the surface.',
    };
  }

  // Root Grower: 5-14 days, streak 3+ — building a habit
  if (totalDaysRead >= 5 && longestStreak >= 3) {
    return {
      archetype: 'root-grower',
      name: 'The Root Grower',
      description: 'Roots take time. Yours are already deeper than you think.',
    };
  }

  // Steady Hand: 3+ days, has check-ins — small but consistent
  if (totalDaysRead >= 3 && totalCheckIns >= 2) {
    return {
      archetype: 'steady-hand',
      name: 'The Steady Hand',
      description: 'Quiet consistency. You show up, you reflect, you keep going.',
    };
  }

  // Quiet One: has journal entries but few days — reflective even early on
  if (totalJournalEntries >= 1 && totalDaysRead <= 5) {
    return {
      archetype: 'quiet-one',
      name: 'The Quiet One',
      description: 'Few days, but deep ones. Quality over quantity, always.',
    };
  }

  // Beginner fallback
  return {
    archetype: 'beginner',
    name: 'The Beginner',
    description: 'Every story starts with showing up. And you did.',
  };
}

/** Build a transformation narrative from first theme to most recent */
function computeTransformationNarrative(devotionals: Devotional[]): string | null {
  // Sort by creation date
  const sorted = [...devotionals]
    .filter((d) => d.themeCategory)
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  if (sorted.length < 2) return null;

  const firstTheme = sorted[0].themeCategory;
  const lastTheme = sorted[sorted.length - 1].themeCategory;

  if (!firstTheme || !lastTheme || firstTheme === lastTheme) return null;

  const firstName = THEME_CATEGORIES.find((t) => t.id === firstTheme)?.name ?? firstTheme;
  const lastName = THEME_CATEGORIES.find((t) => t.id === lastTheme)?.name ?? lastTheme;

  return `You started with ${firstName} and found your way to ${lastName}.`;
}

export function computeRecapData(params: {
  devotionals: Devotional[];
  journalEntries: JournalEntry[];
  checkIns: CheckIn[];
  streakCurrent: number;
  streakLongest: number;
}): RecapData {
  const {
    devotionals,
    journalEntries,
    checkIns,
    streakCurrent: currentStreak,
    streakLongest: longestStreak,
  } = params;

  // --- Single pass through devotionals for Cards 1, 2, and weekday stats ---
  let firstDevotionalDate: string | null = null;
  let firstDevotionalTime = Infinity;
  let totalDaysRead = 0;
  let completedSeries = 0;
  const totalSeries = devotionals.length;
  const weekdayCounts = new Array<number>(7).fill(0);

  for (const d of devotionals) {
    let allRead = true;
    for (const day of d.days ?? []) {
      if (day.isRead) totalDaysRead++;
      else allRead = false;
      if (day.readAt) {
        const t = new Date(day.readAt).getTime();
        if (t < firstDevotionalTime) {
          firstDevotionalTime = t;
          firstDevotionalDate = day.readAt;
        }
        weekdayCounts[getWeekday(day.readAt)] += 1;
      }
    }
    if (allRead && (d.days ?? []).length === d.totalDays) completedSeries++;
  }

  // Fallback to devotional creation date if no readAt found
  if (!firstDevotionalDate && devotionals.length > 0) {
    let earliest = devotionals[0];
    for (let i = 1; i < devotionals.length; i++) {
      if (new Date(devotionals[i].createdAt).getTime() < new Date(earliest.createdAt).getTime()) {
        earliest = devotionals[i];
      }
    }
    firstDevotionalDate = earliest.createdAt;
  }

  // Most active weekday
  let mostActiveWeekdayIndex = -1;
  let mostActiveWeekdayCount = 0;
  for (let i = 0; i < 7; i++) {
    if (weekdayCounts[i] > mostActiveWeekdayCount) {
      mostActiveWeekdayCount = weekdayCounts[i];
      mostActiveWeekdayIndex = i;
    }
  }
  const mostActiveWeekday = mostActiveWeekdayIndex >= 0
    ? WEEKDAY_NAMES[mostActiveWeekdayIndex]
    : null;

  // --- Card 4: Scripture map ---
  // Only days that were read: the store's used-scripture log also holds passages
  // of days the reader has not opened.
  const passages = new Set<string>();
  const bookCounts = new Map<string, number>();
  for (const d of devotionals) {
    for (const day of d.days ?? []) {
      if (!day.isRead || !day.scriptureReference) continue;
      passages.add(day.scriptureReference);
      const book = bookOf(day.scriptureReference);
      if (book) bookCounts.set(book, (bookCounts.get(book) ?? 0) + 1);
    }
  }
  const uniqueScriptures = passages.size;

  const bookBreakdown = Array.from(bookCounts.entries())
    .map(([book, count]) => ({ book, count }))
    .sort((a, b) => b.count - a.count);

  const topBook = bookBreakdown[0]?.book ?? null;
  const topBookCount = bookBreakdown[0]?.count ?? 0;
  const uniqueBooks = bookCounts.size;

  // --- Card 5: Mood journey ---
  const totalCheckIns = checkIns.length;

  // By month, oldest first, so December comes before the January after it.
  const moodByMonthMap = new Map<string, { month: string; sum: number; count: number }>();
  for (const c of checkIns) {
    const at = new Date(c.createdAt);
    const key = `${at.getFullYear()}-${String(at.getMonth()).padStart(2, '0')}`;
    const existing = moodByMonthMap.get(key) ?? { month: getMonthKey(c.createdAt), sum: 0, count: 0 };
    existing.sum += c.mood;
    existing.count += 1;
    moodByMonthMap.set(key, existing);
  }
  const moodByMonth = [...moodByMonthMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, { month, sum, count }]) => ({ month, avg: sum / count, count }));

  // --- Card 6: Journal depth ---
  const totalJournalEntries = journalEntries.length;
  const totalWordsWritten = journalEntries.reduce((acc, e) => {
    const mainWords = (e.content || '').split(/\s+/).filter(Boolean).length;
    const questionWords = (e.questionResponses ?? []).reduce(
      (sum, qr) => sum + (qr.response || '').split(/\s+/).filter(Boolean).length,
      0,
    );
    return acc + mainWords + questionWords;
  }, 0);

  const journalByMonth = new Map<string, number>();
  for (const e of journalEntries) {
    const month = getMonthKey(e.createdAt);
    journalByMonth.set(month, (journalByMonth.get(month) ?? 0) + 1);
  }
  let mostReflectiveMonth: string | null = null;
  let mostReflectiveMonthCount = 0;
  for (const [month, count] of journalByMonth.entries()) {
    if (count > mostReflectiveMonthCount) {
      mostReflectiveMonth = month;
      mostReflectiveMonthCount = count;
    }
  }

  // --- Theme identity ---
  const themeCounts = new Map<ThemeCategory, number>();
  for (const d of devotionals) {
    if (d.themeCategory) {
      themeCounts.set(d.themeCategory, (themeCounts.get(d.themeCategory) ?? 0) + 1);
    }
  }
  const themeBreakdown = Array.from(themeCounts.entries())
    .map(([theme, count]) => ({
      theme,
      name: THEME_CATEGORIES.find((t) => t.id === theme)?.name ?? theme,
      count,
    }))
    .sort((a, b) => b.count - a.count);

  const topTheme = themeBreakdown[0]?.theme ?? null;
  const topThemeName = themeBreakdown[0]?.name ?? null;
  const topThemeCount = themeBreakdown[0]?.count ?? 0;
  const themesExplored = themeCounts.size;

  // --- Archetype ---
  const { archetype: spiritualArchetype, name: archetypeName, description: archetypeDescription } = computeArchetype({
    themesExplored,
    themeBreakdown: themeBreakdown.map((t) => ({ theme: t.theme, count: t.count })),
    longestStreak,
    totalJournalEntries,
    uniqueBooks,
    totalDaysRead,
    completedSeries,
    totalSeries,
    totalCheckIns,
    totalWordsWritten,
    mostActiveWeekdayIndex,
  });

  // --- Transformation narrative ---
  const transformationNarrative = computeTransformationNarrative(devotionals);

  // Has enough data to show recap
  const hasEnoughData = totalDaysRead >= 1;

  return {
    firstDevotionalDate,
    totalDaysRead,
    totalSeries,
    completedSeries,
    spiritualArchetype,
    archetypeName,
    archetypeDescription,
    uniqueScriptures,
    topBook,
    topBookCount,
    bookBreakdown,
    totalCheckIns,
    moodByMonth,
    totalJournalEntries,
    totalWordsWritten,
    mostReflectiveMonth,
    mostReflectiveMonthCount,
    currentStreak,
    longestStreak,
    topTheme,
    topThemeName,
    topThemeCount,
    themesExplored,
    themeBreakdown,
    mostActiveWeekday,
    mostActiveWeekdayCount,
    transformationNarrative,
    hasEnoughData,
  };
}

/** The recap's pages, in order. The numbers index the page styles in app/unfolded.tsx. */
export const RECAP_PAGE = {
  hook: 0,
  days: 1,
  archetype: 2,
  scripture: 3,
  heart: 4,
  journal: 5,
  streak: 6,
  closing: 7,
} as const;

/** Leaves out every page that would have nothing of the reader's own to show. */
export function recapPages(data: RecapData): number[] {
  const pages: number[] = [RECAP_PAGE.hook];
  if (data.totalDaysRead > 0) pages.push(RECAP_PAGE.days);
  if (data.totalDaysRead >= 3) pages.push(RECAP_PAGE.archetype);
  if (data.uniqueScriptures > 0) pages.push(RECAP_PAGE.scripture);
  if (data.totalCheckIns > 0) pages.push(RECAP_PAGE.heart);
  if (data.totalJournalEntries > 0) pages.push(RECAP_PAGE.journal);
  if (data.longestStreak > 1) pages.push(RECAP_PAGE.streak);
  pages.push(RECAP_PAGE.closing);
  return pages;
}

/** Days read before You offers the recap: with fewer there is little to look back on. */
const RECAP_OFFER_DAYS = 7;

/** The recap row's second line on You, or null while it is too early to offer it. */
export function recapOffer(devotionals: Pick<Devotional, 'days'>[]): string | null {
  const read = devotionals.reduce((sum, d) => sum + (d.days ?? []).filter((day) => day.isRead).length, 0);
  return read >= RECAP_OFFER_DAYS ? `${read} days so far` : null;
}
