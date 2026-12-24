import * as fs from 'fs';
import * as path from 'path';

// The settings sections were extracted from (you)/index.tsx into
// section-per-file components under src/components/settings/ — the
// contracts below now read those files.
const sourceRoot = path.join(__dirname, '../..');
const appearanceSrc = fs.readFileSync(
  path.join(sourceRoot, 'components/settings/AppearanceSection.tsx'),
  'utf-8',
);
const remindersSrc = fs.readFileSync(
  path.join(sourceRoot, 'components/settings/RemindersSection.tsx'),
  'utf-8',
);
const switchesSrc = fs.readFileSync(
  path.join(sourceRoot, 'hooks/useReminderSwitches.ts'),
  'utf-8',
);
const notificationsSrc = fs.readFileSync(
  path.join(sourceRoot, 'lib/notifications.ts'),
  'utf-8',
);
const youSrc = fs.readFileSync(
  path.join(sourceRoot, 'app/(tabs)/(you)/index.tsx'),
  'utf-8',
);

describe('Settings appearance Dynamic Type contract (RT-DYN-1/RT-DYN-2)', () => {
  it('lets the text size buttons drop under their label instead of capping the text', () => {
    expect(appearanceSrc).toMatch(/sizeRow: \{[^}]*flexWrap: 'wrap'/);
    expect(appearanceSrc).not.toContain('maxFontSizeMultiplier');
    expect(appearanceSrc).not.toContain('numberOfLines');
  });
});

describe('Profile name touch target contract', () => {
  it('keeps both display and editing states at least 44 points tall', () => {
    const inputBlock = youSrc.slice(
      youSrc.indexOf('<WritingField'),
      youSrc.indexOf('/>', youSrc.indexOf('<WritingField')),
    );
    const buttonLabel = youSrc.indexOf('accessibilityLabel="Edit your name"');
    const buttonBlock = youSrc.slice(buttonLabel, buttonLabel + 500);

    expect(inputBlock).toContain('minHeight: Size.touch');
    expect(buttonBlock).toContain('minHeight: Size.touch');
  });
});

describe('Settings daily reminder contracts (FE-01/FE-02/FE-09)', () => {
  it('narrows the daily reminder OFF action to the daily reminder identifier only', () => {
    expect(switchesSrc).toContain('commitDailyReminderSetting');
    expect(switchesSrc).not.toContain('cancelAllReminders');
    expect(remindersSrc).toContain('updateUser');
    expect(remindersSrc).toContain('beginDailyReminderOperation');
    expect(remindersSrc).not.toContain('cancelAllReminders');
    expect(notificationsSrc).toContain('dailyReminderEnabled: false');
    expect(notificationsSrc).toContain('dailyReminderEnabled: true');
    expect(notificationsSrc).toContain(
      'cancelNotificationById(NOTIFICATION_IDS.DAILY_REMINDER, originatingSession, operation)',
    );
  });
});
