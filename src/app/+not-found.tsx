import { useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MissingContent } from '@/components/MissingContent';
import { useTheme } from '@/lib/theme';

/**
 * Any route the app does not have. `/` sorts readers itself: someone who has
 * finished setup goes to Today, and a new install goes to the welcome screen.
 */
export default function NotFoundScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]} testID="not-found-screen">
      <MissingContent
        title="This page isn’t here"
        message="The link may be old, or the page may have moved."
        actionLabel="Open Unfold"
        onAction={() => router.replace('/')}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ screen: { flex: 1 } });
