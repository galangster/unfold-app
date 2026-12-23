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
const notificationsSrc = fs.readFileSync(
  path.join(sourceRoot, 'lib/notifications.ts'),
  'utf-8',
);
const youSrc = fs.readFileSync(
  path.join(sourceRoot, 'app/(tabs)/(you)/index.tsx'),
  'utf-8',
);

describe('Settings appearance rows Dynamic Type contract (RT-DYN-1/RT-DYN-2)', () => {
  it('drops the Theme and Text size controls under their labels instead of capping the text', () => {
    expect(appearanceSrc).toContain('shouldStackSettingsPreferenceRow(measuredCardWidth, fontScale)');
    for (const label of ['Theme', 'Text size']) {
      const row = appearanceSrc.slice(0, appearanceSrc.indexOf(`label="${label}"`)).lastIndexOf('<SettingsControlRow');
      expect(row).toBeGreaterThan(-1);
      expect(appearanceSrc.slice(row, appearanceSrc.indexOf('>', appearanceSrc.indexOf('stack=', row)))).toContain('stack={stackPreferenceRows}');
    }
    expect(appearanceSrc).not.toContain('maxFontSizeMultiplier');
  });

  it('lets an accent swatch grow with its name', () => {
    expect(appearanceSrc).toContain("alignItems: 'center', minWidth: 56");
  });
});

describe('Profile name touch target contract', () => {
  it('keeps both display and editing states at least 44 points tall', () => {
    const inputBlock = youSrc.slice(
      youSrc.indexOf('<TextInput'),
      youSrc.indexOf('/>', youSrc.indexOf('<TextInput')),
    );
    const buttonLabel = youSrc.indexOf('accessibilityLabel="Edit your name"');
    const buttonBlock = youSrc.slice(buttonLabel, buttonLabel + 500);

    expect(inputBlock).toContain('minHeight: 44');
    expect(buttonBlock).toContain('minHeight: 44');
  });
});

describe('Settings daily reminder contracts (FE-01/FE-02/FE-09)', () => {
  it('narrows the daily reminder OFF action to the daily reminder identifier only', () => {
    expect(remindersSrc).toContain('commitDailyReminderSetting');
    expect(remindersSrc).toContain('updateUser');
    expect(remindersSrc).toContain('beginDailyReminderOperation');
    expect(remindersSrc).not.toContain('cancelAllReminders');
    expect(notificationsSrc).toContain('dailyReminderEnabled: false');
    expect(notificationsSrc).toContain('dailyReminderEnabled: true');
    expect(notificationsSrc).toContain(
      'cancelNotificationById(NOTIFICATION_IDS.DAILY_REMINDER, originatingSession, operation)',
    );
  });

  it('derives the toggle from durable intent rather than reminderTime alone', () => {
    expect(remindersSrc).toContain('user?.dailyReminderEnabled ?? Boolean(user?.reminderTime)');
    expect(remindersSrc).toContain('enabled && !!user?.reminderTime && dailyReminderIntentEnabled');
  });

  it('exposes reminder time rows as a radio group with selected state', () => {
    expect(remindersSrc).toContain('accessibilityRole="radiogroup"');
    expect(remindersSrc).toContain('accessibilityRole="radio"');
    expect(remindersSrc).toContain('accessibilityLabel={formatReminderTime(time.value)}');
    expect(remindersSrc).toContain('accessibilityState={{ selected: user?.reminderTime === time.value }}');
  });
});
