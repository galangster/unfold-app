import { Arrive, Leave } from '@/lib/arrive';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Tabs, useGlobalSearchParams, useRouter, useSegments } from 'expo-router';
import { BlurView } from 'expo-blur';
import { StyleSheet, Platform, View, useWindowDimensions } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { ADAPTIVE_CLUSTER_MEASURE, adaptiveFrameStyle, adaptivePaneLane, adaptiveSafeGutterStyle, resolveAdaptivePanes } from '@/lib/adaptive-layout';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { FROM_TO_TAB } from '@/hooks/useCrossTabBack';
import { useSideRail, useTabBarContentHeight } from '@/hooks/useSideRail';
import { litTabGroup } from '@/lib/lit-tab';
import { SideRailTabs } from '@/components/SideRailTabs';
import { foldsSideRail } from '@/lib/side-rail';
import { HouseIcon, BookBookmarkIcon, BookOpenIcon, UserIcon, ChatCircleIcon, StepsIcon } from '@/components/icons';
import Animated, { useSharedValue, useAnimatedStyle, withTiming, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/lib/theme';
import { alpha } from '@/components/ui';
import { TravelingLine } from '@/components/light/TravelingLine';
import { PressScale } from '@/components/ui/PressScale';
import { FontFamily, FontSize } from '@/constants/fonts';
import { elevated } from '@/constants/shadows';
import { Duration, Move } from '@/constants/animations';
import { Spacing, PressOpacity, IconSize, IconWeight, Size, Stroke } from '@/constants/spacing';
import { useUIState } from '@/lib/ui-state';
import { useAudioPlayerState } from '@/lib/audio-player-state';
import { getNoteDraftDockOffset, useNoteDraftDock } from '@/lib/note-draft-dock';
import { foldedTabRow, foldedTabStyle, isVisibleTabGroup, TAB_BAR_HORIZONTAL_PADDING, tabLabelMaxScale, titleForVisibleTab, TAB_BAR_ROW_PADDING_TOP, tabBarRowPaddingBottom } from '@/lib/visible-tabs';
import { useUnfoldStore } from '@/lib/store';
import { COMPANION_FALLBACK_NAME, resolveCompanionDisplayName } from '@/lib/support-clarity';
import { Corner, Radius } from '@/constants/radius';
import { Tint, Veil } from '@/constants/tint';
// Expo Router owns its tab navigator types in SDK 56+. Use structural typing
// here so this custom tab bar stays decoupled from router internals.
type TabBarProps = {
  state: { routes: { key: string; name: string; params?: object }[]; index: number };
  descriptors: Record<string, { options: Record<string, any> }>;
  navigation: { emit: (event: any) => any; navigate: (...args: any[]) => void };
};

// Opacity of the solid plane painted UNDER the blur so the gold "Complete Day"
// pill's accent glow cannot bleed through the translucent tab bar (brief §3
// #20). Tuned per scheme: dark surfaces hide bleed at a lower alpha, light
// surfaces need more coverage against a bright accent.
const TAB_BAR_SCRIM_OPACITY_DARK = 0.82;
const TAB_BAR_SCRIM_OPACITY_LIGHT = 0.86;

/** The lit line above the open tab, and how far its light falls. */
const LIT_LINE = 44;
const LIT_REACH = 46;

function NoteDraftDock() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const adaptiveLayout = useAdaptiveLayout();
  const reducedMotion = useReducedMotion();
  const draft = useNoteDraftDock((s) => s.draft);
  const clearDraft = useNoteDraftDock((s) => s.clearDraft);
  const tabBarHidden = useUIState((s) => s.tabBarHidden);
  const dockOffset = getNoteDraftDockOffset({
    tabBarContentHeight: useTabBarContentHeight(),
    safeAreaBottom: insets.bottom,
    tabBarHidden,
  });
  const dockTranslateY = useSharedValue(dockOffset.translateY);

  useEffect(() => {
    dockTranslateY.value = reducedMotion
      ? dockOffset.translateY
      : withTiming(dockOffset.translateY, Move.leave);
  }, [dockOffset.translateY, dockTranslateY, reducedMotion]);

  const dockAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: dockTranslateY.value }],
  }));

  if (!draft) return null;

  // The dock spans the safe area. A paired window moves it into the trailing
  // pane, so the whole-row button never crosses the fold on the midline.
  const lane = adaptivePaneLane(adaptiveLayout, resolveAdaptivePanes(adaptiveLayout), { margin: Spacing['4'] });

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
      entering={reducedMotion ? undefined : Arrive.rise()}
      exiting={reducedMotion ? undefined : Leave.drop()}
      pointerEvents="box-none"
      style={[
        styles.draftDockWrap,
        { bottom: dockOffset.bottom, ...lane },
        dockAnimatedStyle,
      ]}
    >
      <PressScale
        onPress={handleRestore}
        activeOpacity={PressOpacity.soft}
        accessibilityRole="button"
        accessibilityLabel="Restore minimized note"
        accessibilityHint="Opens the minimized note in edit mode"
        style={[
          styles.draftDock,
            {
            backgroundColor: colors.backgroundElevated,
          },
            // elevated() last: its dark ring must win the style merge (review #1)
            elevated('lg', isDark),
        ]}
      >
        <View style={[styles.draftDockIcon, { backgroundColor: alpha(colors.accent, Tint.fill) }]}>
          <BookOpenIcon size={IconSize.lg} color={colors.accent} weight={IconWeight.base} />
        </View>
        <View style={styles.draftDockCopy}>
          <Text style={[styles.draftDockTitle, { color: colors.text }]} numberOfLines={1}>
            {draft.title}
          </Text>
          <Text style={[styles.draftDockPreview, { color: colors.textMuted }]} numberOfLines={1}>
            {draft.preview}
          </Text>
        </View>
        <Text style={[styles.draftDockAction, { color: colors.accent }]}>Restore</Text>
      </PressScale>
    </Animated.View>
  );
}

