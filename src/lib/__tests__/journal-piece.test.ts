import { placePiece } from '../journal-piece';

/** Writes one thing after another into a field, and lets another device change it in between. */
const visit = (field: string, ...steps: (string | ((held: string) => string))[]) => {
  let mine = '';
  for (const step of steps) {
    if (typeof step === 'function') field = step(field);
    else ({ field, mine } = placePiece(field, mine, step));
  }
  return field;
};

it.each<[string, string, Parameters<typeof visit>[1][], string]>([
  ['goes on with the same words', '', ['He goes', 'He goes first.'], 'He goes first.'],
  ['goes under what was there', 'Old.', ['New', 'New one.'], 'Old.\n\nNew one.'],
  ['leaves nothing of itself when emptied', 'Old.', ['New.', ''], 'Old.'],
  ['is not written twice', 'One.\n\nTwo.\n\nThree.', ['One.\n\nTwo.'], 'One.\n\nTwo.\n\nThree.'],
  ['starts apart from words that were there already', 'Two.', ['Two.', 'Two more.'], 'Two.\n\nTwo more.'],
  ['never cuts into a sentence from elsewhere', '', ['I', () => 'In the morning.\n\nI', 'I am glad.'], 'In the morning.\n\nI am glad.'],
  ['leaves a sentence that grew out of it elsewhere', '', ['God', () => 'God is good.', 'God is near.'], 'God is good.\n\nGod is near.'],
  ['stays in its place when more comes in around it', 'Old.', ['He goes', () => 'Old.\n\nFrom my iPad.\n\nHe goes', 'He goes first.'], 'Old.\n\nFrom my iPad.\n\nHe goes first.'],
  ['takes all its paragraphs along', 'Old.', ['One.\n\nTwo.', (held) => `Pad.\n\n${held}\n\nMore.`, 'One.\n\nTwo.\n\nThree.'], 'Pad.\n\nOld.\n\nOne.\n\nTwo.\n\nThree.\n\nMore.'],
  ['comes back after it was emptied', '', ['He goes', '', () => 'From my iPad.', 'He came.'], 'From my iPad.\n\nHe came.'],
])('a piece of writing %s', (_what, before, steps, after) => {
  expect(visit(before, ...steps)).toBe(after);
});
