import { DOORS } from '../catalog';
import { DOORS_SHOWN, suggestDoors, type DoorReader } from '../suggest';

const nobody: DoorReader = { series: [], moods: [], psalms: 0 };
const MAY = new Date(2027, 4, 12);
const places = (reader: Partial<DoorReader>, day = MAY) => suggestDoors({ ...nobody, ...reader }, day).map(({ place }) => place);
const why = (reader: Partial<DoorReader>, place: string, day = MAY) => suggestDoors({ ...nobody, ...reader }, day).find((door) => door.place === place)?.why;

it('has five different doors for everyone, the same ones all day', () => {
  for (let month = 0; month < 12; month++) {
    const day = new Date(2027, month, 20);
    expect(new Set(places({}, day)).size).toBe(DOORS_SHOWN);
    expect(places({}, day)).toEqual(places({}, new Date(2027, month, 20, 23)));
  }
});

it('begins with trust for someone new', () => {
  expect(places({})[0]).toBe('ark');
  expect(why({}, 'ark')).toBe('A good first door.');
  expect(why({ series: [{ title: 'Learning to rest', theme: 'rest' }] }, 'ark')).toBeUndefined();
});

it('puts the series picked to come next first, with its reason', () => {
  const series = [{ title: 'Learning to rest', theme: 'rest' as const }];
  const next = { theme: 'justice', after: 'First days' };
  expect(places({ series, next })[0]).toBe('city');
  expect(why({ series, next }, 'city')).toBe('It goes on from First days.');
});

it('leaves out what they have just read', () => {
  expect(places({ series: [{ title: 'One', theme: 'rest' }, { title: 'Two', theme: 'hope' }] })).not.toEqual(expect.arrayContaining(['tent', 'tomb']));
});

it('listens to how they said they were', () => {
  expect(places({ moods: [2, 3, 2] })).toEqual(expect.arrayContaining(['beautiful', 'tomb', 'tent']));
  expect(places({ moods: [8, 7, 8] })).toEqual(expect.arrayContaining(['courts', 'prison']));
});

it('knows who marks the Psalms', () => {
  expect(places({ psalms: 2 })).not.toContain('ancient');
  expect(why({ psalms: 6 }, 'ancient')).toBe('You’ve marked 6 verses in the Psalms.');
});

it.each([
  [new Date(2026, 11, 17), false], [new Date(2026, 11, 18), true], [new Date(2026, 11, 25), true], [new Date(2027, 0, 5), true], [new Date(2027, 0, 6), false], [MAY, false],
])('has the stable only around Christmas (%s)', (day, there) => {
  expect(places({}, day).includes('stable')).toBe(there);
});

it('says when Christmas is, and doesn’t offer it again right after', () => {
  expect(why({}, 'stable', new Date(2026, 11, 20))).toBe('Christmas is near.');
  expect(why({}, 'stable', new Date(2026, 11, 25))).toBe('It’s Christmas.');
  expect(why({}, 'stable', new Date(2027, 0, 2))).toBe('It’s Christmas.');
  expect(places({ series: [{ title: 'Christmas', type: 'seasons', subject: 'Christmas' }] }, new Date(2026, 11, 28))).not.toContain('stable');
});

it('keeps Christmas off the tower for someone who left the church year, and still has five doors', () => {
  const day = new Date(2026, 11, 25);
  expect(places({ leavesYear: true }, day)).not.toContain('stable');
  expect(places({ leavesYear: true }, day)).toHaveLength(DOORS_SHOWN);
});

it('offers a word or a study behind every door, never both, and each only once', () => {
  for (const { theme, type } of DOORS) expect(Boolean(theme) !== Boolean(type)).toBe(true);
  expect(new Set(DOORS.map(({ theme, type, subject }) => `${theme} ${type} ${subject}`)).size).toBe(DOORS.length);
});
