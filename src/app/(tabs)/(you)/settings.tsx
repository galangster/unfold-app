import { View, ScrollView, useWindowDimensions } from 'react-native';
import { FacingPanes } from '@/components/ui/FacingPanes';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { resolveAdaptivePanes } from '@/lib/adaptive-layout';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Spacing } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { useAmbientPlayerScrollPadding } from '@/lib/ambient-sound-chrome';
import { useCrossTabBack } from '@/hooks/useCrossTabBack';
import { SettingsDoors } from '@/components/settings/SettingsDoors';
import { SettingsGroupPage, useOpenSettingsGroup } from '@/components/settings/SettingsGroupPage';
import { GroupNamedByPage } from '@/components/settings/SettingsSectionHeader';
import { SETTINGS_TITLES } from '@/components/settings/settings-sections';

/**
 * One group of settings under its own name, when a row on You or the companion
 * asks for it with `section`. Without one it is every setting, which is what
 * the reader's and the Bible's reading settings open.
 */
export default function SettingsScreen() {
  const { fontScale } = useWindowDimensions();
  const adaptiveLayout = useAdaptiveLayout();
  const { colors } = useTheme();
  const { handleBack } = useCrossTabBack();
  const paddingBottom = useAmbientPlayerScrollPadding(100);
  // Two pages keep the list beside the group, so its name is over the group and the list has the page's.
  const panes = resolveAdaptivePanes(adaptiveLayout);
  const { asked, shown, show } = useOpenSettingsGroup();

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }} testID="settings-screen">
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right']}>
        <ScreenHeader title={asked && !panes ? SETTINGS_TITLES[asked] : 'Settings'} spansPages={panes !== null} onBack={handleBack} backTestID="settings-back-button" />

        <FacingPanes
          panes={panes}
          first={panes ? (
            <ScrollView
              key={fontScale}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingTop: Spacing[3], paddingBottom }}
              showsVerticalScrollIndicator={false}
            >
              <GroupNamedByPage.Provider value>
                <SettingsDoors beside={{ shown, onShow: show }} />
              </GroupNamedByPage.Provider>
            </ScrollView>
          ) : null}
          // Kept through a turn or a fold, with any sheet open on it. Another group starts at its own top.
          second={<SettingsGroupPage key={`${asked ?? 'all'}-${fontScale}`} section={panes ? shown : asked} />}
          unpaired="stack"
        />
      </SafeAreaView>
    </View>
  );
}
