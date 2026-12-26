const { relative } = require('node:path');
const Sequencer = require('@jest/test-sequencer').default;

/**
 * Seconds the slowest test files take, measured on 2026-12-26 with an empty
 * cache. Only their proportions matter. A file that isn't here counts as an
 * ordinary one, so the list needs a look only when a new file is this slow.
 */
const SLOW = {
  'src/lib/__tests__/day-lands-over.test.ts': 36,
  'src/lib/__tests__/day-lands-still.test.ts': 34,
  'src/lib/__tests__/day-lands-touch.test.ts': 26,
  'src/components/light/__tests__/first-light.test.ts': 21,
  'src/components/reading/__tests__/DevotionalWebView.test.tsx': 20,
  'src/lib/__tests__/revenuecat-identity-reset.test.ts': 19,
  'src/lib/__tests__/reading-cancelled-swipe-navigation.test.tsx': 16,
  'src/lib/__tests__/react-compiler-worklets-3.test.ts': 16,
  'src/lib/__tests__/react-compiler-worklets-2.test.ts': 16,
  'src/lib/__tests__/day-lands.test.ts': 16,
  'src/components/reveal/__tests__/scenes.test.ts': 16,
  'src/lib/__tests__/onboarding-reminder-time-render.test.tsx': 13,
  'src/lib/__tests__/writing-two-devices.test.ts': 12,
  'src/lib/__tests__/react-compiler-worklets.test.ts': 12,
  'src/components/light/__tests__/breath-ring.test.ts': 11,
  'src/lib/__tests__/today-auto-trial-focus.test.tsx': 10,
  'src/components/light/__tests__/light-figure.test.tsx': 10,
  'src/components/light/__tests__/night-lines.test.ts': 8,
  'src/lib/__tests__/church-year.test.ts': 7,
  'src/components/methods/__tests__/MethodReader.test.tsx': 7,
  'src/components/ambient/__tests__/music-lines.test.ts': 7,
  'src/constants/__tests__/daily-copy-variety.test.ts': 6,
  'src/components/welcome/__tests__/welcome-touch.test.ts': 6,
  'src/components/onboarding/__tests__/onboarding-steps-render.test.tsx': 6,
  'src/lib/__tests__/sky-figures.test.ts': 5,
  'src/lib/__tests__/crisis-words.test.ts': 5,
  'src/components/welcome/__tests__/scenes.test.ts': 5,
};
const ORDINARY = 0.25;

/**
 * Starts the slow files first, so none is left running alone at the end, and
 * gives each part of a run that GitHub splits (`--shard`) about the same work.
 * Every file still runs exactly once.
 */
module.exports = class SlowFirst extends Sequencer {
  seconds(test) {
    return SLOW[relative(test.context.config.rootDir, test.path).replaceAll('\\', '/')] ?? ORDINARY;
  }

  /** Jest's own memory of the last run on this computer comes first. */
  time(test) {
    return super.time(test) ?? this.seconds(test) * 1000;
  }

  sort(tests) {
    const sorted = super.sort(tests);
    // Jest also reads durations to choose between one process and several, so
    // the list decides the order only.
    for (const test of sorted) test.duration = super.time(test);
    return sorted;
  }

  shard(tests, { shardIndex, shardCount }) {
    const parts = Array.from({ length: shardCount }, () => ({ seconds: 0, tests: [] }));
    const byWork = tests
      .map((test) => ({ test, seconds: this.seconds(test) }))
      .sort((a, b) => b.seconds - a.seconds || (a.test.path < b.test.path ? -1 : 1));
    for (const { test, seconds } of byWork) {
      const lightest = parts.reduce((least, part) => (part.seconds < least.seconds ? part : least));
      lightest.seconds += seconds;
      lightest.tests.push(test);
    }
    return parts[shardIndex - 1].tests;
  }
};
