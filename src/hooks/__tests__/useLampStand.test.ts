import { act, renderHook } from '@testing-library/react-native';
import { useScreenReaderEnabled } from '@/hooks/useScreenReaderEnabled';
import { useSideRail } from '@/hooks/useSideRail';
import { LAMP_ROOM } from '@/lib/side-rail';
import { useUIState } from '@/lib/ui-state';
import { useLampRoom, useLampStand } from '../useLampStand';

jest.mock('@/hooks/useSideRail', () => ({ useSideRail: jest.fn(() => null) }));
jest.mock('@/hooks/useScreenReaderEnabled', () => ({ useScreenReaderEnabled: jest.fn(() => false) }));

const hide = (hidden: boolean, mode?: 'slide' | 'instant') => act(() => useUIState.getState().setTabBarHidden(hidden, mode));
const now = () => renderHook(() => ({ stand: useLampStand(), room: useLampRoom() })).result.current;

afterEach(() => {
  hide(false);
  jest.mocked(useSideRail).mockReturnValue(null);
  jest.mocked(useScreenReaderEnabled).mockReturnValue(false);
});

it('keeps room for the lamp while it is sunk, and none once it is gone', () => {
  expect(now()).toEqual({ stand: 'up', room: LAMP_ROOM.up });
  hide(true, 'slide');
  expect(now()).toEqual({ stand: 'low', room: LAMP_ROOM.low });
  hide(true, 'instant');
  expect(now()).toEqual({ stand: 'gone', room: 0 });
});

it('stays up under a screen reader, and so does its room', () => {
  jest.mocked(useScreenReaderEnabled).mockReturnValue(true);
  hide(true, 'slide');
  expect(now()).toEqual({ stand: 'up', room: LAMP_ROOM.up });
});

it('needs no room beside the rail', () => {
  jest.mocked(useSideRail).mockReturnValue({ top: 0, right: 0, bottom: 0, width: 72 });
  expect(now().room).toBe(0);
});
