/**
 * Plain-text helpers for Notebook note HTML content.
 *
 * Notes are stored as TipTap/native-editor HTML (or legacy plain
 * text/markdown). These helpers derive plain text for previews, share
 * sheets, and accessibility values. Extracted from the retired
 * NoteEditor component so list surfaces don't import a full editor.
 */

/** `&`, `<`, `>` are the three that can change the parsed structure. */
export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Strip HTML tags + entities for plain-text contexts
 *  (NoteCard preview, first-line title fallback). */
export function stripHtml(html: string): string {
  return html
    .replace(/<\/?(p|li|h[1-6]|blockquote|div)[^>]*>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Detect HTML vs legacy plain-text/markdown content. */
export function isHtmlContent(content: string): boolean {
  return content.trimStart().startsWith('<');
}

/** Whether a note holds anything: a title, visible text, or media. */
export function hasMeaningfulNoteContent({
  title,
  html,
}: {
  title: string;
  html: string;
}): boolean {
  return Boolean(title.trim()) || hasVisibleHtmlContent(html);
}

export function hasVisibleHtmlContent(html: string): boolean {
  if (/<(img|video|audio)\b[^>]*>/i.test(html)) {
    return true;
  }

  const visibleText = html
    .replace(/<br\s*\/?\s*>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&(nbsp|#160|#x0*a0|zwnj|zwj|#8203|#x200b|#8204|#x200c|#8205|#x200d|#8288|#x0*2060);/gi, '')
    .replace(/[\u00a0\u200b-\u200d\u2060\ufeff]/g, '')
    .trim();

  return visibleText.length > 0;
}
