/** A note read into its blocks, with their formatting, to be written out as something else. */
import { decodeEntities, escapeHtml, isBlank, isHtmlContent } from '@/lib/note-html';
import { listCounter, noteTokens, type NoteItem } from '@/lib/note-lists';

export type NoteRun = { text: string; bold?: boolean; italic?: boolean; underline?: boolean; strike?: boolean; code?: boolean; href?: string };
export type NoteBlock = {
  kind: 'paragraph' | 'heading' | 'code';
  runs: NoteRun[];
  /** 1 to 3, for a heading. */
  level?: number;
  /** In a quote. One that stands inside a list item belongs to the item. */
  quoted?: 'around' | 'inside';
  /** The list item it begins. */
  item?: NoteItem;
  /** How far in the list item is that it goes on with. */
  within?: number;
};

type Mark = 'bold' | 'italic' | 'underline' | 'strike' | 'code';
const MARKS: Record<string, Mark> = {
  b: 'bold', strong: 'bold', i: 'italic', em: 'italic', u: 'underline', s: 'strike', strike: 'strike', del: 'strike', code: 'code',
};
const BLOCK = /^(p|div|li|h[1-6]|blockquote|pre|ul|ol)$/;
const SAFE_LINK = /^(https?|mailto):/i;

/** Words typed without formatting: a paragraph for each line. */
export const plainBlocks = (text: string): NoteBlock[] => (
  text.split('\n').filter((line) => !isBlank(line)).map((line) => ({ kind: 'paragraph', runs: [{ text: line.trim() }] }))
);

export function noteBlocks(content: string): NoteBlock[] {
  if (!isHtmlContent(content)) return plainBlocks(content);
  const blocks: NoteBlock[] = [];
  const lists = listCounter();
  /** The items that are open, each in the list it belongs to. */
  const items: { item: NoteItem; list: number; quotes: number; begun: boolean }[] = [];
  const open: Record<Mark, number> = { bold: 0, italic: 0, underline: 0, strike: 0, code: 0 };
  let href = '';
  let quotes = 0;
  let inCode = false;
  let level = 0;
  let runs: NoteRun[] = [];

  const write = (text: string, marks: Omit<NoteRun, 'text'> = {}) => {
    const run: NoteRun = { text, ...marks };
    // The whole of a code block is code already.
    for (const mark of Object.keys(open) as Mark[]) if (open[mark] > 0 && !(inCode && mark === 'code')) run[mark] = true;
    if (href) run.href = href;
    runs.push(run);
  };
  const endBlock = () => {
    const last = runs.at(-1);
    if (last && !inCode) last.text = last.text.trimEnd();
    if (!isBlank(runs.map(({ text }) => text).join(''))) {
      const block: NoteBlock = { kind: inCode ? 'code' : level > 0 ? 'heading' : 'paragraph', runs };
      if (level > 0) block.level = level;
      const current = items.at(-1);
      if (quotes > 0) block.quoted = current && quotes > current.quotes ? 'inside' : 'around';
      if (current?.begun) block.within = current.item.depth;
      else if (current) {
        block.item = current.item;
        current.begun = true;
      }
      blocks.push(block);
    }
    runs = [];
  };
  /** An item ends with its list, also when its own end is missing. */
  const endItems = () => {
    while (items.length > 0 && items[items.length - 1].list >= lists.open) items.pop();
  };

  for (const [token, slash, rawName, attributes] of noteTokens(content)) {
    if (!rawName) {
      const words = decodeEntities(inCode ? token : token.replace(/\s+/g, ' '));
      const text = runs.length > 0 || inCode ? words : words.trimStart();
      if (text) write(text);
      continue;
    }
    const name = rawName.toLowerCase();
    const mark = MARKS[name];
    if (name === 'br') write('\n');
    // The file holds words. A picture leaves its place marked.
    else if (name === 'img') write('(picture)', { italic: true });
    else if (mark) open[mark] = Math.max(0, open[mark] + (slash ? -1 : 1));
    else if (name === 'a') {
      const to = slash ? '' : decodeEntities(/\bhref="([^"]*)"/i.exec(attributes)?.[1] ?? '');
      href = SAFE_LINK.test(to) ? to : '';
    } else if (BLOCK.test(name)) {
      endBlock();
      if (name === 'ul' || name === 'ol') {
        if (slash) {
          endItems();
          lists.end();
        } else lists.start(name, attributes);
      } else if (name === 'li') {
        endItems();
        if (!slash) items.push({ item: lists.item(attributes), list: lists.open, quotes, begun: false });
      } else if (name === 'blockquote') quotes = Math.max(0, quotes + (slash ? -1 : 1));
      else if (name === 'pre') inCode = !slash;
      else if (name[0] === 'h') level = slash ? 0 : Math.min(Number(name[1]), 3);
    }
  }
  endBlock();
  return blocks;
}

