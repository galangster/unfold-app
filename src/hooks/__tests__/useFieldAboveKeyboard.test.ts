import { renderHook } from '@testing-library/react-native';
import { TextInput } from 'react-native';
import { useFieldAboveKeyboard } from '../useFieldAboveKeyboard';

function setUp(reducedMotion: boolean, focused: boolean) {
  jest.spyOn(TextInput.State, 'currentlyFocusedInput').mockReturnValue((focused ? {} : null) as never);
  const { result } = renderHook(() => useFieldAboveKeyboard(reducedMotion));
  const scrollTo = jest.fn();
  const content = {};
  const measureLayout = jest.fn((_content: unknown, done: (x: number, y: number) => void) => done(0, 210));
  Object.assign(result.current.scrollRef, { current: { scrollTo } });
  Object.assign(result.current.contentRef, { current: content });
  Object.assign(result.current.fieldRef, { current: { measureLayout } });
  result.current.onScrollLayout();
  return { scrollTo, measureLayout, content };
}

afterEach(() => jest.restoreAllMocks());

describe('useFieldAboveKeyboard', () => {
  it('brings the field being typed in to the top when the sheet gets shorter', () => {
    const { scrollTo, measureLayout, content } = setUp(false, true);
    expect(measureLayout.mock.calls[0][0]).toBe(content);
    expect(scrollTo).toHaveBeenCalledWith({ y: 210, animated: true });
  });

  it('moves without animation under Reduce Motion', () => {
    expect(setUp(true, true).scrollTo).toHaveBeenCalledWith({ y: 210, animated: false });
  });

  it('leaves the sheet alone when nothing is being typed in', () => {
    expect(setUp(false, false).scrollTo).not.toHaveBeenCalled();
  });
});
