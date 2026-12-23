import { seriesNextStep } from '../completion-next-step';

const seed = 'test-install';

it('offers existing next-study choices after series completion, without inventing another day', () => {
  const next = seriesNextStep(seed, 4);
  expect(next.detail).toContain('recommended study');
  expect(next.detail).toContain('library');
});

it('gives a new paragraph at each completion, the same way every time', () => {
  const steps = Array.from({ length: 40 }, (_, place) => seriesNextStep(seed, place));
  for (let place = 1; place < steps.length; place += 1) {
    expect(steps[place].detail).not.toBe(steps[place - 1].detail);
    expect(steps[place].title).toBe(steps[0].title);
  }
  expect(seriesNextStep(seed, 7)).toEqual(steps[7]);
});