/** Marks that Markdown would read as its own, around words or at the start of a line. */
const plainMarkdown = (text: string) => text
  .replace(/[\\`*_[\]<>~&]/g, '\\$&')
  .replace(/^([^\S\n]*)([#+=-])/gm, '$1\\$2')
  .replace(/^([^\S\n]*\d+)([.)])(?=\s)/gm, '$1\\$2');

/** Backticks, more than stand together in the text. */
const fence = (text: string, fewest: number) => '`'.repeat(Math.max(fewest, ...(text.match(/`+/g) ?? []).map((ticks) => ticks.length + 1)));

type MarkdownMark = 'strike' | 'bold' | 'italic' | 'href';
const MARKDOWN_MARKS: MarkdownMark[] = ['href', 'strike', 'bold', 'italic'];
const SIGNS = { strike: '~~', bold: '**', italic: '*' };

/** One run for words side by side that Markdown writes alike. It has no sign for underline. */
function joinRuns(runs: readonly NoteRun[]): NoteRun[] {
  const joined: NoteRun[] = [];
  for (const { text, underline: _, ...marks } of runs) {
    const last = joined.at(-1);
    if (last && !last.code === !marks.code && MARKDOWN_MARKS.every((mark) => last[mark] === marks[mark])) last.text += text;
    else if (text) joined.push({ text, ...marks });
  }
  return joined;
}

/** The formatting that two runs side by side share. */
function sharedMarks(a: NoteRun | undefined, b: NoteRun | undefined): Omit<NoteRun, 'text'> {
  const shared: Omit<NoteRun, 'text'> = {};
  if (!a || !b) return shared;
  for (const mark of ['strike', 'bold', 'italic'] as const) if (a[mark] && b[mark]) shared[mark] = true;
  if (a.href && a.href === b.href) shared.href = a.href;
  return shared;
}

const LETTER_FIRST = /^[\p{L}\p{N}]/u;
const LETTER_LAST = /[\p{L}\p{N}]$/u;
const SPACE_FIRST = /^\s*/;
const SIGNS_FIRST = /^[\p{P}\p{S}]*\s*/u;

/**
 * Runs whose marks stand where Markdown reads them: against a letter, not a
 * space, nor between a sign and a letter. What is at such an edge keeps only
 * the marks of both its sides.
 */
function markdownRuns(written: readonly NoteRun[]): NoteRun[] {
  const whole = joinRuns(written);
  const runs = joinRuns(whole.map((run, index) => (
    run.code || run.text.trim() ? run : { text: run.text, ...sharedMarks(whole[index - 1], whole[index + 1]) }
  )));
  return joinRuns(runs.flatMap((run, index): NoteRun[] => {
    if (run.code || !run.text.trim()) return [run];
    const [before, after] = [runs[index - 1], runs[index + 1]];
    // Read backwards, so a long run of spaces is read once.
    const trail = (LETTER_FIRST.test(after?.text ?? '') ? SIGNS_FIRST : SPACE_FIRST).exec([...run.text].reverse().join(''))![0];
    const rest = run.text.slice(0, run.text.length - trail.length);
    const lead = (LETTER_LAST.test(before?.text ?? '') ? SIGNS_FIRST : SPACE_FIRST).exec(rest)![0];
    return [
      { text: lead, ...sharedMarks(before, run) },
      { ...run, text: rest.slice(lead.length) },
      { text: run.text.slice(rest.length), ...sharedMarks(run, after) },
    ];
  }));
}

/** A line of words with its formatting. Marks open and close around as many runs as they can. */
function markdownWords(written: readonly NoteRun[]): string {
  const runs = markdownRuns(written);
  const open: { mark: MarkdownMark; value: NoteRun[MarkdownMark] }[] = [];
  let markdown = '';
  const close = () => {
    const { mark, value } = open.pop()!;
    markdown += mark === 'href' ? `](${String(value).replace(/[()\s<>]/g, (sign) => `%${sign.charCodeAt(0).toString(16)}`)})` : SIGNS[mark];
  };
  runs.forEach((run, index) => {
    while (open.some(({ mark, value }) => run[mark] !== value)) close();
    /** How many runs from here on carry the mark. */
    const reach = (mark: MarkdownMark) => {
      const end = runs.findIndex((other, at) => at > index && other[mark] !== run[mark]);
      return end < 0 ? runs.length : end;
    };
    const opening = MARKDOWN_MARKS.filter((mark) => run[mark] && !open.some((each) => each.mark === mark)).map((mark) => ({ mark, end: reach(mark) }));
    for (const { mark } of opening.sort((a, b) => b.end - a.end)) {
      open.push({ mark, value: run[mark] });
      // With this sign before it, a link would be a picture.
      if (mark === 'href' && markdown.endsWith('!')) markdown = `${markdown.slice(0, -1)}\\!`;
      markdown += mark === 'href' ? '[' : SIGNS[mark];
    }
    if (run.code) {
      const ticks = fence(run.text, 1);
      markdown += [ticks, run.text.replace(/\n/g, ' '), ticks].join(ticks.length > 1 ? ' ' : '');
    } else {
      // Only the first words of a line can be taken for a heading or a list.
      const starts = index === 0 || runs[index - 1].text.endsWith('\n');
      markdown += starts ? plainMarkdown(run.text) : plainMarkdown(`.${run.text}`).slice(1);
    }
  });
  while (open.length > 0) close();
  return markdown;
}

/** The blocks as Markdown. Headings start `under` steps down, below the heading of their page. */
export function blocksToMarkdown(blocks: readonly NoteBlock[], under = 0): string {
  let markdown = '';
  /** Where the words of each open list item start, by how far in it is. */
  let starts: number[] = [];
  blocks.forEach(({ kind, runs, level = 1, quoted, item, within }, index) => {
    let words: string;
    if (kind === 'code') {
      const code = runs.map(({ text }) => text).join('').replace(/^\n|\n$/g, '');
      const ticks = fence(code, 3);
      words = `${ticks}\n${code}\n${ticks}`;
    } else {
      const lines = markdownWords(runs).split('\n').map((line) => line.trimEnd());
      // Two spaces keep a line break.
      // After a box, a heading's sign would show.
      words = kind === 'heading' && item?.checked === undefined ? `${'#'.repeat(level + under)} ${lines.join(' ')}` : lines.join('  \n');
    }
    if (quoted === 'inside') words = words.replace(/^/gm, '> ');
    let first = 0;
    let later = 0;
    if (item) {
      // An item can stand only one step further in than the one above it.
      const depth = Math.min(item.depth, starts.length);
      const sign = item.count === undefined ? '-' : `${item.count}.`;
      first = starts[depth - 1] ?? 0;
      later = first + sign.length + 1;
      starts = [...starts.slice(0, depth), later];
      words = `${sign} ${item.checked === undefined ? '' : item.checked ? '[x] ' : '[ ] '}${words}`;
    } else if (within !== undefined) {
      first = starts[Math.min(within, starts.length - 1)] ?? 0;
      later = first;
    } else starts = [];
    words = ' '.repeat(first) + words.replace(/\n(?!\n)/g, `\n${' '.repeat(later)}`);
    if (quoted === 'around') words = words.replace(/^/gm, '> ');
    const last = blocks[index - 1];
    const together = last?.quoted === quoted;
    // Right under words, only a list that starts at 1 is read as one.
    const joins = item && last?.item && (item.depth <= last.item.depth || (item.count ?? 1) === 1);
    if (last) markdown += joins && together ? '\n' : quoted === 'around' && together ? '\n>\n' : '\n\n';
    markdown += words;
  });
  return markdown;
}

function htmlRun({ text, bold, italic, underline, strike, code, href }: NoteRun): string {
  let html = escapeHtml(text).replace(/\n/g, '<br>');
  for (const [on, tag] of [[code, 'code'], [strike, 's'], [underline, 'u'], [italic, 'em'], [bold, 'strong']] as const) {
    if (on) html = `<${tag}>${html}</${tag}>`;
  }
  return href ? `<a href="${escapeHtml(href).replace(/"/g, '&quot;')}">${html}</a>` : html;
}

/** The blocks as clean HTML for print: only these tags, whatever the note held. */
export function blocksToHtml(blocks: readonly NoteBlock[]): string {
  return blocks.map(({ kind, runs, quoted, item, within }, index) => {
    const words = runs.map(htmlRun).join('');
    const tag = kind === 'heading' ? 'h4' : kind === 'code' ? 'pre' : 'p';
    let html = `<${tag}>${words}</${tag}>`;
    if (quoted === 'inside') html = `<blockquote>${html}</blockquote>`;
    if (item) html = `<div class="item" style="--depth:${item.depth}"><span class="mark">${item.mark}</span>${kind === 'paragraph' && quoted !== 'inside' ? `<span>${words}</span>` : html}</div>`;
    else if (within !== undefined) html = `<div class="within" style="--depth:${within + 1}">${html}</div>`;
    const opens = quoted === 'around' && blocks[index - 1]?.quoted !== 'around';
    const closes = quoted === 'around' && blocks[index + 1]?.quoted !== 'around';
    return `${opens ? '<blockquote>' : ''}${html}${closes ? '</blockquote>' : ''}`;
  }).join('');
}
