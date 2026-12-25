import React from 'react';
import { render } from '@testing-library/react-native';
import { dayY, planDayRoad } from '@/lib/day-road';

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  Easing: { bezier: jest.fn(), linear: jest.fn(), inOut: jest.fn(), out: jest.fn(), in: jest.fn(), cubic: jest.fn(), sin: jest.fn(), ease: jest.fn(), quad: jest.fn() },
  useSharedValue: (value: number) => ({ value }),
  useDerivedValue: (work: () => unknown) => ({ value: work() }),
  withTiming: (value: number) => value,
}));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: true }) }));
const mockFields: Record<string, unknown>[] = [];
jest.mock('@/components/light/LightField', () => ({
  LightField: (props: Record<string, unknown>) => { mockFields.push(props); return null; },
}));
jest.mock('@/components/light/day-road-shader', () => ({ dayRoadEffect: () => ({}) }));
jest.mock('@/components/light/useFlow', () => ({ useFlow: () => ({ value: 0 }) }));

const { DayRoad } = jest.requireActual('../DayRoad') as typeof import('../DayRoad');
const touch = { day: { value: 1 }, held: { value: 0 } } as never;
type Seen = { uniforms: { value: Record<string, number | number[]> } };
const seen = () => mockFields.map((field) => (field as unknown as Seen).uniforms.value);

beforeEach(() => { mockFields.length = 0; });

it('draws only the pieces near the page', () => {
  const plan = planDayRoad({ days: 30, unwritten: 0, room: 640, scale: 1 });
  render(<DayRoad plan={plan} width={393} days={Array(30).fill('read')} here={30} near={[1, 2]} touch={touch} framed={false} />);
  expect(new Set(seen().map((uniforms) => uniforms.u_top))).toEqual(new Set([480, 960]));
});

it('lights the road up to the last day that opens, and into the sun once every day is read', () => {
  const plan = planDayRoad({ days: 4, unwritten: 0, room: 640, scale: 1 });
  const show = (days: ('read' | 'open' | 'closed')[]) => {
    mockFields.length = 0;
    render(<DayRoad plan={plan} width={393} days={days} here={2} near={[0, 1]} touch={touch} framed={false} />);
    return seen()[0];
  };
  expect(show(['read', 'open', 'closed', 'closed']).u_open).toBe(plan.first - plan.row);
  expect(show(['read', 'read', 'read', 'open']).u_open).toBe(plan.first - 3 * plan.row);
  expect(show(['read', 'read', 'read', 'read']).u_open).toBe(plan.sun);
});

it('tells each piece where the days are, which one is being read and how each stands', () => {
  const plan = planDayRoad({ days: 14, unwritten: 0, room: 640, scale: 1 });
  const days = Array.from({ length: 14 }, (_, index): 'read' | 'open' | 'closed' => (index < 8 ? 'read' : index === 8 ? 'open' : 'closed'));
  render(<DayRoad plan={plan} width={393} days={days} here={9} near={[0, 9]} touch={{ day: { value: 3 }, held: { value: 1 } } as never} framed={false} />);
  expect(seen().length).toBeGreaterThan(2);
  const standing = { closed: 0, open: 1, read: 2 };
  const told = new Map<number, number>();
  for (const uniforms of seen()) {
    expect(uniforms).toMatchObject({ u_first: dayY(plan, 1), u_row: plan.row, u_here: dayY(plan, 9), u_press: [dayY(plan, 3), 1], u_middle: 393 / 2 });
    (uniforms.u_day as number[]).forEach((state, index) => {
      const day = (uniforms.u_from as number) + index;
      if (day <= 14) expect(state).toBe(standing[days[day - 1]]);
      told.set(day, state);
    });
  }
  for (let day = 1; day <= 14; day += 1) expect(told.has(day)).toBe(true);
});
