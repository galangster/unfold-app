/**
 * ScrollToLatestButton — returns a reader who scrolled up to the newest turn.
 * It appears only once the newest message is out of view.
 */
import { StyleSheet } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { ArrowDownIcon } from '@/components/icons';
import { PressScale } from '@/components/ui/PressScale';
import { Duration, Ease } from '@/constants/animations';
import { Radius } from '@/constants/radius';
import { IconSize, PressOpacity, Spacing, IconWeight, Size, Stroke } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { Touch } from '@/lib/haptics';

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
          Touch.tap();
          onPress();
        }}
        style={[
          styles.button,
          { backgroundColor: colors.backgroundElevated, borderColor: colors.borderFocused },
        ]}
      >
        <ArrowDownIcon size={IconSize.lg} color={colors.text} weight={IconWeight.firm} />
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
    width: Size.touch,
    height: Size.touch,
    borderRadius: Radius.full,
    borderWidth: Stroke.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
