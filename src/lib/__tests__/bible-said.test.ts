import type { BibleBlock } from '@/lib/bible-layout';
import { markWordsSaid } from '@/lib/bible-said';
import { isRedLetterVerse, verseSpeakers } from '@/lib/red-letter-verses';

/** One block for each text. A text can be part of the verse before it. */
const blocksOf = (...texts: [verse: number, text: string][]): BibleBlock[] => texts.map(([verse, text], index) => ({
  id: `${index}`, kind: 'prose', inset: false, gap: false, pieces: [{ verse, text, opens: true, part: 0 }],
}));
/** The marked words stand in square brackets. */
const read = (blocks: BibleBlock[], others: Record<number, number[]> = {}, isRed: (verse: number) => boolean = () => true) =>
  markWordsSaid(blocks, { isRed, speakers: (verse) => ({ others: others[verse] }) }).flatMap((block) => block.pieces.map(({ text, said }) => {
    let at = 0;
    let out = '';
    for (const [from, to] of said ?? []) {
      out += `${text.slice(at, from)}[${text.slice(from, to)}]`;
      at = to;
    }
    return out + text.slice(at);
  }));

describe('markWordsSaid', () => {
  it('leaves the story around the words alone', () => {
    expect(read(blocksOf([7, '“Get up,” He said. “Do not be afraid.”']))).toEqual(['[“Get up,”] He said. [“Do not be afraid.”]']);
  });

  it('follows a speech over verses and blocks until it ends', () => {
    expect(read(blocksOf([22, 'Jesus told them, “The Son of Man'], [22, 'is about to be delivered.'], [23, 'He will be raised.” And they grieved.'], [24, 'They went on.'])))
      .toEqual(['Jesus told them, [“The Son of Man]', '[is about to be delivered.]', '[He will be raised.”] And they grieved.', 'They went on.']);
  });

  it('knows a chapter that opens in the middle of a speech', () => {
    expect(read(blocksOf([1, 'Do not worry.'], [2, 'I am with you.” Then He left.']))).toEqual(['[Do not worry.]', '[I am with you.”] Then He left.']);
  });

  it('does not take the end of a quote inside a quote for the end of the speech', () => {
    expect(read(blocksOf([44, 'He asked, “Why does David’s psalm say: ‘The Lord said, “Sit at My right hand.”’'], [45, 'How is He his son?”'])))
      .toEqual(['He asked, [“Why does David’s psalm say: ‘The Lord said, “Sit at My right hand.”’]', '[How is He his son?”]']);
  });

  it('leaves out what someone else says', () => {
    expect(read(blocksOf([13, '“Have you understood?” “Yes,” they said.']), { 13: [1] })).toEqual(['[“Have you understood?”] “Yes,” they said.']);
  });

  it('keeps whole verses where an edition has no quotation marks, and only red ones', () => {
    expect(read(blocksOf([1, 'And he said, Follow me.'], [2, 'And they went.']), { 1: [0] }, (verse) => verse === 1)).toEqual(['[And he said, Follow me.]', 'And they went.']);
  });

  it('gives blocks without such words back as they were', () => {
    const blocks = blocksOf([1, 'In the beginning.']);
    expect(markWordsSaid(blocks, { isRed: () => false, speakers: () => ({}) })[0]).toBe(blocks[0]);
  });
});

describe('the verses themselves, as the Berean Standard Bible prints them', () => {
  const verse = (bookId: number, chapter: number, number: number, text: string, before?: string) => markWordsSaid(
    blocksOf(...(before ? [[number - 1, before] as [number, string]] : []), [number, text]),
    { isRed: (at) => isRedLetterVerse(bookId, chapter, at), speakers: (at) => verseSpeakers(bookId, chapter, at) },
  ).at(-1)!.pieces[0].said?.map(([from, to]) => text.slice(from, to)) ?? [];

  it('hears Jesus, and not who He talks with', () => {
    expect(verse(42, 22, 67, '“If You are the Christ, tell us.” Jesus answered, “If I tell you, you will not believe.')).toEqual(['“If I tell you, you will not believe.']);
    expect(verse(40, 18, 21, 'Peter asked, “Lord, how many times shall I forgive my brother?”')).toEqual([]);
    expect(verse(41, 9, 21, 'Jesus asked, “How long has this been with him?” “From childhood,” he said.')).toEqual(['“How long has this been with him?”']);
    expect(verse(43, 12, 28, 'Father, glorify Your name!” Then a voice came from heaven: “I have glorified it.”', 'He said, “Now My soul is troubled.')).toEqual(['Father, glorify Your name!”']);
  });

  it('leaves the question that John repeats to John', () => {
    expect(verse(43, 21, 17, 'Jesus asked, “Do you love Me?” Peter was hurt that He had asked, “Do you love Me?” “Lord, You know,” he replied. “You know I love You.” Jesus said, “Feed My sheep.”'))
      .toEqual(['“Do you love Me?”', '“Feed My sheep.”']);
  });

  it('keeps the sayings that only the King James Version has, and not the One on the throne', () => {
    expect(isRedLetterVerse(41, 7, 16)).toBe(true);
    expect(isRedLetterVerse(41, 11, 26)).toBe(true);
    expect(isRedLetterVerse(66, 21, 6)).toBe(false);
  });

  it('finds His words in what Paul tells', () => {
    expect(verse(44, 22, 8, '‘Who are You, Lord?’ I asked. ‘I am Jesus of Nazareth, whom you are persecuting,’ He replied.', 'He said, “Brothers,'))
      .toEqual(['‘I am Jesus of Nazareth, whom you are persecuting,’']);
  });
});
