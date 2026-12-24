/**
 * CompanionActionsSheet — everything the companion can do, in one place.
 * Each row is something a reader can also ask for in their own words. A tap
 * asks for it in the chat, so both ways lead to the same answer.
 */
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { Input, PressFade, Sheet } from '@/components/ui';
import { IconSize, IconWeight, Size, Spacing } from '@/constants/spacing';
import { Type, Typography } from '@/constants/typography';
import { ACTION_GROUPS, COMPANION_ACTIONS } from '@/lib/companion-actions/registry';
import { Touch } from '@/lib/haptics';
import { useTheme } from '@/lib/theme';
import { ACTION_ICONS } from './action-icons';

const SHOWN = COMPANION_ACTIONS.filter((action) => !action.internal);

export function CompanionActionsSheet({ visible, onClose, onChoose }: {
  visible: boolean;
  onClose: () => void;
  onChoose: (id: string) => void;
}) {
  const { colors } = useTheme();
  const [query, setQuery] = useState('');
  const groups = useMemo(() => {
    const wanted = query.trim().toLowerCase();
    return ACTION_GROUPS
      .map((group) => ({
        ...group,
        actions: SHOWN.filter((action) => action.group === group.id
          && (!wanted || `${action.title} ${action.example} ${group.title}`.toLowerCase().includes(wanted))),
      }))
      .filter(({ actions }) => actions.length > 0);
  }, [query]);

  const close = () => {
    setQuery('');
    onClose();
  };

  return (
    <Sheet visible={visible} onClose={close} bottomPadding={Spacing['4']}>
      <View testID="companion-actions-sheet">
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>What I can do</Text>
        <Text style={[styles.note, { color: colors.textMuted }]}>Ask in your own words, or start here.</Text>
        <Input
          value={query}
          onChangeText={setQuery}
          placeholder="Find something"
          accessibilityLabel="Find something I can do"
          autoCorrect={false}
          returnKeyType="search"
        />
        {groups.map((group) => (
          <View key={group.id} style={styles.group}>
            <Text accessibilityRole="header" style={[styles.heading, { color: colors.textMuted }]}>{group.title}</Text>
            {group.actions.map((action) => {
              const Icon = ACTION_ICONS[action.icon];
              return (
                <PressFade
                  key={action.id}
                  onPress={() => {
                    Touch.select();
                    close();
                    onChoose(action.id);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={action.title}
                  accessibilityHint={`You can also say: ${action.example}`}
                  style={styles.row}
                >
                  <Icon size={IconSize.xl} color={colors.accent} weight={IconWeight.base} />
                  <View style={styles.words}>
                    <Text style={[styles.label, { color: colors.text }]}>{action.title}</Text>
                    <Text style={[styles.example, { color: colors.textMuted }]}>{`“${action.example}”`}</Text>
                  </View>
                </PressFade>
              );
            })}
          </View>
        ))}
        {groups.length === 0 && (
          <Text style={[styles.none, { color: colors.textMuted }]}>Nothing by that name. Try asking me in the chat.</Text>
        )}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  title: { ...Typography.sheetTitle },
  note: { ...Type.read.text.sm, marginTop: Spacing['2'], marginBottom: Spacing['4'] },
  group: { marginTop: Spacing['6'] },
  heading: { ...Type.line.medium.sm, marginBottom: Spacing['1'] },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing['3.5'], minHeight: Size.field, paddingVertical: Spacing['2'] },
  words: { flex: 1, gap: Spacing['0.5'] },
  label: { ...Type.block.text.base },
  example: { ...Type.block.text.xs },
  none: { ...Type.read.text.sm, marginTop: Spacing['6'], textAlign: 'center' },
});
