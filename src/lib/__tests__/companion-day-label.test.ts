import { companionDayLabel } from '../companion-day-label';

const at = (month: number, day: number, hour = 12, year = 2026) =>
  new Date(year, month - 1, day, hour).getTime();
const NOW = at(12, 23, 9);

describe('companionDayLabel', () => {
  it('shows nothing for a conversation that is all from today', () => {
    expect(companionDayLabel(at(12, 23, 8), null, NOW)).toBeNull();
    expect(companionDayLabel(at(12, 23, 9), at(12, 23, 8), NOW)).toBeNull();
  });

  it('names the day a picked-up conversation started, then today', () => {
    expect(companionDayLabel(at(12, 22), null, NOW)).toBe('Yesterday');
    expect(companionDayLabel(at(12, 23, 8), at(12, 22), NOW)).toBe('Today');
  });

  it('splits on local midnight, not on 24 hours', () => {
    expect(companionDayLabel(at(12, 23, 0), at(12, 22, 23), NOW)).toBe('Today');
  });

  it('uses the weekday within a week and the date before that', () => {
    expect(companionDayLabel(at(12, 18), null, NOW)).toBe('Friday');
    expect(companionDayLabel(at(12, 2), null, NOW)).toBe('December 2');
    expect(companionDayLabel(at(12, 2, 12, 2025), null, NOW)).toBe('December 2, 2025');
  });
});
