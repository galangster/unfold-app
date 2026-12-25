import type { BookTodayPage } from './book-of-seasons';

export function bookDayCaption(page: BookTodayPage): string {
  return page.totalDays > 0 ? `Day ${page.dayNumber} of ${page.totalDays}` : 'Your next reading';
}

const BOOK_PLACE_LINES: Record<BookTodayPage['eyebrow'], string | undefined> = {
  today: undefined,
  'today-complete': 'Tomorrow',
  // A paused series will not prepare the next page, so it promises nothing.
  'next-not-prepared': undefined,
  'series-complete': 'You can return to any page.',
  preparing: 'Writing',
  'not-prepared': 'This day wasn’t written',
};

export function bookPlaceLine(page: BookTodayPage): string | undefined {
  return BOOK_PLACE_LINES[page.eyebrow];
}

export function bookActionLabel(action: BookTodayPage['action']): string | null {
  if (action === 'continue') return 'Continue';
  if (action === 'read-again') return 'Read again';
  return null;
}
