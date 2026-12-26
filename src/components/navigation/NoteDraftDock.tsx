import { useEffect } from 'react';
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Arrive, Leave } from '@/lib/arrive';
import { AppText as Text } from '@/components/ui/AppText';
import { adaptiveFloatLane } from '@/lib/adaptive-layout';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { useTabBarContentHeight } from '@/hooks/useSideRail';
import { useLampRoom } from '@/hooks/useLampStand';
import { BookOpenIcon } from '@/components/icons';
import { useTheme } from '@/lib/theme';
import { alpha } from '@/components/ui';
import { FloatingSurface } from '@/components/ui/FloatingSurface';
import { PressScale } from '@/components/ui/PressScale';
import { Ease, Move, Narrative } from '@/constants/animations';
import { Spacing, PressOpacity, IconSize, IconWeight, Measure, Size, Layer } from '@/constants/spacing';
import { isJournalLocked, useJournalLock } from '@/lib/journal-lock';
import { useStandsAtFoot } from '@/lib/floating-floor';
import { getNoteDraftDockOffset, useNoteDraftDock } from '@/lib/note-draft-dock';
import { Radius } from '@/constants/radius';
import { Tint } from '@/constants/tint';
import { Type } from '@/constants/typography';
import { useAmbientSoundChrome } from '@/lib/ambient-sound-chrome';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';

/** A journal note set aside, at the foot of every page, until it is opened again. */
export function NoteDraftDock() {
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const adaptiveLayout = useAdaptiveLayout();
  const { reducedMotion } = useAccessibleAnimation();
  const draft = useNoteDraftDock((s) => s.draft);
  const clearDraft = useNoteDraftDock((s) => s.clearDraft);
  const locked = useJournalLock(isJournalLocked);
  const dockOffset = getNoteDraftDockOffset({
    tabBarContentHeight: useTabBarContentHeight(),
    safeAreaBottom: insets.bottom,
    lampRoom: useLampRoom(),
  });
  const onDockLayout = useStandsAtFoot('note', draft !== null);
  const dockTranslateY = useSharedValue(dockOffset.translateY);

  useEffect(() => {
    dockTranslateY.value = reducedMotion
      ? dockOffset.translateY
      : withTiming(dockOffset.translateY, Move.leave);
  }, [dockOffset.translateY, dockTranslateY, reducedMotion]);

  // After goodnight the page is black. The note keeps its place, so the sky doesn't move as it goes.
  const asleep = useAmbientSoundChrome((chrome) => chrome.asleep);
  const lit = useAnimatedStyle(() => ({
    opacity: withTiming(asleep ? 0 : 1, { duration: reducedMotion ? 0 : Narrative.sweep, easing: Ease.loop }),
  }), [asleep, reducedMotion]);

  const dockAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: dockTranslateY.value }],
  }));

  if (!draft) return null;

  // The dock spans the safe area. On an open folding phone it moves into the
  // second page, so the whole-row button never crosses the fold.
  const lane = adaptiveFloatLane(adaptiveLayout, { margin: Spacing['4'], maxWidth: Measure.dock });

  const handleRestore = () => {
    const noteId = draft.noteId;
    clearDraft();
    router.push({
      pathname: '/(tabs)/(journal)/note-detail',
      params: { noteId, startEditing: 'true' },
    });
  };

  return (
    <Animated.View
      testID="note-draft-dock"
      entering={reducedMotion ? undefined : Arrive.rise()}
      exiting={reducedMotion ? undefined : Leave.drop()}
      pointerEvents={asleep ? 'none' : 'box-none'}
      accessibilityElementsHidden={asleep}
      importantForAccessibility={asleep ? 'no-hide-descendants' : 'auto'}
      onLayout={onDockLayout}
      style={[
        styles.wrap,
        { bottom: dockOffset.bottom, ...lane },
        dockAnimatedStyle,
      ]}
    >
      <Animated.View style={lit}>
        <PressScale
          onPress={handleRestore}
          activeOpacity={PressOpacity.soft}
          accessibilityRole="button"
          accessibilityLabel="Restore minimized note"
          accessibilityHint="Opens the minimized note in edit mode"
        >
          <FloatingSurface style={styles.dock}>
            <View style={[styles.icon, { backgroundColor: alpha(colors.accent, Tint.fill) }]}>
              <BookOpenIcon size={IconSize.lg} color={colors.accent} weight={IconWeight.base} />
            </View>
            <View style={styles.copy}>
              <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
                {locked ? 'Your note' : draft.title}
              </Text>
              <Text style={[styles.preview, { color: colors.textMuted }]} numberOfLines={1}>
                {locked ? 'The journal is locked' : draft.preview}
              </Text>
            </View>
            <Text style={[styles.action, { color: colors.accent }]}>Restore</Text>
          </FloatingSurface>
        </PressScale>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    zIndex: Layer.tabs,
  },
  dock: {
    minHeight: Size.action,
    paddingHorizontal: Spacing['4'],
    paddingVertical: Spacing['3'],
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['3'],
  },
  icon: {
    width: Size.compact,
    height: Size.compact,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    ...Type.line.strong.sm,
  },
  preview: {
    ...Type.line.text.xs,
    marginTop: Spacing['0.5'],
  },
  action: {
    ...Type.line.strong.footnote,
  },
});
