/** @jsxImportSource react */
import React, { useState } from 'react';
import { CloseButton } from '@/components/ui/CloseButton';
import { StyleSheet, View, type LayoutChangeEvent, type TextInput } from 'react-native';
import Animated from 'react-native-reanimated';
import { BookOpenIcon, BooksIcon, CopyIcon, LockSimpleIcon, NotePencilIcon, UploadSimpleIcon, XIcon } from '@/components/icons';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { PressFade } from '@/components/ui/PressFade';
import { PressScale } from '@/components/ui/PressScale';
import { DISABLED_OPACITY } from '@/components/ui/utils';
import { HIGHLIGHT_COLORS } from '@/constants/bible-highlight-colors';
import { Fixed } from '@/constants/colors';
import { Corner, Radius } from '@/constants/radius';
import { elevated } from '@/constants/shadows';
import { IconSize, IconWeight, Layer, Measure, Page, Reach, Size, Spacing, Stroke } from '@/constants/spacing';
import { TextCap, Type } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Arrive, Leave } from '@/lib/arrive';
import { isHighlightColorFree } from '@/lib/premium-gating';
import type { BibleHighlightColor } from '@/lib/store';
import { useTheme } from '@/lib/theme';

interface VerseActionsProps {
  /** The chosen verses, as "Psalm 23:1-2". */
  reference: string;
  /** What the reader already has with these verses, in one line. */
  line?: React.ReactNode;
  /** The highlight these verses already have. */
  color?: BibleHighlightColor;
  isPremium: boolean;
  onHighlight: (color: BibleHighlightColor) => void;
  onRemoveHighlight: () => void;
  onLockedColor: () => void;
  onExplain: () => void;
  /** Left out while Study is open beside the page. */
  onStudy?: () => void;
  onNote: () => void;
  onCopy: () => void;
  onShare: () => void;
  onClose: () => void;
  /** A note is being written to these verses. */
  writing: boolean;
  noteInputRef: React.Ref<TextInput>;
  onChangeNote: (text: string) => void;
  onSaveNote: () => void;
  onCancelNote: () => void;
  insets: { left: number; right: number; bottom: number };
  /** How far the keyboard lifts it. */
  lift: number;
  onHeight: (height: number) => void;
}

