import { act, create, type ReactTestRenderer } from 'react-test-renderer';

jest.mock('react-native-reanimated', () => {
  const { useRef } = jest.requireActual<typeof import('react')>('react');
  return {
    Easing: { bezier: () => 0, inOut: () => 0, out: () => 0, sin: 0, linear: 0 },
    cancelAnimation: () => undefined,
    useDerivedValue: (work: () => unknown) => ({ get value() { return work(); } }),
    useSharedValue: (value: unknown) => useRef({ value }).current,
    withDelay: (_wait: number, to: unknown) => to,
    withTiming: (to: unknown) => to,
    interpolate: (at: number, [from, to]: number[]) => Math.min(1, Math.max(0, (at - from) / (to - from))),
  };
});
let mockReduced = false;
const mockField = jest.fn();
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: mockReduced }) }));
jest.mock('@/components/light/LightField', () => ({ LightField: (props: unknown) => { mockField(props); return null; } }));
const mockOpening = jest.fn();
jest.mock('@/components/light/useFlow', () => ({ useOpening: (still: boolean, lasts: number, how: unknown) => { mockOpening(still, lasts, how); return { now: { value: lasts }, seconds: { value: 0 } }; } }));
jest.mock('@/components/light/light-lines', () => ({ FIELD_KIT: '', lineEffect: () => ({}) }));

const { Unfolding } = jest.requireActual<typeof import('@/components/light/Unfolding')>('@/components/light/Unfolding');

type Uniforms = { u_base: number[]; u_reach: number; u_words: number[]; u_open: number; u_told: number; u_halo: number };
type Shown = { width: number; height: number; uniforms: { value: Uniforms } };
const last = () => mockField.mock.calls.at(-1)?.[0] as Shown;

let tree: ReactTestRenderer | null = null;
const lay = (width: number, height: number) => act(() => {
  tree!.root.find((node) => (node.type as unknown) === 'View' && node.props.testID === 'unfolding')
    .props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width, height } } });
});
const show = (element: React.ReactElement) => act(() => { tree = tree ? (tree.update(element), tree) : create(element); });

beforeEach(() => { mockReduced = false; mockField.mockClear(); });
afterEach(() => { act(() => tree?.unmount()); tree = null; });

describe('Unfolding', () => {
  it('draws nothing until it knows its area, and then stands on its light', () => {
    show(<Unfolding foot={76} />);
    expect(mockField).not.toHaveBeenCalled();
    lay(400, 850);
    expect(last()).toMatchObject({ width: 400, height: 850 });
    expect(last().uniforms.value.u_base).toEqual([200, 774]);
    expect(last().uniforms.value.u_reach).toBeCloseTo(172);
  });

  it('stays one figure on a wide window and stays under a low ceiling', () => {
    show(<Unfolding foot={100} />);
    lay(1200, 900);
    expect(last().uniforms.value.u_reach).toBe(380);
    lay(400, 200);
    expect(last().uniforms.value.u_reach).toBeCloseTo(60);
  });

  it('never gives the shader a reach of nothing to divide by', () => {
    show(<Unfolding foot={300} />);
    lay(400, 200);
    expect(last().uniforms.value.u_reach).toBe(1);
  });

  it('follows the words when the type changes their place', () => {
    show(<Unfolding foot={76} words={{ width: 200, bottom: 498 }} />);
    lay(400, 850);
    expect(last().uniforms.value.u_words).toEqual([100, 498]);
    show(<Unfolding foot={76} words={{ width: 360, bottom: 600 }} />);
    expect(last().uniforms.value.u_words).toEqual([180, 600]);
  });

  it('leaves the light on the page to a sun that is there already', () => {
    show(<Unfolding foot={600} halo={false} />);
    lay(400, 850);
    expect(last().uniforms.value.u_halo).toBe(0);
  });

  it('stands open and lit at once where nothing may move', () => {
    mockReduced = true;
    show(<Unfolding foot={76} after={2000} />);
    lay(400, 850);
    expect(last().uniforms.value).toMatchObject({ u_open: 1, u_told: 1 });
    expect(mockOpening).toHaveBeenLastCalledWith(true, 5900, { after: 2000, ready: true });
  });
});
