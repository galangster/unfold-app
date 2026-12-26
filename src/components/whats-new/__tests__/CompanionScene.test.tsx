import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { companionNeeds, CompanionScene } from '../CompanionScene';

const mockAvatar = jest.fn();
jest.mock('react-native-reanimated', () => {
  const { View, Text } = jest.requireActual('react-native');
  const curve = () => (t: number) => t;
  return {
    __esModule: true,
    default: { View, Text, createAnimatedComponent: (part: unknown) => part },
    Easing: { bezier: curve, inOut: curve, out: curve, in: curve, ease: curve(), quad: curve(), linear: curve() },
    cancelAnimation: () => {},
    interpolateColor: (_at: number, _from: number[], shades: string[]) => shades[0],
    runOnJS: (run: unknown) => run,
    useAnimatedStyle: (make: () => unknown) => make(),
    useSharedValue: (start: unknown) => jest.requireActual('react').useRef({ value: start }).current,
    withDelay: (_wait: number, to: unknown) => to,
    withTiming: (to: unknown) => to,
  };
});
jest.mock('@/hooks/useAccessibility', () => ({
  useAccessibleAnimation: () => ({ reducedMotion: true, entering: () => undefined, exiting: () => undefined }),
}));
jest.mock('@/components/companion/CompanionAvatar', () => ({ CompanionAvatar: (props: object) => { mockAvatar(props); return null; } }));
jest.mock('@/components/companion/CompanionShaper', () => {
  const { Text } = jest.requireActual('react-native');
  return { CompanionShaper: () => <Text>shapes</Text> };
});
jest.mock('@/components/ui/Chip', () => {
  const { Text } = jest.requireActual('react-native');
  return { Chip: ({ label, onPress }: { label: string; onPress: () => void }) => <Text onPress={onPress}>{label}</Text> };
});
jest.mock('@/lib/companion-look', () => ({ COMPANION_SHAPES: Array.from({ length: 8 }) }));
jest.mock('@/lib/first-run-sound', () => ({ soundPage: jest.fn(), ringOutFirstRun: jest.fn() }));
jest.mock('@/lib/haptics');

const area = { x: 0, y: 100, width: 402, height: 400 };
beforeEach(() => { jest.useFakeTimers(); jest.clearAllMocks(); });
afterEach(() => jest.useRealTimers());

it('changes from choosing a shape to what can be asked', () => {
  const view = render(<CompanionScene area={area} beat="shape" onSay={jest.fn()} />);
  expect(screen.getByText('shapes')).toBeTruthy();
  expect(screen.queryByText('Open Psalm 23')).toBeNull();
  view.rerender(<CompanionScene area={area} beat="ask" onSay={jest.fn()} />);
  act(() => { jest.advanceTimersByTime(1000); });
  expect(screen.queryByText('shapes')).toBeNull();
  expect(screen.getByText('Open Psalm 23')).toBeTruthy();
});

it('is itself again a while after it became what was asked', () => {
  const onSay = jest.fn();
  render(<CompanionScene area={area} beat="ask" onSay={onSay} />);
  act(() => { fireEvent.press(screen.getByText('Open Psalm 23')); });
  expect(mockAvatar).toHaveBeenLastCalledWith(expect.objectContaining({ form: 'book' }));
  expect(onSay).toHaveBeenLastCalledWith(expect.objectContaining({ title: 'Psalm 23, right away' }));
  act(() => { jest.advanceTimersByTime(10_000); });
  expect(mockAvatar).toHaveBeenLastCalledWith(expect.objectContaining({ form: undefined }));
  expect(onSay).toHaveBeenLastCalledWith(null);
});

it('asks for more room with larger text and where the shapes need two rows, and no more past the size text stops at', () => {
  expect(companionNeeds(402, 1.8)).toBeGreaterThan(companionNeeds(402, 1));
  expect(companionNeeds(375, 1)).toBeGreaterThan(companionNeeds(402, 1));
  expect(companionNeeds(375, 3)).toBe(companionNeeds(375, 1.8));
  // An iPhone SE has about 340 pt between Close and Next.
  expect(companionNeeds(375, 1.8)).toBeLessThan(340);
});
