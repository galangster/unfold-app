import { render, screen } from '@testing-library/react-native';
import { LampMove, LightMove } from '@/constants/light';

const DONE = LampMove.sign.duration / 1000;
const mockPlay = { now: 1 };
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  Easing: new Proxy({}, { get: () => () => 'easing' }),
  useSharedValue: (value: unknown) => require('react').useState(() => ({ value }))[0],
  useDerivedValue: (work: () => unknown) => ({ get value() { return work(); } }),
  // A move stands `now` of the way from 0 to its end.
  withTiming: (to: number, how: object) => { mockMoves.push([to, how]); return to * mockPlay.now; },
}));
const mockMoves: [number, object][] = [];
const mockStill = { reducedMotion: false };
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => mockStill }));
const mockFields: { uniforms: { value: Record<string, number[]> } }[] = [];
jest.mock('@/components/light/LightField', () => ({ LightField: (props: (typeof mockFields)[number]) => { mockFields.push(props); return null; } }));
jest.mock('@shopify/react-native-skia', () => ({ Skia: {} }));
jest.mock('@/components/ProfileAvatar', () => { const { View } = require('react-native'); return { ProfileAvatar: ({ size }: { size: number }) => <View testID="face" style={{ width: size }} /> }; });
jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn() }));
jest.mock('@/components/light/rail-shader', () => ({ railEffect: () => ({}) }));

import { PlaceSigns } from '../PlaceSigns';

const signs = (lit: number) => <PlaceSigns lit={lit} width={68} height={300} row={60} x={34} y={24} />;
const drawn = () => mockFields[mockFields.length - 1].uniforms.value;

beforeEach(() => { mockFields.length = 0; mockMoves.length = 0; mockPlay.now = 1; mockStill.reducedMotion = false; });

it('stands with its place lit, and nothing moving, when it first shows', () => {
  render(signs(1));
  expect(drawn()).toMatchObject({ u_near: [0, 1, 0, 0, 0, 0], u_since: [DONE, DONE, DONE, DONE, DONE, DONE] });
  expect(mockMoves).toHaveLength(0);
});

it('passes the light on, and the new sign does its small thing once', () => {
  const view = render(signs(1));
  mockPlay.now = 0.25;
  view.rerender(signs(3));
  expect(drawn()).toMatchObject({ u_near: [0, 0.75, 0, 0.25, 0, 0], u_since: [DONE, DONE, DONE, DONE * 0.25, DONE, DONE] });
  expect(mockMoves).toEqual([[1, LightMove.gather], [DONE, LampMove.sign]]);
});

it('goes on from where it is when the light moves again before it has arrived', () => {
  const view = render(signs(1));
  mockPlay.now = 0.25;
  view.rerender(signs(3));
  view.rerender(signs(4));
  const { u_near, u_since } = drawn();
  expect(u_near).toEqual([0, 0.75 * 0.75, 0, 0.25 * 0.75, 0.25, 0]);
  expect(u_since[3]).toBe(DONE * 0.25);
});

it('only brightens under Reduce Motion', () => {
  mockStill.reducedMotion = true;
  const view = render(signs(1));
  view.rerender(signs(2));
  expect(drawn()).toMatchObject({ u_near: [0, 0, 1, 0, 0, 0], u_since: [-1, -1, -1, -1, -1, -1] });
  expect(mockMoves).toEqual([[1, LightMove.gather]]);
});

it('only brightens the small light shown while reading', () => {
  const small = (lit: number) => <PlaceSigns folded lit={lit} width={68} height={60} row={60} x={34} y={24} />;
  const view = render(small(-1));
  view.rerender(small(0));
  expect(mockMoves).toEqual([[1, LightMove.gather]]);
});

it('puts the reader’s picture in the sign of You, and not in the small light', () => {
  const view = render(signs(1));
  expect(JSON.stringify(view.toJSON())).toContain('"left":24,"top":314');
  view.rerender(<PlaceSigns folded lit={0} width={68} height={60} row={60} x={34} y={24} />);
  expect(screen.queryByTestId('face', { includeHiddenElements: true })).toBeNull();
});

it('gives the shader every value it names', () => {
  const { RAIL_SOURCE } = jest.requireActual('@/components/light/rail-shader') as typeof import('@/components/light/rail-shader');
  const own = [...RAIL_SOURCE.matchAll(/uniform float\d? (u_\w+)(?:\[6\])?;/g)].map(([, name]) => name);
  render(signs(0));
  const shared = ['u_size', 'u_t', 'u_px', 'u_line', 'u_light', 'u_page', 'u_paper'];
  expect([...Object.keys(drawn()), ...shared].sort()).toEqual([...own].sort());
});
