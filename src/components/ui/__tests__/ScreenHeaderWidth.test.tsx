import React from 'react';
import { StyleSheet } from 'react-native';
import { render } from '@testing-library/react-native';
import { ScreenHeader } from '../ScreenHeader';
import { ADAPTIVE_CLUSTER_MEASURE } from '@/lib/adaptive-layout';

jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: jest.requireActual('@/constants/colors').Colors }) }));
jest.mock('@/components/icons', () => ({ CaretLeftIcon: 'CaretLeftIcon' }));
jest.mock('../PressScale', () => ({ PressScale: 'PressScale' }));

const maxWidth = (header: React.ReactElement) =>
  StyleSheet.flatten((render(header).toJSON() as unknown as { props: { style: never } }).props.style as { maxWidth?: number }).maxWidth;

it('keeps to one column, unless the page below is two facing pages', () => {
  expect(maxWidth(<ScreenHeader title="Saved" onBack={jest.fn()} />)).toBe(ADAPTIVE_CLUSTER_MEASURE);
  expect(maxWidth(<ScreenHeader title="Saved" onBack={jest.fn()} spansPages />)).toBeUndefined();
});
