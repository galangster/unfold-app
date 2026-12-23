/** Crisis lines, one tap away. Shown wherever a hard day ends, whatever else is offered. */
import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { CrisisResourcesCard } from '@/components/journal/CrisisResourcesCard';
import { Button } from '@/components/ui/Button';
import { Spacing } from '@/constants/spacing';

export function HelpNow() {
  const [open, setOpen] = useState(false);
  if (open) return <CrisisResourcesCard crisis={{ selfHarm: true, abuse: false, assault: false }} />;
  return (
    <Button
      testID="reading-help-now"
      variant="ghost"
      quiet
      label="I need help right now"
      accessibilityHint="Shows crisis lines you can call or text"
      onPress={() => setOpen(true)}
      style={styles.button}
    />
  );
}

const styles = StyleSheet.create({
  button: { alignSelf: 'flex-start', marginTop: Spacing['4'], marginLeft: -Spacing['4'] },
});
