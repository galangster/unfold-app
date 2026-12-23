import { actReminderLine, previewActReminder } from '../act-reminder';
import { buildReaderContents } from '../reader-contents';
import { chooseEnding, chooseOneThing, hadHardDay, progressWeek, withoutAmen, type OneThingInput } from '../reading-ending';
import type { CheckIn, Devotional, DevotionalDay, JournalEntry } from '../store';

const now = new Date(2026, 11, 23, 9, 0);
const at = (daysAgo: number, hour = 8) => new Date(2026, 11, 23 - daysAgo, hour).toISOString();
const day = (dayNumber: number, over: Partial<DevotionalDay> = {}) => ({
  dayNumber, title: `Day ${dayNumber}`, scriptureReference: 'Psalm 27:14', scriptureText: '', bodyText: 'x', quotableLine: '',
  isRead: false, reflectionQuestions: ['First?', 'Second?'], act: 'Before lunch, write one line.', closingPrayer: 'Lord, stay.', ...over,
}) as DevotionalDay;
/** `history` runs from the newest finished day to the oldest. */
function reader(history: ('wrote' | 'did' | 'skipped' | '')[], over: Partial<OneThingInput> = {}): OneThingInput {
  const total = history.length;
  const today = day(total + 1);
  const days = history.map((what, index) => day(total - index, {
    isRead: true, readAt: at(index + 1), actOutcome: what === 'did' ? 'done' : what === 'skipped' ? 'skipped' : undefined,
  }));
  return {
    day: today, devotionalId: 'd', now, canWrite: true, checkIns: [],
    devotionals: [{ id: 'd', days: [...days, today] } as unknown as Devotional],
    journalEntries: history.flatMap((what, index) => (what === 'wrote'
      ? [{ id: `${index}`, devotionalId: 'd', dayNumber: total - index, content: '', questionResponses: [{ question: 'First?', response: 'Yes' }] } as unknown as JournalEntry]
      : [])),
    ...over,
  };
}
const mood = (moodLabel: string, createdAt: string) => ({ id: createdAt, moodLabel, mood: 1, createdAt, dayNumber: 1, devotionalId: 'd', timeOfDay: 'midday' }) as CheckIn;

describe('the one thing a reading ends with', () => {
  it('takes turns for the first three days', () => {
    expect([reader([]), reader(['']), reader(['', ''])].map(chooseOneThing)).toEqual(['question', 'act', 'question']);
  });

  it('asks someone who writes, and gives the act to someone who does', () => {
    expect(chooseOneThing(reader(['wrote', '', 'wrote', '', '']))).toBe('question');
    expect(chooseOneThing(reader(['', '', '', 'wrote', 'wrote']))).toBe('question');
    expect(chooseOneThing(reader(['did', '', '', 'wrote', '']))).toBe('act');
    expect(chooseOneThing(reader(['', 'wrote', '', '', '']))).toBe('act');
  });

  it('switches kind every three days while neither is used', () => {
    const idle = (n: number) => chooseOneThing(reader(Array.from({ length: n }, () => 'skipped' as const)));
    expect([3, 4, 5, 6, 7, 8, 9].map(idle)).toEqual(['act', 'act', 'act', 'question', 'question', 'question', 'act']);
  });

  it('does not change while the reader answers, or after the day is finished', () => {
    const input = reader(['', '']);
    const answered = { id: 'n', devotionalId: 'd', dayNumber: 3, content: 'Words', questionResponses: [] } as unknown as JournalEntry;
    expect(chooseOneThing({ ...input, journalEntries: [answered] })).toBe(chooseOneThing(input));
    const read = { ...input.day, isRead: true, readAt: at(0) };
    expect(chooseOneThing({ ...input, day: read, devotionals: [{ id: 'd', days: [day(1, { isRead: true, readAt: at(2) }), day(2, { isRead: true, readAt: at(1) }), read] } as unknown as Devotional] })).toBe('question');
  });

  it('uses what the day has, and never a field the reader cannot write in', () => {
    expect(chooseOneThing(reader([], { day: day(1, { act: undefined }) }))).toBe('question');
    expect(chooseOneThing(reader([''], { day: day(2, { reflectionQuestions: [] }) }))).toBe('act');
    expect(chooseOneThing(reader([], { canWrite: false }))).toBe('act');
    expect(chooseOneThing(reader([], { canWrite: false, day: day(1, { act: ' ' }) }))).toBe('none');
  });

  it('asks nothing on a hard day', () => {
    expect(chooseOneThing(reader(['wrote', 'wrote', 'wrote'], { checkIns: [mood('Struggling', at(1, 13))] }))).toBe('rest');
  });
});

