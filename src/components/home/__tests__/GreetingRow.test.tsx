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
jest.mock('@/components/ProfileEntryButton', () => ({ ProfileEntryButton: 'ProfileEntryButton' }));
jest.mock('@/lib/mmkv-storage', () => ({ getDeviceId: () => 'install-a' }));

type Tree = ReactTestRenderer;

/** The one line the row renders. The name stands at the other end, on the way to You. */
function greetingOf(tree: Tree): string {
  return tree.root.findAllByType(Text)[0].props.children;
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

it('leaves the streak out when Today has no series, so the invitation leads', () => {
  const streaks = (quiet: boolean) => {
    let tree!: Tree;
    act(() => { tree = renderer.create(<GreetingRow quiet={quiet} now={new Date(2026, 9, 16, 7, 30)} />); });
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
    act(() => { tree = renderer.create(<GreetingRow now={new Date(2026, 9, 16, 7, 30)} />); });
    const { numberOfLines, maxFontSizeMultiplier } = tree.root.findAllByType(Text)[0].props;
    act(() => tree.unmount());
    return { numberOfLines, maxFontSizeMultiplier };
  };
  expect(greetingAt(1)).toEqual({ numberOfLines: 1, maxFontSizeMultiplier: 1.8 });
  expect(greetingAt(2)).toEqual({ numberOfLines: 2, maxFontSizeMultiplier: 1.8 });
  window.mockRestore();
});

it('leads to You from the reader’s name, with the ring once today is read', () => {
  let tree!: Tree;
  act(() => { tree = renderer.create(<GreetingRow hasReadToday now={new Date(2026, 9, 16, 7, 30)} />); });
  expect(tree.root.findByType('ProfileEntryButton' as never).props).toMatchObject({ from: 'home', testID: 'home-avatar-button', lit: true });
  act(() => tree.unmount());
});

it('says what is still theirs under the greeting, on the day a reader comes back', () => {
  let tree!: Tree;
  act(() => { tree = renderer.create(<GreetingRow now={new Date(2026, 9, 16, 7, 30)} kept="31 days read, all still yours" />); });
  const line = tree.root.findAllByType(Text)[1];
  expect(line.props.children).toBe('31 days read, all still yours');
  // One line that reaches into the row's own padding, so the sky under the row stays where it is.
  expect(line.props.numberOfLines).toBe(1);
  expect(JSON.stringify(tree.toJSON())).toContain('"marginVertical":-12');
  act(() => tree.update(<GreetingRow now={new Date(2026, 9, 16, 7, 30)} />));
  expect(tree.root.findAllByType(Text)).toHaveLength(1);
  act(() => tree.unmount());
});
