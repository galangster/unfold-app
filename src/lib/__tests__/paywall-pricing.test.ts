import { getPerMonthEquivalent } from '@/lib/paywall-pricing';

describe('getPerMonthEquivalent', () => {
  it('truncates to the cent like the App Store yearly-as-monthly presentation', () => {
    // 59.99 / 12 = 4.99916… — must NOT round up to $5.00 (de-slop Top10 #5)
    expect(getPerMonthEquivalent(59.99, '$59.99')).toBe('$4.99');
  });

  it('avoids the float-floor penny bug via integer-cent math', () => {
    // 119.88 / 12 = 9.99 exactly; naive float floor yields 9.98
    expect(getPerMonthEquivalent(119.88, '$119.88')).toBe('$9.99');
  });

  it('handles exact divisions and zero cents', () => {
    expect(getPerMonthEquivalent(120, '$120.00')).toBe('$10.00');
    expect(getPerMonthEquivalent(60, '$60.00')).toBe('$5.00');
  });

  it('writes the amount as the store wrote the yearly price', () => {
    expect(getPerMonthEquivalent(49.99, '49,99 €')).toBe('4,16 €');
    expect(getPerMonthEquivalent(599.9, 'R$ 599,90')).toBe('R$ 49,99');
    expect(getPerMonthEquivalent(1299, '1\u202f299,00\u00a0kr')).toBe('108,25\u00a0kr');
    expect(getPerMonthEquivalent(24000, '₹24,000.00')).toBe('₹2,000.00');
    expect(getPerMonthEquivalent(59.99, '£59.99')).toBe('£4.99');
  });

  it('prints no decimals in a currency without them', () => {
    expect(getPerMonthEquivalent(9000, '¥9,000')).toBe('¥750');
    expect(getPerMonthEquivalent(88000, '₩88,000')).toBe('₩7,333');
    expect(getPerMonthEquivalent(899000, 'Rp 899.000')).toBe('Rp 74.916');
  });

  it('keeps three decimals where the currency has them', () => {
    expect(getPerMonthEquivalent(18, 'KWD 18.000')).toBe('KWD 1.500');
  });

  it('makes up no symbol or digits', () => {
    expect(getPerMonthEquivalent(59.99, '59.99')).toBe('4.99');
    expect(getPerMonthEquivalent(59.99, '٥٩٫٩٩ د.إ')).toBe('');
  });

  it('returns empty when offerings are missing instead of fabricating $0.00/mo', () => {
    // Offerings failed/loading: paywall.tsx passes raw 0 and an empty price
    // string. Rendering must show nothing, never a derived "$0.00/mo" (3.1.2c).
    expect(getPerMonthEquivalent(0, '')).toBe('');
    expect(getPerMonthEquivalent(0, '$59.99')).toBe('');
    expect(getPerMonthEquivalent(59.99, '   ')).toBe('');
  });
});
