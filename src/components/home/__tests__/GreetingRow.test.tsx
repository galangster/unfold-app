/**
 * The Today greeting follows the clock Today passes in. A Today left mounted
 * from the morning into the evening, then into the next morning, shows the
 * greeting for each hour and each local day, not the one it first drew.
 */
import React from 'react';
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';
import { GreetingRow } from '../GreetingRow';
import { todayGreeting } from '@/constants/daily-copy';
import { TextCap } from '@/constants/typography';
import { dayIndexFor } from '@/lib/variation-bag';

jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  const animation: Record<string, unknown> = {};
  animation.duration = () => animation;
  animation.delay = () => animation;
  animation.easing = () => animation;
  return {
    __esModule: true,
    default: { View },
    FadeIn: animation,
    Easing: { bezier: () => (value: number) => value, out: () => 'out', in: () => 'in', inOut: () => 'inOut', cubic: 'cubic' },
  };
});
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: { text: '#111111', textMuted: '#666666' } }) }));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ entering: (value: unknown) => value }) }));
jest.mock('@/components/ProfileEntryButton', () => ({ ProfileEntryButton: 'ProfileEntryButton' }));
jest.mock('@/lib/mmkv-storage', () => ({ getDeviceId: () => 'install-a' }));

type Tree = ReactTestRenderer;

/** The line under the date. The name stands at the other end, on the way to You. */
function greetingOf(tree: Tree): string {
  return tree.root.findAllByType(Text)[1].props.children;
}

it('draws a new greeting when Today passes a later hour, and again on the next local day', () => {
  const clocks = [new Date(2026, 9, 16, 7, 30), new Date(2026, 9, 16, 21, 30), new Date(2026, 9, 17, 7, 30)];
  let tree!: Tree;
  act(() => {
    tree = renderer.create(<GreetingRow now={clocks[0]} />);
  });
  const shown = [greetingOf(tree)];
  for (const now of clocks.slice(1)) {
    act(() => tree.update(<GreetingRow now={now} />));
    shown.push(greetingOf(tree));
  }
  act(() => tree.unmount());

  expect(shown).toEqual(clocks.map((now) => todayGreeting(now.getHours(), { seed: 'install-a', dayIndex: dayIndexFor(now) })));
  // Morning, night, and the next morning are three different lines.
  expect(new Set(shown).size).toBe(3);
});

it('names the day over the greeting, and neither line can grow past the sky under the row', () => {
  let tree!: Tree;
  act(() => { tree = renderer.create(<GreetingRow now={new Date(2026, 9, 16, 7, 30)} />); });
  const [date, greeting] = tree.root.findAllByType(Text).map(({ props }) => props);
  expect(date).toMatchObject({ children: 'Friday, October 16', numberOfLines: 1, maxFontSizeMultiplier: TextCap.label });
  expect(greeting).toMatchObject({ numberOfLines: 1, maxFontSizeMultiplier: TextCap.display });
  expect(JSON.stringify(tree.toJSON())).toContain('"marginVertical":-12');
  act(() => tree.unmount());
});

it('leads to You from the reader’s name, with the ring once today is read', () => {
  let tree!: Tree;
  act(() => { tree = renderer.create(<GreetingRow hasReadToday now={new Date(2026, 9, 16, 7, 30)} />); });
  expect(tree.root.findByType('ProfileEntryButton' as never).props).toMatchObject({ from: 'home', testID: 'home-avatar-button', lit: true });
  act(() => tree.unmount());
});

it('says what is still theirs in place of the date, on the day a reader comes back', () => {
  let tree!: Tree;
  act(() => { tree = renderer.create(<GreetingRow now={new Date(2026, 9, 16, 7, 30)} kept="31 days read, all still yours" />); });
  expect(tree.root.findAllByType(Text).map(({ props }) => props.children)[0]).toBe('31 days read, all still yours');
  act(() => tree.update(<GreetingRow now={new Date(2026, 9, 16, 7, 30)} />));
  expect(tree.root.findAllByType(Text)[0].props.children).toBe('Friday, October 16');
  act(() => tree.unmount());
});
