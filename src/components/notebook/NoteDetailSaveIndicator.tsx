import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { CheckIcon } from '@/components/icons';

import { Duration, Ease } from '@/constants/animations';
import { FontFamily, FontSize } from '@/constants/fonts';
import { Spacing, IconSize, IconWeight } from '@/constants/spacing';
import { getNoteDetailSaveIndicatorLayout, type NoteDetailSaveState } from '@/lib/note-detail-save-indicator';

export function NoteDetailSaveIndicator({
  isKeyboardUp,
  saveState,
  pendingSave = false,
  reducedMotion,
  textColor,
  iconColor,
}: {
  isKeyboardUp: boolean;
  saveState: NoteDetailSaveState;
  /** True from the moment an edit schedules an autosave until it flushes/completes — keeps the slot from going blank mid-debounce. */
  pendingSave?: boolean;
  reducedMotion: boolean;
  textColor: string;
  iconColor: string;
}) {
  const layout = getNoteDetailSaveIndicatorLayout({ isKeyboardUp, saveState });
  // "Saved" wins once it lands; otherwise show "Saving…" for the whole
  // debounce+persist window so the slot is never blank while an edit is pending.
  const showSavingLabel = isKeyboardUp && !layout.showLabel && pendingSave;

  if (!layout.showSlot) return null;

  return (
    <View
      testID="note-detail-save-indicator-slot"
      style={[styles.slot, { minWidth: layout.slotWidth, minHeight: layout.slotMinHeight }]}
    >
      {layout.showLabel && (
        <Animated.View
          entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)}
          exiting={reducedMotion ? undefined : FadeOut.duration(Duration.fast).easing(Ease.out)}
          style={styles.indicator}
        >
          <CheckIcon size={IconSize.sm} color={iconColor} weight={IconWeight.small} />
          <Text testID="note-detail-save-indicator-label" style={[styles.text, { color: textColor }]}>Saved</Text>
        </Animated.View>
      )}
      {showSavingLabel && (
        <Animated.View
          entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)}
          exiting={reducedMotion ? undefined : FadeOut.duration(Duration.fast).easing(Ease.out)}
          style={styles.indicator}
        >
          <Text testID="note-detail-save-indicator-saving-label" style={[styles.text, { color: textColor }]}>
            Saving…
          </Text>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  slot: {
    minHeight: 16,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  indicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['1'],
  },
  text: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.xs,
  },
});
