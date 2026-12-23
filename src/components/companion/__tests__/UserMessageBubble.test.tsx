import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { UserMessageBubble } from '../UserMessageBubble';

const renderer = require('react-test-renderer');
const { act } = renderer;

jest.mock('@/lib/theme', () => ({
  useTheme: () => ({ colors: { accent: '#D4AF37', text: '#111111' } }),
}));

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: 'AnimatedView' },
  FadeInDown: { duration: () => ({ easing: () => undefined }) },
  Easing: { bezier: () => (value: number) => value, in: () => 'in', inOut: () => 'inOut', out: () => 'out' },
  useReducedMotion: () => true,
}));
jest.mock('react-native-svg', () => ({ __esModule: true, default: 'Svg', Path: 'Path' }));
jest.mock('@/components/ui', () => ({ alpha: (color: string) => color }));
jest.mock('@/components/ui/Button', () => ({ Button: 'Button' }));
jest.mock('@/components/icons', () => ({ ArrowClockwiseIcon: () => null }));

const message = {
  id: 'm1',
  role: 'user' as const,
  content: 'Feeling unseen, I think.',
  timestamp: 0,
  status: 'sent' as const,
};

function render(fontScale: number) {
  let tree: any;
  act(() => { tree = renderer.create(<UserMessageBubble message={message} fontScale={fontScale} />); });
  return tree;
}

const bubbleWidth = (tree: any) => tree.root
  .findAll((node: any) => typeof node.type === 'string')
  .map((node: any) => StyleSheet.flatten(node.props.style)?.maxWidth)
  .find((width: unknown) => width !== undefined);

describe('UserMessageBubble', () => {
  it('tells a screen reader that the reader wrote it', () => {
    const tree = render(1);
    const text = tree.root.findAll((node: any) => node.type === Text && node.props.children === message.content)[0];
    expect(text.props.accessibilityLabel).toBe('You said: Feeling unseen, I think.');
    act(() => tree.unmount());
  });

  it.each([[1, '78%'], [1.2, '78%'], [1.3, '100%'], [1.8, '100%']])('at text size %p the bubble may take %p of the row', (scale, width) => {
    const tree = render(scale);
    expect(bubbleWidth(tree)).toBe(width);
    act(() => tree.unmount());
  });
});
