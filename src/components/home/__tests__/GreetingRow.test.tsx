/**
 * The Today greeting follows the clock Today passes in. A Today left mounted
 * from the morning into the evening, then into the next morning, shows the
 * greeting for each hour and each local day, not the one it first drew.
 */
import React from 'react';
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';
import { greetByName, GreetingRow } from '../GreetingRow';
import { todayGreeting } from '@/constants/daily-copy';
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
jest.mock('@/components/StreakDisplay', () => ({ StreakDisplay: 'StreakDisplay' }));
jest.mock('@/components/ProfileAvatar', () => ({ ProfileAvatar: () => null }));
jest.mock('@/lib/mmkv-storage', () => ({ getDeviceId: () => 'install-a' }));

type Tree = ReactTestRenderer;

/** The greeting and the reader's name: the one line the row renders. */
function greetingOf(tree: Tree): string {
  return tree.root.findAllByType(Text)[0].props.children;
}

it('draws a new greeting when Today passes a later hour, and again on the next local day', () => {
  const clocks = [new Date(2026, 9, 16, 7, 30), new Date(2026, 9, 16, 21, 30), new Date(2026, 9, 17, 7, 30)];
  let tree!: Tree;
  act(() => {
    tree = renderer.create(<GreetingRow userName="Sam" now={clocks[0]} onAvatarPress={jest.fn()} />);
  });
  const shown = [greetingOf(tree)];
  for (const now of clocks.slice(1)) {
    act(() => tree.update(<GreetingRow userName="Sam" now={now} onAvatarPress={jest.fn()} />));
    shown.push(greetingOf(tree));
  }
  act(() => tree.unmount());

  expect(shown).toEqual(clocks.map((now) => `${todayGreeting(now.getHours(), { seed: 'install-a', dayIndex: dayIndexFor(now) })}, Sam`));
  // Morning, night, and the next morning are three different lines.
  expect(new Set(shown).size).toBe(3);
});

it('leaves the streak out when Today has no series, so the invitation leads', () => {
  const streaks = (quiet: boolean) => {
    let tree!: Tree;
    act(() => { tree = renderer.create(<GreetingRow userName="Sam" quiet={quiet} now={new Date(2026, 9, 16, 7, 30)} onAvatarPress={jest.fn()} />); });
    const count = tree.root.findAll((node) => String(node.type) === 'StreakDisplay').length;
    act(() => tree.unmount());
    return count;
  };
  expect(streaks(false)).toBe(1);
  expect(streaks(true)).toBe(0);
});

it('gives a long greeting a second line at large text, and keeps the row from growing past the sky', () => {
  const window = jest.spyOn(jest.requireActual('react-native/Libraries/Utilities/useWindowDimensions'), 'default');
  const greetingAt = (fontScale: number) => {
    window.mockReturnValue({ width: 390, height: 844, scale: 3, fontScale });
    let tree!: Tree;
    act(() => { tree = renderer.create(<GreetingRow userName="Sam" now={new Date(2026, 9, 16, 7, 30)} onAvatarPress={jest.fn()} />); });
    const { numberOfLines, maxFontSizeMultiplier } = tree.root.findAllByType(Text)[0].props;
    act(() => tree.unmount());
    return { numberOfLines, maxFontSizeMultiplier };
  };
  expect(greetingAt(1)).toEqual({ numberOfLines: 1, maxFontSizeMultiplier: 1.8 });
  expect(greetingAt(2)).toEqual({ numberOfLines: 2, maxFontSizeMultiplier: 1.8 });
  window.mockRestore();
});

it('puts the name inside a question, and after anything else', () => {
  expect(greetByName('Up late?', 'Sam')).toBe('Up late, Sam?');
  expect(greetByName('Good morning', 'Sam')).toBe('Good morning, Sam');
  expect(greetByName('Up late?', 'Sam ')).toBe('Up late, Sam?');
  expect(greetByName('Still awake?')).toBe('Still awake?');
  expect(greetByName('Still awake?', '  ')).toBe('Still awake?');
});

it('shows a question with the name inside it late at night', () => {
  const nights = Array.from({ length: 12 }, (_, day) => new Date(2026, 9, 1 + day, 1, 30));
  const asked = nights.find((now) => todayGreeting(1, { seed: 'install-a', dayIndex: dayIndexFor(now) }).endsWith('?'))!;
  let tree!: Tree;
  act(() => { tree = renderer.create(<GreetingRow userName="Sam" now={asked} onAvatarPress={jest.fn()} />); });
  expect(greetingOf(tree)).toMatch(/^[^?]+, Sam\?$/);
  act(() => tree.unmount());
});
