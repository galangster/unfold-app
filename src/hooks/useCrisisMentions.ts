import { useEffect, useState } from 'react';
import { crisisMentions, type CrisisMentions } from '@/lib/crisis-words';

/** Text up to this length is quick to check on every keystroke. */
const CHECK_AT_ONCE = 280;
const PAUSE_MS = 400;

/**
 * What the reader's own words name, kept current while they type. The check
 * takes longer the longer the text, so past a short answer it waits for a
 * pause instead of holding up each keystroke.
 */
export function useCrisisMentions(text: string): CrisisMentions {
  const [checked, setChecked] = useState(() => ({ text, crisis: crisisMentions(text) }));
  const waits = text.length > CHECK_AT_ONCE;

  // Set while rendering, so a short answer never shows a stale card.
  let current = checked;
  if (!waits && checked.text !== text) {
    current = { text, crisis: crisisMentions(text) };
    setChecked(current);
  }

  useEffect(() => {
    if (!waits || checked.text === text) return;
    const timer = setTimeout(() => setChecked({ text, crisis: crisisMentions(text) }), PAUSE_MS);
    return () => clearTimeout(timer);
  }, [text, waits, checked.text]);

  return current.crisis;
}
