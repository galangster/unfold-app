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

const NAMED_ENTITIES = new Map([['nbsp', ' '], ['amp', '&'], ['lt', '<'], ['gt', '>'], ['quot', '"'], ['apos', "'"]]);

/** Reads each entity once, so words about "&lt;" are not read twice. */
function decodeEntities(text: string): string {
  return text.replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (whole, decimal, hex, name) => {
    if (name) return NAMED_ENTITIES.get(name.toLowerCase()) ?? whole;
    const code = decimal ? parseInt(decimal, 10) : parseInt(hex, 16);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
}

/** The words on one line, for searching and comparing. */
export function stripHtml(html: string): string {
  return decodeEntities(
    html
      .replace(/<(\/?(p|li|h[1-6]|blockquote|div|pre)|br|hr)\b[^<>]*>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<[^<>]*>/g, ''),
  )
    .replace(/\s+/g, ' ')
    .trim();
}

const INVISIBLE = /[\u00a0\u200b-\u200d\u2060\ufeff]/g;
/** Further in than anyone indents. A damaged note cannot ask for more. */
const DEEPEST_ITEM = 20;
const BLOCK_TAGS = /^(p|li|h[1-6]|blockquote|div|pre|ul|ol)$/;

/** One line of a note. The mark is what a list puts in front of it, never what the reader typed. */
interface NoteLine { mark: string; text: string }

const ROMAN: [number, string][] = [[10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];

function roman(count: number): string {
  let left = count;
  return ROMAN.map(([value, letters]) => {
    const times = Math.floor(left / value);
    left -= times * value;
    return letters.repeat(times);
  }).join('');
}

/** A numbered item as the editor shows it. The iOS editor counts in letters, then in roman numerals, further in. */
function itemNumber(count: number, depth: number, isFlatList: boolean): string {
  if (!isFlatList || depth % 3 === 0) return `${count}.`;
  if (depth % 3 === 1) return `${String.fromCharCode(97 + ((count - 1) % 26))}.`;
  return `${roman(count)}.`;
}

function noteLines(content: string): NoteLine[] {
  if (!isHtmlContent(content)) return content.trim().split('\n').map((text) => ({ mark: '', text }));
  const lines: NoteLine[] = [];
  // `counts` is how many items a list has had, by how far in they are.
  const lists: { ordered: boolean; before: number; counts: number[] }[] = [];
  let text = '';
  let mark = '';
  let inPre = false;
  let paragraphIsEmpty = false;
  const endLine = (keepEmpty = false) => {
    if (text.trim() || keepEmpty) {
      lines.push({ mark, text: text.trimEnd() });
      mark = '';
    }
    text = '';
  };

  const tokens = content.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<(\/?)([a-z][a-z0-9]*)\b([^<>]*)>|[^<]+|</gi);
  for (const [token, slash, rawName, attributes] of tokens) {
    if (!rawName) {
      const words = decodeEntities(inPre ? token : token.replace(/\s+/g, ' '));
      if (!words.trim() && !text) continue;
      paragraphIsEmpty = false;
      text = text || inPre ? text + words : words.trimStart();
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
      const start = Number(/\bstart="(\d+)"/i.exec(attributes)?.[1] ?? 1);
      if (slash) lists.pop();
      else lists.push({ ordered: name === 'ol', before: start - 1, counts: [] });
    } else if (name === 'li') {
      mark = '';
      if (slash) continue;
      const list = lists[lists.length - 1];
      // Lists written on iOS are flat and say how deep each item is. The editor
      // stores an item that is not indented as level 2.
      const level = /data-level="(\d+)"/i.exec(attributes)?.[1];
      const depth = Math.min(Math.max(level === undefined ? lists.length - 1 : Number(level) - 2, 0), DEEPEST_ITEM);
      const checked = /data-checked="(true|false)"/i.exec(attributes)?.[1];
      let bullet = '•';
      if (checked) bullet = checked === 'true' ? '☑' : '☐';
      else if (list?.ordered) {
        list.counts[depth] = (list.counts[depth] ?? (depth === lists.length - 1 ? list.before : 0)) + 1;
        list.counts.length = depth + 1;
        bullet = itemNumber(list.counts[depth], depth, level !== undefined);
      }
      mark = `${'  '.repeat(depth)}${bullet} `;
    } else if (name === 'p') {
      if (slash && paragraphIsEmpty && lists.length === 0) lines.push({ mark: '', text: '' });
      paragraphIsEmpty = !slash;
    }
  }
  endLine();
  return lines;
}

const lineText = ({ mark, text }: NoteLine) => mark + text;

/** The words as the page shows them: a line for each line, and list items marked. */
export function noteText(content: string): string {
  return noteLines(content).map(lineText).join('\n').replace(/^\n+|\n+$/g, '');
}

const TITLE_LENGTH = 60;

/** A note's name and the words after it. A note without a title goes by its first line. */
export function noteHeading({ title, content }: { title: string; content: string }): { title: string; preview: string } {
  const lines = noteLines(content).filter(({ text }) => text.replace(INVISIBLE, '').trim());
  if (title.trim()) return { title: title.trim(), preview: lines.map(lineText).join('\n') };
  if (lines.length === 0) return { title: 'Untitled', preview: '' };
  const rest = lines.slice(1).map(lineText);
  const first = lines[0].text.trim();
  if (first.length <= TITLE_LENGTH) return { title: first, preview: rest.join('\n') };
  // A long first line is cut between words, and the rest of it goes on below.
  const space = first.lastIndexOf(' ', TITLE_LENGTH);
  // Without a space to cut at, no character is cut in half.
  const inPair = /[\uD800-\uDBFF]/.test(first[TITLE_LENGTH - 1]);
  const cut = space > 0 ? space : TITLE_LENGTH - (inPair ? 1 : 0);
  return { title: `${first.slice(0, cut)}…`, preview: [first.slice(cut).trim(), ...rest].join('\n') };
}

/** What goes into the share sheet. */
export function noteShare({ title, content }: { title: string; content: string }): { title: string; message: string } {
  const name = title.trim();
  const words = noteText(content);
  return { title: name || 'Note', message: [name, words.replace(INVISIBLE, '').trim() && words].filter(Boolean).join('\n\n') };
}

/** How much of a note's checklist is done, or null when it has none. */
export function noteChecklist(content: string): { done: number; total: number } | null {
  const boxes = content.match(/<li\b[^>]*data-checked="(true|false)"/gi) ?? [];
  if (boxes.length === 0) return null;
  return { done: boxes.filter((box) => /data-checked="true"/i.test(box)).length, total: boxes.length };
}

const MATCH_LEAD = 32;
const MATCH_TAIL = 160;

/** The words around the first match, for a search result. Null when they are not in the text. */
export function noteMatch(content: string, query: string): { before: string; match: string; after: string } | null {
  const wanted = query.trim().replace(/\s+/g, ' ');
  if (!wanted) return null;
  const words = plainNoteWords(content);
  // Matched by position in the text itself: lowercasing can change its length.
  const found = new RegExp(wanted.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').exec(words);
  if (!found) return null;
  const end = found.index + found[0].length;
  let start = Math.max(0, found.index - MATCH_LEAD);
  if (start > 0) start = Math.min(found.index, words.indexOf(' ', start) + 1 || found.index);
  return { before: `${start > 0 ? '…' : ''}${words.slice(start, found.index)}`, match: found[0], after: words.slice(end, end + MATCH_TAIL) };
}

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
    .replace(INVISIBLE, '')
    .trim();

  return visibleText.length > 0;
}
