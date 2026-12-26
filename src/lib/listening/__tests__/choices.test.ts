import { LISTENING_DEFAULTS, readKept, WAYS } from '../choices';

it('starts everybody with Sky of sentences', () => {
  expect(WAYS[0].id).toBe('sky');
  expect(LISTENING_DEFAULTS.way).toBe('sky');
});
it('keeps what was chosen', () => {
  const kept = { way: 'land', pace: 1.2, music: false, voice: 'george', heardAt: 5, open: true };
  expect(readKept(kept)).toEqual(kept);
});
it.each([undefined, null, 'x', { way: 'rain', pace: 9, music: 'yes', voice: 'caleb', heardAt: 'today', open: 1 }])('falls back where %p is not known', (saved) => expect(readKept(saved)).toEqual(LISTENING_DEFAULTS));
