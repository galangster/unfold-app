/** Reading a note's HTML tag by tag, and counting its lists as the page does. */

/** Further in than anyone indents. A damaged note cannot ask for more. */
const DEEPEST_ITEM = 20;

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

/** Tags and the words between them, without comments. */
export const noteTokens = (html: string) => (
  html.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<(\/?)([a-z][a-z0-9]*)\b([^<>]*)>|[^<]+|</gi)
);

export interface NoteItem {
  /** What the page puts in front of it: "•", "☑" or "b." */
  mark: string;
  /** How far in it is, from 0. */
  depth: number;
  checked?: boolean;
  /** Its place in a numbered list. */
  count?: number;
}

/** Follows lists as they open and close, and says what each item is. */
export function listCounter() {
  // `counts` is how many items a list has had, by how far in they are.
  const lists: { ordered: boolean; before: number; counts: number[] }[] = [];
  return {
    /** How many lists are open. */
    get open() { return lists.length; },
    start(name: string, attributes: string) {
      const start = Number(/\bstart="(\d+)"/i.exec(attributes)?.[1] ?? 1);
      lists.push({ ordered: name === 'ol', before: start - 1, counts: [] });
    },
    end() { lists.pop(); },
    item(attributes: string): NoteItem {
      const list = lists.at(-1);
      // Lists written on iOS are flat and say how deep each item is. The editor
      // stores an item that is not indented as level 2.
      const level = /data-level="(\d+)"/i.exec(attributes)?.[1];
      const depth = Math.min(Math.max(level === undefined ? lists.length - 1 : Number(level) - 2, 0), DEEPEST_ITEM);
      const checked = /data-checked="(true|false)"/i.exec(attributes)?.[1];
      if (checked) return { mark: checked === 'true' ? '☑' : '☐', depth, checked: checked === 'true' };
      if (!list?.ordered) return { mark: '•', depth };
      const count = (list.counts[depth] ?? (depth === lists.length - 1 ? list.before : 0)) + 1;
      list.counts[depth] = count;
      list.counts.length = depth + 1;
      return { mark: itemNumber(count, depth, level !== undefined), depth, count };
    },
  };
}
