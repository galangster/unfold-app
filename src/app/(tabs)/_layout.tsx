import { Arrive, Leave } from '@/lib/arrive';
import { useCallback, useEffect, useState } from 'react';
import { Tabs, useGlobalSearchParams, useRouter, useSegments } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { adaptivePaneLane, resolveAdaptivePanes } from '@/lib/adaptive-layout';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { FROM_TO_TAB } from '@/hooks/useCrossTabBack';
import { useOneSetOfTabs } from '@/hooks/useOneSetOfTabs';
import { useSideRail, useTabBarContentHeight } from '@/hooks/useSideRail';
import { litTabGroup } from '@/lib/lit-tab';
import { SideRailTabs } from '@/components/SideRailTabs';
import { Lamp } from '@/components/navigation/Lamp';
import { useScreenReaderEnabled } from '@/hooks/useScreenReaderEnabled';
import { foldsSideRail } from '@/lib/side-rail';
import { HouseIcon, BookBookmarkIcon, BookOpenIcon, UserIcon, ChatCircleIcon, StepsIcon } from '@/components/icons';
import Animated, { useSharedValue, useAnimatedStyle, withTiming, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/lib/theme';
import { alpha } from '@/components/ui';
import { PressScale } from '@/components/ui/PressScale';
import { elevated } from '@/constants/shadows';
import { Move } from '@/constants/animations';
import { Spacing, PressOpacity, IconSize, IconWeight, Size, Stroke, Layer } from '@/constants/spacing';
import { useUIState } from '@/lib/ui-state';
import { useAudioPlayerState } from '@/lib/audio-player-state';
import { getNoteDraftDockOffset, useNoteDraftDock } from '@/lib/note-draft-dock';
import { isVisibleTabGroup, titleForVisibleTab } from '@/lib/visible-tabs';
import { useUnfoldStore } from '@/lib/store';
import { COMPANION_FALLBACK_NAME, resolveCompanionDisplayName } from '@/lib/support-clarity';
import { Corner, Radius } from '@/constants/radius';
import { Tint } from '@/constants/tint';
import { Type } from '@/constants/typography';
// Expo Router owns its tab navigator types in SDK 56+. Use structural typing
// here so this custom tab bar stays decoupled from router internals.
type TabBarProps = {
  state: { routes: { key: string; name: string; params?: object }[]; index: number };
  descriptors: Record<string, { options: Record<string, any> }>;
  navigation: { emit: (event: any) => any; navigate: (...args: any[]) => void };
};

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

/** The app's places: the lamp at the foot of the page, or the side rail on a closed iPhone Duo. */
function CustomTabBar({ state, descriptors, navigation }: TabBarProps) {
  const { colors } = useTheme();
  const adaptiveLayout = useAdaptiveLayout();
  const screenReader = useScreenReaderEnabled();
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

  // The first-run Today tour points at the lamp, so it says where it stands.
  const publishLampRect = useUIState((s) => s.setTabBarRowRect);

  const publishRailRect = useCallback((view: View | null) => {
    view?.measureInWindow((x, y, width, height) => {
      if (width <= 0 || height <= 0) return;
      useUIState.getState().setTabBarRowRect({ x, y, width, height });
    });
  }, []);

  // Audio player auto-collapse: sheet → pill on tab switch
  const playerTier = useAudioPlayerState((s) => s.playerTier);
  const setPlayerTier = useAudioPlayerState((s) => s.setTier);

  const describeTab = (route: TabBarProps['state']['routes'][number], index: number) => {
    const { options } = descriptors[route.key];
    const isFocused = state.index === index;
    const isLit = route.name === litTab;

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
        color: isLit ? colors.accent : colors.textMuted,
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
      onPress,
      onLongPress,
      renderIcon,
    };
  };

  const places = state.routes.flatMap((route, index) => {
    // You has no place of its own. The reader's picture on each page opens it.
    if (route.name === '(you)') return [];
    const { options, label, isLit, onPress, onLongPress, renderIcon } = describeTab(route, index);
    return [{
      key: route.key,
      label,
      accessibilityLabel: `${options.tabBarAccessibilityLabel ?? label} tab`,
      testID: `bottom-tab-${(titleForVisibleTab(route.name) ?? label).toLowerCase()}`,
      lit: isLit,
      renderIcon,
      onPress,
      onLongPress,
    }];
  });
  // At once: a sheet or a tray stands where the lamp does. A page being read only asks for quiet.
  const gone = tabBarHidden && tabBarHideMode === 'instant';

  if (sideRail) {
    return (
      <SideRailTabs
        rail={sideRail}
        folded={sideRailFolded}
        // The rail covers no content, so a scroll never hides it. Only an open sheet or a book opening does.
        hidden={gone}
        onRowRect={publishRailRect}
        tabs={places.map(({ lit, ...place }) => ({ ...place, selected: lit }))}
      />
    );
  }

  return (
    <Lamp
      items={places}
      // On an open folding phone it stands in the middle of the second page, never on the fold.
      lane={adaptivePaneLane(adaptiveLayout, resolveAdaptivePanes(adaptiveLayout))}
      quiet={tabBarHidden && !gone && !screenReader}
      gone={gone}
      onRect={publishLampRect}
    />
  );
}

export default function TabLayout() {
  useOneSetOfTabs();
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
    zIndex: Layer.tabs,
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
    ...Type.line.strong.sm,
  },
  draftDockPreview: {
    ...Type.line.text.xs,
    marginTop: Spacing['0.5'],
  },
  draftDockAction: {
    ...Type.line.strong.footnote,
  },
});
