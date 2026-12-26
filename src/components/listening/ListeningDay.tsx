import { useCallback, useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';
import { useListeningChoices, VOICES, type VoiceId } from '@/lib/listening/choices';
import { leaveListening, useListening } from '@/lib/listening/player';
import { heardNow, keptRecording, nameOf, NotHeard, recordingOf, useMaking, type WhyNot } from '@/lib/listening/recordings';
import { isSameDay, type HeardDay, type Recording } from '@/lib/listening/source';
import { useUnfoldStore, type DevotionalDay } from '@/lib/store';
import { ListeningScreen } from './ListeningScreen';
import { ListeningWait } from './ListeningWait';

/** How long it says that a voice can't read, before the time is there again (ms). */
const TOLD = 8000;

const nameOfVoice = (voice: VoiceId): string => VOICES.find(({ id }) => id === voice)!.name;

/**
 * A day, heard in the reader's voice. The first time, it waits for the voice.
 * When another voice is chosen, the first reads on until that one is ready.
 */
export function ListeningDay({ heard, day, onClose }: { heard: HeardDay; day: DevotionalDay; onClose: () => void }) {
  const voice = useListeningChoices((kept) => kept.voice);
  const translation = useUnfoldStore((s) => s.bibleReaderSettings.translation);
  const what = useMemo(() => ({ heard, day, voice, translation }), [day, heard, translation, voice]);
  const name = useMemo(() => nameOf(what), [what]);
  const share = useMaking((making) => making[name] ?? 0);
  const [recording, setRecording] = useState<Recording | null>(() => {
    const { recording: now, status } = useListening.getState();
    return keptRecording(what) ?? (status !== 'idle' && now && isSameDay(now.day, heard) ? now : null);
  });
  const [waited, setWaited] = useState(false);
  const [failed, setFailed] = useState<{ why: WhyNot; voice: VoiceId; told: boolean } | null>(null);
  const [tries, setTries] = useState(0);
  const has = recording?.id === name;

  useEffect(() => {
    if (has) {
      heardNow(what);
      // Once another voice is asked for, nothing has failed yet.
      return () => setFailed(null);
    }
    let gone = false;
    recordingOf(what).then(
      (made) => {
        if (gone) return;
        setFailed(null);
        setWaited(true);
        setRecording(made);
      },
      (error: unknown) => {
        if (gone) return;
        setFailed({ why: error instanceof NotHeard ? error.why : 'away', voice, told: false });
        // The voice that is reading goes on being the chosen one.
        if (recording?.voice) useListeningChoices.setState({ voice: recording.voice });
      },
    );
    return () => { gone = true; };
    // `name` stands for everything in `what` that is said.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [has, name, tries]);

  const waits = recording === null;
  useEffect(() => {
    // Another day that is still being heard makes room for this one.
    if (waits) leaveListening();
  }, [waits]);

  useEffect(() => {
    if (waits || !failed || failed.told) return;
    const over = setTimeout(() => setFailed({ ...failed, told: true }), TOLD);
    return () => clearTimeout(over);
  }, [failed, waits]);

  const note = failed
    ? failed.told ? undefined : `${nameOfVoice(failed.voice)} can’t read right now`
    : has ? undefined : `${nameOfVoice(voice)} is getting ready`;
  useEffect(() => {
    // Android reads the live region.
    if (note && !waits && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(note);
  }, [note, waits]);

  const retry = useCallback(() => { setFailed(null); setTries((so) => so + 1); }, []);
  if (!recording) return <ListeningWait title={day.title} voice={nameOfVoice(voice)} share={share} why={failed?.why ?? null} onRetry={retry} onClose={onClose} />;
  return <ListeningScreen key={recording.id} recording={recording} waited={waited} note={note} onClose={onClose} />;
}
