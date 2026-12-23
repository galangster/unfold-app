/**
 * Buttons for the crisis lines a reply gives, right under its words. Someone
 * reading "call or text 988" here should not have to remember the number and
 * leave the app to dial it. Only the lines the reply names are shown.
 */
import { Linking, StyleSheet, View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { Spacing } from '@/constants/spacing';
import { crisisLinesIn } from '@/lib/companion-suggestions';
import { CRISIS_LINKS } from '@/lib/crisis-words';
import { logger } from '@/lib/logger';

function open(url: string) {
  Linking.openURL(url).catch((err) => logger.warn('[CrisisLineButtons] Could not open link', err));
}

export function CrisisLineButtons({ text }: { text: string }) {
  const { lifeline, textLine, abuseHotline } = crisisLinesIn(text);
  if (!lifeline && !textLine && !abuseHotline) return null;

  return (
    <View testID="companion-crisis-lines" style={styles.lines}>
      {lifeline && (
        <View style={styles.pair}>
          <Button
            variant="secondary"
            label="Call 988"
            accessibilityHint="Calls the Suicide and Crisis Lifeline"
            onPress={() => open(CRISIS_LINKS.call988)}
            style={styles.half}
          />
          <Button
            variant="secondary"
            label="Text 988"
            accessibilityHint="Opens a message to the Suicide and Crisis Lifeline"
            onPress={() => open(CRISIS_LINKS.text988)}
            style={styles.half}
          />
        </View>
      )}
      {textLine && (
        <Button
          variant="secondary"
          fullWidth
          label="Text HOME to 741741"
          accessibilityHint="Opens a message to the Crisis Text Line"
          onPress={() => open(CRISIS_LINKS.text741741)}
        />
      )}
      {abuseHotline && (
        <Button
          variant="secondary"
          fullWidth
          label="Call 1-800-799-7233"
          accessibilityHint="Calls the National Domestic Violence Hotline"
          onPress={() => open(CRISIS_LINKS.callAbuseHotline)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  lines: { gap: Spacing['2'], marginTop: Spacing['4'] },
  pair: { flexDirection: 'row', gap: Spacing['2'] },
  half: { flex: 1 },
});
