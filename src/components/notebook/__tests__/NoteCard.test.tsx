import React from 'react';
import renderer, { act } from 'react-test-renderer';
import type { Note, NoteFolder } from '@/lib/store';
import { NoteCard, noteLabel } from '../NoteCard';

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

it('says and shows which note is on the facing page, and nothing about it elsewhere', () => {
  const card = (open?: boolean) => {
    let tree!: renderer.ReactTestRenderer;
    act(() => { tree = renderer.create(<NoteCard note={note('general')} open={open} onPress={jest.fn()} />); });
    const button = tree.root.findAll((node) => node.props.accessibilityRole === 'button')[0];
    const lit = JSON.stringify(tree.toJSON()).includes('"backgroundColor"');
    return { state: button.props.accessibilityState, lit };
  };
  expect(card(true)).toEqual({ state: { selected: true }, lit: true });
  expect(card(false)).toEqual({ state: { selected: false }, lit: false });
  expect(card()).toEqual({ state: undefined, lit: false });
});

it('reads the folder, the star and the checklist, and names a note by its first line', () => {
  const written = {
    ...note('general'),
    title: '',
    content: '<p>For the shelter</p><ul><li data-checked="true">Rice</li><li data-checked="false">Beans</li></ul>',
    isFavorite: true,
  } as Note;
  const folder = { id: 'f', name: 'Family', createdAt: '', updatedAt: '' } as NoteFolder;
  expect(noteLabel(written, folder)).toMatch(/^For the shelter, favorite, .+, in Family, 1 of 2 done$/);
});

it('shows the words around what was searched for', () => {
  let tree!: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(<NoteCard note={note('general')} onPress={jest.fn()} query="discipline" />);
  });
  expect(tree.root.findAll((node) => node.props.children === 'discipline').length).toBeGreaterThan(0);
  act(() => tree.unmount());
});

describe('NoteCard in a list', () => {
  const words = (node: any): string => (typeof node === 'string' ? node : (node?.children ?? []).map(words).join(''));
  const shown = (card: React.ReactElement) => {
    let tree!: renderer.ReactTestRenderer;
    act(() => { tree = renderer.create(card); });
    const text = words(tree.toJSON());
    act(() => tree.unmount());
    return text;
  };

  it('goes by the date the list is ordered by', () => {
    const edited = { ...note('general'), updatedAt: '2026-12-20T10:00:00.000Z' };
    expect(shown(<NoteCard note={edited} onPress={jest.fn()} />)).toMatch(/^20/);
    expect(shown(<NoteCard note={edited} dated={edited.createdAt} onPress={jest.fn()} />)).toMatch(/^0?1Sunday/);
  });

  it('shows the tag that a search found', () => {
    const tagged = { ...note('general'), tags: ['rest', 'bread', 'river'] };
    expect(shown(<NoteCard note={tagged} onPress={jest.fn()} />)).not.toContain('river');
    expect(shown(<NoteCard note={tagged} query="river" onPress={jest.fn()} />)).toContain('#river');
    // The other word may stand elsewhere in the note.
    expect(shown(<NoteCard note={tagged} query="river psalm" onPress={jest.fn()} />)).toContain('#river');
  });
});
