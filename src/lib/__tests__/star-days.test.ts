import { starDay } from '../star-days';
import type { Devotional, DevotionalDay } from '../store';

const now = new Date('2026-12-24T18:00:00');
const day = (dayNumber: number, over: Partial<DevotionalDay> = {}) => ({
  id: `day-one-${dayNumber}`, dayNumber, title: `Title ${dayNumber}`, scriptureReference: `Psalm ${dayNumber}:1`, scriptureText: 'Words of the verse.',
  bodyText: 'A body that is long enough to be read. '.repeat(20), quotes: [], isRead: false, ...over,
}) as unknown as DevotionalDay;
const series = (days: DevotionalDay[], over: Partial<Devotional> = {}) => ({
  id: 'one', title: 'A series', totalDays: 4, currentDay: 2, createdAt: '2026-12-23T08:00:00', seriesStartDate: '2026-12-23T08:00:00', generationMode: 'progressive', days, ...over,
}) as unknown as Devotional;

it('says of every star what its day is and what can be done with it', () => {
  const one = series([day(1, { isRead: true, readAt: '2026-12-23T09:00:00' }), day(2), day(3)]);
  const says = [1, 2, 3, 4].map((number) => starDay(one, number, now));
  expect(says[0]).toEqual({ day: 1, title: 'Title 1', reference: 'Psalm 1:1', line: 'Read again', canOpen: true });
  expect(says[1]).toMatchObject({ day: 2, title: 'Title 2', line: 'Read', canOpen: true });
  expect(says[2]).toMatchObject({ day: 3, canOpen: false });
  expect(says[2].line).not.toBe('Read');
  expect(says[3].title).toBeUndefined();
  expect(says[3]).toMatchObject({ day: 4, canOpen: false });
});

it('says so when the day to read is not written yet', () => {
  const one = series([day(1, { isRead: true, readAt: '2026-12-23T09:00:00' })]);
  expect(starDay(one, 2, now)).toMatchObject({ day: 2, line: expect.not.stringMatching(/Coming soon|Read/) });
});
