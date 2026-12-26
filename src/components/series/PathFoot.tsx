import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { KeyboardStickyView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/ui/Button';
import { Narrative } from '@/constants/animations';
import { Size, Spacing } from '@/constants/spacing';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Arrive, Leave } from '@/lib/arrive';
import { usePathFootLane } from './land-page';

/** How far up the page it reaches at the standard text size, without the safe area. */
export const PATH_FOOT = Size.action + Size.touch + Spacing[3] + Spacing[4];

/**
 * What stands at the foot of every page of the path: one main way on, and
 * quieter ones over or under it. It comes once the light is there, and
 * the main button never leaves between pages.
 * When its words change, the new ones come up over the old, which stay until
 * they are covered, so the gold never dims.
 */
export function PathFoot({ label, onPress, disabled, over, under, away = false, lane: given, onHeight }: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  over?: ReactNode;
  under?: ReactNode;
  /** Nothing can be done just now. */
  away?: boolean;
  /** Where it stands when the picture leaves it a side of the page. */
  lane?: ReturnType<typeof usePathFootLane>;
  /** How far up the page it reaches now: large text wraps the quieter ways onto two lines. */
  onHeight?: (height: number) => void;
}) {
  const insets = useSafeAreaInsets();
  const middle = usePathFootLane();
  const lane = given ?? middle;
  const { entering, exiting } = useAccessibleAnimation();
  return (
    <KeyboardStickyView offset={{ closed: 0, opened: insets.bottom }} style={styles.sticks} pointerEvents="box-none">
      <Animated.View onLayout={onHeight && (({ nativeEvent }) => onHeight(nativeEvent.layout.height))} entering={entering(Arrive.linger(Narrative.reveal))} exiting={exiting(Leave.quick())} pointerEvents="box-none" style={[styles.foot, lane, { paddingBottom: insets.bottom + Spacing[4] }]}>
        {over}
        <View style={styles.main}>
          {away ? null : (
            <Animated.View entering={entering(Arrive.page())} exiting={exiting(Leave.quick())}>
              <Animated.View key={label} entering={entering(Arrive.page())} exiting={exiting(Leave.covered())}>
                <Button lit size="hero" haptic={false} label={label} onPress={onPress} disabled={disabled} />
              </Animated.View>
            </Animated.View>
          )}
        </View>
        <View style={styles.under}>{under}</View>
      </Animated.View>
    </KeyboardStickyView>
  );
}

const styles = StyleSheet.create({
  sticks: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  foot: { paddingTop: Spacing[3] },
  main: { minHeight: Size.action },
  under: { minHeight: Size.touch, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
});
