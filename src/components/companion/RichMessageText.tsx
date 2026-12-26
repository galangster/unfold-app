/**
 * RichMessageText — renders companion message text with:
 * - Tappable scripture reference pills ([Romans 5:8] → accent inline text)
 * - Blockquote formatting (lines starting with > or ")
 * - Markdown rendering: headers, **bold**, *italic*, bullet lists
 * - Paragraph breaks
 *
 * Uses nested <Text> with onPress for inline tappable verses
 * (TouchableOpacity can't be nested inside Text in RN).
 */
import { memo, useMemo, useState, useRef, useCallback } from 'react';
import { View, StyleSheet, type TextStyle, type ViewStyle } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { PressScale } from '@/components/ui/PressScale';
import { useTheme } from '@/lib/theme';
import { alpha } from '@/components/ui';
import { FontFamily } from '@/constants/fonts';
import { Type, Typography } from '@/constants/typography';
import { PressOpacity, Spacing, Size, Stroke } from '@/constants/spacing';
import { Corner } from '@/constants/radius';
import { parseScriptureReferences, type ScriptureRef } from '@/lib/scripture-parser';
import { parseCitationSpans } from '@/lib/bible-constants';
import { smartQuotes } from '@/lib/smart-quotes';
import { useReadingFont } from '@/lib/useReadingFont';
import { Touch } from '@/lib/haptics';
import { Tint } from '@/constants/tint';
import { useQuotedTranslation } from '@/hooks/useQuotedTranslation';
import { labelReference } from '@/lib/bible-translations';
import { namesABible, quotationBeside } from '@/lib/quotation-beside';

interface Props {
  text: string;
  onVersePress: (reference: string) => void;
  layoutFontScale?: number;
}

// ── Segment types ─────────────────────────────────────────────────────────

type InlineSegment =
  | { type: 'text'; content: string }
  | { type: 'bold'; content: string }
  | { type: 'italic'; content: string };

type TextSegment = InlineSegment | { type: 'verse'; reference: string };

/**
 * U+202F NARROW NO-BREAK SPACE — the glue on each side of a verse pill's
 * reference. Non-breaking, so punctuation after the pill never wraps away
 * from it; narrower than a word space, so the pill does not read as double
 * spaced next to the surrounding text's own spaces.
 */
export const VERSE_PILL_PAD = '\u202F';

const BULLET = '\u2022';
/** A list line after preprocessing: its marker, then its words. */
const LIST_LINE = /^(\u2022|\d+\.) ([\s\S]*)$/;

const styles = StyleSheet.create({
  header: {
    ...Type.block.text.lg, fontFamily: FontFamily.bodyBold ?? FontFamily.uiSemiBold,
  },
  listItem: { flexDirection: 'row' },
  listItemGap: { marginTop: Spacing['2'] },
  listMarker: {
    ...Typography.bodyRelaxed,
    minWidth: Spacing['6'],
    // "10." and larger text sizes outgrow the column; keep them off the words.
    paddingRight: Spacing['1.5'],
    fontVariant: ['tabular-nums'],
  },
  listContent: { flex: 1 },
  quote: {
    paddingVertical: Spacing['4'],
    borderTopWidth: Stroke.hair,
    borderBottomWidth: Stroke.hair,
  },
  quoteWithReference: { paddingBottom: 0 },
  quoteWords: { ...Type.read.text.lg },
  quoteReference: { alignSelf: 'flex-start', minWidth: Size.touch, minHeight: Size.touch, justifyContent: 'center' },
  quoteReferenceLabel: { ...Type.block.medium.sm },
});

// ── Pre-process full text: strip markdown line-level syntax ──────────────

