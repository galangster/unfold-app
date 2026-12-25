/** The sound of the year: it follows the day at the top, and comes back after another app took it away. */
import { startYearSound } from '../year-sounds';
import { dayNumber, yearDay } from '../church-year';

const mockMade: { over: boolean; bed: jest.Mock; strike: jest.Mock; stop: jest.Mock; first?: number }[] = [];
jest.mock('@/lib/scene-sound', () => ({
  startSceneSound: ({ first }: { first?: number }) => {
    const made = { over: false, bed: jest.fn(), strike: jest.fn(), stop: jest.fn(), first };
    mockMade.push(made);
    return made;
  },
}));
jest.mock('@/lib/mmkv-storage', () => ({ mmkvStorage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined } }));

const day = (month: number, date: number) => yearDay(dayNumber(2027, month, date), { keep: 'every', easter: 'western' });
beforeEach(() => { mockMade.length = 0; });

it('is as full as the day is high, from the first one on', () => {
  const sound = startYearSound(1);
  const [quiet, full] = mockMade[0].bed.mock.calls[0];
  expect(quiet).toBeCloseTo(0.2);
  expect(full).toBeCloseTo(0.8);
  sound.day(day(8, 3));
  expect(mockMade[0].bed.mock.calls[1][1]).toBeLessThan(0.2);
  expect(mockMade[0].strike).not.toHaveBeenCalled();
  sound.day(day(3, 28));
  expect(mockMade[0].strike).toHaveBeenCalledTimes(1);
});

it('starts again after it was taken away, but never once the page has gone', () => {
  const sound = startYearSound(0.2);
  mockMade[0].over = true;
  sound.day(day(8, 3));
  expect(mockMade).toHaveLength(1);
  sound.near();
  expect(mockMade).toHaveLength(2);
  expect(mockMade[1].first).toEqual(expect.anything());
  sound.stop();
  mockMade[1].over = true;
  sound.far();
  expect(mockMade).toHaveLength(2);
});
