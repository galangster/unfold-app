import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Redirect, Stack, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MethodReader } from '@/components/methods/MethodReader';
import { Button } from '@/components/ui/Button';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Page, Spacing } from '@/constants/spacing';
import { useGuardedBack } from '@/hooks/useGuardedBack';
import { METHOD_SAMPLES } from '@/lib/method-experience-samples';
import { isQaToolsEnabled } from '@/lib/qa-tools';
import { useTheme } from '@/lib/theme';

/** One hand-written day for each study method that has its own screen, to judge on a phone. */
export default function MethodSamples() {
  const { colors } = useTheme();
  const goBack = useGuardedBack();
  const { method } = useLocalSearchParams<{ method?: string }>();
  const [open, setOpen] = useState<string | null>(method ?? null);
  if (!isQaToolsEnabled()) return <Redirect href="/" />;
  const sample = METHOD_SAMPLES.find((one) => one.id === open);
  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ headerShown: false, gestureEnabled: !sample }} />
      {sample ? (
        <MethodReader experience={sample.experience} reference={sample.reference} verses={sample.verses} onClose={() => setOpen(null)} />
      ) : (
        <SafeAreaView style={styles.fill}>
          <ScreenHeader title="Study methods" onBack={goBack} />
          <ScrollView contentContainerStyle={styles.list}>
            {METHOD_SAMPLES.map((one) => (
              <Button key={one.id} variant="secondary" size="lg" label={`${one.title}, ${one.reference}`} onPress={() => setOpen(one.id)} testID={`sample-${one.id}`} />
            ))}
          </ScrollView>
        </SafeAreaView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  list: { paddingHorizontal: Page.gutter, paddingVertical: Spacing['4'], gap: Spacing['3'] },
});
