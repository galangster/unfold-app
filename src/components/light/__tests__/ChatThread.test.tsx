import React from 'react';
import { render } from '@testing-library/react-native';
import { PIECE_LIGHTS, planChatThread, type ThreadItem } from '@/lib/chat-thread';
import { Duration, Move } from '@/constants/animations';
import { LightMove } from '@/constants/light';
import type { Conversation } from '@/lib/companion-chat-store';

/** Every value each shared value has been given, the first one included. */
const mockSets: unknown[][] = [];
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  Easing: { bezier: jest.fn(), linear: jest.fn(), inOut: jest.fn(), out: jest.fn(), in: jest.fn(), cubic: jest.fn(), sin: jest.fn(), ease: jest.fn(), quad: jest.fn() },
  useSharedValue: (value: number) => require('react').useState(() => { const set: unknown[] = [value]; const made = { get value() { return set[set.length - 1]; }, set value(to: unknown) { set.push(to); } }; mockSets.push(set); return made; })[0],
  useDerivedValue: (work: () => unknown) => ({ get value() { return work(); } }),
  withTiming: (to: number, how: object) => ({ to, how }),
  withDelay: (wait: number, then: object) => ({ wait, then }),
}));
const mockStill = { reducedMotion: true };
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => mockStill }));
const mockFields: Record<string, unknown>[] = [];
jest.mock('@/components/light/LightField', () => ({
  LightField: (props: Record<string, unknown>) => { mockFields.push(props); return null; },
}));
jest.mock('@/components/light/chat-thread-shader', () => ({ chatThreadEffect: () => ({}) }));

const { ChatThread } = jest.requireActual('../ChatThread') as typeof import('../ChatThread');
const touch = { y: { value: 90 }, held: { value: 1 } } as never;
const items: ThreadItem[] = [{ type: 'new' }, ...Array.from({ length: 30 }, (_, index): ThreadItem => ({
  type: 'conversation',
  conversation: { id: `${index}`, title: 'Rest', createdAt: 1, lastMessageAt: 1, topicTags: [], archived: false, messages: [] } as Conversation,
}))];
const plan = planChatThread(items, 393, 1);
const seen = () => mockFields.map((field) => (field.uniforms as { value: Record<string, number | number[]> }).value);

beforeEach(() => { mockFields.length = 0; mockSets.length = 0; mockStill.reducedMotion = true; });

it('draws only the pieces near the page', () => {
  render(<ChatThread plan={plan} currentId="3" near={[1, 2]} glides={0} touch={touch} />);
  expect(seen().map((uniforms) => uniforms.u_top)).toEqual([480, 960]);
});

it('tells the shader where the lights are, which chat is open and what a finger presses', () => {
  render(<ChatThread plan={plan} currentId="3" near={[0, 0]} glides={0} touch={touch} />);
  const [first] = seen();
  expect(first).toMatchObject({ u_sun: plan.sun, u_from: plan.sun, u_last: plan.lights[29].y, u_here: plan.lights[3].y, u_press: [90, 1] });
  expect(first.u_light_y).toHaveLength(PIECE_LIGHTS);
  expect((first.u_light_y as number[]).slice(0, 3)).toEqual([plan.sun, plan.lights[0].y, plan.lights[1].y]);
});

it('has no open chat to ring before one is chosen', () => {
  render(<ChatThread plan={plan} currentId={null} near={[0, 0]} glides={0} touch={touch} />);
  expect(seen()[0].u_here).toBeLessThan(-1000);
});

it('is lit at once when nothing may move', () => {
  render(<ChatThread plan={plan} currentId={null} near={[0, 0]} glides={0} touch={touch} />);
  expect(seen()[0].u_told).toBe(1);
});

it('starts dark otherwise, and the light comes down it', () => {
  mockStill.reducedMotion = false;
  render(<ChatThread plan={plan} currentId={null} near={[0, 0]} glides={0} touch={touch} />);
  const light = { to: 1, how: LightMove.pass };
  expect(seen()[0].u_told).toEqual(light);
  expect(mockSets).toContainEqual([0, light]);
});

it('goes out while rows glide to new places, and comes back when they rest', () => {
  const view = render(<ChatThread plan={plan} currentId={null} near={[0, 0]} glides={0} touch={touch} />);
  expect(seen()[0].u_there).toBe(1);
  view.rerender(<ChatThread plan={plan} currentId={null} near={[0, 0]} glides={1} touch={touch} />);
  const back = { wait: Duration.normal, then: { to: 1, how: Move.settle } };
  expect(seen()[0].u_there).toEqual(back);
  expect(mockSets).toContainEqual([1, 0, back]);
});
