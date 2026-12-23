/**
 * CompanionHelpSheet
 * What the companion is, and the crisis lines, one tap from the chat history.
 * The crisis lines come first: a reader who opens this in distress should not
 * have to read past anything to reach them.
 */
import React from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Sheet } from '@/components/ui/Sheet';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Spacing } from '@/constants/spacing';
import { CRISIS_LINKS } from '@/lib/crisis-words';
import { logger } from '@/lib/logger';
import { LEGAL_LINKS } from '@/lib/push-notification-helpers';
import { useTheme } from '@/lib/theme';

function open(url: string) {
  Linking.openURL(url).catch((err) => logger.warn('[CompanionHelpSheet] Could not open link', err));
}

interface CompanionHelpSheetProps {
  visible: boolean;
  onClose: () => void;
}

export function CompanionHelpSheet({ visible, onClose }: CompanionHelpSheetProps) {
  const { colors } = useTheme();
  const headingStyle = [styles.heading, { color: colors.text }];
  const bodyStyle = [styles.body, { color: colors.textMuted }];

  return (
    <Sheet visible={visible} onClose={onClose} bottomPadding={Spacing['6']}>
      <View testID="companion-help-sheet">
        <Text accessibilityRole="header" style={headingStyle}>
          If you need someone now
        </Text>
        <Text style={bodyStyle}>
          In the US, these lines are free, confidential and open day and night. If you are in danger, call 911.
        </Text>
        <View style={styles.actions}>
          <Button
            variant="secondary"
            fullWidth
            label="Call or text 988"
            accessibilityHint="Calls the Suicide and Crisis Lifeline"
            onPress={() => open(CRISIS_LINKS.call988)}
          />
          <Button
            variant="secondary"
            fullWidth
            label="Text HOME to 741741"
            accessibilityHint="Opens a message to the Crisis Text Line"
            onPress={() => open(CRISIS_LINKS.text741741)}
          />
          <Button
            variant="secondary"
            fullWidth
            label="Domestic violence: 1-800-799-7233"
            accessibilityHint="Calls the National Domestic Violence Hotline"
            onPress={() => open(CRISIS_LINKS.callAbuseHotline)}
          />
          <Button
            variant="secondary"
            fullWidth
            label="Sexual assault: 1-800-656-4673"
            accessibilityHint="Calls the National Sexual Assault Hotline"
            onPress={() => open(CRISIS_LINKS.callAssaultHotline)}
          />
          <Button
            variant="secondary"
            fullWidth
            label="Child abuse: 1-800-422-4453"
            accessibilityHint="Calls the Childhelp National Child Abuse Hotline"
            onPress={() => open(CRISIS_LINKS.callChildHotline)}
          />
        </View>

        <Text accessibilityRole="header" style={[headingStyle, styles.nextSection]}>
          About your companion
        </Text>
        <Text style={bodyStyle}>
          Your companion is AI, not a person. It can get things wrong, so check what matters against Scripture and with
          people you trust. It does not replace a pastor, a counselor or a doctor.
        </Text>
        <Button
          variant="ghost"
          size="sm"
          label="Privacy Policy"
          accessibilityRole="link"
          onPress={() => open(LEGAL_LINKS.privacy)}
          style={styles.privacy}
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  heading: {
    fontFamily: FontFamily.display,
    fontSize: FontSize.lg,
    lineHeight: Leading[24],
  },
  body: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.sm,
    lineHeight: Leading[22],
    marginTop: Spacing['2'],
  },
  actions: {
    gap: Spacing['2'],
    marginTop: Spacing['4'],
  },
  nextSection: {
    marginTop: Spacing['8'],
  },
  privacy: {
    alignSelf: 'flex-start',
    marginTop: Spacing['2'],
  },
});
