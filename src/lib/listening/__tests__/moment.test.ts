jest.mock('react-native-reanimated', () => ({ Easing: { bezier: () => null, inOut: () => null, out: () => null } }));
import { nextMoment, restingMoment, type Moment, type VoiceFacts } from '../moment';

const FRAME = 1 / 60;
const voice: VoiceFacts = { told: 0, rate: 1, speaks: true, over: 100, loudness: 'l'.repeat(600), fades: 0.7, moves: true };
/** What is drawn after this long, with the voice going on from `told`. */
const after = (seconds: number, facts: Partial<VoiceFacts> = {}, from: Moment = restingMoment(0, facts.moves ?? true)) => {
  const all = { ...voice, ...facts };
  let moment = from;
  for (let at = FRAME; at <= seconds + 1e-6; at += FRAME) moment = nextMoment(moment, FRAME, { ...all, told: all.told + (all.speaks ? at * all.rate : 0) });
  return moment;
};

it.each([0.85, 1, 1.2])('keeps with the voice at a pace of %s', (rate) => expect(after(5, { rate }).shown).toBeCloseTo(5 * rate, 3));
it('glides to where the voice was sent, and is there in a second', () => {
  const [soon, then] = [after(0.1, { told: 30 }).shown, after(1.2, { told: 30 }).shown];
  expect(soon).toBeGreaterThan(5);
  expect(soon).toBeLessThan(25);
  expect(then).toBeCloseTo(31.2, 0);
});
it('rises with the voice and rests with it', () => {
  const loud = after(3);
  expect(loud.loud).toBeGreaterThan(0.95);
  expect(loud.play).toBeGreaterThan(0.95);
  const rests = after(4, { told: 3, speaks: false }, loud);
  expect(rests.loud).toBeLessThan(0.01);
  expect(rests.flows).toBeCloseTo(after(5, { told: 3, speaks: false }, loud).flows, 3);
  expect(rests.shown).toBeCloseTo(3, 3);
});
it('goes out after the last word', () => {
  expect(after(3, { over: 5 }).end).toBe(0);
  expect(after(4, { told: 6, over: 5 }).end).toBeGreaterThan(0.95);
});
it('goes on lighting the words where nothing else may move', () => {
  const still = after(5, { moves: false });
  expect(still.shown).toBeCloseTo(5, 3);
  expect(still).toMatchObject({ loud: 0, come: 1, slow: restingMoment(0, false).slow, flows: restingMoment(0, false).flows });
});
