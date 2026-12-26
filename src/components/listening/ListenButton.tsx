import { useEffect, useMemo } from 'react';
import { StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { SpeakerHighIcon } from '@/components/icons';
import { Button } from '@/components/ui/Button';
import { Spacing } from '@/constants/spacing';
import { Touch } from '@/lib/haptics';
import { useListeningChoices } from '@/lib/listening/choices';
import { useListening } from '@/lib/listening/player';
import { nameOf, recordingOf } from '@/lib/listening/recordings';
import { isSameDay, useListeningOpen } from '@/lib/listening/source';
import { minutesToHear } from '@/lib/listening/spoken';
import { useUnfoldStore, type DevotionalDay } from '@/lib/store';

/** Someone who has listened this lately finds a day ready when they open it (ms). */
const LATELY = 14 * 24 * 60 * 60 * 1000;
/** A day that is only passed on the way to another isn't made (ms). */
const STAYS = 3000;

/** Opens the day to be heard. It says how long that takes, or that it is being heard. */
export function ListenButton({ devotionalId, day }: { devotionalId: string; day: DevotionalDay }) {
  const router = useRouter();
  const open = useListeningOpen();
  const { voice, pace, heardAt } = useListeningChoices();
  const translation = useUnfoldStore((s) => s.bibleReaderSettings.translation);
  const heard = useMemo(() => ({ devotionalId, dayNumber: day.dayNumber }), [day.dayNumber, devotionalId]);
  const goesOn = useListening(({ recording, status }) => isSameDay(recording?.day, heard) && status !== 'ended');
  const minutes = useMemo(() => minutesToHear(day, pace), [day, pace]);
  const what = useMemo(() => ({ heard, day, voice, translation }), [day, heard, translation, voice]);
  const name = useMemo(() => nameOf(what), [what]);

  const expected = open && heardAt !== null && !day.isRead;
  useEffect(() => {
    if (!expected || Date.now() - heardAt > LATELY) return;
    // Whoever opens it says why it isn't there.
    const soon = setTimeout(() => { recordingOf(what).catch(() => {}); }, STAYS);
    return () => clearTimeout(soon);
    // `name` stands for everything in `what` that is said.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expected, name]);

  if (!open) return null;
  return (
    <Button
      variant="soft"
      size="md"
      shape="pill"
      haptic={false}
      icon={<SpeakerHighIcon />}
      label={goesOn ? 'Go on listening' : `Listen, ${minutes} min`}
      accessibilityLabel={goesOn ? 'Go on listening to this day' : `Listen to this day, about ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`}
      onPress={() => {
        Touch.tap();
        router.push({ pathname: '/listen', params: { devotionalId, dayNumber: String(day.dayNumber) } });
      }}
      testID="reading-listen"
      style={styles.button}
    />
  );
}

const styles = StyleSheet.create({
  button: { alignSelf: 'flex-start', marginBottom: Spacing['5'] },
});
