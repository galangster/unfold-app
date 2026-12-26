/* eslint-disable import/first */
/**
 * P3-4 item 2a — expo-router native intent hook.
 */
jest.mock('@/lib/logger', () => ({
  logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));
jest.mock('@/lib/qa-tools', () => ({ isQaToolsEnabled: jest.fn(() => false) }));

import { redirectSystemPath } from '../../app/+native-intent';
import * as allowlist from '../deep-link-allowlist';
import { logger } from '@/lib/logger';
import { isQaToolsEnabled } from '@/lib/qa-tools';

describe('redirectSystemPath', () => {
  it('opens a verse someone sent in the Bible reader, and keeps their name out of the log', () => {
    jest.spyOn(Date, 'now').mockReturnValue(1000);
    const open = (path: string) => redirectSystemPath({ path, initial: true });
    expect(open('https://unfoldapp.co/v#psalms-34.18&from=Sam')).toBe('/reader?bookId=19&chapter=34&verse=18&passed=18&passedBy=Sam&at=1000');
    expect(open('https://unfoldapp.co/v/#1-john-4.7-8')).toBe('/reader?bookId=62&chapter=4&verse=7&passed=7%2C8&passedBy=&at=1000');
    expect(new URL(open('https://unfoldapp.co/v#psalms-34.18&from=%26verse%3D2'), 'https://app').searchParams.get('verse')).toBe('18');
    expect(logger.log).not.toHaveBeenCalled();
    expect(logger.warn).not.toHaveBeenCalled();
    expect(open('https://unfoldapp.co/v#psalms-334.18')).toBe('/');
    expect(open('unfold://reader?bookId=19&chapter=34&passed=18&passedBy=Sam')).toBe('/');
  });

  it.each([
    'https://unfoldapp.co/settings?section=data',
    'https://unfoldapp.co/share-card?text=SECRET&reference=John%203%3A16',
    'https://unfoldapp.co/reader?bookId=19&chapter=34',
    'https://unfoldapp.co/my-content',
    'https://unfoldapp.co/v',
    'http://unfoldapp.co/settings?section=data',
  ])('opens no page of the app for the web link %s', (path) => {
    expect(redirectSystemPath({ path, initial: true })).toBe('/');
    expect(redirectSystemPath({ path, initial: false })).toBe('/');
    expect(JSON.stringify(jest.mocked(logger.warn).mock.calls)).not.toContain('SECRET');
  });

  it("sends links to the old Saved page to the Journal's Saved tab, with their filter", () => {
    const opened = (path: string) => new URL(redirectSystemPath({ path, initial: false }), 'https://app');
    const bible = opened('unfold://(tabs)/(you)/my-content?tab=highlights&source=bible&from=bible');
    expect(bible.pathname).toBe('/(tabs)/(journal)');
    expect(Object.fromEntries(bible.searchParams)).toMatchObject({ segment: 'saved', source: 'bible', type: 'all', at: expect.any(String) });
    expect(opened('unfold://my-content?tab=bookmarks').searchParams.get('type')).toBe('bookmarks');
    expect(opened('unfold://my-content').searchParams.get('segment')).toBe('saved');
    expect(redirectSystemPath({ path: 'unfold://my-content?tab=admin', initial: false })).toBe('/');
  });

  it('admits only known reveal preview values behind both QA gates', () => {
    const path = 'unfold://dev/reveal-gradients?variant=prism&accent=lavender&theme=dark&motion=off';
    jest.mocked(isQaToolsEnabled).mockReturnValue(false);
    expect(redirectSystemPath({ path, initial: false })).toBe('/');
    jest.mocked(isQaToolsEnabled).mockReturnValue(true);
    expect(redirectSystemPath({ path, initial: false })).toBe(path);
    for (const invalid of [
      'unfold://dev/reveal-gradients?variant=forms',
      'unfold://dev/reveal-gradients?accent=unknown',
      'unfold://dev/reveal-gradients?variant=sky&variant=prism',
      'unfold://dev/reveal-gradients?userId=123',
      'unfold://dev/reveal-gradients/extra',
    ]) expect(redirectSystemPath({ path: invalid, initial: false })).toBe('/');
    const originalDev = Reflect.get(global, '__DEV__');
    Reflect.set(global, '__DEV__', false);
    try {
      expect(redirectSystemPath({ path, initial: false })).toBe('/');
    } finally {
      Reflect.set(global, '__DEV__', originalDev);
    }
  });
  beforeEach(() => {
    jest.clearAllMocks();
    jest.restoreAllMocks();
    jest.mocked(isQaToolsEnabled).mockReturnValue(false);
  });

  it('admits only the exact voice preview route while QA and development gates are active', () => {
    const path = 'unfold://dev/onboarding-voice-answer?state=transcript&existing=typed';
    expect(redirectSystemPath({ path, initial: false })).toBe('/');
    jest.mocked(isQaToolsEnabled).mockReturnValue(true);
    expect(redirectSystemPath({ path, initial: false })).toBe(path);
    for (const invalid of [
      'unfold://dev/onboarding-voice-answer/extra',
      'unfold://dev/onboarding-voice-answer?state=transcript&upload=1',
      'unfold://dev/onboarding-voice-answer?state=unknown',
      'unfold://dev/onboarding-voice-answer?existing=secret-text',
      // Spoken check-ins are gone.
      'unfold://dev/voice-check-in?state=review',
    ]) expect(redirectSystemPath({ path: invalid, initial: false })).toBe('/');
    const originalDev = Reflect.get(global, '__DEV__');
    Reflect.set(global, '__DEV__', false);
    try {
      expect(redirectSystemPath({ path, initial: false })).toBe('/');
    } finally {
      Reflect.set(global, '__DEV__', originalDev);
    }
  });

  it('passes accepted URLs through untouched (widgets, initial and warm)', () => {
    expect(redirectSystemPath({ path: 'unfold://(tabs)/(today)', initial: true })).toBe('unfold://(tabs)/(today)');
    expect(redirectSystemPath({ path: 'unfold://(tabs)/(today)', initial: false })).toBe('unfold://(tabs)/(today)');
    const reveal = 'unfold://reveal?devotionalId=devotional-1725000000000-abc123xyz&dayNumber=3&totalDays=7';
    expect(redirectSystemPath({ path: reveal, initial: true })).toBe(reveal);
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('rewrites unknown, blocked, and invalid URLs to the root anchor and logs only route + reason', () => {
    expect(redirectSystemPath({ path: 'unfold://unfolded', initial: true })).toBe('/');
    expect(redirectSystemPath({ path: 'unfold://debug-seed-today?state=evening', initial: false })).toBe('/');
    expect(redirectSystemPath({ path: 'unfold://reader?bookId=999&chapter=1', initial: false })).toBe('/');
    // A rejected URL whose params carry text: the text must never reach the log.
    expect(redirectSystemPath({ path: 'unfold://share-card?text=SECRET%20TEXT&evil=1', initial: false })).toBe('/');
    expect(logger.warn).toHaveBeenCalledTimes(4);
    for (const call of (logger.warn as jest.Mock).mock.calls) {
      expect(String(call[0])).toContain('[DeepLink] Rejected external URL');
      expect(String(call[0])).not.toContain('SECRET');
      expect(String(call[0])).not.toContain('state=evening');
    }
    expect(String((logger.warn as jest.Mock).mock.calls[0][0])).toContain('blocked-route route=/unfolded');
    expect(String((logger.warn as jest.Mock).mock.calls[2][0])).toContain('invalid-param route=/reader param=bookId');
  });

  it('falls back to the root anchor when validation itself throws', () => {
    jest.spyOn(allowlist, 'resolveExternalDeepLink').mockImplementation(() => {
      throw new Error('boom');
    });
    expect(redirectSystemPath({ path: 'unfold://paywall', initial: true })).toBe('/');
    expect(logger.warn).toHaveBeenCalledTimes(1);
  });

  it('L6 admits a valid trial-series fixture and rewrites bad params', () => {
    const valid = 'unfold://dev/trial-series?state=today-day1&theme=dark';
    expect(redirectSystemPath({ path: valid, initial: false })).toBe('/');
    jest.mocked(isQaToolsEnabled).mockReturnValue(true);
    expect(redirectSystemPath({ path: valid, initial: false })).toBe(valid);
    expect(redirectSystemPath({
      path: 'unfold://dev/trial-series?state=today-day2-read',
      initial: true,
    })).toBe('unfold://dev/trial-series?state=today-day2-read');
    for (const invalid of [
      'unfold://dev/trial-series?state=keepsake',
      'unfold://dev/trial-series?state=today-day1&extra=1',
      'unfold://dev/trial-series?state=today-day1&state=today-day3',
      'unfold://dev/trial-series/extra?state=today-day1',
      'unfold://dev/trial-series?theme=dark',
    ]) {
      expect(redirectSystemPath({ path: invalid, initial: false })).toBe('/');
    }
    const originalDev = Reflect.get(global, '__DEV__');
    Reflect.set(global, '__DEV__', false);
    try {
      expect(redirectSystemPath({ path: valid, initial: false })).toBe('/');
    } finally {
      Reflect.set(global, '__DEV__', originalDev);
    }
  });

  // Why onboarding never opens from outside: its EXTERNAL_ROUTE_BLOCKLIST note.
  it.each([
    'unfold://onboarding?startAt=themeType&flow=newSeries',
    'unfold://onboarding?flow=newSeries',
    'unfold://onboarding',
    'unfold://onboarding?startAt=themeType',
    'com.unfoldapp.ios://onboarding?flow=newSeries',
    'unfold://doors',
    'unfold://pass-light?bookId=19&chapter=34&verses=18',
  ])('lands the outside link %s on the root anchor', (path) => {
    expect(redirectSystemPath({ path, initial: false })).toBe('/');
    expect(redirectSystemPath({ path, initial: true })).toBe('/');
  });
});
