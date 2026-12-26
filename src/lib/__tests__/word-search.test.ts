import { findsWords, foldWords, litParts, wordsAround } from '../word-search';

const lit = (text: string, query: string) => litParts(text, query).filter((part) => part.lit).map((part) => part.text);

it('finds words in any order, whatever their accents, case or quotes', () => {
  const text = foldWords('He didn’t restore my Soul at the CAFÉ.');
  for (const query of ['soul restore', 'cafe', 'CAFÉ', "didn't", 'didn’t', '  my   soul ']) expect(findsWords(query)(text)).toBe(true);
  expect(findsWords('soul harvest')(text)).toBe(false);
  expect(findsWords('café λογος lukasz isik')(foldWords('cafe\u0301 λόγος Łukasz ışık'))).toBe(true);
});

it('keeps the length of the text, so what is lit is what was found', () => {
  const text = 'İstanbul, café, Ǻngström, “light” 한글 🙂 light';
  expect(foldWords(text)).toHaveLength(text.length);
  expect(lit(text, 'light')).toEqual(['light', 'light']);
  expect(litParts(text, 'cafe').map((part) => part.text).join('')).toBe(text);
});

it('lights the phrase where it stands, else each word', () => {
  expect(lit('My soul waits, and my hope', 'my soul')).toEqual(['My soul']);
  expect(lit('Hope in my soul', 'soul hope')).toEqual(['Hope', 'soul']);
  expect(lit('Why? (Ask.)', '? (a')).toEqual(['? (A']);
  expect(litParts('Hope', ' ')).toEqual([{ text: 'Hope', lit: false }]);
  expect(litParts('', 'hope')).toEqual([]);
  expect(litParts('cafe\u0301 now', 'cafe')).toEqual([{ text: 'café', lit: true }, { text: ' now', lit: false }]);
});

it('shows the words around a match, starting at a whole word', () => {
  expect(wordsAround(`${'word '.repeat(40)}here and on`, 'here')).toMatch(/^…(word )+here and on$/);
  expect(wordsAround('He restores my soul.', 'soul')).toBe('He restores my soul.');
  expect(wordsAround(`${'x'.repeat(60)}hope`, 'hope')).toBe('…hope');
  expect(wordsAround(`Hope ${'🙂 '.repeat(200)}`, 'hope')).toMatch(/^Hope (🙂 )+🙂…$/u);
  expect(wordsAround('望'.repeat(900), '望')).toHaveLength(201);
  expect(wordsAround('Hope', 'faith')).toBeNull();
  expect(wordsAround('Hope', ' ')).toBeNull();
});
