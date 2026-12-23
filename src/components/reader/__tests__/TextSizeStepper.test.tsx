import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { TextSizeStepper } from '../TextSizeStepper';
import { FONT_SIZE_VALUES, READING_BODY_SIZES, fontSizeForBody, type FontSize } from '@/lib/reading-size';

jest.mock('@/lib/theme', () => ({
  useTheme: () => ({ colors: { text: '#fff', textHint: '#666', fillSubtle: '#111', fillSelected: '#222' } }),
}));
jest.mock('@/components/icons', () => ({ MinusIcon: () => null, PlusIcon: () => null }));

describe('TextSizeStepper', () => {
  it('moves one size at a time', () => {
    const onChange = jest.fn();
    render(<TextSizeStepper sizes={READING_BODY_SIZES} value={20} onChange={onChange} />);
    fireEvent.press(screen.getByLabelText('Increase text size'));
    fireEvent.press(screen.getByLabelText('Decrease text size'));
    expect(onChange.mock.calls).toEqual([[23], [17]]);
  });

  it.each([[15, 'Decrease text size'], [27, 'Increase text size']])('stops at %p', (value, label) => {
    const onChange = jest.fn();
    render(<TextSizeStepper sizes={READING_BODY_SIZES} value={value} onChange={onChange} />);
    expect(screen.getByLabelText(label).props.accessibilityState).toEqual({ disabled: true });
    fireEvent.press(screen.getByLabelText(label));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('gives every size its own body size, so each can be picked and read back', () => {
    for (const size of Object.keys(FONT_SIZE_VALUES) as FontSize[]) {
      expect(fontSizeForBody(FONT_SIZE_VALUES[size].body)).toBe(size);
    }
  });
});
