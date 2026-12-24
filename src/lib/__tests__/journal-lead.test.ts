import { splitLead } from '../journal-lead';

describe('the opening line of an entry', () => {
  it.each([
    ['Walked home. It rained.', 'Walked home.', 'It rained.'],
    ['“Will you stay?” she said.', '“Will you stay?”', 'she said.'],
    ['A title of sorts\nand then the page', 'A title of sorts', 'and then the page'],
    ['  Only one line  ', 'Only one line', ''],
    ['Psalm 46:4 was read. Then quiet', 'Psalm 46:4 was read.', 'Then quiet'],
    ['It cost 3.50 today. Fine.', 'It cost 3.50 today.', 'Fine.'],
    ['', '', ''],
  ])('%s', (text, lead, rest) => {
    expect(splitLead(text)).toEqual({ lead, rest });
  });

  it('leaves a long opening in the text, and never drops a word', () => {
    const long = `${'word '.repeat(40)}end. More.`;
    expect(splitLead(long)).toEqual({ lead: '', rest: long });
    for (const text of ['One. Two.\n\nThree', 'No stop at all', '...', 'Hm… yes']) {
      const { lead, rest } = splitLead(text);
      expect(`${lead}${rest}`.replace(/\s/g, '')).toBe(text.replace(/\s/g, ''));
    }
  });
});
