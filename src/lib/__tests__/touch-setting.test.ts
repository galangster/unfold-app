import { allowTouch } from '../haptics';
import { TOUCH_ENABLED_KEY, applyTouchSetting, isTouchEnabled, setTouchEnabled } from '../touch-setting';

const mockKept = new Map<string, string>();
jest.mock('../haptics');
jest.mock('../mmkv-storage', () => ({
  mmkvStorage: { getItem: (key: string) => mockKept.get(key) ?? null, setItem: (key: string, value: string) => { mockKept.set(key, value); } },
}));

beforeEach(() => { mockKept.clear(); jest.clearAllMocks(); });

it('is on until the reader switches it off, and remembers that', () => {
  applyTouchSetting();
  expect(allowTouch).toHaveBeenLastCalledWith(true);
  setTouchEnabled(false);
  expect(allowTouch).toHaveBeenLastCalledWith(false);
  expect(isTouchEnabled()).toBe(false);
  applyTouchSetting();
  expect(allowTouch).toHaveBeenLastCalledWith(false);
  mockKept.delete(TOUCH_ENABLED_KEY);
  applyTouchSetting();
  expect(allowTouch).toHaveBeenLastCalledWith(true);
});
