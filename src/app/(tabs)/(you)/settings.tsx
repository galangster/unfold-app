import { View, ScrollView, useWindowDimensions } from 'react-native';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { adaptiveFrameStyle } from '@/lib/adaptive-layout';
import { useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Spacing } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { useAmbientPlayerScrollPadding } from '@/lib/ambient-sound-chrome';
import { useCrossTabBack } from '@/hooks/useCrossTabBack';
import { ProfileSettingsSections } from '@/components/settings/ProfileSettingsSections';
import { SETTINGS_TITLES, asSettingsSection } from '@/components/settings/settings-section-scroll';

/**
 * One group of settings under its own name, when a row on You or the companion
 * asks for it with `section`. Without one it is every setting, which is what
 * the reader's and the Bible's reading settings open.
 */
export default function SettingsScreen() {
  const { fontScale } = useWindowDimensions();
  const adaptiveLayout = useAdaptiveLayout();
  const settingsFrameStyle = adaptiveFrameStyle(adaptiveLayout.clusterMaxWidth);
  const { colors } = useTheme();
  const { section } = useLocalSearchParams<{ section?: string }>();
  const { handleBack } = useCrossTabBack();
  const only = asSettingsSection(section);
  const paddingBottom = useAmbientPlayerScrollPadding(100);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }} testID="settings-screen">
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right']}>
        <ScreenHeader title={only ? SETTINGS_TITLES[only] : 'Settings'} onBack={handleBack} backTestID="settings-back-button" />

        <ScrollView
          // Another group starts at its own top.
          key={`${only ?? 'all'}-${fontScale}`}
          automaticallyAdjustKeyboardInsets
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          contentContainerStyle={{ paddingTop: Spacing[3], paddingBottom }}
          showsVerticalScrollIndicator={false}
        >
          <View style={settingsFrameStyle}>
            <ProfileSettingsSections only={only} />
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}
