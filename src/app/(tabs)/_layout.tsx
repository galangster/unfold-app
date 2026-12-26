import { useCallback } from 'react';
import { Tabs, useSegments } from 'expo-router';
import { useIsFocused } from 'expo-router/react-navigation';
import { View } from 'react-native';
import { adaptiveFloatLane } from '@/lib/adaptive-layout';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { useOneSetOfTabs } from '@/hooks/useOneSetOfTabs';
import { useSideRail } from '@/hooks/useSideRail';
import { SideRailTabs } from '@/components/SideRailTabs';
import { Lamp } from '@/components/navigation/Lamp';
import { NoteDraftDock } from '@/components/navigation/NoteDraftDock';
import { WelcomeBack } from '@/components/welcome/WelcomeBack';
import { TodayTour } from '@/components/tour/TodayTour';
import { useLampLeads, type Leads } from '@/lib/lamp-leads';
import { useLampStand } from '@/hooks/useLampStand';
import { foldsSideRail } from '@/lib/side-rail';
import { useTheme } from '@/lib/theme';
import { useUIState } from '@/lib/ui-state';
import { ListeningBar } from '@/components/listening/ListeningBar';
import { atItsStart, titleForVisibleTab } from '@/lib/visible-tabs';
import { useUnfoldStore } from '@/lib/store';
import { COMPANION_FALLBACK_NAME, resolveCompanionDisplayName } from '@/lib/support-clarity';
// Expo Router owns its tab navigator types in SDK 56+. Use structural typing
// here so the lamp and the side rail stay decoupled from router internals.
type TabBarProps = {
  state: { routes: { key: string; name: string; params?: object }[]; index: number };
  descriptors: Record<string, { options: Record<string, any> }>;
  navigation: { emit: (event: any) => any; navigate: (...args: any[]) => void };
};

/** The app's places: the lamp at the foot of the page, or the side rail on a closed iPhone Duo. */
function CustomTabBar({ state, descriptors, navigation, front }: TabBarProps & { front: boolean }) {
  const adaptiveLayout = useAdaptiveLayout();
  const stand = useLampStand();
  const leads = useLampLeads((s) => s.leads);
  const sideRail = useSideRail();
  const sideRailFolded = foldsSideRail(useSegments());
  // The first-run Today tour points at the lamp, so it says where it stands.
  const publishLampRect = useUIState((s) => s.setTabBarRowRect);

  const publishRailRect = useCallback((view: View | null) => {
    view?.measureInWindow((x, y, width, height) => {
      if (width <= 0 || height <= 0) return;
      useUIState.getState().setTabBarRowRect({ x, y, width, height });
    });
  }, []);

  const describeTab = (route: TabBarProps['state']['routes'][number], index: number) => {
    const { options } = descriptors[route.key];
    const isFocused = state.index === index;

    const label =
      typeof options.title === 'string'
        ? options.title
        : titleForVisibleTab(route.name) ?? route.name;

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
        if (route.name === '(you)') {
          // It opens at its own first page, and forgets the tab an earlier tap on the name came from.
          navigation.navigate(route.name, atItsStart());
        } else if (route.name === '(today)' || isFocused) {
          navigation.navigate(route.name, { screen: 'index' });
        } else {
          navigation.navigate(route.name, route.params);
        }
      }
    };

    const onLongPress = () => {
      navigation.emit({
        type: 'tabLongPress',
        target: route.key,
      });
    };

    return {
      options,
      label,
      isFocused,
      onPress,
      onLongPress,
    };
  };

  const places = state.routes.map((route, index) => {
    const { options, label, isFocused, onPress, onLongPress } = describeTab(route, index);
    // The rail has no room to say where it would lead, so there a place stays itself.
    const lead = sideRail ? undefined : leads[route.name as keyof Leads];
    return {
      key: route.key,
      label,
      line: lead?.line,
      accessibilityLabel: `${options.tabBarAccessibilityLabel ?? label} tab`,
      testID: `bottom-tab-${(titleForVisibleTab(route.name) ?? label).toLowerCase()}`,
      lit: isFocused,
      face: route.name === '(you)',
      onPress: lead?.go ?? onPress,
      onLongPress,
    };
  });
  // A sheet or a tray stands where the lamp does. A page being read only asks for quiet.
  const gone = stand === 'gone';

  const lane = adaptiveFloatLane(adaptiveLayout);
  if (sideRail) {
    return (
      <TodayTour lane={lane} hasLamp={false} front={front}>
        <SideRailTabs
          rail={sideRail}
          folded={sideRailFolded}
          // The rail covers no content, so a scroll never hides it. Only an open sheet or a book opening does.
          hidden={gone}
          onRowRect={publishRailRect}
          tabs={places.map(({ lit, ...place }) => ({ ...place, selected: lit }))}
        />
      </TodayTour>
    );
  }

  return (
    <TodayTour lane={lane} hasLamp front={front}>
      <Lamp
        items={places}
        // On an open folding phone it stands in the middle of the second page, never on the fold.
        lane={lane}
        quiet={stand === 'low'}
        gone={gone}
        onRect={publishLampRect}
      />
    </TodayTour>
  );
}

export default function TabLayout() {
  useOneSetOfTabs();
  // A second set of tabs can lie over this one.
  const front = useIsFocused();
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
          <CustomTabBar {...props} front={front} />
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
            tabBarAccessibilityLabel: 'You, your profile',
          }}
        />
      </Tabs>
      <NoteDraftDock />
      <ListeningBar />
      <WelcomeBack />
    </View>
  );
}
