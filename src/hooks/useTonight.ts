import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import type { Evening } from '@/lib/evening-input';
import { eveningVerse, eveningWords } from '@/lib/evening-words';
import { localDayKey } from '@/lib/home-devotional-state';

/**
 * The evening someone is in, with its words and its verse. It is held as the
 * day was when it began (`begins`): a sync, or a reading or a check-in on
 * another phone, doesn't change it under someone who is praying. Coming back
 * to the page looks at the day again. The words come without a connection too,
 * then from the phone itself.
 */
export function useTonight({ evening: live, begins, visit, openedAt }: {
  evening: Evening;
  begins: boolean;
  /** Which evening the page was opened for. */
  visit: string;
  openedAt: Date;
}) {
  const [held, setHeld] = useState<{ visit: string; evening: Evening } | null>(null);
  useFocusEffect(useCallback(() => setHeld(null), []));
  const mine = held?.visit === visit ? held.evening : null;
  if (begins && !mine) setHeld({ visit, evening: live });
  const evening = mine ?? live;
  const { asks, day } = evening;
  // `gcTime`: Psalms that stood in for a prayer give way to it the next time.
  const kept = { enabled: mine !== null && asks !== null, networkMode: 'always', staleTime: Infinity, gcTime: 0 } as const;
  const words = useQuery({
    queryKey: ['evening-words', asks, localDayKey(openedAt)],
    queryFn: () => eveningWords(asks!.input, asks!.context, openedAt, asks!.openPrayer),
    ...kept,
  });
  const verse = useQuery({
    queryKey: ['evening-verse', day?.eveningScriptureRef],
    queryFn: () => eveningVerse(day?.eveningScriptureRef),
    ...kept,
  });
  return { evening, begun: mine !== null, words: words.data, loading: words.isLoading, verse: verse.data, verseLoading: verse.isLoading };
}
