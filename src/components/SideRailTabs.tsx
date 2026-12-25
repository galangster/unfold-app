import { Arrive } from '@/lib/arrive';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeOut, Keyframe, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { sideRailGroupStyles } from '@/components/SideRail';
import { AppText as Text } from '@/components/ui/AppText';
import { TapAway } from '@/components/ui/TapAway';
import { PressScale } from '@/components/ui/PressScale';
import { PlaceSigns } from '@/components/navigation/PlaceSigns';
import { Duration, Ease } from '@/constants/animations';
import { Corner } from '@/constants/radius';
import { elevated } from '@/constants/shadows';
import { PressOpacity, Spacing, Size } from '@/constants/spacing';
import { SIDE_RAIL_TAB_HEIGHT, type SideRail as SideRailFrame } from '@/lib/side-rail';
import { useTheme } from '@/lib/theme';
import { Touch } from '@/lib/haptics';
import { Tracking } from '@/constants/fonts';
import { TextCap, Type } from '@/constants/typography';

export type SideRailTab = {
  key: string;
  label: string;
  accessibilityLabel: string;
  testID: string;
  selected: boolean;
  onPress: () => void;
  onLongPress: () => void;
};

/** Padding on each side of a group. */
const GROUP_EDGE = Spacing['0.5'];
/** From the top of a row down to the middle of its sign. The name is under it. */
const SIGN_MIDDLE = Spacing['6'];
/** As large as the rail is wide, less some air. */
const SIGN_SCALE = 1.15;
/** A long name gets this much smaller, and then ends in dots. */
const NAME_MIN_SCALE = 0.8;
const MENU_ENTER_SCALE = 0.96;

const fadeIn = Arrive.quick();
const fadeOut = FadeOut.duration(Duration.instant).easing(Ease.out);
// The menu grows out of the button that opened it, and goes back there.
const menuIn = new Keyframe({
  from: { opacity: 0, transform: [{ scale: MENU_ENTER_SCALE }] },
  to: { opacity: 1, transform: [{ scale: 1 }], easing: Ease.out },
}).duration(Duration.fast);
const menuOut = new Keyframe({
  from: { opacity: 1, transform: [{ scale: 1 }] },
  to: { opacity: 0, transform: [{ scale: MENU_ENTER_SCALE }], easing: Ease.out },
}).duration(Duration.instant);

