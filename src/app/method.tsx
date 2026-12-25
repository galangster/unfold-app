import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useReducedMotion } from 'react-native-reanimated';
import { MethodReader } from '@/components/methods/MethodReader';
import { MissingContent } from '@/components/MissingContent';
import { useIdleKeepAwake } from '@/hooks/useIdleKeepAwake';
import { useMethodExperience } from '@/hooks/useMethodExperience';
import { selectRenderableDevotionalDay } from '@/lib/devotional-canonical-days';
import { dismissOr } from '@/lib/navigation';
import { isQaToolsEnabled } from '@/lib/qa-tools';
import { parsePositiveInteger } from '@/lib/reveal-params';
import { useUnfoldStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';

const KEEP_AWAKE_TAG = 'unfold-method';
/** The screen stays awake this long after the last touch, then may sleep. */
const KEEP_AWAKE_MS = 15 * 60 * 1000;

/**
 * The day's passage through its study method, full screen. It opens from the
 * reading, which stays where it was underneath. Test builds only for now.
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
  const { experience, checking } = useMethodExperience(day, isQaToolsEnabled());
  const close = useCallback(() => dismissOr(router, '/(tabs)/(today)'), [router]);

  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]} onTouchStart={restartKeepAwake} onAccessibilityEscape={close} testID="method-screen">
      {/* A sideways drag belongs to the page here, not to going back. */}
      <Stack.Screen options={{ animation: reducedMotion ? 'none' : 'fade', gestureEnabled: false }} />
      {day && experience ? (
        <MethodReader experience={experience} reference={day.scriptureReference} onClose={close} />
      ) : checking ? null : (
        <MissingContent title="This page isn’t here" actionLabel="Back" onAction={close} testID="method-missing" />
      )}
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