/** Fully custom tab bar with frosted glass, animated indicators, and premium feel */
function CustomTabBar({ state, descriptors, navigation }: TabBarProps) {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const tabClusterStyle = adaptiveFrameStyle(ADAPTIVE_CLUSTER_MEASURE);
  const { width: windowWidth } = useWindowDimensions();
  // Dynamic Type grows the labels only as far as "Companion" still fits whole.
  // Holding a tab shows its name large.
  const labelMaxScale = tabLabelMaxScale(
    Math.min(windowWidth - insets.left - insets.right, ADAPTIVE_CLUSTER_MEASURE),
  );
  const foldedRow = foldedTabRow(useAdaptiveLayout());
  const reducedMotion = useReducedMotion();
  const tabBarHidden = useUIState((s) => s.tabBarHidden);
  const tabBarHideMode = useUIState((s) => s.tabBarHideMode);
  const sideRail = useSideRail();
  const sideRailFolded = foldsSideRail(useSegments());
  const { from } = useGlobalSearchParams<{ from?: string }>();
  const focusedTab = state.routes[state.index]?.name ?? '';
  const [lastVisibleTab, setLastVisibleTab] = useState<string>();
  useEffect(() => {
    if (isVisibleTabGroup(focusedTab)) setLastVisibleTab(focusedTab);
  }, [focusedTab]);
  const litTab = litTabGroup(focusedTab, from ? FROM_TO_TAB[from] : undefined, lastVisibleTab);

  // The first-run Today tour points at the real tabs, so publish where they sit.
  // A hidden bar is translated off its row, so it is not measured then.
  const tabRowRef = useRef<View>(null);
  // Where each tab sits in the row, so the light can go to the lit one.
  const [tabPlaces, setTabPlaces] = useState<Record<string, { x: number; width: number }>>({});
  const publishTabRowRect = useCallback(() => {
    if (useUIState.getState().tabBarHidden) return;
    tabRowRef.current?.measureInWindow((x, y, width, height) => {
      if (width <= 0 || height <= 0) return;
      useUIState.getState().setTabBarRowRect({ x, y, width, height });
    });
  }, []);
  // Showing the bar moves only its transform, which fires no layout, so measure
  // again once the slide back has settled.
  useEffect(() => {
    if (tabBarHidden) return;
    const timer = setTimeout(publishTabRowRect, Duration.normal);
    return () => clearTimeout(timer);
  }, [publishTabRowRect, tabBarHidden]);

  const publishRailRect = useCallback((view: View | null) => {
    view?.measureInWindow((x, y, width, height) => {
      if (width <= 0 || height <= 0) return;
      useUIState.getState().setTabBarRowRect({ x, y, width, height });
    });
  }, []);

  // Audio player auto-collapse: sheet → pill on tab switch
  const playerTier = useAudioPlayerState((s) => s.playerTier);
  const setPlayerTier = useAudioPlayerState((s) => s.setTier);

  // Slide channel (scroll-based) and instant channel (verse selection)
  const translateY = useSharedValue(0);
  const opacity = useSharedValue(1);
  const lastModeRef = useRef<'slide' | 'instant'>('slide');

  useEffect(() => {
    if (tabBarHideMode === 'instant') {
      // Instant — no transition, no flash. Just snap.
      translateY.value = 0;
      opacity.value = tabBarHidden ? 0 : 1;
    } else if (reducedMotion) {
      // Scroll-driven slide, reduced-motion fallback — jump cut instead of a tween.
      opacity.value = 1;
      translateY.value = tabBarHidden ? 100 : 0;
    } else {
      // Slide for scroll-based hide/show
      // If transitioning from instant-hidden → slide, fix positioning first
      if (lastModeRef.current === 'instant' && tabBarHidden) {
        // Was instant-hidden (opacity 0, translateY 0).
        // Snap translateY to hidden position, restore opacity, then slide works normally.
        translateY.value = 100;
        opacity.value = 1;
      } else if (lastModeRef.current === 'instant' && !tabBarHidden) {
        // Was instant-hidden, now showing via slide → slide up from bottom
        translateY.value = 100;
        opacity.value = 1;
        translateY.value = withTiming(0, Move.arrive);
      } else {
        opacity.value = 1;
        translateY.value = withTiming(tabBarHidden ? 100 : 0, Move.arrive);
      }
    }
    lastModeRef.current = tabBarHideMode;
  }, [tabBarHidden, tabBarHideMode, translateY, opacity, reducedMotion]);

  const tabBarAnimStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
    opacity: opacity.value,
  }));

  const describeTab = (route: TabBarProps['state']['routes'][number], index: number) => {
    const { options } = descriptors[route.key];
    const isFocused = state.index === index;
    const isLit = route.name === litTab;

    const activeColor = colors.accent;
    const inactiveColor = colors.textMuted;
    const currentColor = isLit ? activeColor : inactiveColor;

    const label =
      typeof options.title === 'string'
        ? options.title
        : titleForVisibleTab(route.name) ?? 'You';

    const onPress = () => {
      const event = navigation.emit({
        type: 'tabPress',
        target: route.key,
        canPreventDefault: true,
      });

      if (!event.defaultPrevented) {
        // Today always returns to its root in one tap, including when a
        // reader is sitting in an inactive Today stack. Other tabs keep
        // their stacks until the already-active tab is tapped again.
        if (route.name === '(today)' || isFocused) {
          navigation.navigate(route.name, { screen: 'index' });
        } else {
          navigation.navigate(route.name, route.params);
        }

        // Auto-collapse audio player to pill on tab switch
        if (playerTier === 'sheet') {
          setPlayerTier('pill');
        }
      }
    };

    const onLongPress = () => {
      navigation.emit({
        type: 'tabLongPress',
        target: route.key,
      });
    };

    const renderIcon = () => {
      const iconProps = {
        size: 22,
        color: currentColor,
        weight: isLit ? IconWeight.on : IconWeight.base,
      };

      switch (route.name) {
        case '(today)':
          return <HouseIcon {...iconProps} />;
        case '(bible)':
          return <BookBookmarkIcon {...iconProps} />;
        case '(ask)':
          return <ChatCircleIcon {...iconProps} />;
        case '(journal)':
          return <BookOpenIcon {...iconProps} />;
        case '(study)':
          return <StepsIcon {...iconProps} />;
        case '(you)':
          return <UserIcon {...iconProps} />;
        default:
          return <HouseIcon {...iconProps} />;
      }
    };

    return {
      options,
      label,
      isLit,
      currentColor,
      onPress,
      onLongPress,
      renderIcon,
    };
  };

  if (sideRail) {
    return (
      <SideRailTabs
        rail={sideRail}
        folded={sideRailFolded}
        // The rail covers no content, so a scroll never hides it. Only an open sheet or a book opening does.
        hidden={tabBarHidden && tabBarHideMode === 'instant'}
        onRowRect={publishRailRect}
        tabs={state.routes.flatMap((route, index) => {
          if (route.name === '(you)') return [];
          const { options, label, isLit, onPress, onLongPress, renderIcon } = describeTab(route, index);
          return [{
            key: route.key,
            label,
            accessibilityLabel: `${options.tabBarAccessibilityLabel ?? label} tab`,
            testID: `bottom-tab-${(titleForVisibleTab(route.name) ?? label).toLowerCase()}`,
            selected: isLit,
            renderIcon,
            onPress,
            onLongPress,
          }];
        })}
      />
    );
  }

  return (
    // The bar is pinned to the bottom, so a window that changes height moves it
    // without a new row layout. Its own layout re-measures the row too.
    <Animated.View
      onLayout={publishTabRowRect}
      style={[{
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
      }, tabBarAnimStyle]}
      pointerEvents={tabBarHidden ? 'none' : 'auto'}
    >
      {/* Blur background layer. Heavier blur (#20) so the gold "Complete Day"
          pill's accent glow does not read through the tab bar. */}
      {Platform.OS === 'ios' && (
        <BlurView
          intensity={100}
          tint={isDark ? 'dark' : 'light'}
          style={StyleSheet.absoluteFill}
        />
      )}

      {/* Opaque scrim under the chrome (#20). The blur alone leaves the bar
          translucent enough for the accent glow to bleed through; a solid
          theme-toned plane seals it while the blur keeps the frosted feel. */}
      <View
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor: alpha(
              colors.background,
              isDark ? TAB_BAR_SCRIM_OPACITY_DARK : TAB_BAR_SCRIM_OPACITY_LIGHT,
            ),
          },
        ]}
      />

      {/* Hairline top border — separates the bar from content above so the
          pill's glow has a hard edge to stop at (#20). */}
      <View
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: Stroke.hair,
          backgroundColor: alpha(colors.text, Tint.fill),
        }}
      />

      {/* Tab items */}
      <View style={adaptiveSafeGutterStyle(insets.left, insets.right)}>
      <View
        ref={tabRowRef}
        onLayout={publishTabRowRect}
        style={{
          flexDirection: 'row',
          ...tabClusterStyle,
          paddingTop: TAB_BAR_ROW_PADDING_TOP,
          paddingBottom: tabBarRowPaddingBottom(insets.bottom),
          paddingHorizontal: TAB_BAR_HORIZONTAL_PADDING,
          // Full width, with each tab placed on its own page.
          ...(foldedRow ? { maxWidth: undefined, paddingHorizontal: 0 } : null),
          // Dark matches colors.background exactly; light matches colors.backgroundPure.
          backgroundColor: Platform.OS === 'ios'
            ? 'transparent'
            : isDark
              ? alpha(colors.background, Veil.nearly)
              : alpha(colors.backgroundPure, Veil.nearly),
        }}
      >
        {tabPlaces[litTab] ? (
          <TravelingLine
            x={tabPlaces[litTab].x + (tabPlaces[litTab].width - LIT_LINE) / 2}
            width={LIT_LINE}
            reach={LIT_REACH}
            casts="down"
            color={colors.accent}
          />
        ) : null}
        {state.routes.map((route, index) => {
          // Hide You tab — accessed via profile avatar on home screen
          if (route.name === '(you)') return null;
          const { options, label, isLit, currentColor, onPress, onLongPress, renderIcon } = describeTab(route, index);

          return (
            <PressScale
              activeOpacity={PressOpacity.none}
              key={route.key}
              onLayout={(event) => {
                const { x, width } = event.nativeEvent.layout;
                setTabPlaces((places) => (places[route.name]?.x === x && places[route.name]?.width === width
                  ? places
                  : { ...places, [route.name]: { x, width } }));
              }}
              onPress={onPress}
              onLongPress={onLongPress}
              accessible
              testID={`bottom-tab-${(titleForVisibleTab(route.name) ?? label).toLowerCase()}`}
              importantForAccessibility="yes"
              accessibilityRole="button"
              accessibilityState={{ selected: isLit }}
              accessibilityLabel={`${options.tabBarAccessibilityLabel ?? label} tab`}
              accessibilityHint={`Switches to the ${label} tab`}
              accessibilityShowsLargeContentViewer
              accessibilityLargeContentTitle={label}
              style={{
                ...foldedTabStyle(foldedRow, route.name),
                alignItems: 'center',
                justifyContent: 'center',
                minHeight: Size.touch,
                paddingVertical: Spacing['0.5'],
              }}
            >
              {renderIcon()}
              <Text
                numberOfLines={1}
                maxFontSizeMultiplier={labelMaxScale}
                style={{
                  alignSelf: 'stretch',
                  fontFamily: FontFamily.uiMedium,
                  fontSize: FontSize.xs,
                  color: currentColor,
                  marginTop: Spacing['0.5'],
                  letterSpacing: 0,
                  textAlign: 'center',
                }}
              >
                {label}
              </Text>
            </PressScale>
          );
        })}
      </View>
      </View>
    </Animated.View>
  );
}

