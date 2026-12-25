import { useEffect, useRef, useState } from 'react';
import NetInfo from '@react-native-community/netinfo';
import { usePremiumAccessPolicy } from '@/hooks/usePremiumAccessPolicy';
import { eveningOf } from '@/lib/evening-input';
import { eveningVerse } from '@/lib/evening-words';
import { generateExamen } from '@/lib/examen-service';
import { localCalendarYmd } from '@/lib/ritual-session';
import { useJournalLock } from '@/lib/journal-lock';
import { useUnfoldStore } from '@/lib/store';

/** Things settle for this long after a reading is finished or an afternoon check-in is saved (ms). */
const SETTLES = 4000;
/** What could not be written is asked for again after this long, not each time Today opens (ms). */
const AGAIN = 10 * 60 * 1000;

/**
 * Writes tonight's evening while there is still a signal: once the day's
 * reading is done, and again after an afternoon check-in. It is kept on the
 * phone, so the evening opens at once and works in a room without a signal.
 */
export function useEveningAhead(focused: boolean): void {
  const granted = usePremiumAccessPolicy() === 'granted';
  const wanted = useUnfoldStore((s) => s.eveningWindDownEnabled);
  const devotional = useUnfoldStore((s) => s.devotionals.find(({ id }) => id === s.currentDevotionalId));
  const checkIns = useUnfoldStore((s) => s.checkIns);
  const entries = useUnfoldStore((s) => s.journalEntries);
  const user = useUnfoldStore((s) => s.user);
  const doneOn = useUnfoldStore((s) => s.lastEveningCompletedDate);
  const journalLocks = useJournalLock((lock) => lock.enabled);
  const [online, setOnline] = useState(true);
  useEffect(() => NetInfo.addEventListener((network) => setOnline(network.isConnected !== false && network.isInternetReachable !== false)), []);

  const tried = useRef({ ahead: '', at: 0 });
  const now = new Date();
  const evening = granted && wanted && focused && online && doneOn !== localCalendarYmd(now)
    ? eveningOf({ devotional, checkIns, entries, user, journalLocks, now })
    : null;
  // Only what the words are written from starts it again, not every save of the store.
  const ahead = evening?.readiness === 'ready' && evening.asks ? JSON.stringify({ ...evening.asks, verse: evening.day?.eveningScriptureRef }) : null;
  useEffect(() => {
    if (!ahead) return;
    const timer = setTimeout(() => {
      if (tried.current.ahead === ahead && Date.now() - tried.current.at < AGAIN) return;
      tried.current = { ahead, at: Date.now() };
      const { input, context, verse } = JSON.parse(ahead);
      void generateExamen(input, context, new Date());
      void eveningVerse(verse);
    }, SETTLES);
    return () => clearTimeout(timer);
  }, [ahead]);
}
