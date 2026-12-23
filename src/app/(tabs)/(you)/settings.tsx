import { View, ScrollView, useWindowDimensions } from 'react-native';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { adaptiveFrameStyle } from '@/lib/adaptive-layout';
import { useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Spacing } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { useCrossTabBack } from '@/hooks/useCrossTabBack';
import {
  ProfileSettingsSections,
  useSettingsSectionScroll,
} from '@/components/settings/ProfileSettingsSections';

/**
 * Compatibility path for old settings links and section parameters.
 * Profile now shows the same sections; this screen keeps a back caret for
 * deep links and cross-tab pushes.
 */
export default function SettingsScreen() {
  const { fontScale } = useWindowDimensions();
  const adaptiveLayout = useAdaptiveLayout();
  const settingsFrameStyle = adaptiveFrameStyle(adaptiveLayout.clusterMaxWidth);
  const { colors } = useTheme();
  const { section } = useLocalSearchParams<{ section?: string }>();
  const { handleBack } = useCrossTabBack();
  const { scrollViewRef, handleScrollLayout, handleSectionLayout } = useSettingsSectionScroll(section);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }} testID="settings-screen">
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right']}>
        <ScreenHeader title="Settings" onBack={handleBack} backTestID="settings-back-button" />

        <ScrollView
          key={fontScale}
          ref={scrollViewRef}
          onLayout={handleScrollLayout}
          contentContainerStyle={{ paddingTop: Spacing[3], paddingBottom: Spacing[24] }}
          showsVerticalScrollIndicator={false}
        >
          <View style={settingsFrameStyle}>
            <ProfileSettingsSections onSectionLayout={handleSectionLayout} />
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}
