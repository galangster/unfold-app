import { readAskedActions } from '../asked';

describe('what a reply asks the app to do', () => {
  it('reads each action with the arguments it may fill in', () => {
    expect(readAskedActions([
      { id: 'reminder.evening', args: { on: true, time: '9:30' }, do: true },
      { id: 'journal.add', args: { text: ' “today was hard.” ' }, do: true },
      { id: 'look.size', args: { step: 1 }, do: 'yes' },
    ])).toEqual([
      { id: 'reminder.evening', args: { on: true, time: '9:30 PM' }, wanted: true },
      { id: 'journal.add', args: { text: 'Today was hard.' }, wanted: true },
      { id: 'look.size', args: { step: 1 }, wanted: false },
    ]);
  });

  it('keeps the marks around words that are quoted inside what gets saved', () => {
    const saved = (text: string) => readAskedActions([{ id: 'journal.add', args: { text }, do: true }])?.[0].args?.text;
    expect(saved('"Be still and know" stayed with me today.')).toBe('"Be still and know" stayed with me today.');
    expect(saved('I kept coming back to “be still.”')).toBe('I kept coming back to “be still.”');
  });

  it('reads half past eleven as the morning at midday, and as night in the evening', () => {
    const at = (id: string, time: string) => readAskedActions([{ id, args: { time }, do: true }])?.[0].args?.time;
    expect([at('reminder.midday', '11:30'), at('reminder.midday', '1:00'), at('reminder.evening', '11:30')]).toEqual(['11:30 AM', '1:00 PM', '11:30 PM']);
  });

  it('never takes an answer to the app’s own question, or its way back', () => {
    expect(readAskedActions([{ id: 'series.delete', args: { series: 'Psalms', confirmed: true, undo: true, only: 'x', note: 'n' }, do: true }]))
      .toEqual([{ id: 'series.delete', args: { series: 'Psalms' }, wanted: true }]);
  });

  it('leaves out a time it cannot read, and anything malformed', () => {
    expect(readAskedActions([{ id: 'reminder.daily', args: { time: 'later' }, do: true }, null, { args: {} }])).toEqual([{ id: 'reminder.daily', wanted: true }]);
    expect(readAskedActions([])).toEqual([]);
    expect(readAskedActions(undefined)).toBeUndefined();
    expect(readAskedActions('look.theme')).toBeUndefined();
  });
});
