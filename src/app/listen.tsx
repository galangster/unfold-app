import { useCallback, useState } from 'react';
import { Redirect, Stack, useRouter } from 'expo-router';
import { useReducedMotion } from 'react-native-reanimated';
import { ListeningScreen } from '@/components/listening/ListeningScreen';
import { isListeningOpen, sampleRecording } from '@/lib/listening/source';
import { dismissOr } from '@/lib/navigation';

const HOME = '/(tabs)/(today)';

/** A reading aloud, full screen. Closing it leaves the voice going, with a bar to come back by. */
export default function ListenScreen() {
  const router = useRouter();
  const reducedMotion = useReducedMotion();
  // The one recording there is until a voice has been chosen.
  const [recording] = useState(sampleRecording);
  const close = useCallback(() => dismissOr(router, HOME), [router]);
  if (!isListeningOpen()) return <Redirect href={HOME} />;
  return (
    <>
      <Stack.Screen options={{ animation: reducedMotion ? 'none' : 'fade' }} />
      <ListeningScreen recording={recording} onClose={close} />
    </>
  );
}
