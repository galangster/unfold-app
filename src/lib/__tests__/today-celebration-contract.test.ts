import * as fs from 'fs';
import * as path from 'path';

const sourceRoot = path.join(__dirname, '../..');
const src = fs.readFileSync(
  path.join(sourceRoot, 'app/(tabs)/(today)/index.tsx'),
  'utf-8',
);

describe('Today streak celebration contract (COR-7/COR-8)', () => {
  it('shows a milestone once the finish has closed and Today is in front, not on hasReadToday flips', () => {
    expect(src).toMatch(/if \(!isTodayFocused\) return;\s+const reached = takeStreakMilestone\(new Date\(\)\)/);
    expect(src).not.toContain('prevHasReadToday');
  });

  it('keeps the hasReadToday memo fresh across midnight (clockNow in deps and as now)', () => {
    expect(src).toContain('hasReadDevotionalToday({ devotionals, currentDevotionalId, now: clockNow })');
    expect(src).toContain('), [currentDevotionalId, devotionals, clockNow]);');
  });
});
