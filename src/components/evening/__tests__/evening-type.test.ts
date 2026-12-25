import { eveningPage } from '@/lib/evening-sky';
import { eveningType, nameGrows, nameUnder } from '../evening-type';

jest.mock('react-native-reanimated', () => ({ Easing: new Proxy({}, { get: () => () => (t: number) => t }) }));
jest.mock('@/lib/evening-words', () => ({}));

const words = (many: number) => Array.from({ length: many }, () => 'quiet').join(' ');
const evening = (prayer: number, verse = 14) => ({
  lights: Array.from({ length: 5 }, () => ({ label: 'A light', title: 'A light', words: words(prayer) })),
  verse: { text: words(verse), reference: 'Psalm 4:8' },
});
const box = (width: number, height: number) => eveningPage({ width, height, insets: { top: 40, right: 0, bottom: 20, left: 0 } }).words;

it('sets a prayer as large as the page allows, and all five alike', () => {
  const phone = eveningType({ ...evening(28), box: box(393, 852), fontScale: 1 })!;
  const small = eveningType({ ...evening(28), box: box(320, 568), fontScale: 1 })!;
  const tablet = eveningType({ ...evening(28), box: box(834, 1210), fontScale: 1 })!;
  expect(phone.prayer.fontSize).toBeGreaterThan(small.prayer.fontSize);
  expect(tablet.prayer.fontSize).toBeGreaterThan(phone.prayer.fontSize);
  const oneLong = { ...evening(8), box: box(320, 568), fontScale: 1 };
  oneLong.lights[4].words = words(30);
  expect(eveningType(oneLong)!.prayer.fontSize).toBeLessThan(eveningType({ ...evening(8), box: box(320, 568), fontScale: 1 })!.prayer.fontSize);
});

it('takes the longest prayer the app asks for on every phone, also in larger text', () => {
  for (const [width, height] of [[320, 568], [375, 667], [393, 852], [669, 951], [951, 669]]) {
    expect(eveningType({ ...evening(28, 24), box: box(width, height), fontScale: 1 })).not.toBeNull();
  }
  expect(eveningType({ ...evening(20, 24), box: box(393, 852), fontScale: 1.35 })).not.toBeNull();
});

it('says so when words run out of the page', () => {
  expect(eveningType({ ...evening(90), box: box(320, 568), fontScale: 1.35 })).toBeNull();
});

describe('a name under its light', () => {
  const plain = 'What was good';
  it('stands on two lines without breaking a word, or gives way to the plain one', () => {
    expect(nameUnder({ label: 'Ana at breakfast', plain, title: '', words: '' }, 71, 1)).toBe('Ana at breakfast');
    for (const label of ['Wednesday morning', 'Thankfulness', 'A quiet kitchen table']) {
      expect(nameUnder({ label, plain, title: '', words: '' }, 71, 1)).toBe(plain);
    }
    expect(nameUnder({ label: 'Wednesday morning', plain, title: '', words: '' }, 130, 1)).toBe('Wednesday morning');
  });
  it('may cut the reader’s own words short, but not in a word', () => {
    expect(nameUnder({ label: 'Dad, before the call on Friday', own: true, plain, title: '', words: '' }, 71, 1)).toBe('Dad, before the call on Friday');
    expect(nameUnder({ label: 'Grandmother in Wednesbury', own: true, plain, title: '', words: '' }, 71, 1)).toBe(plain);
  });
  it('grows with the text only as far as there is room', () => {
    expect(nameGrows(65)).toBeLessThan(1.05);
    expect(nameGrows(130)).toBe(1.14);
  });
});
