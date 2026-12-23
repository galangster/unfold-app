import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut, Keyframe, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { sideRailGroupStyles } from '@/components/SideRail';
import { AppText as Text } from '@/components/ui/AppText';
import { PressScale } from '@/components/ui/PressScale';
import { alpha } from '@/components/ui/utils/alpha';
import { ListIcon, XIcon } from '@/components/icons';
import { Duration, Ease } from '@/constants/animations';
import { FontFamily, FontSize } from '@/constants/fonts';
import { Corner } from '@/constants/radius';
import { elevated } from '@/constants/shadows';
import { IconSize, PressOpacity, Spacing, IconWeight, Size, Stroke } from '@/constants/spacing';
import { SIDE_RAIL_TAB_HEIGHT, type SideRail as SideRailFrame } from '@/lib/side-rail';
import { useTheme } from '@/lib/theme';
import { Touch } from '@/lib/haptics';
import { Tint } from '@/constants/tint';

export type SideRailTab = {
  key: string;
  label: string;
  accessibilityLabel: string;
  testID: string;
  selected: boolean;
  renderIcon: () => ReactNode;
  onPress: () => void;
  onLongPress: () => void;
};

/** Padding plus hairline on each side of a group. */
const GROUP_EDGE = Spacing['0.5'] + Stroke.hair;
const MENU_ENTER_SCALE = 0.96;

const fadeIn = FadeIn.duration(Duration.fast).easing(Ease.out);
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
        <Pressable
          testID="side-rail-backdrop"
          onPress={closeMenu}
          accessible={false}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      {showMenu ? (
        <Animated.View
          entering={reducedMotion ? fadeIn : menuIn}
          exiting={reducedMotion ? fadeOut : menuOut}
          accessibilityViewIsModal
          onAccessibilityEscape={closeMenu}
          style={[
            styles.menu,
            { right: rail.right + rail.width + Spacing['2'], bottom: rail.bottom, backgroundColor: colors.backgroundElevated },
            elevated('lg', isDark),
          ]}
        >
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
              {tab.renderIcon()}
              <Text style={[styles.menuLabel, { color: tab.selected ? colors.accent : colors.text }]}>{tab.label}</Text>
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
          folded ? sideRailGroupStyles.quiet : { backgroundColor: colors.backgroundElevated, borderColor: colors.border },
          fold,
        ]}
      >
        {folded ? (
          <Animated.View key="menu" entering={fadeIn} exiting={fadeOut} style={styles.layer}>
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
              {showMenu
                ? <XIcon size={IconSize.xl} color={colors.text} weight={IconWeight.base} />
                : <ListIcon size={IconSize.xl} color={colors.text} weight={IconWeight.base} />}
              <Text numberOfLines={1} maxFontSizeMultiplier={1} style={[styles.tabLabel, { color: colors.textMuted }]}>Menu</Text>
            </PressScale>
          </Animated.View>
        ) : (
          <Animated.View key="tabs" entering={fadeIn} exiting={fadeOut} style={styles.layer}>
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
                  style={[styles.tab, tab.selected && { backgroundColor: alpha(colors.accent, Tint.firm) }]}
                >
                  {tab.renderIcon()}
                  <Text
                    numberOfLines={1}
                    maxFontSizeMultiplier={1}
                    style={[styles.tabLabel, { color: tab.selected ? colors.accent : colors.textMuted }]}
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
    justifyContent: 'center',
    gap: Spacing['0.5'],
    borderRadius: Corner.iconButtonLarge,
  },
  tabLabel: {
    alignSelf: 'stretch',
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.micro,
    letterSpacing: 0,
    textAlign: 'center',
  },
  menu: {
    position: 'absolute',
    minWidth: 208, // Grows with large text, so a long name never pushes into its icon.
    borderRadius: Corner.cardLead,
    padding: Spacing['1.5'],
    transformOrigin: 'bottom right',
  },
  menuRow: {
    minHeight: Size.large,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['3'],
    paddingHorizontal: Spacing['3'],
  },
  menuLabel: { flexShrink: 1, fontFamily: FontFamily.uiMedium, fontSize: FontSize.base },
});
