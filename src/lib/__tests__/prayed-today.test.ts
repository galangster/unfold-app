const mockKept = new Map<string, string>();
jest.mock('@/lib/mmkv-storage', () => ({
  mmkvStorage: { getItem: (key: string) => mockKept.get(key) ?? null, setItem: (key: string, value: string) => { mockKept.set(key, value); }, removeItem: (key: string) => { mockKept.delete(key); } },
}));

type PrayedToday = typeof import('@/lib/prayed-today');
/** As the app finds it when it is opened again. */
const opened = (): PrayedToday => {
  jest.resetModules();
  return require('@/lib/prayed-today') as PrayedToday;
};
beforeEach(() => mockKept.clear());

it('remembers what was prayed until the day is over', () => {
  opened().markPrayed('p1', '2026-12-25');
  const later = opened();
  later.markPrayed('p2', '2026-12-25');
  expect(later.prayedOn('2026-12-25')).toEqual(['p1', 'p2']);
  expect(later.prayedOn('2026-12-26')).toEqual([]);
  later.markPrayed('p3', '2026-12-26');
  expect(opened().prayedOn('2026-12-26')).toEqual(['p3']);
});

it('is not undone by a tap from the day before that comes late', () => {
  const { markPrayed, prayedOn } = opened();
  markPrayed('p1', '2026-12-26');
  markPrayed('p2', '2026-12-25');
  expect(prayedOn('2026-12-26')).toEqual(['p1']);
});

it('tells an open page once, and hands it the same list until something changes', () => {
  const { markPrayed, onPrayed, prayedOn, forgetPrayed } = opened();
  const heard = jest.fn();
  const stop = onPrayed(heard);
  markPrayed('p1', '2026-12-25');
  markPrayed('p1', '2026-12-25');
  expect(heard).toHaveBeenCalledTimes(1);
  expect(prayedOn('2026-12-25')).toBe(prayedOn('2026-12-25'));
  expect(prayedOn('2026-12-24')).toBe(prayedOn('2026-12-24'));
  forgetPrayed();
  expect(prayedOn('2026-12-25')).toEqual([]);
  expect(mockKept.size).toBe(0);
  stop();
  markPrayed('p2', '2026-12-25');
  expect(heard).toHaveBeenCalledTimes(2);
});

it('starts over from a damaged record', () => {
  mockKept.set('@unfold_prayed_today', '{"day":3,"ids":"p1"}');
  const { markPrayed, prayedOn } = opened();
  expect(prayedOn('2026-12-25')).toEqual([]);
  markPrayed('p1', '2026-12-25');
  expect(prayedOn('2026-12-25')).toEqual(['p1']);
});