/** Less common markdown, rewritten as the bold and italic the parser reads. */
function normalizeInlineMarks(line: string): string {
  return line
    .replace(/\[([^\]]+)\]\(https?:[^)\s]*\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*\*([^*]+)\*\*\*/g, '**$1**')
    // Words must touch the marks, so a blank to fill in ("____") stays as it is.
    .replace(/(^|\W)__([^\s_](?:[^_]*[^\s_])?)__(?!\w)/g, '$1**$2**')
    .replace(/(^|\W)_([^\s_](?:[^_]*[^\s_])?)_(?!\w)/g, '$1*$2*');
}

export function preprocessMarkdown(text: string): string {
  // Process line by line, building paragraphs. Headers and blank lines create paragraph breaks.
  const lines = text.split('\n');
  const paragraphs: string[] = [];
  let currentLines: string[] = [];
  let quoteLines: string[] = [];

  const isListLine = (line: string) => /^(• |\d+\. )/.test(line);

  const flushCurrent = () => {
    if (quoteLines.length > 0) {
      // Each line keeps its place: verse is set in lines, and the reference
      // often stands on its own under the words.
      paragraphs.push(`> ${quoteLines.join('\n')}`);
      quoteLines = [];
    }
    if (currentLines.length > 0) {
      // Prose lines reflow into one line; list items keep their own line so
      // consecutive bullets don't collapse into a single run-on sentence.
      const joined = currentLines
        .map((line, i) => (i === 0 ? line : isListLine(line) ? `\n${line}` : ` ${line}`))
        .join('');
      paragraphs.push(joined);
      currentLines = [];
    }
  };

  for (const line of lines) {
    const trimmed = normalizeInlineMarks(line.trim());

    // Blank line = paragraph break
    if (!trimmed) {
      flushCurrent();
      continue;
    }

    // Quotes: consecutive > lines are one quote, and anything else ends it.
    if (trimmed.startsWith('>')) {
      if (quoteLines.length === 0) flushCurrent();
      const quoted = trimmed.replace(/^(>\s*)+/, '');
      if (quoted) quoteLines.push(quoted);
      continue;
    }
    if (quoteLines.length > 0) flushCurrent();

    // Markdown headers (# Header) become their own paragraph block
    if (/^#{1,6}\s+/.test(trimmed)) {
      flushCurrent();
      const headerText = trimmed.replace(/^#{1,6}\s+/, '');
      paragraphs.push(`__HEADER__${headerText}__HEADER__`);
      continue;
    }

    // Bold-only lines (**Header Text**) also become headers
    if (/^\*\*[^*]+\*\*$/.test(trimmed)) {
      flushCurrent();
      const headerText = trimmed.replace(/^\*\*/, '').replace(/\*\*$/, '');
      paragraphs.push(`__HEADER__${headerText}__HEADER__`);
      continue;
    }

    // A bold label (**Header:** body text) splits into header + body. Without
    // the colon the bold is part of the sentence, so it stays in it.
    const boldLabelMatch = trimmed.match(/^\*\*([^*]+:)\*\*\s*(.+)/) ?? trimmed.match(/^\*\*([^*]+)\*\*:\s*(.+)/);
    if (boldLabelMatch) {
      flushCurrent();
      paragraphs.push(`__HEADER__${boldLabelMatch[1]}__HEADER__`);
      currentLines.push(boldLabelMatch[2]);
      continue;
    }

    // Horizontal rules, spaced ones ("* * *") included
    if (/^(?:[-*_]\s*){3,}$/.test(trimmed)) {
      flushCurrent();
      continue;
    }

    // Bullet lists: - item or * item
    if (/^[-*]\s+/.test(trimmed)) {
      currentLines.push('\u2022 ' + trimmed.replace(/^[-*]\s+/, ''));
      continue;
    }

    // Numbered lists: 1. item -- preserve the ordinal marker instead of flattening to a bullet
    const numberedMatch = trimmed.match(/^(\d+)[.)]\s+(.*)$/);
    if (numberedMatch) {
      currentLines.push(`${numberedMatch[1]}. ${numberedMatch[2]}`);
      continue;
    }

    // Regular text line — accumulate into current paragraph
    currentLines.push(trimmed);
  }

  flushCurrent();
  return paragraphs.join('\n\n');
}

