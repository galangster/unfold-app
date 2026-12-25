import renderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';
import { GenerationPulse } from '../GenerationPulse';
import { WaitingVerse } from '../WaitingVerse';

let mockReducedMotion = false;
let mockForegrounded = true;
let mockListening = false;
let mockSaving = false;
jest.mock('@/hooks/useAccessibility', () => ({
  useAccessibleAnimation: () => ({ reducedMotion: mockReducedMotion, entering: () => undefined, exiting: () => undefined }),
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
jest.mock('@/components/light/useLightSeen', () => ({ useLightSeen: () => mockForegrounded && !mockSaving }));
jest.mock('@/components/light/LightFigure', () => ({ LightFigure: 'LightFigure' }));
jest.mock('@/hooks/useAppForegrounded', () => ({ useAppForegrounded: () => mockForegrounded }));
jest.mock('@/hooks/useScreenReaderEnabled', () => ({ useScreenReaderEnabled: () => mockListening }));

const shown = (tree: renderer.ReactTestRenderer) => tree.root.findAllByType(Text).map((node) => node.props.children);
const picture = (tree: renderer.ReactTestRenderer) => tree.root.findByType('LightFigure' as never).props.name;
const wait = (ms: number) => act(() => { jest.advanceTimersByTime(ms); });
function render(element: React.ReactElement) {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(element); });
  return tree;
}

beforeEach(() => {
  jest.useFakeTimers();
  mockReducedMotion = false;
  mockForegrounded = true;
  mockListening = false;
  mockSaving = false;
});
afterEach(() => jest.useRealTimers());

describe('GenerationPulse', () => {
  const pulse = <GenerationPulse words={['Maya', 'Patience']} />;

  it('lets each word rise once', () => {
    const tree = render(pulse);
    expect(shown(tree)).toEqual(['Maya']);
    wait(5000);
    expect(shown(tree)).toEqual(['Patience']);
    wait(5000);
    expect(shown(tree)).toEqual([]);
    wait(60_000);
    expect(shown(tree)).toEqual([]);
    act(() => tree.unmount());
  });

  it('takes the light of each word in, and has it all where no words rise', () => {
    const light = (tree: renderer.ReactTestRenderer) => tree.root.findByType('LightFigure' as never).props.within.value;
    const tree = render(pulse);
    const first = light(tree);
    wait(5000);
    expect(light(tree)).toBeGreaterThan(first);
    expect(light(tree)).toBe(1);
    mockReducedMotion = true;
    const still = render(pulse);
    expect(light(still)).toBe(1);
    act(() => { tree.unmount(); still.unmount(); });
  });

  it('starts a word over when the reader comes back to the app', () => {
    const tree = render(pulse);
    wait(3000);
    mockForegrounded = false;
    act(() => tree.update(<GenerationPulse words={['Maya', 'Patience']} />));
    wait(60_000);
    expect(shown(tree)).toEqual([]);
    mockForegrounded = true;
    act(() => tree.update(<GenerationPulse words={['Maya', 'Patience']} />));
    wait(3000);
    expect(shown(tree)).toEqual(['Maya']);
    act(() => tree.unmount());
  });

  it('stands as the reader until every word is in, then goes on to what goes into a series', () => {
    const tree = render(pulse);
    wait(5000);
    expect(picture(tree)).toBe('you');
    wait(5000);
    const told = [picture(tree)];
    for (let turn = 0; turn < 4; turn++) {
      wait(7200);
      told.push(picture(tree));
    }
    expect(told).toEqual(['you', 'heart', 'book', 'flame', 'you']);
    act(() => tree.unmount());
  });

  it('keeps its picture while the app is not in front, and goes on from there', () => {
    const again = () => <GenerationPulse />;
    const tree = render(again());
    wait(7200);
    expect(picture(tree)).toBe('heart');
    mockForegrounded = false;
    act(() => tree.update(again()));
    for (let turn = 0; turn < 3; turn++) {
      wait(7200);
      expect(picture(tree)).toBe('heart');
    }
    mockForegrounded = true;
    act(() => tree.update(again()));
    expect(picture(tree)).toBe('heart');
    wait(7200);
    expect(picture(tree)).toBe('book');
    act(() => tree.unmount());
  });

  it('takes every word but stays the reader while the phone saves power', () => {
    mockSaving = true;
    const tree = render(pulse);
    const seen = [];
    for (let turn = 0; turn < 4; turn++) {
      seen.push(...shown(tree));
      wait(5000);
      expect(picture(tree)).toBe('you');
    }
    expect(seen).toEqual(['Maya', 'Patience']);
    act(() => tree.unmount());
  });

  it('shows no words and stays the reader under Reduce Motion', () => {
    mockReducedMotion = true;
    const tree = render(pulse);
    for (let turn = 0; turn < 3; turn++) {
      expect(shown(tree)).toEqual([]);
      expect(picture(tree)).toBe('you');
      wait(5000);
    }
    act(() => tree.unmount());
  });
});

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
