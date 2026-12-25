import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { ArrowBendUpLeftIcon } from '@/components/icons';
import { Button } from '@/components/ui/Button';
import { FloatingBar } from '@/components/ui/FloatingBar';
import { Layer, Measure, Page, Size, Spacing } from '@/constants/spacing';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useFloatingPlace } from '@/hooks/useFloatingPlace';
import { Arrive, Leave } from '@/lib/arrive';

/** The way back to the verse the reader left for a linked passage. It leaves with the reader's bars and returns with them. */
export function WayBack({ reference, away, isAway, raised, inPage, onBack, onClose }: {
  /** "John 3:16" */
  reference: string;
  /** 0 with the reader's bars in place, 1 once they have left. */
  away: SharedValue<number>;
  isAway: boolean;
  /** The way back to a devotional stands at the foot of the page already. */
  raised: boolean;
  /** Something stands beside the page, so the middle of the window is not the middle of the page. */
  inPage: boolean;
  onBack: () => void;
  onClose: () => void;
}) {
  const { bottom } = useFloatingPlace();
  const { entering, exiting } = useAccessibleAnimation();
  const leaving = useAnimatedStyle(() => ({ opacity: 1 - away.value, transform: [{ translateY: away.value * Spacing['4'] }] }));
  const bar = (
    <FloatingBar testID="bible-way-back" placed={inPage} onClose={onClose} closeLabel="Stay here">
      <Button variant="soft" size="md" shape="pill" haptic={false} icon={<ArrowBendUpLeftIcon />} label={`Back to ${reference}`} onPress={onBack} />
    </FloatingBar>
  );
  return (
    <Animated.View pointerEvents={isAway ? 'none' : 'box-none'} style={[styles.page, leaving]}>
      <Animated.View entering={entering(Arrive.rise())} exiting={exiting(Leave.drop())} pointerEvents="box-none" style={[styles.page, raised && styles.raised]}>
        {inPage ? <View pointerEvents="box-none" style={[styles.inPage, { bottom }]}><View style={styles.bar}>{bar}</View></View> : bar}
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  page: { ...StyleSheet.absoluteFill, zIndex: Layer.float },
  inPage: { position: 'absolute', left: Page.gutter, right: Page.gutter, alignItems: 'center' },
  bar: { width: '100%', maxWidth: Measure.dock },
  raised: { bottom: Size.rowLarge + Spacing['2'] },
});
