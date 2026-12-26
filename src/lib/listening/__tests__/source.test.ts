import { isListeningOpen } from '../source';

let mockTools = false;
jest.mock('@/lib/qa-tools', () => ({ isQaToolsEnabled: () => mockTools }));

it.each([false, true])('is open only where the QA tools are (on: %s)', (on) => {
  mockTools = on;
  expect(isListeningOpen()).toBe(on);
});
