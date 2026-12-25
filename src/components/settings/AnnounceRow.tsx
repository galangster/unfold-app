import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { MegaphoneIcon } from '@/components/icons';
import { useCanAnnounce } from '@/hooks/useCanAnnounce';
import { useTheme } from '@/lib/theme';
import { SettingsRow } from './SettingsRow';
import { getSettingsCardStyle } from './SettingsSectionHeader';

/** Opens the page that writes to every reader. Only the owner's phone shows it. */
export function AnnounceRow() {
  const router = useRouter();
  const { colors } = useTheme();
  if (!useCanAnnounce()) return null;
  return (
    <View style={getSettingsCardStyle(colors)}>
      <SettingsRow
        icon={MegaphoneIcon}
        label="Send a notification"
        detail="To readers. Only your phone shows this"
        last
        onPress={() => router.push('/(tabs)/(you)/announce')}
      />
    </View>
  );
}
