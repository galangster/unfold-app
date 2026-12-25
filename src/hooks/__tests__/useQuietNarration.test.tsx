import renderer, { act } from 'react-test-renderer';
import { useQuietNarration } from '../useQuietNarration';

const mockStop = jest.fn();
const mockLetGo = jest.fn();
jest.mock('@/hooks/useGlobalAudioPlayer', () => ({
  useGlobalAudioPlayer: () => ({ stopAudio: mockStop }),
  invalidateNarrationAudioSession: () => mockLetGo(),
}));

test('stops the reading, and then lets its sound go', () => {
  let quiet = () => {};
  const Probe = () => { quiet = useQuietNarration(); return null; };
  act(() => { renderer.create(<Probe />); });
  quiet();
  expect(mockStop).toHaveBeenCalledTimes(1);
  expect(mockLetGo).toHaveBeenCalledTimes(1);
  expect(mockStop.mock.invocationCallOrder[0]!).toBeLessThan(mockLetGo.mock.invocationCallOrder[0]!);
});
