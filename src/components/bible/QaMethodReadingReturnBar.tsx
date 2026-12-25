import { useRouter } from 'expo-router';
import { Button } from '@/components/ui/Button';
import { FloatingBar } from '@/components/ui/FloatingBar';
import {
  clearQaMethodReadingReturn,
  useQaMethodReadingReturn,
} from '@/lib/qa-method-reading-return';
import { qaMethodReadingsHref } from '@/lib/qa-method-readings-route';

export function buildQaMethodReadingReturnNavigation(methodId: string) {
  return qaMethodReadingsHref(methodId);
}

export function QaMethodReadingReturnBar() {
  const router = useRouter();
  const context = useQaMethodReadingReturn();

  if (!context) return null;

  const handleContinue = () => {
    const navigation = buildQaMethodReadingReturnNavigation(context.methodId);
    clearQaMethodReadingReturn();
    router.navigate(navigation);
  };

  const handleClose = () => {
    clearQaMethodReadingReturn();
  };

  return (
    <FloatingBar
      testID="qa-method-reading-return-bar"
      onClose={handleClose}
      closeLabel="Dismiss return to sample"
      closeTestID="qa-method-reading-return-close"
    >
      <Button
        size="md"
        shape="pill"
        haptic={false}
        label="Return to sample"
        onPress={handleContinue}
        accessibilityLabel="Return to sample. Opens the sample reading."
        testID="qa-method-reading-return-continue"
      />
    </FloatingBar>
  );
}
