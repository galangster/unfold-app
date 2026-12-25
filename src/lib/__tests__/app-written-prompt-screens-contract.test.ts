/**
 * The screens that ask for the app-written prompts hand them the reader's
 * local day. These sources live under src/app, where Expo Router treats every
 * file as a route, so their wiring is pinned here by its text (as in
 * today-day-rollover-contract.test.ts). The request tests prove what the
 * services do with the date. These prove the screens pass the right one.
 */

import * as fs from 'fs';
import * as path from 'path';

const sourceRoot = path.join(__dirname, '../..');
const todaySrc = fs.readFileSync(path.join(sourceRoot, 'app/(tabs)/(today)/index.tsx'), 'utf-8');
const eveningSrc = fs.readFileSync(path.join(sourceRoot, 'app/(tabs)/(today)/evening-wind-down.tsx'), 'utf-8');
const tonightSrc = fs.readFileSync(path.join(sourceRoot, 'hooks/useTonight.ts'), 'utf-8');

describe('the bridge on Today', () => {
  it("keys its query on the local day and asks for that day's bridge", () => {
    expect(todaySrc).toContain("queryKey: ['bridge', bridgeInput?.devotionalId, bridgeInput?.dayNumber, calendarDayKey],");
    expect(todaySrc).toContain(
      'queryFn: () => generateBridge(bridgeInput!.input, bridgeInput!.devotionalId, bridgeInput!.dayNumber, calendarNow),',
    );
    expect(todaySrc).toContain('const calendarDayKey = localDayKey(calendarNow);');
  });
});

describe('the evening wind-down', () => {
  it('holds the date it opened on, and keys, asks for and reads the evening with it', () => {
    expect(eveningSrc).toContain('const [openedAt] = useState(() => new Date());');
    expect(eveningSrc).toMatch(/useTonight\(\{[^}]*\}[^)]*openedAt,\n {2}\}\)/);
    expect(tonightSrc).toContain("queryKey: ['evening-words', asks, localDayKey(openedAt)],");
    expect(tonightSrc).toContain('eveningWords(asks!.input, asks!.context, openedAt, asks!.openPrayer)');
    expect(eveningSrc).toMatch(/eveningOf\(\{[^}]*now: openedAt \}\)/);
  });
});
