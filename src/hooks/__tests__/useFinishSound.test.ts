import { renderHook } from '@testing-library/react-native';
import { playFinishSound } from '@/lib/finish-sounds';
import { LEFT_FADE, SKIPPED_FADE, useFinishSound } from '../useFinishSound';

const mockFade = jest.fn();
jest.mock('@/lib/finish-sounds', () => ({ playFinishSound: jest.fn(() => ({ fade: mockFade })) }));
beforeEach(() => jest.clearAllMocks());

const at = (skipped: boolean) => renderHook(({ skip }: { skip: boolean }) => useFinishSound('lake', skip), { initialProps: { skip: skipped } });

it('begins once, with the scene', () => {
  const view = at(false);
  view.rerender({ skip: false });
  expect(playFinishSound).toHaveBeenCalledTimes(1);
  expect(playFinishSound).toHaveBeenCalledWith('lake');
  expect(mockFade).not.toHaveBeenCalled();
});

it('fades with a tap to the end, and when the reader goes on', () => {
  const view = at(false);
  view.rerender({ skip: true });
  expect(mockFade).toHaveBeenLastCalledWith(SKIPPED_FADE);
  view.unmount();
  expect(mockFade).toHaveBeenLastCalledWith(LEFT_FADE);
  expect(playFinishSound).toHaveBeenCalledTimes(1);
});

it('is silent where the scene is over at once, as under Reduce Motion', () => {
  at(true).unmount();
  expect(playFinishSound).not.toHaveBeenCalled();
});
