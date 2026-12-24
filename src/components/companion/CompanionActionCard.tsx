/**
 * CompanionActionCard — what the companion did in the app, or is about to.
 * It sits under the reply that speaks about it: what it is, the choices while
 * there are any, and then the way back.
 */
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { AppText as Text } from '@/components/ui/AppText';
import { alpha, Button, Card, Spinner } from '@/components/ui';
import { ArrowCounterClockwiseIcon, CheckIcon, SparkleIcon } from '@/components/icons';
import { IconSize, IconWeight, Size, Spacing } from '@/constants/spacing';
import { Radius } from '@/constants/radius';
import { Tint } from '@/constants/tint';
import { Type } from '@/constants/typography';
import { Arrive } from '@/lib/arrive';
import { companionAction } from '@/lib/companion-actions/registry';
import type { CompanionActionRecord } from '@/lib/companion-actions/types';
import { smartQuotes } from '@/lib/smart-quotes';
import { useTheme } from '@/lib/theme';
import { ACTION_ICONS } from './action-icons';

export interface ActionCardHandlers {
  onChoose: (messageId: string, option: number) => void;
  onKeep: (messageId: string) => void;
  onUndo: (messageId: string) => void;
  onOpen: (messageId: string) => void;
}

const ENTERING = Arrive.rise();
const CHANGING = Arrive.quick();
/** Two choices share a line. More become a list. */
const SIDE_BY_SIDE = 1;

interface Props extends ActionCardHandlers {
  messageId: string;
  action: CompanionActionRecord;
  working: boolean;
  still: boolean;
}

export function CompanionActionCard({ messageId, action, working, still, onChoose, onKeep, onUndo, onOpen }: Props) {
  const { colors } = useTheme();
  if (action.state === 'dismissed') return null;

  const Icon = ACTION_ICONS[companionAction(action.id)?.icon ?? 'spark'] ?? SparkleIcon;
  const done = action.state === 'done';
  const undone = action.state === 'undone';
  const options = action.state === 'offered' || action.state === 'failed' ? action.options ?? [] : [];
  const listed = options.length > SIDE_BY_SIDE;
  const waits = action.state === 'offered' || action.state === 'asking';
  const hasFoot = !working && (options.length > 0 || Boolean(action.keep && waits) || Boolean(action.undo && done) || Boolean(action.open));

  return (
    <Animated.View entering={still ? undefined : ENTERING} style={styles.place}>
      <Card variant="subtle" padding={Spacing['4']} testID={`companion-action-${action.id}`}>
        <View style={styles.head} accessible accessibilityLabel={[action.title, action.detail, working ? 'Working on it' : undone ? 'Undone' : done ? 'Done' : null].filter(Boolean).join(', ')}>
          <View style={[styles.well, { backgroundColor: alpha(colors.accent, undone ? Tint.whisper : Tint.fill) }]}>
            {working ? <Spinner size="small" /> : (
              <Animated.View key={action.state} entering={still ? undefined : CHANGING}>
                {done
                  ? <CheckIcon size={IconSize.lg} color={colors.accent} weight={IconWeight.small} />
                  : <Icon size={IconSize.lg} color={undone ? colors.textMuted : colors.accent} weight={IconWeight.base} />}
              </Animated.View>
            )}
          </View>
          <View style={styles.words}>
            <Text style={[styles.title, { color: undone ? colors.textMuted : colors.text }]}>{smartQuotes(action.title)}</Text>
            {undone || action.detail ? (
              <Text numberOfLines={4} style={[styles.detail, { color: colors.textMuted }]}>{undone ? 'Undone' : smartQuotes(action.detail!.replace(/\s+/g, ' '))}</Text>
            ) : null}
          </View>
        </View>

        {hasFoot && (
          <Animated.View key={`foot-${action.state}`} entering={still ? undefined : CHANGING} style={listed ? styles.list : styles.foot}>
            {options.map(({ label, destructive }, index) => (
              <Button
                key={label + index}
                size="md"
                variant={destructive ? 'destructive' : listed ? 'secondary' : 'soft'}
                destructiveStyle="outline"
                label={smartQuotes(label)}
                onPress={() => onChoose(messageId, index)}
                fullWidth={listed}
              />
            ))}
            {waits && action.keep ? (
              <Button size="md" variant="ghost" quiet label={action.keep} onPress={() => onKeep(messageId)} fullWidth={listed} />
            ) : null}
            {action.open && !waits ? (
              <Button size="md" variant="soft" label={action.open.label} onPress={() => onOpen(messageId)} />
            ) : null}
            {action.undo && done ? (
              <Button
                size="md"
                variant="ghost"
                quiet
                label="Undo"
                accessibilityHint="Puts it back the way it was"
                icon={<ArrowCounterClockwiseIcon weight={IconWeight.base} />}
                onPress={() => onUndo(messageId)}
              />
            ) : null}
          </Animated.View>
        )}
      </Card>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  place: { marginTop: Spacing['3'] },
  head: { flexDirection: 'row', alignItems: 'center', gap: Spacing['3'] },
  well: { width: Size.small, height: Size.small, borderRadius: Radius.full, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start' },
  words: { flex: 1, gap: Spacing['0.5'] },
  title: { ...Type.block.medium.base },
  detail: { ...Type.block.text.sm },
  foot: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing['2'], marginTop: Spacing['3.5'] },
  list: { gap: Spacing['2'], marginTop: Spacing['3.5'] },
});
