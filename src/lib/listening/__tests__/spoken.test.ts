import { dayToSay, minutesToHear, toSay } from '../spoken';

const day = {
  title: 'Mercy keeps its hours',
  scriptureReference: 'Lamentations 3:22-23',
  scriptureText: 'His mercies never fail.',
  bodyText: '**LECTIO — Read**\n\nIt was *still* dark. “Come,” she said.\n\n---\n\nSt. Paul knew it too.',
  closingPrayer: 'Lord, thank You. Amen.',
};

it('says a day in the order it is read, without the marks that only set it', () => {
  expect(dayToSay(day, '²² His mercies never fail. ²³ They are new.')).toEqual([
    { kind: 'title', sentences: ['Mercy keeps its hours'] },
    { kind: 'reference', sentences: ['Lamentations 3:22-23'] },
    { kind: 'verse', sentences: ['His mercies never fail.', 'They are new.'] },
    { kind: 'paragraph', sentences: ['LECTIO — Read'] },
    { kind: 'paragraph', sentences: ['It was still dark.', '“Come,” she said.'] },
    { kind: 'paragraph', sentences: ['St. Paul knew it too.'] },
    { kind: 'paragraph', sentences: ['Lord, thank You.', 'Amen.'] },
  ]);
});

it('leaves out a passage and a prayer that are not there', () => {
  expect(dayToSay({ ...day, bodyText: 'One.', closingPrayer: undefined }, ' ').map(({ kind }) => kind)).toEqual(['title', 'paragraph']);
});

it('keeps names, short names and hours in one sentence', () => {
  const said = 'C.S. Lewis wrote it. A. W. Tozer said so. See 1 Cor. 13 and Gen. 2:7 for it. It was 5:30 a.m. when Ruth woke. “Come!” he said. Here am I. Send me. Rev. Smith came. It was so. 12 came.';
  expect(toSay(said)).toEqual(['C.S. Lewis wrote it.', 'A. W. Tozer said so.', 'See 1 Cor. 13 and Gen. 2:7 for it.', 'It was 5:30 a.m. when Ruth woke.', '“Come!” he said.', 'Here am I.', 'Send me.', 'Rev. Smith came.', 'It was so.', '12 came.']);
});

it('tells how long a day takes, at the pace it is heard', () => {
  const long = { ...day, bodyText: 'a'.repeat(4800) };
  expect(minutesToHear(long, 1)).toBe(6);
  expect(minutesToHear(long, 0.85)).toBe(7);
  expect(minutesToHear({ ...day, bodyText: '' }, 1.2)).toBe(1);
});
