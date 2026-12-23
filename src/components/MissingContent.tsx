/**
 * The full-screen state for something that is not here: a removed entry, a
 * series this device no longer holds, a link that leads nowhere. It says what
 * happened, then gives one clear way on, so no reader is left on a blank page.
 *
 * The caller owns the screen around it (safe area, header, background).
 */
import { StyleSheet, View } from 'react-native';
import { MagnifyingGlassIcon } from '@/components/icons';
import { EmptyState } from '@/components/ui/EmptyState';

interface MissingContentProps {
  title: string;
  message?: string;
  actionLabel: string;
  onAction: () => void;
  testID?: string;
}

export function MissingContent({ title, message, actionLabel, onAction, testID }: MissingContentProps) {
  return (
    <View style={styles.container} testID={testID}>
      <EmptyState icon={MagnifyingGlassIcon} title={title} message={message} actionLabel={actionLabel} onAction={onAction} />
    </View>
  );
}

const styles = StyleSheet.create({ container: { flex: 1, justifyContent: 'center' } });
