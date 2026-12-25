import { useCallback, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useReducedMotion } from 'react-native-reanimated';
import { MethodReader } from '@/components/methods/MethodReader';
import { MissingContent } from '@/components/MissingContent';
import { useIdleKeepAwake } from '@/hooks/useIdleKeepAwake';
import { useMethodExperience } from '@/hooks/useMethodExperience';
import { selectRenderableDevotionalDay } from '@/lib/devotional-canonical-days';
import { SOAP_FIELDS } from '@/lib/journal-entry-state';
import { placePiece } from '@/lib/journal-piece';
import { dismissOr } from '@/lib/navigation';
import { parsePositiveInteger } from '@/lib/reveal-params';
import { useUnfoldStore, type SoapResponses } from '@/lib/store';
import { useTheme } from '@/lib/theme';

const KEEP_AWAKE_TAG = 'unfold-method';
/** The screen stays awake this long after the last touch, then may sleep. */
const KEEP_AWAKE_MS = 15 * 60 * 1000;

/**
 * The day's passage through its study method, full screen. It opens from the
 * reading, which stays where it was underneath.
 */
export default function MethodScreen() {
  const restartKeepAwake = useIdleKeepAwake({ tag: KEEP_AWAKE_TAG, forMs: KEEP_AWAKE_MS });
  const router = useRouter();
  const params = useLocalSearchParams<{ devotionalId?: string; dayNumber?: string }>();
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const devotional = useUnfoldStore((s) => s.devotionals.find((d) => d.id === params.devotionalId));
  const found = selectRenderableDevotionalDay(devotional, parsePositiveInteger(params.dayNumber) ?? 0);
  const day = found.status === 'ready' ? found.day : undefined;
  const { experience, verses, checking } = useMethodExperience(day);
  const close = useCallback(() => dismissOr(router, '/(tabs)/(today)'), [router]);
  const devotionalId = devotional?.id;
  const dayNumber = day?.dayNumber;
  /** What this visit has put in each field, to be replaced as the writing goes on. */
  const mine = useRef<Partial<SoapResponses>>({});
  /**
   * The day has one journal page, so what is written here joins what is already
   * on it. It comes again after every change, and takes the place of what this
   * visit put there before. Words that came from another device meanwhile stay.
   */
  const keep = useCallback((page: SoapResponses) => {
    if (!devotionalId || !dayNumber) return;
    const { addJournalEntry, getJournalEntry, updateJournalMode, updateSoapResponse } = useUnfoldStore.getState();
    const written = getJournalEntry(devotionalId, dayNumber);
    const id = written?.id ?? addJournalEntry({ devotionalId, dayNumber, content: '', journalMode: 'soap' });
    if (written && !written.content?.trim()) updateJournalMode(id, 'soap');
    for (const field of SOAP_FIELDS) {
      const words = page[field].trim();
      const held = written?.soapResponses?.[field]?.trim() ?? '';
      const placed = placePiece(held, mine.current[field] ?? '', words);
      mine.current[field] = placed.mine;
      if (placed.field !== held) updateSoapResponse(id, field, placed.field);
    }
  }, [dayNumber, devotionalId]);

  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]} onTouchStart={restartKeepAwake} onAccessibilityEscape={close} testID="method-screen">
      {/* A sideways drag belongs to the page here, not to going back. */}
      <Stack.Screen options={{ animation: reducedMotion ? 'none' : 'fade', gestureEnabled: false }} />
      {day && experience ? (
        <MethodReader experience={experience} reference={day.scriptureReference} verses={verses} onClose={close} onKeep={keep} />
      ) : checking ? null : (
        <MissingContent title="This page isn’t here" actionLabel="Back" onAction={close} testID="method-missing" />
      )}
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
