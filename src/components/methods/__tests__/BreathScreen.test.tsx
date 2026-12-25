import { act, render, screen } from '@testing-library/react-native';
import type { BreathCue } from '@/lib/meaningful-motion';
import { Touch } from '@/lib/haptics';
import { METHOD_SAMPLES } from '@/lib/method-experience-samples';
import { BreathScreen } from '../screens/BreathScreen';

jest.mock('@/lib/haptics');
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: new Proxy({}, { get: () => '#888888' }) }) }));
const mockBreath: { active: boolean; turn: (cue: BreathCue) => void } = { active: false, turn: () => undefined };
jest.mock('@/components/light/useBreath', () => ({
  useBreath: (active: boolean, _still: boolean, turn: typeof mockBreath.turn) => {
    Object.assign(mockBreath, { active, turn });
    return { breath: { value: 0 }, on: { value: 0 }, seconds: { value: 0 }, words: { value: 1 } };
  },
}));
jest.mock('react-native-reanimated', () => ({ __esModule: true, default: { View: jest.requireActual('react-native').View }, useAnimatedStyle: () => ({}) }));
jest.mock('@/components/ui/PressFade', () => ({ PressFade: () => null }));
const mockFrame: { done?: boolean; again: () => void } = { again: () => undefined };
jest.mock('../kit/MethodFrame', () => ({
  MethodFrame: ({ done, onAgain, children }: { done: boolean; onAgain: () => void; children: unknown }) => {
    Object.assign(mockFrame, { done, again: onAgain });
    return children;
  },
}));
jest.mock('../kit/useRoom', () => ({
  centered: () => ({}),
  useRoom: () => ({ art: { x: 0, y: 300, width: 300, height: 300 }, words: { x: 0, y: 0, width: 300, height: 200 }, foot: { x: 0, y: 700, width: 300, height: 40 }, width: 393, height: 852, bottom: 34 }),
}));
jest.mock('../kit/Stack', () => ({ Stack: () => null }));
jest.mock('../kit/Dots', () => ({ Dots: () => null }));

const sample = METHOD_SAMPLES.find(({ id }) => id === 'breath')!;
const start = (still = false) => render(<BreathScreen {...({ experience: sample.experience, reference: sample.reference, still } as unknown as Parameters<typeof BreathScreen>[0])} />);
const turn = (...cues: BreathCue[]) => cues.forEach((cue) => act(() => mockBreath.turn(cue)));
const ring = () => screen.UNSAFE_getByProps({ testID: 'breath-toggle' });
beforeEach(() => jest.clearAllMocks());

it('lets the hand feel each half of a breath, and nothing once it rests or is left', () => {
  const view = start();
  turn('in', 'out', 'in');
  expect(Touch.breathIn).toHaveBeenCalledTimes(2);
  expect(Touch.breathOut).toHaveBeenCalledTimes(1);
  expect(Touch.still).not.toHaveBeenCalled();
  act(() => ring().props.onPress());
  expect(mockBreath.active).toBe(false);
  expect(Touch.tap).toHaveBeenCalledTimes(1);
  expect(Touch.still).toHaveBeenCalledTimes(1);
  // The first breath in is felt in place of the tap.
  act(() => ring().props.onPress());
  expect(mockBreath.active).toBe(true);
  expect(Touch.tap).toHaveBeenCalledTimes(1);
  view.unmount();
  expect(Touch.still).toHaveBeenCalledTimes(2);
});

it('counts a breath once it is whole, not the ones that were broken off', () => {
  start();
  turn('in', 'out');
  act(() => ring().props.onPress());
  act(() => ring().props.onPress());
  turn('in');
  for (let whole = 0; whole < 3; whole += 1) turn('out', 'in');
  expect(mockFrame.done).toBe(false);
  turn('out', 'in');
  expect(mockFrame.done).toBe(true);
});
