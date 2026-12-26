import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const readingSource = readFileSync(
  join(__dirname, '../../app/(tabs)/(today)/reading.tsx'),
  'utf8',
);

describe('reading swipe navigation source contract', () => {
  it('opens the devotional scripture tap sheet instead of immediately routing parseable references to Bible', () => {
    const scriptureTapBlock = readingSource.match(
      /onScriptureTap=\{\(ref, savedPassage\) => \{[\s\S]{0,700}?\}\}/,
    )?.[0] ?? '';

    expect(scriptureTapBlock).toContain('setScriptureSheetRef({ reference: ref, savedPassage })');
    expect(scriptureTapBlock).not.toContain("pathname: '/(tabs)/(bible)/reader'");
    expect(scriptureTapBlock).not.toContain('referenceToRoute(ref)');
  });

  it('does not cancel the day-change callback by starting the fade-in animation before setViewingDay runs', () => {
    expect(readingSource).not.toMatch(
      /contentOpacity\.value\s*=\s*withTiming\(0,[\s\S]{0,360}runOnJS\(setViewingDay\)\(day\);[\s\S]{0,120}\}\);\s*contentOpacity\.value\s*=\s*withDelay/,
    );
    expect(readingSource).toMatch(
      /runOnJS\(setViewingDay\)\(day\);[\s\S]{0,180}contentOpacity\.value\s*=\s*withTiming\(1,/,
    );
  });

  it('shows a toast instead of only a haptic on a blocked forward swipe past the locked day', () => {
    const onEndBlock = readingSource.match(/\.onEnd\(\(event, success\) => \{[\s\S]{0,1100}?\}\),/)?.[0] ?? '';

    // The toast only fires for a deliberate forward swipe with nothing left
    // to advance to — not for a swipe backward at day 1, and not for a
    // below-threshold nudge.
    expect(onEndBlock).toContain('event.translationX < -80 && viewingDay >= availableDays');
    expect(onEndBlock).toContain('runOnJS(sayDayIsNotOpen)()');

    // The message names why, and the reason is fixed when the swipe is
    // blocked, so moving to another day does not rewrite it.
    expect(readingSource).toContain(
      'say({ message: blockedForwardMessage(currentDevotional, viewingDay, totalDays, !isViewingActiveSeries) });',
    );
  });

  it('uses authoritative day recovery for progressive series and keeps batch continuation separate', () => {
    expect(readingSource).toContain('await dailyGeneration.retry()');
    expect(readingSource).toContain('if (usesDailyRecovery) await dailyGeneration.checkAgain()');
    expect(readingSource).toContain('loadingLabel={primaryActionLabel}');
    expect(readingSource).toContain('setHasAttemptedSyncCheck(true)');
    expect(readingSource).toContain('!usesDailyRecovery && (hasAttemptedSyncCheck || !!retryError)');
    expect(readingSource).toContain('Write the rest');
  });

  it('pulls persisted day content before enabling progressive job discovery', () => {
    expect(readingSource).toContain('dailySyncRecoveryKey === dailyRecoveryKey');
    expect(readingSource).toMatch(
      /const outcome = await recoverSyncedDay\('manual'\);[\s\S]{0,120}if \(usesDailyRecovery\) await dailyGeneration\.checkAgain\(\)/,
    );
    // A found day or a rate-limited pull skips the job lookup: the lookup
    // spends the same per-user read budget the pull just exhausted.
    expect(readingSource).toContain("if (outcome !== 'missing' && outcome !== 'failed') return;");
    // The generation watch waits out a rate-limit window instead of looking up into it.
    expect(readingSource).toContain('&& !readBudgetBlocked,');
    expect(readingSource).toContain("pullDevotionalContent(currentDevotional.id, { forceFull: true })");
  });

  it('re-enables job discovery when revisiting a missing progressive day after its sync pull ran', () => {
    expect(readingSource).toMatch(
      /if \(source === 'auto' && syncRecoveryAttemptRef\.current\[attemptKey\]\) \{[\s\S]{0,160}setDailySyncRecoveryKey\(attemptKey\)/,
    );
  });
});
