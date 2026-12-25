import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { runOnJS } from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { CaretLeftIcon } from '@/components/icons';
import { TOUR_PAGES, TourArt, TourDots, TourWords } from '@/components/onboarding/Tour';
import { Button } from '@/components/ui/Button';
import { PressScale } from '@/components/ui/PressScale';
import { IconSize, IconWeight, Page, PressOpacity, Size, Spacing } from '@/constants/spacing';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useGuardedBack } from '@/hooks/useGuardedBack';
import { PAGE_FRAME } from '@/lib/adaptive-layout';
import { Arrive, Leave } from '@/lib/arrive';
import { Touch } from '@/lib/haptics';
import { useUnfoldStore } from '@/lib/store';
import { AlwaysDarkTheme, useTheme } from '@/lib/theme';

/** The tour on its own, from Support, the companion, or a link from outside the app. Setting up shows the same pages with the companion between them. */
export default function HowItWorksScreen() {
  return (
    <AlwaysDarkTheme>
      <HowItWorksPages />
    </AlwaysDarkTheme>
  );
}

function HowItWorksPages() {
  const router = useRouter();
  const goBack = useGuardedBack();
  const isSetUp = useUnfoldStore((s) => s.user?.hasCompletedOnboarding) === true;
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const [at, setAt] = useState(0);
  const page = TOUR_PAGES[at];
  const isLast = at === TOUR_PAGES.length - 1;

  const leave = () => {
    Touch.tap();
    // A reader who is already set up goes back to where they were, not through setting up again.
    if (isSetUp) goBack();
    else router.replace('/onboarding');
  };
  const turn = useCallback((by: 1 | -1) => {
    Touch.tap();
    setAt((now) => Math.max(0, Math.min(now + by, TOUR_PAGES.length - 1)));
  }, []);

  const swipe = Gesture.Pan()
    .activeOffsetX([-30, 30])
    .failOffsetY([-15, 15])
    .onEnd((event) => {
      'worklet';
      if (Math.abs(event.translationX) > 50) runOnJS(turn)(event.translationX < 0 ? 1 : -1);
    });

  return (
    // The tour is dark in every theme, so it paints its own ground.
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      <SafeAreaView style={styles.fill} edges={['top', 'bottom', 'left', 'right']}>
        <View style={[PAGE_FRAME, styles.header]}>
          {at > 0 ? (
            <PressScale activeOpacity={PressOpacity.default} onPress={() => turn(-1)} style={styles.back} accessibilityLabel="Go back" accessibilityRole="button">
              <CaretLeftIcon size={IconSize['2xl']} color={colors.textMuted} weight={IconWeight.base} />
            </PressScale>
          ) : <View />}
          <Button variant="ghost" quiet size="md" haptic={false} label={isSetUp ? 'Close' : 'Skip'} accessibilityLabel={isSetUp ? 'Close' : 'Skip introduction'} onPress={leave} />
        </View>

        <GestureDetector gesture={swipe}>
          <View style={styles.fill}>
            <Animated.View
              key={at}
              entering={reducedMotion ? undefined : Arrive.soft()}
              exiting={reducedMotion ? undefined : Leave.quick()}
              style={StyleSheet.absoluteFill}
            >
              <ScrollView style={styles.fill} contentContainerStyle={[PAGE_FRAME, styles.page]}>
                <TourArt art={page.art} />
                <TourWords headline={page.headline} body={page.body} />
              </ScrollView>
            </Animated.View>
          </View>
        </GestureDetector>

        <View style={[PAGE_FRAME, styles.foot]}>
          <TourDots at={at} count={TOUR_PAGES.length} />
          <Button size="lg" fullWidth haptic={false} label={isLast ? (isSetUp ? 'Done' : 'Get started') : 'Continue'} onPress={isLast ? leave : () => turn(1)} />
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: Spacing['3'], minHeight: Size.action },
  back: { width: Size.touch, height: Size.touch, justifyContent: 'center', alignItems: 'center' },
  page: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', gap: Spacing['9'], paddingHorizontal: Page.gutter, paddingVertical: Spacing['6'] },
  foot: { paddingHorizontal: Page.gutter, paddingBottom: Spacing['6'] },
});
