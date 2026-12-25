import { ScrollView, StyleSheet } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { AppText as Text } from '@/components/ui/AppText';
import { Page, Spacing } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { adaptiveFrameStyle, resolveAdaptivePanes } from '@/lib/adaptive-layout';
import { useAmbientPlayerScrollPadding } from '@/lib/ambient-sound-chrome';
import { Arrive } from '@/lib/arrive';
import { useTheme } from '@/lib/theme';
import { ProfileSettingsSections } from './ProfileSettingsSections';
import { SETTINGS_SECTIONS, SETTINGS_TITLES, asSettingsSection, type SettingsSection } from './settings-sections';

/**
 * The group the route asks for, and the one that stands open beside the list: the
 * same, or the first when the route names none. Choosing one writes it to the
 * route, so a link, a turn of the iPad and the reader all speak of one group.
 */
export function useOpenSettingsGroup() {
  const router = useRouter();
  const { section } = useLocalSearchParams<{ section?: string }>();
  const asked = asSettingsSection(section);
  return {
    asked,
    shown: asked ?? SETTINGS_SECTIONS[0],
    show: (next: SettingsSection) => router.setParams({ section: next }),
  };
}

/**
 * One group of settings as a page, or every group without a `section`. As the
 * second of two pages it carries its own name; alone, the page's header has it.
 */
export function SettingsGroupPage({ section }: { section?: SettingsSection }) {
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const layout = useAdaptiveLayout();
  const beside = resolveAdaptivePanes(layout) !== null;
  const paddingBottom = useAmbientPlayerScrollPadding(100);
  return (
    <ScrollView
      testID={`settings-group-${section ?? 'all'}`}
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      contentContainerStyle={{ paddingTop: beside ? Spacing['5'] : Spacing['3'], paddingBottom }}
      showsVerticalScrollIndicator={false}
    >
      <Animated.View entering={reducedMotion || !beside ? undefined : Arrive.soft()} style={beside ? undefined : adaptiveFrameStyle(layout.clusterMaxWidth)}>
        {beside && section ? (
          <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{SETTINGS_TITLES[section]}</Text>
        ) : null}
        <ProfileSettingsSections only={section} />
      </Animated.View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  title: { ...Type.line.title['2xl'], paddingHorizontal: Page.gutter, marginBottom: Spacing['4'] },
});
