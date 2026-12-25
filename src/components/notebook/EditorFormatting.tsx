/** What the words being written can become, in three rows: letters, paragraphs and lists. */
import { StyleSheet, View } from 'react-native';
import {
  ArrowLineLeftIcon, ArrowLineRightIcon, CheckSquareIcon, ListBulletsIcon, ListNumbersIcon, QuotesIcon, TextBIcon,
  TextHOneIcon, TextHThreeIcon, TextHTwoIcon, TextItalicIcon, TextStrikethroughIcon, TextUnderlineIcon,
} from '@/components/icons';
import { PressScale } from '@/components/ui/PressScale';
import { DISABLED_OPACITY } from '@/components/ui/utils';
import { Corner } from '@/constants/radius';
import { IconSize, IconWeight, Size, Spacing, Stroke } from '@/constants/spacing';
import { selectedAccentSurface } from '@/constants/contrast';
import { useTheme } from '@/lib/theme';

const ROWS = [
  [
    { id: 'bold', label: 'Bold', Icon: TextBIcon },
    { id: 'italic', label: 'Italic', Icon: TextItalicIcon },
    { id: 'underline', label: 'Underline', Icon: TextUnderlineIcon },
    { id: 'strikethrough', label: 'Strikethrough', Icon: TextStrikethroughIcon },
  ],
  [
    { id: 'h1', label: 'Heading 1', Icon: TextHOneIcon },
    { id: 'h2', label: 'Heading 2', Icon: TextHTwoIcon },
    { id: 'h3', label: 'Heading 3', Icon: TextHThreeIcon },
    { id: 'blockquote', label: 'Quote', Icon: QuotesIcon },
  ],
  [
    { id: 'bullet', label: 'Bullets', Icon: ListBulletsIcon },
    { id: 'ordered', label: 'Numbered', Icon: ListNumbersIcon },
    { id: 'checklist', label: 'Checklist', Icon: CheckSquareIcon },
    { id: 'outdent', label: 'Outdent', Icon: ArrowLineLeftIcon },
    { id: 'indent', label: 'Indent', Icon: ArrowLineRightIcon },
  ],
] as const;

export type EditorFormat = (typeof ROWS)[number][number]['id'];

export function EditorFormatting({ active, disabled, onPress }: {
  /** What the words at the caret already are. */
  active: ReadonlySet<EditorFormat>;
  disabled: ReadonlySet<EditorFormat>;
  onPress: (format: EditorFormat) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.panel, { borderBottomColor: colors.border }]}>
      {ROWS.map((row) => (
        <View key={row[0].id} style={styles.row}>
          {row.map(({ id, label, Icon }) => {
            const isActive = active.has(id);
            const isDisabled = disabled.has(id);
            return (
              <PressScale
                key={id}
                onPress={() => onPress(id)}
                disabled={isDisabled}
                style={[
                  styles.button,
                  isActive && { backgroundColor: selectedAccentSurface(colors.accent) },
                  isDisabled && styles.disabled,
                ]}
                accessibilityRole="button"
                accessibilityLabel={label}
                accessibilityState={{ selected: isActive, disabled: isDisabled }}
              >
                {/* The touchable drops these two props, so the view inside holds them, and stays a real view to do so. */}
                <View collapsable={false} accessibilityShowsLargeContentViewer accessibilityLargeContentTitle={label} style={styles.face}>
                  <Icon size={IconSize.xl} color={isActive ? colors.accent : colors.text} weight={isActive ? IconWeight.firm : IconWeight.base} />
                </View>
              </PressScale>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    borderBottomWidth: Stroke.hair,
    paddingHorizontal: Spacing['3'],
    paddingVertical: Spacing['1.5'],
    gap: Spacing['1'],
  },
  row: { flexDirection: 'row', gap: Spacing['1'] },
  button: { flex: 1, borderRadius: Corner.well },
  face: { minHeight: Size.touch, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: DISABLED_OPACITY },
});
