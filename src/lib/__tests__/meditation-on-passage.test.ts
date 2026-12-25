import { meditationOn } from '../meditation/on-passage';

it('finds a meditation on the verses, and none beside them', () => {
  expect(meditationOn(23, 41, new Set([10]))?.id).toBe('too-much');
  expect(meditationOn(19, 139, new Set([5, 8]))?.id).toBe('alone');
  expect(meditationOn(23, 41, new Set([9]))).toBeUndefined();
});
