import {
  beginAmbientVoiceInterruption,
  canStartAmbientPlayback,
  endAmbientVoiceInterruption,
  endAmbientReflection,
  isTodayHomeRoute,
  registerAmbientLifecycle,
  subscribeAmbientVoiceActivity,
} from '../ambient-audio-coordination';

describe('ambient audio ownership', () => {
  afterEach(endAmbientVoiceInterruption);

  it('blocks ambient start throughout voice input without resuming when input ends', () => {
    const interrupt = jest.fn();
    const stop = jest.fn();
    const cleanup = registerAmbientLifecycle({ interrupt, stop });
    beginAmbientVoiceInterruption();
    expect(canStartAmbientPlayback()).toBe(false);
    expect(interrupt).toHaveBeenCalledWith('Paused for voice input');
    endAmbientVoiceInterruption();
    expect(canStartAmbientPlayback()).toBe(true);
    expect(interrupt).toHaveBeenCalledTimes(1);
    expect(stop).not.toHaveBeenCalled();
    cleanup();
  });

  it('publishes voice ownership changes for open announcement previews', () => {
    const listener = jest.fn();
    const unsubscribe = subscribeAmbientVoiceActivity(listener);
    beginAmbientVoiceInterruption();
    endAmbientVoiceInterruption();
    expect(listener).toHaveBeenNthCalledWith(1, true);
    expect(listener).toHaveBeenNthCalledWith(2, false);
    unsubscribe();
  });

  it('uses the finish lifecycle boundary when the reflection ends', () => {
    const stop = jest.fn();
    const finish = jest.fn();
    const cleanup = registerAmbientLifecycle({ interrupt: jest.fn(), stop, finish });
    endAmbientReflection();
    expect(finish).toHaveBeenCalledTimes(1);
    expect(stop).not.toHaveBeenCalled();
    cleanup();
  });

  it('ends ambience with the reflection', () => {
    const stop = jest.fn();
    const cleanup = registerAmbientLifecycle({ interrupt: jest.fn(), stop });
    endAmbientReflection();
    expect(stop).toHaveBeenCalledTimes(1);
    cleanup();
    endAmbientReflection();
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('does not let old cleanup detach a newer lifecycle owner', () => {
    const old = registerAmbientLifecycle({
      interrupt: jest.fn(),
      stop: jest.fn(),
    });
    const stop = jest.fn();
    const next = registerAmbientLifecycle({ interrupt: jest.fn(), stop });
    old();
    endAmbientReflection();
    expect(stop).toHaveBeenCalledTimes(1);
    next();
  });

  it('treats Today home separately from reading and writing routes', () => {
    expect(isTodayHomeRoute('/', ['(tabs)', '(today)'])).toBe(true);
    expect(isTodayHomeRoute('/', [])).toBe(false);
    expect(isTodayHomeRoute('/reading', ['(tabs)', '(today)'])).toBe(false);
    expect(isTodayHomeRoute('/evening-wind-down', ['(tabs)', '(today)'])).toBe(false);
    expect(isTodayHomeRoute('/journal', ['(tabs)', '(today)'])).toBe(false);
    expect(isTodayHomeRoute('/past-devotionals', ['(tabs)', '(today)'])).toBe(false);
    expect(isTodayHomeRoute('/series-detail', ['(tabs)', '(today)'])).toBe(false);
  });
});
