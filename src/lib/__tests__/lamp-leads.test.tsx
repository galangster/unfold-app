import { renderHook } from '@testing-library/react-native';
import { useLampLeads, useLeadsFrom, type Leads } from '../lamp-leads';

const leads = (line: string): Leads => ({ '(bible)': { line, go: () => {} } });
const told = () => useLampLeads.getState().leads['(bible)']?.line;

it('leads on from the page in front, and from no other', async () => {
  const page = await renderHook(({ inFront, from }: { inFront: boolean; from: Leads }) => useLeadsFrom(from, inFront), { initialProps: { inFront: false, from: leads('Psalm 23:1') } });
  expect(told()).toBeUndefined();
  await page.rerender({ inFront: true, from: leads('Psalm 23:1') });
  expect(told()).toBe('Psalm 23:1');
  await page.rerender({ inFront: true, from: leads('John 3:16') });
  expect(told()).toBe('John 3:16');
  await page.unmount();
  expect(told()).toBeUndefined();
});

it('leaves what the next page has told alone', async () => {
  const from = leads('Psalm 23:1');
  const first = await renderHook(() => useLeadsFrom(from, true));
  const next = leads('John 3:16');
  useLampLeads.setState({ leads: next });
  await first.unmount();
  expect(told()).toBe('John 3:16');
});
