import React from 'react';
import renderer, { act } from 'react-test-renderer';
import type { Note } from '@/lib/store';
import { NoteCard } from '../NoteCard';

jest.mock('react-native-reanimated', () => {
  const native = jest.requireActual('react-native');
  const animation: Record<string, unknown> = {};
  for (const method of ['duration', 'delay', 'easing']) animation[method] = () => animation;
  return {
    __esModule: true,
    default: { View: native.View, Text: native.Text, createAnimatedComponent: (c: unknown) => c },
    FadeIn: animation,
    FadeInDown: animation,
    Easing: { bezier: () => 'bezier', out: () => 'out', cubic: 'cubic', linear: 'linear', sin: 'sin', in: () => 'in', inOut: () => 'inOut' },
    useSharedValue: (value: unknown) => ({ value }),
    useAnimatedStyle: () => ({}),
    withTiming: (value: unknown) => value,
    useReducedMotion: () => true,
  };
});
jest.mock('../ScriptureRefPill', () => ({ ScriptureRefPill: () => null }));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), ImpactFeedbackStyle: { Light: 'light' } }));
jest.mock('@/lib/theme', () => ({
  useTheme: () => ({ colors: jest.requireActual('@/constants/colors').DarkColors, isDark: true }),
}));

const note = (category: unknown): Note =>
  ({
    id: 'n1',
    title: 'Sunday notes',
    content: 'Hope is a discipline.',
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    category,
    tags: [],
    isFavorite: false,
    scriptureRefs: [],
  }) as unknown as Note;

function labelFor(category: unknown): string {
  let tree!: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(<NoteCard note={note(category)} onPress={jest.fn()} />);
  });
  const label = tree.root.findAll((node) => typeof node.props.accessibilityLabel === 'string')[0].props
    .accessibilityLabel as string;
  act(() => tree.unmount());
  return label;
}

describe('NoteCard category', () => {
  it('names a known category', () => {
    expect(labelFor('prayer')).toContain('Prayer');
  });

  it.each(['devotion', undefined])('shows a note whose category is %p as a plain note', (category) => {
    expect(labelFor(category)).toMatch(/^Sunday notes, (?!General|undefined)\S/);
  });
});
