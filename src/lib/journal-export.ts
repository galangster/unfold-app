/** Everything the reader has written, as one PDF or one Markdown file to keep. */
import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { LightColors } from '@/constants/colors';
import { WebFontStack } from '@/constants/fonts';
import { DISPLAY_SERIF_WOFF2_BASE64 } from '@/lib/display-font-base64';
import { dayKey, monthKey } from '@/lib/journal-calendar';
import type { ExportedPage } from '@/lib/exported-pages';
import { blocksToHtml, blocksToMarkdown } from '@/lib/note-blocks';
import { escapeHtml } from '@/lib/note-html';

export type JournalFormat = 'pdf' | 'markdown';

const dated = (date: Date) => !Number.isNaN(date.getTime());
const monthName = (date: Date) => (dated(date) ? date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) : 'Undated');
const dayName = (date: Date) => (dated(date) ? date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) : 'Undated');

/** The pages, with each month's name before its first. */
const byMonth = <T>(pages: readonly ExportedPage[], month: (name: string) => T, page: (page: ExportedPage) => T): T[] => (
  pages.flatMap((each, index) => [
    ...(index === 0 || monthKey(pages[index - 1].date) !== monthKey(each.date) ? [month(monthName(each.date))] : []),
    page(each),
  ])
);

const TITLE = 'My journal';
/** Below the file's name, its months and its days. */
const PAGE_HEADING = 3;
const asLine = (text: string) => blocksToMarkdown([{ kind: 'paragraph', runs: [{ text: text.replace(/\s+/g, ' ').trim() }] }]);

export function journalMarkdown(pages: readonly ExportedPage[]): string {
  return [
    `# ${TITLE}`,
    ...byMonth(pages, (name) => `## ${name}`, ({ date, title, origin, blocks }) => [
      `### ${dayName(date)}${title ? `: ${asLine(title)}` : ''}`,
      asLine(origin),
      blocksToMarkdown(blocks, PAGE_HEADING),
    ].filter(Boolean).join('\n\n')),
  ].join('\n\n').concat('\n');
}

const PRINT_CSS = `
  @font-face { font-family: 'PP Editorial New'; src: url(data:font/woff2;base64,${DISPLAY_SERIF_WOFF2_BASE64}) format('woff2'); }
  @page { margin: 0.75in; size: letter; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font: 11pt/1.7 ${WebFontStack.reading}; color: ${LightColors.text}; background: ${LightColors.backgroundPure}; orphans: 3; widows: 3; overflow-wrap: anywhere; }
  h1, h2, h3, h4 { font-weight: normal; break-after: avoid; page-break-after: avoid; }
  h1, h2, h3 { font-family: ${WebFontStack.display}; line-height: 1.25; }
  h1 { font-size: 30pt; }
  h2 { font-size: 20pt; margin-top: 36pt; padding-top: 12pt; border-top: 0.5pt solid ${LightColors.border}; }
  h3 { font-size: 14pt; }
  h4 { font-weight: bold; margin-top: 10pt; }
  .page { margin-top: 24pt; }
  .quiet { font-family: ${WebFontStack.ui}; font-size: 8.5pt; color: ${LightColors.textMuted}; break-after: avoid; page-break-after: avoid; }
  .words { margin-top: 6pt; }
  p, blockquote, pre { margin-top: 6pt; }
  blockquote { padding-left: 12pt; border-left: 1.5pt solid ${LightColors.accent}; font-style: italic; }
  pre { white-space: pre-wrap; font-size: 9.5pt; }
  a { color: inherit; }
  .item { display: flex; margin: 3pt 0 0 calc(var(--depth) * 16pt); }
  .item > :last-child { margin-top: 0; }
  .within { margin-left: calc(var(--depth) * 16pt); }
  .mark { flex: none; min-width: 16pt; }
`;

export function journalHtml(pages: readonly ExportedPage[]): string {
  const body = byMonth(pages, (name) => `<h2>${name}</h2>`, ({ date, title, origin, blocks }) => (
    `<div class="page"><div class="quiet">${dayName(date)} · ${escapeHtml(origin)}</div>${title ? `<h3>${escapeHtml(title)}</h3>` : ''}<div class="words">${blocksToHtml(blocks)}</div></div>`
  ));
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>${TITLE}</title><style>${PRINT_CSS}</style></head><body><h1>${TITLE}</h1>${body.join('')}</body></html>`;
}

const KINDS = {
  pdf: { extension: 'pdf', mimeType: 'application/pdf', UTI: 'com.adobe.pdf' },
  markdown: { extension: 'md', mimeType: 'text/markdown', UTI: 'net.daringfireball.markdown' },
} as const;
/** 0.75 inch, in points. */
const MARGIN = 54;

/**
 * Makes the file and offers it to the phone's share sheet. Throws when it can't
 * be made or shared. `mayShare` is asked once the file is there, since the
 * reader may have locked the journal while it was being made.
 */
export async function shareJournal(pages: readonly ExportedPage[], format: JournalFormat, now: Date, mayShare: () => boolean): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available');
  const { extension, mimeType, UTI } = KINDS[format];
  const file = new File(Paths.cache, `Unfold journal ${dayKey(now)}.${extension}`);
  if (file.exists) file.delete();
  if (format === 'pdf') {
    const { uri } = await Print.printToFileAsync({
      html: journalHtml(pages),
      margins: { top: MARGIN, right: MARGIN, bottom: MARGIN, left: MARGIN },
    });
    const printed = new File(uri);
    try {
      await printed.move(file);
    } catch (error) {
      // No copy stays behind where nothing would remove it.
      if (printed.exists) printed.delete();
      throw error;
    }
  } else {
    file.create();
    file.write(journalMarkdown(pages));
  }
  if (!mayShare()) {
    file.delete();
    return;
  }
  await Sharing.shareAsync(file.uri, { mimeType, UTI, dialogTitle: TITLE });
}
