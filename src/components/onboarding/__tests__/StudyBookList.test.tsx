import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { DarkColors } from '@/constants/colors';
import { BIBLE_BOOKS_FOR_STUDY } from '@/constants/devotional-types';
import { StudyBookList } from '../StudyBookList';

jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light' },
  impactAsync: jest.fn(),
}));
jest.mock('@/components/ui/utils', () => ({ alpha: (color: string) => color }));
jest.mock('@/components/icons', () => ({ LockIcon: 'LockIcon' }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: jest.requireActual('@/constants/colors').DarkColors }) }));
jest.mock('@/components/ui/AppText', () => ({ AppText: 'Text' }));
jest.mock('../../ui/PressScale', () => ({ PressScale: 'PressScale' }));

function render(selected?: string) {
  const onSelect = jest.fn();
  let tree!: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(<StudyBookList selected={selected} onSelect={onSelect} colors={DarkColors} />);
  });
  const books = tree.root.findAll((node) => (node.type as unknown) === 'PressScale');
  return { tree, books, onSelect };
}

describe('StudyBookList', () => {
  it('groups every book under a testament heading', () => {
    const { tree, books } = render();
    const headings = tree.root.findAll(
      (node) => (node.type as unknown) === 'Text' && node.props.accessibilityRole === 'header',
    );
    expect(headings.map((node) => node.props.children)).toEqual(['Old Testament', 'New Testament']);
    expect(books).toHaveLength(BIBLE_BOOKS_FOR_STUDY.length);
    expect(books[0].props.accessibilityLabel).toBe('Ruth, 4 chapters, Faithfulness and redemption');
  });

  it('picks a book, and lets the reader take the pick back', () => {
    const first = render();
    first.books[0].props.onPress();
    expect(first.onSelect).toHaveBeenCalledWith('Ruth');

    const second = render('Ruth');
    expect(second.books[0].props.accessibilityState).toEqual({ checked: true, disabled: false });
    second.books[0].props.onPress();
    expect(second.onSelect).toHaveBeenCalledWith(undefined);
  });
});
