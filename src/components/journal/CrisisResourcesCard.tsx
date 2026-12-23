import { useEffect } from 'react';
import { AccessibilityInfo, Linking, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Duration, Ease } from '@/constants/animations';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Spacing } from '@/constants/spacing';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { CRISIS_LINKS, type CrisisMentions } from '@/lib/crisis-words';
import { logger } from '@/lib/logger';
import { useTheme } from '@/lib/theme';

function open(url: string) {
  Linking.openURL(url).catch((err) => logger.warn('[CrisisResourcesCard] Could not open link', err));
}

type Line = { label: string; hint: string; url: string };
type Group = { id: string; name: string; spoken: string; lines: Line[] };

const LIFELINES: Group = {
  id: 'lifelines',
  name: 'Crisis lines',
  spoken: 'You can call or text 988, or text HOME to 741741.',
  lines: [
    { label: 'Call or text 988', hint: 'Calls the Suicide and Crisis Lifeline', url: CRISIS_LINKS.call988 },
    { label: 'Text HOME to 741741', hint: 'Opens a message to the Crisis Text Line', url: CRISIS_LINKS.text741741 },
  ],
};

const ASSAULT: Group = {
  id: 'assault',
  name: 'Sexual assault hotline',
  spoken: 'For sexual assault, call 1-800-656-4673 or text HOPE to 64673.',
  lines: [
    { label: 'Call 1-800-656-4673', hint: 'Calls the National Sexual Assault Hotline', url: CRISIS_LINKS.callAssaultHotline },
    { label: 'Text HOPE to 64673', hint: 'Opens a message to the National Sexual Assault Hotline', url: CRISIS_LINKS.textAssaultHotline },
  ],
};

const ABUSE: Group = {
  id: 'abuse',
  name: 'Domestic violence hotline',
  spoken: 'For abuse, call 1-800-799-7233 or text START to 88788.',
  lines: [
    { label: 'Call 1-800-799-7233', hint: 'Calls the National Domestic Violence Hotline', url: CRISIS_LINKS.callAbuseHotline },
    { label: 'Text START to 88788', hint: 'Opens a message to the National Domestic Violence Hotline', url: CRISIS_LINKS.textAbuseHotline },
  ],
};

/**
 * The line for what the reader is living through comes first, unless they name
 * suicide or self-harm. Then 988 does. The Companion's replies keep this order.
 */
function groupsFor({ selfHarm, abuse, assault }: CrisisMentions): Group[] {
  const own = [...(assault ? [ASSAULT] : []), ...(abuse ? [ABUSE] : [])];
  return selfHarm ? [LIFELINES, ...own] : [...own, LIFELINES];
}

/**
 * Shown under the journal while the reader's writing names suicide,
 * self-harm, abuse or sexual assault. It never blocks writing or saving.
 */
export function CrisisResourcesCard({ crisis }: { crisis: CrisisMentions }) {
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const groups = groupsFor(crisis);
  const spoken = groups.map((group) => group.spoken).join(' ');

  // The card mounts below the input the reader is typing in, out of focus,
  // so a screen reader would never reach it on its own. It speaks again when
  // what they write brings up another line.
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(`Help is below. ${spoken}`);
  }, [spoken]);

  return (
    <Animated.View
      entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)}
      style={styles.wrapper}
      testID="journal-crisis-card"
    >
      <Card variant="subtle" padding={Spacing['5']}>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
          You don't have to carry this alone.
        </Text>
        {groups.map((group) => (
          <View key={group.id} style={styles.actions}>
            {groups.length > 1 && <Text style={[styles.name, { color: colors.textMuted }]}>{group.name}</Text>}
            {group.lines.map((line) => (
              <Button
                key={line.label}
                variant="secondary"
                fullWidth
                label={line.label}
                accessibilityHint={line.hint}
                onPress={() => open(line.url)}
              />
            ))}
          </View>
        ))}
        <Text style={[styles.note, { color: colors.textMuted }]}>Free, 24/7, confidential.</Text>
      </Card>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginTop: Spacing['8'],
  },
  title: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.base,
    lineHeight: Leading[22],
  },
  actions: {
    gap: Spacing['2'],
    marginTop: Spacing['4'],
  },
  name: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.sm,
  },
  note: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.sm,
    marginTop: Spacing['3'],
  },
});
