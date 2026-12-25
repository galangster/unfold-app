import { englishDate } from '../english-date';

describe('englishDate', () => {
  const dates = [new Date(2026, 0, 1), new Date(2026, 11, 25, 23, 59), new Date(0), new Date(NaN)];
  const styles: Parameters<typeof englishDate>[1][] = [
    { month: 'long', day: 'numeric' },
    { month: 'short', day: 'numeric', year: 'numeric' },
    { weekday: 'long' },
  ];

  it('says what toLocaleDateString says, the first time and after', () => {
    for (const _again of [1, 2]) {
      for (const date of dates) {
        for (const style of styles) expect(englishDate(date, style)).toBe(date.toLocaleDateString('en-US', style));
      }
    }
  });

  it('makes one formatter for a whole list', () => {
    const made = jest.spyOn(Intl, 'DateTimeFormat');
    for (let day = 1; day < 20; day++) englishDate(new Date(2026, 5, day), { month: 'narrow' });
    expect(made).toHaveBeenCalledTimes(1);
    made.mockRestore();
  });

  it('goes by the day the phone shows, whatever zone a kept formatter was made in', () => {
    const style = { month: 'long', day: 'numeric' } as const;
    englishDate(new Date(2026, 6, 14), style);
    // The 14th at 23:00 in UTC, while the phone already shows the 15th.
    const midnight = new Date(Date.UTC(2026, 0, 14, 23));
    jest.spyOn(midnight, 'getFullYear').mockReturnValue(2026);
    jest.spyOn(midnight, 'getMonth').mockReturnValue(0);
    jest.spyOn(midnight, 'getDate').mockReturnValue(15);
    expect(englishDate(midnight, style)).toBe('January 15');
  });
});
