import * as Haptics from 'expo-haptics';
import { AppState } from 'react-native';
import { Scores } from '@/constants/touch';

const mockNative = { bump: jest.fn(), play: jest.fn(), hold: jest.fn(), letGo: jest.fn(), still: jest.fn() };
const mockHand: { unfoldTouch: typeof mockNative | null } = { unfoldTouch: mockNative };
jest.mock('@/lib/unfold-touch', () => mockHand);
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.reject(new Error('no motor'))),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Soft: 'soft', Heavy: 'heavy' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

const load = (native: boolean): typeof import('../haptics') => {
  mockHand.unfoldTouch = native ? mockNative : null;
  let made!: typeof import('../haptics');
  jest.isolateModules(() => { made = require('../haptics'); });
  return made;
};
const state = AppState.currentState;
beforeEach(() => { jest.clearAllMocks(); jest.useFakeTimers(); AppState.currentState = 'active'; });
afterEach(() => { jest.useRealTimers(); AppState.currentState = state; });

describe('with Unfold’s own touches', () => {
  it('plays a written touch whole, and a finger’s at its own strength', () => {
    const { Touch } = load(true);
    Touch.tap();
    expect(mockNative.bump).toHaveBeenCalledWith('light', 0.7);
    Touch.kept();
    expect(mockNative.play).toHaveBeenCalledWith(Scores.kept.taps, [], 0);
    Touch.sunrise(true);
    expect(mockNative.play).toHaveBeenLastCalledWith(Scores.lastSunrise.taps, Scores.lastSunrise.swell, Scores.lastSunrise.edge);
  });

  it('grows with how far along the finger is, and no further', () => {
    const { Touch } = load(true);
    Touch.hold(0.5);
    Touch.hold(1);
    Touch.hold(9);
    const [half, whole, over] = mockNative.hold.mock.calls.map(([strength]) => strength);
    expect(half).toBeLessThan(whole);
    expect(over).toBe(whole);
  });

  it('feels nothing once it is switched off, and ends what was going', () => {
    const { Touch, allowTouch } = load(true);
    allowTouch(false);
    expect(mockNative.still).toHaveBeenCalledTimes(1);
    Touch.tap(); Touch.lit(); Touch.hold(1); Touch.error();
    expect(mockNative.bump).not.toHaveBeenCalled();
    expect(mockNative.play).not.toHaveBeenCalled();
    expect(mockNative.hold).not.toHaveBeenCalled();
    allowTouch(true);
    Touch.tap();
    expect(mockNative.bump).toHaveBeenCalledTimes(1);
  });

  it('is still while the app is away', () => {
    const { Touch } = load(true);
    AppState.currentState = 'background';
    Touch.blooms();
    expect(mockNative.play).not.toHaveBeenCalled();
  });
});

describe('with the phone’s own', () => {
  it('plays the taps at their times', () => {
    const { Touch } = load(false);
    Touch.amen();
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(Scores.amen.taps[2][0]);
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(3);
  });

  it('lets a new breath take the place of the last one', () => {
    const { Touch } = load(true);
    Touch.breathIn();
    Touch.breathOut();
    expect(mockNative.still).toHaveBeenCalledTimes(2);
    expect(mockNative.play).toHaveBeenCalledTimes(2);
  });

  it('drops the taps still to come', () => {
    const { Touch } = load(false);
    Touch.sunrise(false);
    Touch.still();
    jest.runOnlyPendingTimers();
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
  });

  it('never fails the screen that asked', async () => {
    const { Touch } = load(false);
    expect(() => Touch.select()).not.toThrow();
    await Promise.resolve();
  });
});
