import { useCallback, useRef } from 'react';
import { TextInput, type ScrollView, type View } from 'react-native';

/**
 * Keeps the field being typed in on screen when the keyboard shortens a sheet.
 * A sheet that still fits keeps its height, so nothing moves.
 */
export function useFieldAboveKeyboard(reducedMotion: boolean) {
  const scrollRef = useRef<ScrollView>(null);
  const contentRef = useRef<View>(null!);
  const fieldRef = useRef<View>(null);

  const onScrollLayout = useCallback(() => {
    if (!TextInput.State.currentlyFocusedInput() || !contentRef.current) return;
    fieldRef.current?.measureLayout(contentRef.current, (_x, y) => {
      scrollRef.current?.scrollTo({ y, animated: !reducedMotion });
    }, () => {});
  }, [reducedMotion]);

  return { scrollRef, contentRef, fieldRef, onScrollLayout };
}