// ── Parse text into segments with bold, italic, and verse refs ───────────

/**
 * Markdown first, then verse pills. Cutting refs first splits a pair like
 * `**Read Acts 5:27-32 aloud together.**` into `**Read ` + pill + ` aloud…**`,
 * so the leftover asterisks render literally. Parsing emphasis first keeps
 * the span intact; pills are restored by scanning the concatenated runs so a
 * citation split across markers (`**Read Acts** 5:27-32`) still chips.
 */
export function parseSegments(text: string): TextSegment[] {
  const inline = parseInlineMarkdown(openMixedBrackets(text));
  const concatenated = inline.map((seg) => seg.content).join('');
  const refs = extractVerseRefs(concatenated);
  if (refs.length === 0) return inline;

  const starts: number[] = [];
  let offset = 0;
  for (const seg of inline) {
    starts.push(offset);
    offset += seg.content.length;
  }

  const chunks: TextSegment[] = [];
  let cursor = 0;
  let segIndex = 0;

  const emitPlain = (end: number) => {
    while (cursor < end && segIndex < inline.length) {
      const seg = inline[segIndex];
      const segStart = starts[segIndex];
      const segEnd = segStart + seg.content.length;
      const from = cursor - segStart;
      const to = Math.min(end, segEnd) - segStart;
      if (to > from) {
        chunks.push({ type: seg.type, content: seg.content.slice(from, to) });
      }
      cursor = segStart + to;
      if (cursor >= segEnd) segIndex += 1;
    }
  };

  for (const ref of refs) {
    emitPlain(ref.startIndex);
    chunks.push({ type: 'verse', reference: ref.reference });
    cursor = ref.endIndex;
    while (segIndex < inline.length && starts[segIndex] + inline[segIndex].content.length <= cursor) {
      segIndex += 1;
    }
  }
  emitPlain(concatenated.length);
  return chunks;
}

/**
 * Brackets that hold more than one citation, or words around one, lose the
 * brackets. "[Psalm 13:1; Psalm 22:1]" as a single pill names no passage that
 * can open; as two pills, each does.
 */
function openMixedBrackets(text: string): string {
  return text.replace(/\[([^\]]+)\]/g, (bracketed, inner: string) =>
    !parseCitationSpans(inner) && parseScriptureReferences(inner).length > 0 ? inner : bracketed);
}

function extractVerseRefs(text: string): ScriptureRef[] {
  const bracketRefs: ScriptureRef[] = [];
  const bracketRegex = /\[([^\]]+)\]/g;
  let match: RegExpExecArray | null;

  while ((match = bracketRegex.exec(text)) !== null) {
    const inner = match[1];
    // The resolver also knows short names ("Rom 8:28") the scanner does not.
    if (parseCitationSpans(inner) || parseScriptureReferences(inner).length > 0) {
      bracketRefs.push({
        reference: inner,
        startIndex: match.index,
        endIndex: match.index + match[0].length,
      });
    }
  }

  const allRefs = [...bracketRefs];
  for (const bare of parseScriptureReferences(text)) {
    const overlaps = bracketRefs.some(
      (br) => bare.startIndex >= br.startIndex && bare.endIndex <= br.endIndex
    );
    if (!overlaps) {
      allRefs.push(bare);
    }
  }

  allRefs.sort((a, b) => a.startIndex - b.startIndex);
  return allRefs;
}

// ── Parse inline bold/italic markdown within a text chunk ────────────────