/** It holds its own words, so a keystroke draws only this. */
function NoteComposer({ inputRef, onChange, onSave, onCancel }: {
  inputRef: React.Ref<TextInput>;
  onChange: (text: string) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  const [note, setNote] = useState('');
  return (
    <View style={styles.note}>
      <Input
        ref={inputRef}
        testID="bible-verse-note-input"
        placeholder="Note"
        value={note}
        onChangeText={(text) => { setNote(text); onChange(text); }}
        multiline
        maxLength={1000}
        returnKeyType="done"
        blurOnSubmit
        onSubmitEditing={onSave}
        containerStyle={styles.noteInput}
      />
      <View style={styles.noteButtons}>
        <Button size="sm" variant="ghost" label="Cancel" haptic={false} onPress={onCancel} testID="bible-verse-note-cancel" accessibilityLabel="Cancel note" hitSlop={Reach.close} />
        <Button size="sm" label="Save" haptic={false} onPress={onSave} testID="bible-verse-note-save" accessibilityLabel="Save note" hitSlop={Reach.close} />
      </View>
    </View>
  );
}

/** What can be done with the chosen verses. A highlight is one tap away. */
export function VerseActions({
  reference, line, color, isPremium, onHighlight, onRemoveHighlight, onLockedColor, onExplain, onStudy, onNote, onCopy, onShare,
  onClose, writing, noteInputRef, onChangeNote, onSaveNote, onCancelNote, insets, lift, onHeight,
}: VerseActionsProps) {
  const { colors, isDark } = useTheme();
  const { entering, exiting } = useAccessibleAnimation();
  const actions = [
    { label: 'Explain', Icon: BookOpenIcon, onPress: onExplain },
    ...(onStudy ? [{ label: 'Study', Icon: BooksIcon, onPress: onStudy, testID: 'bible-verse-action-study' }] : []),
    { label: 'Note', Icon: NotePencilIcon, onPress: onNote, testID: 'bible-verse-action-note' },
    { label: 'Share', Icon: UploadSimpleIcon, onPress: onShare },
  ];

  return (
    <Animated.View
      entering={entering(Arrive.rise())}
      exiting={exiting(Leave.drop())}
      testID="bible-verse-actions"
      onLayout={(event: LayoutChangeEvent) => onHeight(event.nativeEvent.layout.height)}
      style={[
        styles.tray,
        elevated('sheet', isDark),
        {
          backgroundColor: colors.backgroundElevated,
          borderColor: colors.border,
          paddingBottom: lift > 0 ? Spacing['2'] : Math.max(insets.bottom, Spacing['3']),
          paddingLeft: insets.left,
          paddingRight: insets.right,
          bottom: lift,
        },
      ]}
    >
      <View style={styles.inner}>
        <View style={styles.head}>
          <Text accessibilityRole="header" numberOfLines={1} maxFontSizeMultiplier={TextCap.control} style={[styles.reference, { color: colors.text }]}>
            {reference}
          </Text>
          <CloseButton onPress={onClose} style={styles.close} accessibilityLabel="Clear selection" testID="bible-verse-clear" />
        </View>

        {writing ? (
          <NoteComposer inputRef={noteInputRef} onChange={onChangeNote} onSave={onSaveNote} onCancel={onCancelNote} />
        ) : (
          <>
            {line}
            <View style={styles.colors} testID="bible-verse-action-highlight">
              {HIGHLIGHT_COLORS.map((item) => {
                const isLocked = !isPremium && !isHighlightColorFree(item.key);
                const isOn = item.key === color;
                return (
                  <PressScale
                    key={item.key}
                    onPress={() => {
                      if (isOn) onRemoveHighlight();
                      else if (isLocked) onLockedColor();
                      else onHighlight(item.key);
                    }}
                    style={styles.color}
                    testID={`bible-highlight-color-${item.key}`}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isOn }}
                    accessibilityLabel={isOn ? `Remove ${item.key} highlight` : isLocked ? `${item.key} highlight color, premium only` : `${item.key} highlight color`}
                  >
                    <View style={[styles.ring, { borderColor: isOn ? item.color : 'transparent' }]}>
                      <View style={[styles.dot, { backgroundColor: item.color, opacity: isLocked ? DISABLED_OPACITY : 1 }]}>
                        {isOn ? <XIcon size={IconSize.xs} color={Fixed.black} weight={IconWeight.small} /> : null}
                        {isLocked && !isOn ? <LockSimpleIcon size={IconSize.xs} color={Fixed.white} weight={IconWeight.on} /> : null}
                      </View>
                    </View>
                  </PressScale>
                );
              })}
              <Button
                size="sm"
                variant="secondary"
                label="Copy"
                shape="pill"
                icon={<CopyIcon size={IconSize.md} color={colors.text} weight={IconWeight.base} />}
                haptic={false}
                onPress={onCopy}
                testID="bible-verse-action-copy"
                hitSlop={Reach.close}
                style={styles.copy}
              />
            </View>
            <View style={[styles.actions, { borderTopColor: colors.border }]}>
              {actions.map(({ label, Icon, onPress, testID }) => (
                <PressFade
                  key={label}
                  onPress={onPress}
                  style={styles.action}
                  testID={testID}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  accessibilityShowsLargeContentViewer
                  accessibilityLargeContentTitle={label}
                >
                  <Icon size={IconSize.lg} color={colors.textMuted} weight={IconWeight.base} />
                  {/* The labels share one row, so they grow little. Holding one shows it large. */}
                  <Text numberOfLines={1} maxFontSizeMultiplier={TextCap.display} style={[styles.label, { color: colors.textMuted }]}>{label}</Text>
                </PressFade>
              ))}
            </View>
          </>
        )}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  tray: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: Layer.menu,
    borderTopLeftRadius: Corner.sheet,
    borderTopRightRadius: Corner.sheet,
    borderWidth: Stroke.hair,
    borderBottomWidth: 0,
  },
  inner: { width: '100%', maxWidth: Measure.page, alignSelf: 'center', paddingHorizontal: Page.gutter, paddingTop: Spacing['2'] },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing['3'] },
  reference: { ...Type.line.title.xl, flexShrink: 1 },
  close: { marginRight: -Spacing['3'] },
  colors: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginLeft: -Spacing['1.5'], paddingBottom: Spacing['1'] },
  copy: { marginLeft: Spacing['2'] },
  color: { minWidth: Size.touch, minHeight: Size.large, alignItems: 'center', justifyContent: 'center' },
  ring: { borderWidth: Stroke.ring, borderRadius: Radius.full, padding: Spacing['1'] },
  dot: { width: Size.small, height: Size.small, borderRadius: Radius.full, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', borderTopWidth: Stroke.hair, marginHorizontal: -Spacing['3'] },
  action: { flexGrow: 1, flexDirection: 'row', minHeight: Size.large, alignItems: 'center', justifyContent: 'center', gap: Spacing['1.5'] },
  label: { ...Type.line.medium.sm },
  note: { gap: Spacing['2.5'], paddingBottom: Spacing['2'] },
  noteInput: { minHeight: Size.touch, maxHeight: 100 },
  noteButtons: { flexDirection: 'row', justifyContent: 'flex-end', gap: Spacing['2.5'] },
});
