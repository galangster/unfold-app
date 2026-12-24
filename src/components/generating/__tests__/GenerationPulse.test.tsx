import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { GenerationPulse } from '../GenerationPulse';

const mockFigure = jest.fn((_props: unknown) => null);
let mockReduced = false;
let mockSeen = true;
jest.mock('@/components/light/LightFigure', () => ({ LightFigure: (props: unknown) => mockFigure(props) }));
jest.mock('@/components/light/useLightSeen', () => ({ useLightSeen: () => mockSeen }));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: mockReduced }) }));

const shown = () => (mockFigure.mock.lastCall![0] as { name: string }).name;
const wait = () => act(() => { jest.advanceTimersByTime(4600); });

beforeEach(() => { jest.useFakeTimers(); mockReduced = false; mockSeen = true; });
afterEach(() => { jest.useRealTimers(); });

it('tells what goes into a series, over and over, until the writing is done', () => {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<GenerationPulse color="#fff" />); });
  const told = [shown()];
  for (let turn = 0; turn < 4; turn += 1) { wait(); told.push(shown()); }
  expect(told).toEqual(['you', 'heart', 'book', 'writing', 'you']);

  act(() => { tree.update(<GenerationPulse color="#fff" active={false} />); });
  wait();
  expect(shown()).toBe('writing');
  act(() => { tree.unmount(); });
  expect(jest.getTimerCount()).toBe(0);
});

it.each(['Reduce Motion', 'Low Power Mode'])('stands as the writing in %s', (setting) => {
  mockReduced = setting === 'Reduce Motion';
  mockSeen = mockReduced;
  act(() => { renderer.create(<GenerationPulse color="#fff" />); });
  wait();
  expect(shown()).toBe('writing');
});
