import { blockRuns, markLines, verseAt, verseTop, type BibleSetLine } from '@/lib/bible-lines';
import type { BibleBlock } from '@/lib/bible-layout';

const block: BibleBlock = {
  id: '16', kind: 'prose', inset: false, gap: false,
  pieces: [
    { verse: 16, text: 'one two three four', opens: true, part: 0 },
    { verse: 17, text: 'five six', opens: true, part: 0 },
    { verse: 18, text: 'seven eight nine', opens: true, part: 0 },
  ],
};
const none = new Set<number>();
const runs = blockRuns(block, { noted: none, numberInMargin: false });
const text = runs.map((run) => run.text).join('');
const row = (value: string, index: number): BibleSetLine => ({ text: value, x: 0, y: index * 30, width: value.length * 10, height: 30 });
// "16 one two three " / "four 17 five six " / "18 seven eight nine"
const lines = ['16\u00A0one two three ', 'four 17\u00A0five six ', '18\u00A0seven eight nine'].map(row);
const said = (part: { text: string }[] | null) => part?.map((run) => run.text).join('') ?? null;

describe('blockRuns', () => {
  it('writes the numbers and the words in order', () => {
    expect(text).toBe('16\u00A0one two three four 17\u00A0five six 18\u00A0seven eight nine');
  });

  it('leaves a number in the margin out of the line, and marks a note once', () => {
    const margin = blockRuns(block, { noted: new Set([16]), numberInMargin: true });
    expect(margin[0]).toEqual({ verse: 16, kind: 'note', text: '\u25CF\u00A0' });
    expect(margin.filter((run) => run.kind === 'number').map((run) => run.verse)).toEqual([17, 18]);
  });
});

describe('finding a verse in its lines', () => {
  it('gives the line that a verse begins on', () => {
    expect([16, 17, 18].map((verse) => verseTop(runs, lines, verse))).toEqual([0, 30, 60]);
    expect(verseTop(runs, lines, 99)).toBeNull();
    expect(verseTop(runs, [], 16)).toBeNull();
  });

  it('works where the phone drops the space at the end of a line', () => {
    const trimmed = lines.map((line, index) => row(line.text.trimEnd(), index));
    expect([16, 17, 18].map((verse) => verseTop(runs, trimmed, verse))).toEqual([0, 30, 60]);
    expect(said(markLines(runs, trimmed, 17, 17)[0].before)).toBe('four 17\u00A0');
  });

  it('gives the verse under a finger', () => {
    expect(verseAt(runs, lines, 100, 10)).toBe(16);
    expect(verseAt(runs, lines, 10, 40)).toBe(16);
    expect(verseAt(runs, lines, 100, 40)).toBe(17);
    expect(verseAt(runs, lines, 5, 65)).toBe(18);
    expect(verseAt(runs, lines, 5, 900)).toBe(18);
    expect(verseAt(runs, lines, 999, 40)).toBe(17);
  });
});

describe('markLines', () => {
  it('starts and ends a mark inside a line', () => {
    const [only, ...more] = markLines(runs, lines, 17, 17);
    expect(more).toEqual([]);
    expect(only.line).toBe(1);
    expect(said(only.before)).toBe('four 17\u00A0');
    expect(only.through).toBeNull();
  });

  it('ends a mark where the next verse begins', () => {
    const marks = markLines(runs, lines, 16, 16);
    expect(marks.map((mark) => mark.line)).toEqual([0, 1]);
    expect(marks.map((mark) => said(mark.before))).toEqual(['16\u00A0', null]);
    expect(marks.map((mark) => said(mark.through))).toEqual([null, 'four']);
  });

  it('runs verses next to each other together', () => {
    const marks = markLines(runs, lines, 16, 18);
    expect(marks).toHaveLength(3);
    // The numbers inside the mark are covered. The one it starts after is not.
    expect(marks.map((mark) => said(mark.before))).toEqual(['16\u00A0', null, null]);
    expect(marks.every((mark) => mark.through === null)).toBe(true);
  });
});

it('sets the words of Jesus as runs of their own, and still finds their verse', () => {
  const spoken: BibleBlock = { ...block, pieces: [{ verse: 7, text: '“Get up,” He said.', opens: true, part: 0, said: [[0, 9]] }, block.pieces[1]] };
  const parts = blockRuns(spoken, { noted: none, numberInMargin: false });
  expect(parts.map((run) => [run.text, Boolean(run.said)])).toEqual([
    ['7\u00A0', false], ['“Get up,”', true], [' He said. ', false], ['17\u00A0', false], ['five six', false],
  ]);
  const set = [row('7\u00A0“Get up,” He said. ', 0), row('17\u00A0five six', 1)];
  expect([7, 17].map((verse) => verseTop(parts, set, verse))).toEqual([0, 30]);
});
