import renderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';
import { WaitingVerse } from '../WaitingVerse';

let mockListening = false;
jest.mock('@/hooks/useAccessibility', () => ({
  useAccessibleAnimation: () => ({ reducedMotion: false, entering: () => undefined, exiting: () => undefined }),
}));
jest.mock('react-native-reanimated', () => {
  const { View, Text } = jest.requireActual<typeof import('react-native')>('react-native');
  const chain: Record<string, unknown> = {};
  for (const step of ['duration', 'delay', 'easing']) chain[step] = () => chain;
  return {
    __esModule: true,
    default: { View, Text, createAnimatedComponent: (component: unknown) => component },
    Easing: new Proxy({}, { get: () => () => 0 }),
    FadeIn: chain,
    FadeInUp: chain,
    FadeInDown: chain,
    FadeOut: chain,
    cancelAnimation: () => undefined,
    interpolate: (at: number, [a, b]: number[], [from, to]: number[]) => from + ((at - a) / (b - a)) * (to - from),
    useSharedValue: (value: unknown) => jest.requireActual('react').useRef({ value }).current,
    useAnimatedStyle: () => ({}),
    withDelay: (_ms: number, value: unknown) => value,
    withRepeat: (value: unknown) => value,
    withTiming: (value: unknown) => value,
  };
});
jest.mock('@/lib/theme', () => ({
  useTheme: () => ({ isDark: true, colors: jest.requireActual('@/constants/colors').DarkColors }),
}));
jest.mock('@/hooks/useScreenReaderEnabled', () => ({ useScreenReaderEnabled: () => mockListening }));

const shown = (tree: renderer.ReactTestRenderer) => tree.root.findAllByType(Text).map((node) => node.props.children);
const wait = (ms: number) => act(() => { jest.advanceTimersByTime(ms); });
function render(element: React.ReactElement) {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(element); });
  return tree;
}

beforeEach(() => {
  jest.useFakeTimers();
  mockListening = false;
});
afterEach(() => jest.useRealTimers());

describe('WaitingVerse', () => {
  const passages = [{ reference: 'Psalm 62:1', text: 'In God alone' }, { reference: 'Isaiah 26:3', text: 'You will keep' }];

  it('gives way to the next passage, and comes round again', () => {
    const tree = render(<WaitingVerse passages={passages} />);
    expect(shown(tree)).toEqual(['In God alone', 'Psalm 62:1 BSB']);
    wait(40_000);
    expect(shown(tree)).toEqual(['You will keep', 'Isaiah 26:3 BSB']);
    wait(40_000);
    expect(shown(tree)).toEqual(['In God alone', 'Psalm 62:1 BSB']);
    act(() => tree.unmount());
  });

  it('stays on one passage while a screen reader is on', () => {
    mockListening = true;
    const tree = render(<WaitingVerse passages={passages} />);
    wait(120_000);
    expect(shown(tree)).toEqual(['In God alone', 'Psalm 62:1 BSB']);
    act(() => tree.unmount());
  });
});