/** The app's tabs in the rail. While a reading screen is in front they fold into one Menu button. */
export function SideRailTabs({ rail, tabs, folded, hidden, onRowRect }: {
  rail: SideRailFrame;
  tabs: SideRailTab[];
  folded: boolean;
  hidden: boolean;
  /** Where the tabs sit on screen, for the first-run tour. */
  onRowRect: (view: View | null) => void;
}) {
  const { colors, isDark } = useTheme();
  const reducedMotion = useReducedMotion();
  const [menuOpen, setMenuOpen] = useState(false);
  const rowRef = useRef<View>(null);
  const showMenu = menuOpen && folded && !hidden;

  useEffect(() => {
    if (!folded || hidden) setMenuOpen(false);
  }, [folded, hidden]);

  const closeMenu = () => setMenuOpen(false);
  const count = tabs.length;
  const lit = tabs.findIndex((tab) => tab.selected);
  const inner = rail.width - GROUP_EDGE * 2;
  const { width: windowWidth } = useWindowDimensions();
  const menuRight = rail.right + rail.width + Spacing['2'];
  const openness = useSharedValue(folded ? 0 : 1);
  useEffect(() => {
    openness.value = withTiming(folded ? 0 : 1, { duration: reducedMotion ? 0 : Duration.normal, easing: Ease.out });
  }, [folded, openness, reducedMotion]);
  // The five tabs close down into the Menu button at the foot of the rail, and open back out of it.
  const fold = useAnimatedStyle(() => ({
    height: SIDE_RAIL_TAB_HEIGHT * (1 + (count - 1) * openness.value) + GROUP_EDGE * 2,
  }));

  return (
    <View
      testID="side-rail"
      pointerEvents={hidden ? 'none' : 'box-none'}
      accessibilityElementsHidden={hidden}
      importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
      style={[StyleSheet.absoluteFill, hidden && styles.hidden]}
    >
      {showMenu ? (
        <TapAway testID="side-rail-backdrop" onPress={closeMenu} />
      ) : null}
      {showMenu ? (
        <Animated.View
          entering={reducedMotion ? fadeIn : menuIn}
          exiting={reducedMotion ? fadeOut : menuOut}
          accessibilityViewIsModal
          onAccessibilityEscape={closeMenu}
          style={[
            styles.menu,
            { right: menuRight, maxWidth: windowWidth - menuRight - Spacing['4'], bottom: rail.bottom, backgroundColor: colors.backgroundElevated },
            elevated('lg', isDark),
          ]}
        >
          <View pointerEvents="none" style={styles.menuSigns}>
            <PlaceSigns lit={lit} width={Size.large} height={Size.large * count} row={Size.large} x={Size.large / 2} y={Size.large / 2} />
          </View>
          {tabs.map((tab) => (
            <PressScale
              activeOpacity={PressOpacity.default}
              key={tab.key}
              onPress={() => {
                closeMenu();
                tab.onPress();
              }}
              testID={`${tab.testID}-menu`}
              accessibilityRole="button"
              accessibilityState={{ selected: tab.selected }}
              accessibilityLabel={tab.accessibilityLabel}
              style={styles.menuRow}
            >
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={NAME_MIN_SCALE} maxFontSizeMultiplier={TextCap.control} style={[styles.menuLabel, { color: tab.selected ? colors.text : colors.accent }]}>{tab.label}</Text>
            </PressScale>
          ))}
        </Animated.View>
      ) : null}

      <Animated.View
        pointerEvents="box-none"
        style={[
          sideRailGroupStyles.group,
          styles.tabs,
          { right: rail.right, bottom: rail.bottom, width: rail.width },
          fold,
        ]}
      >
        {folded ? (
          <Animated.View key="menu" entering={fadeIn} exiting={fadeOut} style={styles.layer}>
            <PlaceSigns folded lit={showMenu ? 0 : -1} width={inner} height={SIDE_RAIL_TAB_HEIGHT} row={SIDE_RAIL_TAB_HEIGHT} x={inner / 2} y={SIGN_MIDDLE} />
            <PressScale
              activeOpacity={PressOpacity.default}
              onPress={() => {
                Touch.tap();
                setMenuOpen((open) => !open);
              }}
              testID="side-rail-menu"
              accessibilityRole="button"
              accessibilityState={{ expanded: showMenu }}
              accessibilityLabel={showMenu ? 'Close menu' : 'Menu'}
              accessibilityHint={showMenu ? undefined : 'Shows Today, Devotional, Bible, your companion and Journal'}
              accessibilityShowsLargeContentViewer
              accessibilityLargeContentTitle="Menu"
              style={styles.tab}
            >
              <Text numberOfLines={1} maxFontSizeMultiplier={TextCap.fixed} style={[styles.tabLabel, { color: colors.accent }]}>{showMenu ? 'Close' : 'Menu'}</Text>
            </PressScale>
          </Animated.View>
        ) : (
          <Animated.View key="tabs" entering={fadeIn} exiting={fadeOut} style={styles.layer}>
            <PlaceSigns lit={lit} width={inner} height={SIDE_RAIL_TAB_HEIGHT * count} row={SIDE_RAIL_TAB_HEIGHT} scale={SIGN_SCALE} x={inner / 2} y={SIGN_MIDDLE} />
            <View ref={rowRef} onLayout={() => onRowRect(rowRef.current)} collapsable={false}>
              {tabs.map((tab) => (
                <PressScale
                  activeOpacity={PressOpacity.default}
                  key={tab.key}
                  onPress={tab.onPress}
                  onLongPress={tab.onLongPress}
                  testID={tab.testID}
                  accessibilityRole="button"
                  accessibilityState={{ selected: tab.selected }}
                  accessibilityLabel={tab.accessibilityLabel}
                  accessibilityHint={`Switches to the ${tab.label} tab`}
                  accessibilityShowsLargeContentViewer
                  accessibilityLargeContentTitle={tab.label}
                  style={styles.tab}
                >
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={NAME_MIN_SCALE}
                    maxFontSizeMultiplier={TextCap.fixed}
                    style={[styles.tabLabel, { color: tab.selected ? colors.text : colors.accent }]}
                  >
                    {tab.label}
                  </Text>
                </PressScale>
              ))}
            </View>
          </Animated.View>
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  hidden: { opacity: 0 },
  tabs: { position: 'absolute', overflow: 'hidden' },
  /** Anchored at the foot, so tabs keep their place while the group closes over them. */
  layer: { position: 'absolute', left: Spacing['0.5'], right: Spacing['0.5'], bottom: Spacing['0.5'] },
  tab: {
    height: SIDE_RAIL_TAB_HEIGHT,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  tabLabel: {
    alignSelf: 'stretch',
    ...Type.line.title.xs,
    letterSpacing: Tracking.wide,
    textAlign: 'center',
  },
  menu: {
    position: 'absolute',
    minWidth: 208, // Grows with large text and long names, up to the far edge of the window.
    borderRadius: Corner.cardLead,
    padding: Spacing['1.5'],
    transformOrigin: 'bottom right',
  },
  menuRow: {
    height: Size.large,
    flexDirection: 'row',
    alignItems: 'center',
    // The signs stand in the space before the names.
    paddingLeft: Size.large + Spacing['2'],
    paddingRight: Spacing['3'],
  },
  menuSigns: { position: 'absolute', left: Spacing['1.5'], top: Spacing['1.5'], bottom: Spacing['1.5'], width: Size.large },
  menuLabel: { flexShrink: 1, ...Type.line.title.lg, letterSpacing: Tracking.wide },
});
