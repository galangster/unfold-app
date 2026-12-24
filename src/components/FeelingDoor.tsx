import type { StyleProp, ViewStyle } from 'react-native';
import { useRouter } from 'expo-router';
import { CaretRightIcon } from '@/components/icons';
import { Button } from '@/components/ui/Button';
import { IconWeight } from '@/constants/spacing';

/**
 * One quiet line that opens "How are you?", where a word leads to a short
 * passage. It goes under the main thing on a page with no reading to open, so a
 * day without one still has Scripture in it.
 */
export function FeelingDoor({ style }: { style?: StyleProp<ViewStyle> }) {
  const router = useRouter();
  return (
    <Button
      variant="ghost"
      quiet
      testID="feeling-door"
      label="How are you?"
      icon={<CaretRightIcon weight={IconWeight.base} />}
      iconPosition="right"
      accessibilityHint="Pick a word and read a passage for it"
      onPress={() => router.push('/feelings')}
      style={[{ alignSelf: 'center' }, style]}
    />
  );
}
