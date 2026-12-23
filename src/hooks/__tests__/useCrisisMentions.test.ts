import { act, renderHook } from '@testing-library/react-native';
import { useCrisisMentions } from '../useCrisisMentions';

const LONG = 'I sat outside and thanked God for the morning. '.repeat(10);

describe('useCrisisMentions', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const setup = (first: string) =>
    renderHook(({ text }: { text: string }) => useCrisisMentions(text), { initialProps: { text: first } });

  it('checks what is already written at once, however long', () => {
    expect(setup(`${LONG}I was raped.`).result.current.assault).toBe(true);
  });

  it('checks a short answer on every keystroke, both ways', () => {
    const { result, rerender } = setup('');
    rerender({ text: 'I want to die' });
    expect(result.current.selfHarm).toBe(true);
    rerender({ text: 'I want to di' });
    expect(result.current.selfHarm).toBe(false);
  });

  it('checks long writing after a pause, and only the newest words', () => {
    const { result, rerender } = setup(LONG);
    rerender({ text: `${LONG}I want to die` });
    act(() => { jest.advanceTimersByTime(300); });
    rerender({ text: `${LONG}I want to die.` });
    act(() => { jest.advanceTimersByTime(300); });
    expect(result.current.selfHarm).toBe(false);
    act(() => { jest.advanceTimersByTime(100); });
    expect(result.current.selfHarm).toBe(true);
  });

  it('keeps a card that is showing while the reader writes on', () => {
    const { result, rerender } = setup(`${LONG}I want to die.`);
    rerender({ text: `${LONG}I want to die. I am so tired` });
    expect(result.current.selfHarm).toBe(true);
  });
});
