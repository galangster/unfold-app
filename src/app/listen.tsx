import { useCallback, useEffect, useMemo, useState } from 'react';
import { Redirect, Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useReducedMotion } from 'react-native-reanimated';
import { ListeningDay } from '@/components/listening/ListeningDay';
import { ListeningScreen } from '@/components/listening/ListeningScreen';
import { leaveListening, useListening } from '@/lib/listening/player';
import { isListeningOpen, isSameDay, sampleRecording, type HeardDay } from '@/lib/listening/source';
import { dismissOr } from '@/lib/navigation';
import { isQaToolsEnabled } from '@/lib/qa-tools';
import { useUnfoldStore } from '@/lib/store';

const HOME = '/(tabs)/(today)';

/** A reading aloud, full screen. Closing it leaves the voice going, with a bar to come back by, which names no day. */
export default function ListenScreen() {
  const router = useRouter();
  const reducedMotion = useReducedMotion();
  const { devotionalId, dayNumber } = useLocalSearchParams<{ devotionalId?: string; dayNumber?: string }>();
  // What is being heard may end while this is open, so it is asked once.
  const [now] = useState(() => useListening.getState().recording);
  const heard = useMemo<HeardDay | null>(
    () => (devotionalId && dayNumber ? { devotionalId, dayNumber: Number(dayNumber) } : now?.day ?? null),
    [dayNumber, devotionalId, now],
  );
  const day = useUnfoldStore((s) => (heard ? s.devotionals.find(({ id }) => id === heard.devotionalId)?.days.find((one) => one.dayNumber === heard.dayNumber) : undefined));
  const close = useCallback(() => dismissOr(router, HOME), [router]);
  // Its series is gone, and the bar has nowhere to lead.
  const gone = !!heard && !day && isSameDay(now?.day, heard);
  useEffect(() => { if (gone) leaveListening(); }, [gone]);
  const samples = !heard && isQaToolsEnabled();
  // Closed while somebody listens, it stays open for what they hear.
  if (!(isListeningOpen() || isSameDay(now?.day, heard ?? undefined)) || !(day || samples)) return <Redirect href={HOME} />;
  return (
    <>
      <Stack.Screen options={{ animation: reducedMotion ? 'none' : 'fade' }} />
      {heard && day ? <ListeningDay heard={heard} day={day} onClose={close} /> : <Sample onClose={close} />}
    </>
  );
}

/** The one reading that is in the app, for test builds. */
function Sample({ onClose }: { onClose: () => void }) {
  const [recording] = useState(sampleRecording);
  return <ListeningScreen recording={recording} onClose={onClose} />;
}