function parseInlineMarkdown(text: string): InlineSegment[] {
  // Match **bold** and *italic* (bold first since ** contains *)
  const regex = /\*\*(.+?)\*\*|\*(.+?)\*/g;
  const result: InlineSegment[] = [];
  let cursor = 0;
  let inlineMatch: RegExpExecArray | null;

  while ((inlineMatch = regex.exec(text)) !== null) {
    if (inlineMatch.index > cursor) {
      result.push({ type: 'text', content: text.slice(cursor, inlineMatch.index) });
    }
    if (inlineMatch[1] != null) {
      // **bold**
      result.push({ type: 'bold', content: inlineMatch[1] });
    } else if (inlineMatch[2] != null) {
      // *italic*
      result.push({ type: 'italic', content: inlineMatch[2] });
    }
    cursor = inlineMatch.index + inlineMatch[0].length;
  }

  if (cursor < text.length) {
    result.push({ type: 'text', content: text.slice(cursor) });
  }
  if (result.length === 0) {
    return [{ type: 'text', content: text }];
  }
  return result;
}

/**
 * The reference that closes a quote ("… sees me. — [Genesis 16:13]"), apart
 * from its words. A reference anywhere else is part of the sentence.
 */
export function splitQuoteReference(text: string): { words: string; reference?: string } {
  const last = extractVerseRefs(text).at(-1);
  if (!last || !/^[\s).*]*$/.test(text.slice(last.endIndex))) return { words: text };
  const before = text.slice(0, last.startIndex);
  const words = before.replace(/(?:\s*[—–-]\s*|\s*\(|\s*\n\s*)[*]*$/, '');
  if (words === before || !words.trim()) return { words: text };
  return { words, reference: last.reference };
}

/**
 * A reply as it reads on screen, for pasting or sending to someone: the same
 * paragraphs, lists and quotes, without the marks that style them.
 */
export function plainReply(text: string): string {
  return preprocessMarkdown(smartQuotes(text))
    .split('\n')
    .map((line) => {
      const words = line.replace(/^__HEADER__(.+?)__HEADER__$/, '$1').replace(/^> /, '');
      return parseSegments(words).map((seg) => (seg.type === 'verse' ? seg.reference : seg.content)).join('');
    })
    .join('\n');
}

/* ─────────────────────────────────────────────────────────
 * ANIMATION STORYBOARD — Verse Citation Tap
 *
 *   0ms   haptic Light + pill background flash 10%→30%
 * 300ms   pill background returns to 10%
 * ───────────────────────────────────────────────────────── */

// ── Inline text renderer with verse taps ──────────────────────────────────

function InlineText({
  text,
  onVersePress,
  quoteFont,
  isHeader,
}: {
  text: string;
  onVersePress: (ref: string) => void;
  /** Sets the words as a quoted passage, in this font. */
  quoteFont?: string;
  isHeader?: boolean;
}) {
  const { colors } = useTheme();
  const [flashKey, setFlashKey] = useState<string | null>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleVersePress = useCallback((key: string, reference: string) => {
    Touch.tap();
    setFlashKey(key);
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlashKey(null), 300);
    onVersePress(reference);
  }, [onVersePress]);

  const lines = useMemo(() => text.split('\n'), [text]);

  // Numbered/bullet items stay one paragraph in preprocessMarkdown but each
  // line must be its own Text. iOS nested Text with a smaller tinted pill
  // routinely drops the last wrapped line of a long run (Jordan item 4).
  return (
    <>
      {lines.map((line, lineIndex) => {
        const item = line.match(LIST_LINE);
        const content = (
          <MessageLine
            key={lineIndex}
            text={item ? item[2] : line}
            lineIndex={lineIndex}
            onVersePress={handleVersePress}
            flashKey={flashKey}
            quoteFont={quoteFont}
            isHeader={isHeader}
            colors={colors}
          />
        );
        if (!item) return content;
        // The marker keeps its own column, so wrapped lines align with the
        // words above them instead of running back under the number.
        const isBullet = item[1] === BULLET;
        return (
          <View key={lineIndex} style={[styles.listItem, lineIndex > 0 && styles.listItemGap]}>
            <Text
              accessibilityElementsHidden={isBullet}
              importantForAccessibility={isBullet ? 'no-hide-descendants' : 'auto'}
              style={[styles.listMarker, { color: colors.textMuted }]}
            >
              {item[1]}
            </Text>
            <View style={styles.listContent}>{content}</View>
          </View>
        );
      })}
    </>
  );
}

