import { mergeTextThreeWay } from '../text-merge';

describe('mergeTextThreeWay', () => {
  it.each([
    ['takes the only changed side, first', 'One.', 'One. Two.', 'One.', 'One. Two.'],
    ['takes the only changed side, second', 'One.', 'One.', 'Two.', 'Two.'],
    ['keeps an edit once when both made it', 'One.', 'Two.', 'Two.', 'Two.'],
    ['keeps a deletion next to an addition', 'Keep\nDrop\nEnd', 'Keep\nEnd', 'Keep\nDrop\nEnd\nNew', 'Keep\nEnd\nNew'],
    ['keeps edits to different lines', 'A\nB\nC', 'A1\nB\nC', 'A\nB\nC1', 'A1\nB\nC1'],
    ['keeps both endings written after the same words', 'Calm.', 'Calm. Sea.', 'Calm. Sun.', 'Calm. Sea. Sun.'],
    ['keeps both new paragraphs', 'A', 'A\n\nB', 'A\n\nC', 'A\n\nB\n\nC'],
    ['keeps both rewrites of one line', 'A\nB\nC', 'A\nLeft\nC', 'A\nRight\nC', 'A\nLeft\nRight\nC'],
    ['keeps a rewrite over a deletion', 'A\nB\nC', 'A\nC', 'A\nB, more\nC', 'A\nB, more\nC'],
    ['keeps both whole texts with no base', '', 'Mine.', 'Yours.', 'Mine.\n\nYours.'],
    ['collapses a text that goes on from the other', '', 'I felt cal', 'I felt calm.', 'I felt calm.'],
    ['keeps a word that only starts another inside the text', '', 'All is peaceful', 'peace', 'All is peaceful\n\npeace'],
    ['keeps repeated lines', 'Amen\nAmen', 'Amen\nAmen\nAmen', 'Amen\nAmen\nGo', 'Amen\nAmen\nAmen\nGo'],
    ['keeps writing when the other side cleared the text', 'Old.', '', 'Old. New.', 'Old. New.'],
    ['clears text only one side cleared', 'Old.', '', 'Old.', ''],
  ])('%s', (_name, base, first, second, expected) => {
    expect(mergeTextThreeWay(base, first, second)).toBe(expected);
  });

  /** Every word either side added must still be there, whatever the edits. */
  it('never drops an added word across random edits', () => {
    let seed = 7;
    const random = (limit: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % limit;
    };
    let word = 0;
    const edit = (text: string, added: string[]) => {
      const lines = text.split('\n');
      for (let step = 0; step < 1 + random(4); step += 1) {
        const at = random(lines.length + 1);
        const fresh = `w${word += 1}`;
        const kind = random(4);
        if (kind === 0 && lines.length > 1) lines.splice(Math.min(at, lines.length - 1), 1);
        else {
          added.push(fresh);
          if (kind === 1) lines.splice(at, 0, `${fresh}.`);
          else if (kind === 2) lines.splice(at, 0, '', `${fresh}.`);
          else lines[Math.min(at, lines.length - 1)] += ` ${fresh}.`;
        }
      }
      const result = lines.join('\n');
      // A later step of the same side can delete a line it had added to.
      for (let index = added.length - 1; index >= 0; index -= 1) {
        if (!result.split(/\W+/).includes(added[index])) added.splice(index, 1);
      }
      return result;
    };
    for (let round = 0; round < 3000; round += 1) {
      const base = Array.from({ length: random(6) }, () => `b${word += 1}.`).join('\n');
      const added: string[] = [];
      const first = edit(base, added);
      const own: string[] = [];
      const second = edit(base, own);
      const words = mergeTextThreeWay(base, first, second).split(/\W+/);
      for (const expected of [...added, ...own]) expect(words).toContain(expected);
    }
  });
});
