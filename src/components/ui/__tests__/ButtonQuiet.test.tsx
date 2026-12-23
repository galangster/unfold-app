import React from 'react';
import { StyleSheet } from 'react-native';
import renderer, { act } from 'react-test-renderer';

jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: { accent: '#aaaaaa', textMuted: '#bbbbbb', text: '#cccccc', background: '#000000' } }) }));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' } }));
jest.mock('@/components/reading/ReaderText', () => ({ ReaderText: 'ReaderText' }));
jest.mock('../PressScale', () => ({ PressScale: 'PressScale' }));

import { Button } from '../Button';

const labelColor = (quiet: boolean) => {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<Button variant="ghost" quiet={quiet} label="Skip for now" />); });
  return StyleSheet.flatten(tree.root.findByType('ReaderText' as never).props.style).color;
};

it('shows a way out in gray and a second way forward in the accent', () => {
  expect(labelColor(true)).toBe('#bbbbbb');
  expect(labelColor(false)).toBe('#aaaaaa');
});
