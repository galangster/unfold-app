import { useRouter } from 'expo-router';
import { resolveStackRoute } from '@/lib/tab-stack-routes';
import { isScripturePracticeEnabled } from '@/lib/scripture-practice-feature';
import {
  resolvePracticeReturn,
  type PracticeReturn,
} from '@/lib/scripture-practice';
import { useUnfoldStore } from '@/lib/store';
import { Button } from '@/components/ui/Button';
import { FloatingBar } from '@/components/ui/FloatingBar';

export function buildPracticeReturnNavigation(context: PracticeReturn): {
  pathname: string;
  params: Record<string, string>;
} {
  const params: Record<string, string> = {
    devotionalId: context.target.devotionalId,
    dayNumber: String(context.target.dayNumber),
  };
  if (context.destination === 'practice') {
    params.practice = '1';
    params.practiceMethod = context.target.methodId;
  }
  return {
    pathname: resolveStackRoute(context.target.hostTab, 'reading'),
    params,
  };
}

/** Whether the way back is on screen, for what must stand above it. */
export function useDevotionalReturnShown(): boolean {
  return useUnfoldStore((s) => isScripturePracticeEnabled()
    && resolvePracticeReturn(s.scripturePracticeReturn, s.devotionals, s.currentDevotionalId) !== null);
}

export function DevotionalReturnBar() {
  const router = useRouter();
  const stored = useUnfoldStore((s) => s.scripturePracticeReturn);
  const devotionals = useUnfoldStore((s) => s.devotionals);
  const currentDevotionalId = useUnfoldStore((s) => s.currentDevotionalId);
  const setScripturePracticeReturn = useUnfoldStore((s) => s.setScripturePracticeReturn);

  if (!isScripturePracticeEnabled()) return null;

  const context = resolvePracticeReturn(stored, devotionals, currentDevotionalId);
  if (!context) return null;

  const label = context.destination === 'practice'
    ? 'Return to your practice'
    : 'Return to your devotional';

  const handleContinue = () => {
    const navigation = buildPracticeReturnNavigation(context);
    setScripturePracticeReturn(null);
    router.navigate(navigation);
  };

  const handleClose = () => {
    setScripturePracticeReturn(null);
  };

  return (
    <FloatingBar
      testID="devotional-return-bar"
      onClose={handleClose}
      closeLabel="Dismiss return to reading"
      closeTestID="devotional-return-close"
    >
      <Button
        size="md"
        shape="pill"
        haptic={false}
        label={label}
        onPress={handleContinue}
        accessibilityLabel={`${label}. Returns to the ${context.target.hostTab === '(study)' ? 'Devotional' : 'Today'} reader.`}
        testID="devotional-return-continue"
      />
    </FloatingBar>
  );
}