describe('what this visit ends with', () => {
  const visit = { openedForAct: false, answered: false, questionsBeside: false };
  const hard = [mood('Low', at(0, 7))];
  const finished = (over: Partial<OneThingInput> = {}) => reader([], { day: day(1, { isRead: true, readAt: at(0) }), ...over });

  it('shows the act its reminder opened, on that day only', () => {
    expect(chooseEnding({ ...finished(), ...visit, openedForAct: true })).toBe('act');
    expect(chooseEnding({ ...reader(['did'], { checkIns: hard }), ...visit })).toBe('rest');
  });

  it('keeps an answer where the reader can change it', () => {
    expect(chooseEnding({ ...finished(), ...visit, answered: true })).toBe('question');
    expect(chooseEnding({ ...reader(['did']), ...visit, answered: true })).toBe('question');
    expect(chooseEnding({ ...finished(), ...visit, answered: true, questionsBeside: true })).toBe('none');
  });

  it('asks nothing new of a finished day, and keeps help there on a hard one', () => {
    expect(chooseEnding({ ...finished(), ...visit })).toBe('none');
    expect(chooseEnding({ ...finished({ checkIns: hard }), ...visit })).toBe('rest');
  });
});

describe('a hard day', () => {
  it('is the last mood given today or yesterday', () => {
    expect(hadHardDay([mood('Low', at(1, 13))], now)).toBe(true);
    expect(hadHardDay([mood('Anxious', at(2, 23))], now)).toBe(false);
    expect(hadHardDay([mood('Low', at(1, 13)), mood('Good', at(0, 8))], now)).toBe(false);
    expect(hadHardDay([], now)).toBe(false);
  });

  it('is not hidden by a finished wind-down, which names no mood', () => {
    expect(hadHardDay([mood('Low', at(1, 13)), mood('completed', at(1, 21))], now)).toBe(true);
  });
});

it('shows a week as a week, and a longer series seven days at a time', () => {
  const read = (...numbers: number[]) => numbers.map((dayNumber) => ({ dayNumber, isRead: true }));
  expect(progressWeek(3, 7, read(1, 2))).toEqual({ first: 1, done: [true, true, true, false, false, false, false] });
  expect(progressWeek(9, 10, read(8, 9))).toEqual({ first: 8, done: [true, true, false] });
  // Counts the days finished, not the place reached.
  expect(progressWeek(2, 4, read(3))).toEqual({ first: 1, done: [false, true, true, false] });
});

describe('when the act comes back', () => {
  const state = {
    devotionals: [{ id: 'd', days: [] } as unknown as Devotional], currentDevotionalId: 'd',
    user: { dailyReminderEnabled: true, reminderTime: '7:15 AM' }, middayCheckInTime: '12:30', eveningWindDownTime: '20:30',
  };
  it('names the time the reminder will fire', () => {
    expect(actReminderLine(previewActReminder(state, 'd', day(1), now)!, now)).toBe('It comes back at 12:30 PM, so you don’t have to remember.');
    expect(actReminderLine(previewActReminder(state, 'd', { dayNumber: 1, act: 'Tomorrow, call her.' }, now)!, now)).toBe('It comes back tomorrow at 7:15 AM, so you don’t have to remember.');
  });
  it('promises nothing when no reminder will come', () => {
    expect(previewActReminder({ ...state, user: { dailyReminderEnabled: false, reminderTime: '7:15 AM' } }, 'd', day(1), now)).toBeNull();
    expect(previewActReminder(state, 'another-series', day(1), now)).toBeNull();
    expect(previewActReminder(state, 'd', { dayNumber: 1 }, now)).toBeNull();
    // A later day finished today is the one the planner reminds about.
    const ahead = [{ id: 'd', days: [day(3, { isRead: true, readAt: at(0) })] } as unknown as Devotional];
    expect(previewActReminder({ ...state, devotionals: ahead }, 'd', day(2), now)).toBeNull();
  });
  it('moves on when the reader takes long enough to miss a time', () => {
    const line = (hour: number, minute: number) => {
      const then = new Date(2026, 11, 23, hour, minute);
      return actReminderLine(previewActReminder(state, 'd', { dayNumber: 1, act: 'Before bed, call her.', actSlot: 'evening' }, then)!, then);
    };
    expect(line(20, 10)).not.toBe(line(20, 20));
  });
});

it('lists only what the page still holds', () => {
  const sections = (...args: Parameters<typeof buildReaderContents>) => buildReaderContents(...args).map((row) => row.section);
  expect(sections(day(1), 'question')).toEqual(['scripture', 'devotional', 'reflection', 'prayer']);
  expect(sections(day(1), 'act')).toEqual(['scripture', 'devotional', 'act', 'prayer']);
  expect(sections(day(1), 'rest')).toEqual(['scripture', 'devotional', 'prayer']);
  expect(sections(day(1), 'none', true)).toEqual(['scripture', 'devotional', 'reflection', 'prayer']);
  expect(sections(day(1))).toEqual(['scripture', 'devotional', 'reflection', 'act', 'prayer']);
});

it('leaves the amen for the reader to say', () => {
  expect(withoutAmen('Stay with me. Amen.')).toBe('Stay with me.');
  expect(withoutAmen('In Jesus’ name, amen.')).toBe('In Jesus’ name.');
  expect(withoutAmen('Teach me to say amen to You.')).toBe('Teach me to say amen to You.');
  expect(withoutAmen('Amen.')).toBe('Amen.');
});
