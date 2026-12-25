/** Words a reader uses for a choice, and the choice they mean. */

const words = (text: string) => ` ${text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;

export function pick<T extends string>(text: string, choices: Record<T, readonly string[]>): T | null {
  const said = words(text);
  for (const value of Object.keys(choices) as T[]) {
    if (choices[value].some((word) => said.includes(` ${word} `))) return value;
  }
  return null;
}

/**
 * `usual` is the half of the day an hour on its own means.
 * "7", "7:30 pm", "noon", "in the evening" as the app stores a time: "7:30 PM".
 */
export function readTime(text: string, usual: 'AM' | 'PM' = 'AM'): string | null {
  const said = text.toLowerCase();
  if (/\bnoon\b|\bmidday\b/.test(said)) return '12:00 PM';
  if (/\bmidnight\b/.test(said)) return '12:00 AM';
  const match = said.match(/\b(\d{1,2})(?:[:.](\d{2}))?\s*(a\.?m\b|p\.?m\b|o'?clock\b)?/);
  if (!match) {
    if (/\bmornings?\b/.test(said)) return '8:00 AM';
    if (/\bevenings?\b/.test(said)) return '6:00 PM';
    if (/\bnights?\b|\bbedtime\b/.test(said)) return '9:00 PM';
    return null;
  }
  let hour = Number(match[1]);
  const minute = Number(match[2] ?? 0);
  if (hour > 23 || minute > 59) return null;
  const half = match[3]?.[0];
  const later = /\b(evening|night|afternoon|tonight)\b/.test(said);
  let isAfternoon = half === 'p' || (half !== 'a' && (later || usual === 'PM'));
  // Twelve at night is midnight.
  if (half !== 'a' && half !== 'p' && hour === 12 && /\bnight\b/.test(said)) return `12:${String(minute).padStart(2, '0')} AM`;
  if (hour > 12) {
    isAfternoon = true;
    hour -= 12;
  } else if (hour === 0) {
    isAfternoon = false;
    hour = 12;
  } else if (half !== 'a' && half !== 'p' && !later && hour === 12) {
    isAfternoon = true;
  }
  return `${hour}:${String(minute).padStart(2, '0')} ${isAfternoon ? 'PM' : 'AM'}`;
}

/** The first letter up, and one full stop's worth of tidiness, for words that get saved. */
export function tidy(text: string): string {
  const whole = text.trim();
  const inside = whole.replace(/^["“']+|["”']+$/g, '').trim();
  // Marks around a few of the words belong to them. Only a pair around all of them goes.
  const trimmed = /["“”]/.test(inside) ? whole : inside;
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}