/**
 * A quoted passage, set the way the day's reading sets its own: the reader's
 * reading font between two fine gold rules. The reference stands under the
 * words, because a reply writes it last and nothing above it should move.
 */
function QuotedPassage({
  text,
  onVersePress,
  style,
}: {
  text: string;
  onVersePress: (reference: string) => void;
  style?: ViewStyle;
}) {
  const { colors } = useTheme();
  const readingFont = useReadingFont();
  const { words, reference } = useMemo(() => splitQuoteReference(text), [text]);
  const label = labelReference(reference ?? '', useQuotedTranslation(namesABible(text) ? null : words, reference));

  return (
    <View
      testID="companion-quote"
      style={[
        styles.quote,
        // The reference's touch area is the space below it.
        reference ? styles.quoteWithReference : null,
        { borderTopColor: alpha(colors.accent, Tint.ring), borderBottomColor: alpha(colors.accent, Tint.ring) },
        style,
      ]}
    >
      <InlineText text={words} onVersePress={onVersePress} quoteFont={readingFont.body} />
      {reference && (
        <PressScale
          activeOpacity={PressOpacity.default}
          onPress={() => {
            Touch.tap();
            onVersePress(reference);
          }}
          accessibilityRole="button"
          accessibilityLabel={`Open ${label}`}
          style={styles.quoteReference}
        >
          <Text style={[styles.quoteReferenceLabel, { color: colors.accent }]}>{withRangeDash(label)}</Text>
        </PressScale>
      )}
    </View>
  );
}

function plainWords(segments: readonly TextSegment[]): string {
  return segments.map((seg) => (seg.type === 'verse' ? seg.reference : seg.content)).join('');
}

/** 19:5-8 is set as 19:5–8. Only for the eye: the reference itself keeps its hyphen. */
const withRangeDash = (label: string) => label.replace(/(\d)-(?=\d)/g, '$1–');

/** A reference in running text. Beside words it quotes, it says which Bible they are from. */
function VersePill({ reference, quotation, onPress, style }: {
  reference: string;
  quotation: string | null;
  onPress: () => void;
  style: TextStyle;
}) {
  const label = labelReference(reference, useQuotedTranslation(quotation, reference));
  return (
    <Text onPress={onPress} accessibilityRole="button" accessibilityLabel={`Open ${label}`} style={style}>
      {VERSE_PILL_PAD}{withRangeDash(label)}{VERSE_PILL_PAD}
    </Text>
  );
}