export default function TabLayout() {
  const { colors } = useTheme();
  const companionName = useUnfoldStore((s) => resolveCompanionDisplayName(s.user?.companionName, s.companionName));

  // Subscription gate state
  // DEV bypass: force premium in dev so the overlay doesn't block routine
  // development. Toggleable via the Dev Tools "Simulate Trial Expired" button
  // which sets debugForceTrialExpired=true to preview the churned-user UX.
  return (
    <View style={{ flex: 1 }}>
      <Tabs
        tabBar={(props: any) => (
          <CustomTabBar {...props} />
        )}
        screenOptions={{
          headerShown: false,
          sceneStyle: { backgroundColor: colors.background },
        }}
      >
        <Tabs.Screen
          name="(today)"
          options={{
            title: 'Today',
            tabBarAccessibilityLabel: 'Today',
          }}
        />
        <Tabs.Screen
          name="(study)"
          options={{
            title: 'Devotional',
            tabBarAccessibilityLabel: 'Devotional',
          }}
        />
        <Tabs.Screen
          name="(bible)"
          options={{
            title: 'Bible',
            tabBarAccessibilityLabel: 'Bible',
          }}
        />
        <Tabs.Screen
          name="(ask)"
          options={{
            title: companionName ?? COMPANION_FALLBACK_NAME,
            tabBarAccessibilityLabel: companionName ? `${companionName}, your companion` : COMPANION_FALLBACK_NAME,
          }}
        />
        <Tabs.Screen
          name="(journal)"
          options={{
            title: 'Journal',
            tabBarAccessibilityLabel: 'Journal',
          }}
        />
        <Tabs.Screen
          name="(you)"
          options={{
            title: 'You',
            href: null,
          }}
        />
      </Tabs>
      <NoteDraftDock />
    </View>
  );
}

const styles = StyleSheet.create({
  draftDockWrap: {
    position: 'absolute',
    zIndex: 40,
  },
  draftDock: {
    minHeight: Size.action,
    borderRadius: Corner.cardLead,
    borderWidth: Stroke.hair,
    paddingHorizontal: Spacing['4'],
    paddingVertical: Spacing['3'],
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['3'],
    // Shadow comes from elevated('lg', isDark) at the call site.
  },
  draftDockIcon: {
    width: Size.compact,
    height: Size.compact,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  draftDockCopy: {
    flex: 1,
    minWidth: 0,
  },
  draftDockTitle: {
    fontFamily: FontFamily.uiSemiBold,
    fontSize: FontSize.sm,
  },
  draftDockPreview: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.xs,
    marginTop: Spacing['0.5'],
  },
  draftDockAction: {
    fontFamily: FontFamily.uiSemiBold,
    fontSize: FontSize.footnote,
  },
});
