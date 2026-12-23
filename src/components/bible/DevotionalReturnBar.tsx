import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { XIcon } from '@/components/icons';
import { Corner } from '@/constants/radius';
import { Spacing, PressOpacity, IconSize, IconWeight, Size, Stroke } from '@/constants/spacing';
import { resolveStackRoute } from '@/lib/tab-stack-routes';
import { isScripturePracticeEnabled } from '@/lib/scripture-practice-feature';
import {
  resolvePracticeReturn,
  type PracticeReturn,
} from '@/lib/scripture-practice';
import { useUnfoldStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { Button } from '@/components/ui/Button';
import { PressScale } from '@/components/ui/PressScale';
import { useTabBarContentHeight } from '@/hooks/useSideRail';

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

export function DevotionalReturnBar() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const tabBarContentHeight = useTabBarContentHeight();
  const { colors } = useTheme();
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
    <View
      pointerEvents="box-none"
      style={[styles.overlay, {
        left: insets.left,
        right: insets.right,
        bottom: Math.max(insets.bottom, 8) + tabBarContentHeight + Spacing['2'],
      }]}
    >
      <View
        testID="devotional-return-bar"
        style={[
          styles.bar,
          {
            backgroundColor: colors.backgroundElevated,
            borderColor: colors.borderStrong,
          },
        ]}
      >
        <Button
          size="md"
          shape="pill"
          haptic={false}
          label={label}
          onPress={handleContinue}
          accessibilityLabel={`${label}. Returns to the ${context.target.hostTab === '(study)' ? 'Devotional' : 'Today'} reader.`}
          testID="devotional-return-continue"
          style={styles.continue}
        />
        <PressScale
          onPress={handleClose}
          activeOpacity={PressOpacity.default}
          accessibilityRole="button"
          accessibilityLabel="Dismiss return to reading"
          testID="devotional-return-close"
          style={styles.close}
        >
          <XIcon size={IconSize.lg} color={colors.text} weight={IconWeight.base} />
        </PressScale>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    paddingHorizontal: Spacing['4'],
  },
  bar: {
    minHeight: Size.touch,
    borderRadius: Corner.toast,
    borderWidth: Stroke.hair,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['2'],
    padding: Spacing['2'],
  },
  continue: { flex: 1 },
  close: {
    minWidth: Size.touch,
    minHeight: Size.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