function MessageLine({
  text,
  lineIndex,
  onVersePress,
  flashKey,
  quoteFont,
  isHeader,
  colors,
}: {
  text: string;
  lineIndex: number;
  onVersePress: (key: string, reference: string) => void;
  flashKey: string | null;
  /** Sets the words as a quoted passage, in this font. */
  quoteFont?: string;
  isHeader?: boolean;
  colors: { text: string; textMuted: string; accent: string };
}) {
  const segments = useMemo(() => parseSegments(text), [text]);

  return (
    <Text
      style={{
        ...Typography.bodyRelaxed,
        fontFamily: FontFamily.body,
        color: colors.text,
        fontStyle: 'normal',
        ...(isHeader && styles.header),
        ...(quoteFont ? { ...styles.quoteWords, fontFamily: quoteFont } : null),
      }}
    >
      {segments.map((seg, i) => {
        const key = `${lineIndex}-${i}`;
        if (seg.type === 'verse') {
          // The pill's breathing room is a narrow no-break space on each side
          // of the reference, not ordinary spaces: ordinary spaces doubled the
          // gap before the pill and gave following punctuation a break
          // opportunity, so it floated ("1 Kings 19:11-12 ?") or wrapped onto
          // its own line. Nested Text ignores padding on iOS/Android, so the
          // glue characters are what keeps the tinted background from hugging
          // the glyphs there; the small web-only padding rounds it out.
          return (
            <VersePill
              key={key}
              reference={seg.reference}
              quotation={quotationBeside(plainWords(segments.slice(0, i)), plainWords(segments.slice(i + 1)))}
              onPress={() => onVersePress(key, seg.reference)}
              style={{
                ...Type.line.medium.sm,
                // The same as the text around it, so a line that holds a
                // reference is no taller than its neighbours.
                lineHeight: Typography.bodyRelaxed.lineHeight,
                color: colors.accent,
                backgroundColor: alpha(colors.accent, flashKey === key ? Tint.ring : Tint.fill),
                borderRadius: Corner.badge,
                paddingHorizontal: Spacing['1.5'],
                paddingVertical: Spacing[1],
              }}
            />
          );
        }
        if (seg.type === 'bold') {
          return (
            <Text
              key={key}
              style={{ fontFamily: FontFamily.bodyBold ?? FontFamily.uiSemiBold }}
            >
              {seg.content}
            </Text>
          );
        }
        if (seg.type === 'italic') {
          return (
            <Text
              key={key}
              style={{ fontFamily: FontFamily.bodyMedium, fontStyle: 'normal' }}
            >
              {seg.content}
            </Text>
          );
        }
        return <Text key={key}>{seg.content}</Text>;
      })}
    </Text>
  );
}

// ── Main component ────────────────────────────────────────────────────────

// Memoized: during streaming the stable-paragraph prefix re-renders with an
// unchanged `text` on every token (WR-18) — skip the parse + block rebuild.
export const RichMessageText = memo(function RichMessageText({ text, onVersePress, layoutFontScale = 1 }: Props) {
  const blocks = useMemo(() => {
    // Typographic quotes, then markdown pre-process (headers, lists -> bullets)
    const processed = preprocessMarkdown(smartQuotes(text));

    // Split on double newlines for paragraphs
    const paragraphs = processed.split(/\n{2,}/);

    return paragraphs
      .map((para) => {
        const trimmed = para.trim();
        if (!trimmed) return null;

        // Detect headers (from preprocessMarkdown markers)
        const headerMatch = trimmed.match(/^__HEADER__(.+?)__HEADER__$/);
        if (headerMatch) {
          return { type: 'header' as const, content: headerMatch[1] };
        }

        // Detect blockquotes: only markdown > prefix (not opening quotes —
        // those are too greedy when AI mixes scripture with commentary)
        if (trimmed.startsWith('>')) {
          const cleanText = trimmed.replace(/^>\s*/, '');
          return { type: 'blockquote' as const, content: cleanText };
        }

        return { type: 'paragraph' as const, content: trimmed };
      })
      .filter(Boolean);
  }, [text]);

  return (
    <View key={`font-scale-${layoutFontScale}`}>
      {blocks.map((block, i) => {
        if (!block) return null;

        if (block.type === 'header') {
          return (
            <View key={i} style={{ marginTop: i > 0 ? Spacing['5'] : 0, marginBottom: Spacing['2'] }}>
              <InlineText text={block.content} onVersePress={onVersePress} isHeader />
            </View>
          );
        }

        if (block.type === 'blockquote') {
          return (
            <QuotedPassage
              key={i}
              text={block.content}
              onVersePress={onVersePress}
              style={{
                marginTop: i > 0 ? Spacing['4'] : 0,
                marginBottom: i < blocks.length - 1 ? Spacing['1'] : 0,
              }}
            />
          );
        }

        return (
          <View key={i} style={i > 0 ? { marginTop: Spacing['4'] } : undefined}>
            <InlineText text={block.content} onVersePress={onVersePress} />
          </View>
        );
      })}
    </View>
  );
});
