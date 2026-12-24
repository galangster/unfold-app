/**
 * CompanionTalkSheet
 * The companion made the reader's own, from inside the chat: how it looks and
 * how it talks. Opens from the companion in the header and from the foot of
 * the chat history.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { CompanionLookOptions } from '@/components/companion/CompanionLookOptions';
import { CompanionPersonalityOptions } from '@/components/companion/CompanionPersonalityOptions';
import { AppText as Text } from '@/components/ui/AppText';
import { Sheet } from '@/components/ui/Sheet';
import { Spacing } from '@/constants/spacing';
import { useUnfoldStore } from '@/lib/store';
import { resolveCompanionDisplayName, resolveCompanionLabel } from '@/lib/support-clarity';
import { Type, Typography } from '@/constants/typography';
import { useTheme } from '@/lib/theme';

/** "How Theo talks", or "How your companion talks" when it has no name. */
export function useCompanionTalkTitle(): string {
  const name = useUnfoldStore((state) => resolveCompanionDisplayName(state.user?.companionName, state.companionName));
  return `How ${name ?? 'your companion'} talks`;
}

/** The companion's name, or "Companion", for sentences about it. */
export function useCompanionLabel(): string {
  return useUnfoldStore((state) => resolveCompanionLabel(state.user?.companionName, state.companionName));
}

interface CompanionTalkSheetProps {
  visible: boolean;
  onClose: () => void;
}

export function CompanionTalkSheet({ visible, onClose }: CompanionTalkSheetProps) {
  const { colors } = useTheme();
  const title = useCompanionTalkTitle();

  return (
    <Sheet visible={visible} onClose={onClose} bottomPadding={Spacing['4']}>
      <View testID="companion-talk-sheet">
        <CompanionLookOptions />
        <Text accessibilityRole="header" style={[styles.title, styles.after, { color: colors.text }]}>
          {title}
        </Text>
        <Text style={[styles.note, { color: colors.textMuted }]}>
          Starts with the next reply.
        </Text>
        <CompanionPersonalityOptions />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  title: {
    ...Typography.sheetTitle,
  },
  after: { marginTop: Spacing['8'] },
  note: {
    ...Type.read.text.sm,
    marginTop: Spacing['2'],
    marginBottom: Spacing['4'],
  },
});
