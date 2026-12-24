/**
 * Plain-text helpers for Notebook note HTML content.
 *
 * Notes are stored as TipTap/native-editor HTML (or legacy plain
 * text/markdown). These helpers derive plain text for previews, share
 * sheets, and accessibility values. Extracted from the retired
 * NoteEditor component so list surfaces don't import a full editor.
 */

const NAMED_ENTITIES: Record<string, string> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/** Reads each entity once, so words about "&lt;" are not read twice. */
function decodeEntities(text: string): string {
  return text.replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (whole, decimal, hex, name) => {
    if (name) return NAMED_ENTITIES[name.toLowerCase()] ?? whole;
    const code = decimal ? parseInt(decimal, 10) : parseInt(hex, 16);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
}

/** The words on one line, for searching and comparing. */
export function stripHtml(html: string): string {
  return decodeEntities(
    html
      .replace(/<(\/?(p|li|h[1-6]|blockquote|div|pre)|br|hr)\b[^>]*>/gi, ' ')
      .replace(/<[^>]*>/g, ''),
  )
    .replace(/\s+/g, ' ')
    .trim();
}

const BLOCK_TAGS = /^(p|li|h[1-6]|blockquote|div|pre|ul|ol)$/;

/** The words as the page shows them: a line for each line, and list items marked. */
export function noteText(content: string): string {
  if (!isHtmlContent(content)) return content.trim();
  const lines: string[] = [];
  const lists: { ordered: boolean; count: number }[] = [];
  let line = '';
  let marker = '';
  let inPre = false;
  let paragraphIsEmpty = false;
  const endLine = (keepEmpty = false) => {
    if (line.trim() || keepEmpty) lines.push(line.trimEnd());
    line = '';
  };

  for (const [token, slash, rawName, attributes] of content.matchAll(/<(\/?)([a-z][a-z0-9]*)\b([^>]*)>|[^<]+|</gi)) {
    if (!rawName) {
      const words = inPre ? token : token.replace(/\s+/g, ' ');
      if (!words.trim() && !line) continue;
      paragraphIsEmpty = false;
      line = line ? line + decodeEntities(words) : marker + decodeEntities(words).trimStart();
      marker = '';
      continue;
    }
    const name = rawName.toLowerCase();
    if (name === 'br') {
      paragraphIsEmpty = false;
      endLine(true);
      continue;
    }
    if (!BLOCK_TAGS.test(name)) continue;
    endLine();
    if (name === 'pre') inPre = !slash;
    if (name === 'ul' || name === 'ol') {
      if (slash) lists.pop();
      else lists.push({ ordered: name === 'ol', count: 0 });
    } else if (name === 'li' && slash) {
      marker = '';
    } else if (name === 'li') {
      const list = lists[lists.length - 1];
      if (list) list.count += 1;
      const checked = /data-checked="(true|false)"/i.exec(attributes)?.[1];
      // Lists written on iOS are flat and say how deep each item is.
      const depth = Math.max(lists.length, Number(/data-level="(\d+)"/i.exec(attributes)?.[1] ?? 1)) - 1;
      const bullet = checked ? (checked === 'true' ? '☑' : '☐') : list?.ordered ? `${list.count}.` : '•';
      marker = `${'  '.repeat(Math.max(0, depth))}${bullet} `;
    } else if (name === 'p') {
      if (slash && paragraphIsEmpty && lists.length === 0) lines.push('');
      paragraphIsEmpty = !slash;
    }
  }
  endLine();
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\n+$/g, '');
}

const LIST_MARK = /^\s*(?:[•☑☐]|\d+\.) /;
const TITLE_LENGTH = 60;

/** A note's name and the words after it. A note without a title goes by its first line. */
export function noteHeading({ title, content }: { title: string; content: string }): { title: string; preview: string } {
  const lines = noteText(content).split('\n').filter((line) => line.trim());
  if (title.trim()) return { title: title.trim(), preview: lines.join('\n') };
  if (lines.length === 0) return { title: 'Untitled', preview: '' };
  const first = lines[0].replace(LIST_MARK, '').trim();
  if (first.length <= TITLE_LENGTH) return { title: first, preview: lines.slice(1).join('\n') };
  // A long first line is cut between words, and the rest of it goes on below.
  const space = first.lastIndexOf(' ', TITLE_LENGTH);
  const cut = space > 0 ? space : TITLE_LENGTH;
  return { title: `${first.slice(0, cut)}…`, preview: [first.slice(cut).trim(), ...lines.slice(1)].join('\n') };
}

/** What goes into the share sheet. */
export function noteShare({ title, content }: { title: string; content: string }): { title: string; message: string } {
  const name = title.trim();
  return { title: name || 'Note', message: [name, noteText(content)].filter(Boolean).join('\n\n') };
}

/** How much of a note's checklist is done, or null when it has none. */
export function noteChecklist(content: string): { done: number; total: number } | null {
  const boxes = content.match(/<li\b[^>]*data-checked="(true|false)"/gi) ?? [];
  if (boxes.length === 0) return null;
  return { done: boxes.filter((box) => /data-checked="true"/i.test(box)).length, total: boxes.length };
}

/** The words around the first match, for a search result. Null when they are not in the text. */
export function noteMatch(content: string, query: string): { before: string; match: string; after: string } | null {
  const words = plainNoteWords(content);
  const wanted = query.trim().replace(/\s+/g, ' ');
  // Matched by position in the text itself: lowercasing can change its length.
  const found = wanted ? new RegExp(wanted.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').exec(words) : null;
  if (!found) return null;
  const end = found.index + found[0].length;
  let start = Math.max(0, found.index - MATCH_LEAD);
  if (start > 0) start = Math.min(found.index, words.indexOf(' ', start) + 1 || found.index);
  return { before: `${start > 0 ? '…' : ''}${words.slice(start, found.index)}`, match: found[0], after: words.slice(end, end + MATCH_TAIL) };
}

const MATCH_LEAD = 32;
const MATCH_TAIL = 160;

/** A note's words on one line, whichever way it was stored. */
export function plainNoteWords(content: string): string {
  return isHtmlContent(content) ? stripHtml(content) : content.replace(/\s+/g, ' ').trim();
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
