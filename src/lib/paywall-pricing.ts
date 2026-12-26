/** The amount in a store's price, such as "1.299,99" in "1.299,99 €". */
const AMOUNT = /\d(?:[\d.,'’\s]*\d)?/;
const DECIMALS = /[.,](\d{1,3})$/;

/**
 * One per-month equivalent for the yearly plan, shared by every paywall
 * (de-slop Top10 #5: $5.00/mo vs $4.99/mo for the same product).
 *
 * Truncates to the smallest unit — matches Apple's own App Store
 * yearly-as-monthly presentation ($59.99/yr → $4.99/mo) and never overstates
 * the price. Integer math avoids float-floor penny errors (119.88/12 must be
 * 9.99, but naive Math.floor((raw/12)*100)/100 gives 9.98 in binary float).
 * It is written as the store wrote the yearly price: the symbol on the same
 * side, the same separators, and no decimals where the currency has none —
 * never hardcode '$' around a raw number (FAP-UI-2).
 */
export function getPerMonthEquivalent(yearlyRaw: number, yearlyPriceString: string): string {
  const amount = AMOUNT.exec(yearlyPriceString)?.[0];
  // No real package price yet (offerings loading or failed) — return empty so
  // callers render nothing instead of a fabricated "$0.00/mo" (3.1.2c risk).
  if (yearlyRaw <= 0 || !amount) return '';

  // "5.000" is five thousand in one currency and five with three decimals in
  // another, so the ending counts as decimals only if it then says the price.
  const ending = DECIMALS.exec(amount);
  const places = ending && Number(amount.replace(/\D/g, '')) === Math.round(yearlyRaw * 10 ** ending[1].length)
    ? ending[1].length
    : 0;
  const whole = places > 0 ? amount.slice(0, -places - 1) : amount;
  const group = /\D/.exec(whole)?.[0] ?? '';

  const perMonth = Math.floor(Math.round(yearlyRaw * 10 ** places) / 12);
  const digits = String(perMonth).padStart(places + 1, '0');
  const units = digits.slice(0, digits.length - places).replace(/\B(?=(\d{3})+$)/g, group);
  const monthly = places > 0 ? `${units}${amount[amount.length - places - 1]}${digits.slice(-places)}` : units;
  return yearlyPriceString.replace(amount, () => monthly).trim();
}
