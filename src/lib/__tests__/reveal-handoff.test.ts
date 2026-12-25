import type { SkImage } from '@shopify/react-native-skia';
import { beginRevealHandoff, clearRevealHandoff, isRevealHandoff, markRevealHandoffPresented, markRevealReaderReady, useRevealHandoff } from '@/lib/reveal-handoff';

const picture = () => ({ dispose: jest.fn() }) as unknown as SkImage & { dispose: jest.Mock };
beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  const { handoff } = useRevealHandoff.getState();
  if (handoff) clearRevealHandoff(handoff.id);
  jest.useRealTimers();
});

it('changes the screens once, when the picture is there, and lets it go with the reader', () => {
  const image = picture();
  const show = jest.fn();
  const id = beginRevealHandoff(image, show);
  // A reader that is ready before the picture can be seen has nothing to take over.
  markRevealReaderReady(id);
  expect(useRevealHandoff.getState().handoff?.readerReady).toBe(false);
  expect(show).not.toHaveBeenCalled();
  markRevealHandoffPresented(id);
  markRevealHandoffPresented(id);
  expect(show).toHaveBeenCalledTimes(1);
  markRevealReaderReady(id);
  expect(useRevealHandoff.getState().handoff?.readerReady).toBe(true);
  clearRevealHandoff(id);
  clearRevealHandoff(id);
  expect(isRevealHandoff(id)).toBe(false);
  expect(image.dispose).not.toHaveBeenCalled();
  jest.runAllTimers();
  expect(image.dispose).toHaveBeenCalledTimes(1);
  expect(show).toHaveBeenCalledTimes(1);
});

it('still changes the screens when the picture is cleared before it was seen', () => {
  const show = jest.fn();
  clearRevealHandoff(beginRevealHandoff(picture(), show));
  expect(show).toHaveBeenCalledTimes(1);
});

it('knows its own readers only', () => {
  const id = beginRevealHandoff(picture(), jest.fn());
  expect([isRevealHandoff(id), isRevealHandoff(undefined), isRevealHandoff('another')]).toEqual([true, false, false]);
  markRevealHandoffPresented(id);
  markRevealReaderReady('another');
  expect(useRevealHandoff.getState().handoff?.readerReady).toBe(false);
});
