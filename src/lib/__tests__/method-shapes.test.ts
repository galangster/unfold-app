import { createHash } from 'crypto';
import { readFileSync } from 'fs';
import { join } from 'path';
import { METHOD_SAMPLES } from '../method-experience-samples';
import { SHAPED_METHODS, isShaped, isWord, placeInBible, placeOf, plain, readShaped, schemaOf, shapedFault, standsIn, timesIn, type AnyShaped, type ShapedMethod } from '../method-shapes';

const SAMPLES = METHOD_SAMPLES.filter((one) => isShaped(one.experience.method));
/** A fresh copy, as it would come from the server. */
const raw = (id: string) => JSON.parse(JSON.stringify(METHOD_SAMPLES.find((one) => one.id === id)!.experience)) as Record<string, any>;
const read = (id: string, spoil: (page: Record<string, any>) => void = () => undefined) => {
  const page = raw(id);
  spoil(page);
  return readShaped(page.method as ShapedMethod, page);
};

describe('the shape of a page', () => {
  it('has a sample for every method', () => {
    expect(SAMPLES.map((one) => one.experience.method).sort()).toEqual([...SHAPED_METHODS].sort());
    expect(SHAPED_METHODS).toHaveLength(29);
  });

  it.each(SAMPLES.map((one) => [one.id]))('reads %s back unchanged, in order, with nothing wrong', (id) => {
    const { page, said } = read(id);
    const sample = SAMPLES.find((one) => one.id === id)!;
    expect(page).toEqual(sample.experience);
    expect(said.faults).toEqual([]);
    expect(shapedFault(page!, sample.verses)).toBeNull();
  });

  it.each(SHAPED_METHODS.map((method) => [method]))('asks for every part of %s, and for nothing else', (method) => {
    const parts = Object.keys(schemaOf(method));
    const { method: _method, translation: _translation, ...page } = SAMPLES.find((one) => one.experience.method === method)!.experience as AnyShaped;
    expect(Object.keys(page).filter((name) => !parts.includes(name))).toEqual([]);
  });

  it('names everything that is wrong at once', () => {
    const { page, said } = read('crossref', (one) => {
      one.thread = '';
      one.stops[0].text = 'a'.repeat(400);
      one.stops[1].ref = 'somewhere';
      delete one.meaning;
    });
    expect(page).toBeNull();
    expect(said.faults.length).toBeGreaterThanOrEqual(4);
  });

  it.each([undefined, null, 'text', 7, [], {}])('gives no page for %j', (value) => {
    for (const method of SHAPED_METHODS) expect(readShaped(method, value).page).toBeNull();
  });
});

describe('words in a verse', () => {
  const verses = [{ verse: 1, text: 'The LORD\u2019s light, and lights.' }];
  it('finds whole words only', () => {
    expect(placeOf('light', plain(verses[0].text))).toBeGreaterThan(0);
    expect(placeOf('ligh', plain(verses[0].text))).toBe(-1);
    expect(timesIn('light', 'Light, light and lights')).toBe(2);
    expect(isWord('\u201Clight,', 'light')).toBe(true);
    expect(isWord('slight', 'light')).toBe(false);
  });
  it('reads curly and straight marks as the same', () => {
    expect(standsIn({ verse: 1, text: "The LORD's light," }, verses)).toBe(true);
    expect(standsIn({ verse: 2, text: 'light' }, verses)).toBe(false);
  });
});

it('knows where a verse is in the Bible', () => {
  expect(placeInBible('Genesis 1:1')).toEqual({ book: 0, chapter: 1, verse: 1 });
  expect(placeInBible('Psalms 23:1')).toEqual(placeInBible('Psalm 23:1'));
  expect(placeInBible('Revelation 22:21')?.book).toBe(65);
  expect(placeInBible('Hezekiah 1:1')).toBeNull();
});

// The server checks a page with its own copy of this file. A page that passes there and
// fails here never shows, so both copies hold this same number and change together.
it('is the same file as the server has', () => {
  expect(createHash('sha256').update(readFileSync(join(__dirname, '../method-shapes.ts'))).digest('hex')).toBe('31b9ab9f71cba62a0d1be76189abe5c6e31d1b31d359121831abb24f5c232705');
});
