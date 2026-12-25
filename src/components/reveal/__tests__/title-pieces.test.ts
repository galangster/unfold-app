import { cutTitle, pieceBoxes, type TitleLine } from '../title-pieces';

const line = (text: string, y = 0, width = text.length * 10): TitleLine => ({ text, x: 0, y, width, height: 40 });
const read = (lines: TitleLine[]) => cutTitle(lines).map((cut) => cut.upTo.slice(cut.before.length).trim());

it('cuts a title into up to four pieces, shared out evenly and never across two lines', () => {
  expect(read([line('Mercy')])).toEqual(['Mercy']);
  expect(read([line('The Middle Hour')])).toEqual(['The', 'Middle', 'Hour']);
  expect(read([line('The Long Obedience of '), line('Ordinary Days', 40)])).toEqual(['The Long', 'Obedience of', 'Ordinary Days']);
  expect(read(['One two', 'three four', 'five six', 'seven eight'].map((text, index) => line(text, index * 40)))).toEqual(['One two', 'three four', 'five six', 'seven eight']);
});

it('leaves a title of more lines than that whole', () => {
  expect(cutTitle(['a b', 'c d', 'e f', 'g h', 'i j'].map((text) => line(text)))).toEqual([]);
});

it('says where the pieces stand once every width it needs is known', () => {
  const lines = [line('The Middle Hour')];
  const cuts = cutTitle(lines);
  expect(pieceBoxes(lines, cuts, () => undefined)).toBeNull();
  expect(pieceBoxes(lines, cuts, ({ text }) => text.length * 10)).toEqual([[-3, 0, 33, 40], [33, 0, 103, 40], [103, 0, 153, 40]]);
});
