import { clockAfter } from '../clock-after';

describe('clockAfter', () => {
  afterEach(() => jest.restoreAllMocks());

  it.each([[0, '2026-02-01T08:00:00.001Z'], [0.9999, '2026-02-01T08:00:01.000Z']])('stays within a second, random %d', (random, expected) => {
    jest.spyOn(Math, 'random').mockReturnValue(random);
    expect(clockAfter('2026-02-01T08:00:00.000Z')).toBe(expected);
  });

  it('gives two phones that follow one clock their own', () => {
    jest.spyOn(Math, 'random').mockReturnValueOnce(0.2).mockReturnValueOnce(0.7);
    expect(clockAfter('2026-02-01T08:00:00.000Z')).not.toBe(clockAfter('2026-02-01T08:00:00.000Z'));
  });

  it.each([undefined, '', 'not a date'])('knows no clock after %p', (clock) => expect(clockAfter(clock)).toBeUndefined());
});
