import renderer, { act } from 'react-test-renderer';
import { StyleSheet } from 'react-native';
import { Sunlit } from '@/constants/light';

const mockEffect = jest.fn<unknown, []>(() => ({}));
const mockFlow = jest.fn((_still: boolean) => ({ value: 4 }));
let mockReduced = false;
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: mockReduced }) }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: { accent: '#C8A55C' } }) }));
jest.mock('@shopify/react-native-skia', () => ({ Canvas: 'Canvas', Fill: 'Fill', Shader: 'Shader', Skia: { Color: () => [1, 1, 1, 1] } }));
jest.mock('react-native-reanimated', () => ({
  Easing: new Proxy({}, { get: () => () => (value: number) => value }),
  useDerivedValue: (make: () => object) => ({ value: make() }),
}));
jest.mock('../first-light', () => ({ firstLightEffect: () => mockEffect() }));
jest.mock('../useFlow', () => ({ useFlow: (still: boolean) => mockFlow(still) }));
jest.mock('../Sheen', () => ({ Sheen: 'Sheen' }));

const { FirstLight } = jest.requireActual('../FirstLight') as typeof import('../FirstLight');
const at = (value: number) => ({ value });
const touch = { x: at(30), y: at(10), spread: at(0.5), shown: at(1), gone: at(1), woken: true } as never;

function draw(lit = false) {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<FirstLight fill="#C8A55C" radius={999} touch={touch} lit={lit} />); });
  const found = (type: string) => tree.root.findAll((node) => (node.type as unknown) === type);
  const measure = () => act(() => { tree.root.findAll((node) => typeof node.props.onLayout === 'function')[0].props.onLayout({ nativeEvent: { layout: { width: 200, height: 56 } } }); });
  return { found, measure };
}

beforeEach(() => { mockReduced = false; mockFlow.mockClear(); });

it('draws past the button on every side once it is measured, with the finger placed from its middle', () => {
  const { found, measure } = draw(true);
  expect(found('Canvas')).toHaveLength(0);
  measure();
  const { left, top, right, bottom } = StyleSheet.flatten(found('Canvas')[0].props.style);
  expect([left, top, right, bottom]).toEqual([-40, -40, -40, -40]);
  expect(found('Shader')[0].props.uniforms.value).toMatchObject({
    u_size: [280, 136], u_half: [100, 28], u_round: 28, u_touch: [-70, -18], u_press: 0.5, u_gone: 1, u_t: 4, u_halo: Sunlit.halo.lit,
  });
});

it('stands still under Reduce Motion', () => {
  mockReduced = true;
  draw().measure();
  expect(mockFlow).toHaveBeenLastCalledWith(true);
});

it('is glossy where the phone cannot draw it', () => {
  mockEffect.mockReturnValueOnce(null).mockReturnValueOnce(null);
  const { found, measure } = draw();
  measure();
  expect(found('Sheen')).toHaveLength(1);
  expect(found('Canvas')).toHaveLength(0);
});
