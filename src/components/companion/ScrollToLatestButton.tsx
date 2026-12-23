/**
 * ScrollToLatestButton — returns a reader who scrolled up to the newest turn.
 * It appears only once the newest message is out of view.
 */
import { StyleSheet } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { ArrowDownIcon } from '@/components/icons';
import { PressScale } from '@/components/ui/PressScale';
import { Duration, Ease } from '@/constants/animations';
import { Radius } from '@/constants/radius';
import { IconSize, PressOpacity, Spacing } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';

const ENTERING = FadeIn.duration(Duration.fast).easing(Ease.out);
const EXITING = FadeOut.duration(Duration.instant).easing(Ease.out);

interface Props {
  onPress: () => void;
  reducedMotion: boolean;
}

export function ScrollToLatestButton({ onPress, reducedMotion }: Props) {
  const { colors } = useTheme();
  return (
    <Animated.View
      entering={reducedMotion ? undefined : ENTERING}
      exiting={reducedMotion ? undefined : EXITING}
      style={styles.position}
      pointerEvents="box-none"
    >
      <PressScale
        testID="companion-scroll-to-latest"
        activeOpacity={PressOpacity.default}
        accessibilityRole="button"
        accessibilityLabel="Go to the latest message"
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          onPress();
        }}
        style={[
          styles.button,
          { backgroundColor: colors.backgroundElevated, borderColor: colors.borderFocused },
        ]}
      >
        <ArrowDownIcon size={IconSize.lg} color={colors.text} weight="regular" />
      </PressScale>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  position: {
    position: 'absolute',
    bottom: Spacing['2'],
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  button: {
    width: Spacing['11'],
    height: Spacing['11'],
    borderRadius: Radius.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
