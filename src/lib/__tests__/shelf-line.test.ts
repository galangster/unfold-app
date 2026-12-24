import { shelfLine } from '../shelf-line';
import type { DevotionalDay, Highlight } from '../store';
import { copyVariationAt } from '../variation-bag';

const at = (date: number, hour = 9) => new Date(2026, 11, date, hour);
const on = (date: number, hour?: number) => copyVariationAt('reader', at(date, hour));
const day = (dayNumber: number, over: Partial<DevotionalDay> = {}) => ({
  dayNumber, title: `Title ${dayNumber}`, quotableLine: `Line ${dayNumber}`, isRead: true, readAt: at(dayNumber).toISOString(), ...over,
}) as DevotionalDay;
const mark = (dayNumber: number, highlightedText: string, over: Partial<Highlight> = {}) => ({
  id: `h${dayNumber}`, devotionalId: 'b', dayNumber, highlightedText, createdAt: at(dayNumber).toISOString(), ...over,
}) as Highlight;
const book = { id: 'b', days: [day(1), day(2), day(3), day(4, { isRead: false, readAt: undefined })] };
const month = Array.from({ length: 20 }, (_, i) => i + 10);

describe('shelfLine', () => {
  it('stays for the day, and gets round to every day that was read and no other', () => {
    for (const date of month) expect(shelfLine(book, [], on(date, 0))).toEqual(shelfLine(book, [], on(date, 23)));
    expect(new Set(month.map((date) => shelfLine(book, [], on(date))?.dayNumber))).toEqual(new Set([1, 2, 3]));
  });

  it('does not change when a day is finished or a line is marked', () => {
    for (const date of month) {
      const readNow = { ...book, days: [...book.days.slice(0, 3), day(4, { readAt: at(date).toISOString() })] };
      expect(shelfLine(readNow, [], on(date, 20))).toEqual(shelfLine(book, [], on(date)));
      const marks = [mark(1, 'One'), mark(2, 'Two'), mark(3, 'Three')];
      expect(shelfLine(book, [...marks, mark(2, 'New', { id: 'new', createdAt: at(date).toISOString() })], on(date, 20)))
        .toEqual(shelfLine(book, marks, on(date)));
    }
  });

  it('never shows the same line two days running while the book is being read', () => {
    for (let reader = 0; reader < 60; reader++) {
      let last: string | undefined;
      for (let count = 2; count <= 14; count++) {
        // One reading a day: this morning the book holds the days before today.
        const read = { id: 'b', days: Array.from({ length: count }, (_, i) => day(i + 1)) };
        const text = shelfLine(read, [], copyVariationAt(`reader-${reader}`, at(count + 1)))?.text;
        expect(text).not.toBe(last);
        last = text;
      }
    }
  });

  it('puts what the reader marked in this book first, and opens at it', () => {
    const marks = [mark(1, ' Held\n fast '), mark(2, 'Elsewhere', { devotionalId: 'other' }), mark(9, 'A day not on this phone')];
    for (const date of month) {
      expect(shelfLine(book, marks, on(date))).toEqual({ text: 'Held fast', dayNumber: 1, dayTitle: 'Title 1', highlightId: 'h1' });
    }
  });

  it('shows the words without the quote marks they were stored in', () => {
    expect(shelfLine({ id: 'b', days: [day(1, { quotableLine: '“Be still.”' })] }, [], on(10))?.text).toBe('Be still.');
  });

  it('has nothing to say about a book with nothing read', () => {
    expect(shelfLine({ id: 'b', days: [day(1, { isRead: false })] }, [], on(10))).toBeNull();
    expect(shelfLine({ id: 'b', days: [] }, [], on(10))).toBeNull();
  });
});
