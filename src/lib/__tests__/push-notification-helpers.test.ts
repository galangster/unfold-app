import {
  LEGAL_LINKS,
  buildDevotionalReadyNotificationData,
  buildNotificationNavigationRoute,
  buildPushRegistrationRequestBody,
  buildNotificationPreferenceRequestBody,
  buildReadingRouteFromRevealParams,
  createNotificationNavigationCoordinator,
  getCompletedUserRedirectDisposition,
  normalizePreferredNotificationTime,
  notificationResponseKey,
  shouldHandleNotificationData,
  shouldHydrateNotificationResponse,
  shouldMarkNotificationNavigationReady,
  shouldProceedWithPushRegistration,
  shouldPostPushRegistration,
} from '../push-notification-helpers';
import { buildDevotionalSeed } from '../dev-seed';

jest.mock('uuid', () => ({
  v4: jest.fn(() => '00000000-0000-4000-8000-000000000000'),
  v5: jest.fn((value: string, namespace: string) => `uuidv5:${namespace}:${value}`),
}));

describe('push notification helpers', () => {
  describe('buildPushRegistrationRequestBody', () => {
    it('includes preferredNotificationTime when reminderTime exists', () => {
      expect(
        buildPushRegistrationRequestBody({
          expoPushToken: 'ExponentPushToken[abc]',
          timezone: 'America/Los_Angeles',
          preferredNotificationTime: '08:30',
        }),
      ).toEqual({
        expoPushToken: 'ExponentPushToken[abc]',
        timezone: 'America/Los_Angeles',
        preferredNotificationTime: '08:30',
      });
    });

    it('names the app version when the phone knows it', () => {
      const body = { expoPushToken: 'ExponentPushToken[abc]', timezone: 'America/Los_Angeles' };
      expect(buildPushRegistrationRequestBody({ ...body, appVersion: '1.1.40' })).toEqual({ ...body, appVersion: '1.1.40' });
      expect(buildPushRegistrationRequestBody({ ...body, appVersion: null })).toEqual(body);
    });

    it('omits preferredNotificationTime when reminderTime is absent', () => {
      expect(
        buildPushRegistrationRequestBody({
          expoPushToken: 'ExponentPushToken[abc]',
          timezone: 'America/Los_Angeles',
        }),
      ).toEqual({
        expoPushToken: 'ExponentPushToken[abc]',
        timezone: 'America/Los_Angeles',
      });
    });
  });

  describe('buildNotificationPreferenceRequestBody', () => {
    it('builds the backend payload for reminder time sync', () => {
      expect(
        buildNotificationPreferenceRequestBody({
          preferredNotificationTime: '07:00',
          timezone: 'America/Chicago',
        }),
      ).toEqual({
        preferredNotificationTime: '07:00',
        timezone: 'America/Chicago',
      });
    });

    it('normalizes 12-hour reminder times before syncing to the backend', () => {
      expect(
        buildNotificationPreferenceRequestBody({
          preferredNotificationTime: '8:00 AM',
          timezone: 'America/Chicago',
        }),
      ).toEqual({
        preferredNotificationTime: '08:00',
        timezone: 'America/Chicago',
      });
    });
  });

  describe('normalizePreferredNotificationTime', () => {
    it('converts morning 12-hour times to HH:MM', () => {
      expect(normalizePreferredNotificationTime('8:30 AM')).toBe('08:30');
    });

    it('converts noon and midnight correctly', () => {
      expect(normalizePreferredNotificationTime('12:00 PM')).toBe('12:00');
      expect(normalizePreferredNotificationTime('12:00 AM')).toBe('00:00');
    });

    it('passes through existing HH:MM values', () => {
      expect(normalizePreferredNotificationTime('07:15')).toBe('07:15');
    });
  });

  describe('shouldHandleNotificationData', () => {
    it('handles devotional_ready notifications with devotionalId and dayNumber', () => {
      expect(
        shouldHandleNotificationData({
          type: 'devotional_ready',
          devotionalId: 'dev-1',
          dayNumber: 3,
        }),
      ).toBe(true);
    });

    it('ignores non-devotional notifications', () => {
      expect(
        shouldHandleNotificationData({
          type: 'midday_checkin',
          devotionalId: 'dev-1',
          dayNumber: 3,
        }),
      ).toBe(false);
    });

    it('ignores devotional_ready notifications that are missing routing params', () => {
      expect(
        shouldHandleNotificationData({
          type: 'devotional_ready',
          devotionalId: 'dev-1',
        }),
      ).toBe(false);
    });
  });

  describe('LEGAL_LINKS', () => {
    it('points terms and privacy to the canonical unfoldapp.co website', () => {
      expect(LEGAL_LINKS).toEqual({
        terms: 'https://unfoldapp.co/terms',
        privacy: 'https://unfoldapp.co/privacy',
      });
    });
  });

  describe('buildDevotionalReadyNotificationData', () => {
    it('builds the same devotional_ready routing payload shape used by push handling', () => {
      const seeded = buildDevotionalSeed();

      expect(buildDevotionalReadyNotificationData(seeded, 1)).toEqual({
        type: 'devotional_ready',
        devotionalId: 'seeded-qa-devotional',
        dayNumber: 1,
        dayTitle: 'When the Path Is Quiet',
        seriesTitle: 'Quiet Path Series',
        totalDays: 3,
      });
    });

    it('returns null when the requested day does not exist', () => {
      const seeded = buildDevotionalSeed();

      expect(buildDevotionalReadyNotificationData(seeded, 99)).toBeNull();
    });
  });

  describe('buildReadingRouteFromRevealParams', () => {
    it('preserves devotionalId when handing off from reveal to reading', () => {
      expect(
        buildReadingRouteFromRevealParams({
          devotionalId: 'dev-1',
          dayNumber: '3',
        }),
      ).toEqual({
        pathname: '/(tabs)/(today)/reading',
        params: {
          devotionalId: 'dev-1',
          dayNumber: '3',
        },
      });
    });
  });

  describe('buildNotificationNavigationRoute', () => {
    it('routes midday reminders to the shared life update', () => {
      const route = {
        pathname: '/life-update',
      };
      expect(buildNotificationNavigationRoute({ type: 'midday-checkin' })).toEqual(route);
      expect(buildNotificationNavigationRoute({ type: 'midday_checkin' })).toEqual(route);
    });

    it('routes a lapse re-entry push to Today', () => {
      expect(buildNotificationNavigationRoute({ type: 'lapse_reentry' })).toEqual({ pathname: '/(tabs)/(today)' });
    });

    it('opens the passage a reminder names, or Today when part of it is missing', () => {
      const passage = { type: 'daily_reminder_passage', bookId: 19, chapter: 23, verse: 1 };
      expect(buildNotificationNavigationRoute(passage)).toEqual({
        pathname: '/(tabs)/(bible)/reader',
        params: { bookId: '19', chapter: '23', verse: '1' },
      });
      expect(buildNotificationNavigationRoute({ ...passage, verse: undefined })).toEqual({ pathname: '/(tabs)/(today)' });
    });

    it('routes a daily reminder for a day the device does not hold yet to Today', () => {
      expect(buildNotificationNavigationRoute({ type: 'daily_reminder' })).toEqual({ pathname: '/(tabs)/(today)' });
    });

    it('routes an act reminder to its day, scrolled to the act', () => {
      expect(
        buildNotificationNavigationRoute({ type: 'act_reminder', devotionalId: 'dev-1', dayNumber: 4 }),
      ).toEqual({
        pathname: '/(tabs)/(today)/reading',
        params: { devotionalId: 'dev-1', dayNumber: '4', focus: 'act' },
      });
      expect(buildNotificationNavigationRoute({ type: 'act_reminder', dayNumber: 4 })).toBeNull();
    });

    it('routes evening reminders to the shared life update', () => {
      expect(buildNotificationNavigationRoute({ type: 'evening-winddown' })).toEqual({
        pathname: '/life-update',
      });
    });

    it('routes the first-arc failure push to the generating screen with the job to retry', () => {
      expect(
        buildNotificationNavigationRoute({
          type: 'generation_failed',
          jobType: 'initial_arc',
          devotionalId: 'd',
          jobId: 'j',
        }),
      ).toEqual({ pathname: '/generating', params: { jobId: 'j', devotionalId: 'd' } });
    });

    it('still routes a first-arc failure push that lost its ids, without inventing params', () => {
      expect(buildNotificationNavigationRoute({ type: 'generation_failed', jobType: 'initial_arc' })).toEqual({
        pathname: '/generating',
        params: {},
      });
      expect(
        buildNotificationNavigationRoute({ type: 'generation_failed', jobType: 'initial_arc', jobId: 7, devotionalId: '' }),
      ).toEqual({ pathname: '/generating', params: {} });
    });

    it('ignores a failure push for a job the generating screen does not own', () => {
      // An onboarding sample fails inline on the onboarding step; landing it
      // on /generating would retry the sample as the reader's series.
      expect(
        buildNotificationNavigationRoute({ type: 'generation_failed', jobType: 'onboarding', jobId: 'j', devotionalId: 'd' }),
      ).toBeNull();
      expect(
        buildNotificationNavigationRoute({ type: 'generation_failed', jobType: 'day', jobId: 'j' }),
      ).toBeNull();
      expect(buildNotificationNavigationRoute({ type: 'generation_failed', jobId: 'j' })).toBeNull();
    });

    it('still routes a ready push to reveal', () => {
      expect(
        buildNotificationNavigationRoute({ type: 'devotional_ready', devotionalId: 'd', dayNumber: 1 }),
      ).toMatchObject({ pathname: '/reveal', params: { devotionalId: 'd', dayNumber: '1' } });
    });

    it('H11 routes a live auto-trial job to generating', () => {
      const intent = {
        intentId: 'intent-1',
        status: 'submitted',
        jobId: 'job-auto',
        devotionalId: 'dev-auto',
      } as never;
      expect(
        buildNotificationNavigationRoute(
          { type: 'devotional_ready', devotionalId: 'dev-auto', jobId: 'job-auto', dayNumber: 1 },
          intent,
        ),
      ).toEqual({ pathname: '/generating', params: { jobId: 'job-auto', devotionalId: 'dev-auto' } });
      expect(
        buildNotificationNavigationRoute(
          { type: 'generation_failed', jobType: 'initial_arc', jobId: 'job-auto', devotionalId: 'dev-auto' },
          intent,
        ),
      ).toEqual({ pathname: '/generating', params: { jobId: 'job-auto', devotionalId: 'dev-auto' } });
    });

    // 2026-10-09 release audit sweep: a landed trial still diverted every ready
    // push to /generating, so a day 2 push showed "Begin Day 1" instead of that
    // day's reveal.
    it('opens the reveal for a later-day ready push once the trial series has landed', () => {
      const landed = {
        intentId: 'intent-1',
        status: 'landed',
        jobId: 'job-auto',
        devotionalId: 'dev-auto',
      } as never;
      expect(
        buildNotificationNavigationRoute(
          { type: 'devotional_ready', devotionalId: 'dev-auto', jobId: 'job-auto', dayNumber: 2 },
          landed,
        ),
      ).toMatchObject({ pathname: '/reveal', params: { devotionalId: 'dev-auto', dayNumber: '2' } });
    });

    // 2026-10-09 release audit sweep: the later-day reveal must not take the
    // day 1 push away from /generating, where the reader begins Day 1.
    it('still sends a day 1 ready push to generating once the trial series has landed', () => {
      const landed = {
        intentId: 'intent-1',
        status: 'landed',
        jobId: 'job-auto',
        devotionalId: 'dev-auto',
      } as never;
      expect(
        buildNotificationNavigationRoute(
          { type: 'devotional_ready', devotionalId: 'dev-auto', jobId: 'job-auto', dayNumber: 1 },
          landed,
        ),
      ).toEqual({ pathname: '/generating', params: { jobId: 'job-auto', devotionalId: 'dev-auto' } });
    });

    it('H11 keeps today routes when there is no intent or the intent is terminal', () => {
      expect(
        buildNotificationNavigationRoute({ type: 'generation_failed', jobType: 'initial_arc', jobId: 'j', devotionalId: 'd' }),
      ).toEqual({ pathname: '/generating', params: { jobId: 'j', devotionalId: 'd' } });
      expect(
        buildNotificationNavigationRoute(
          { type: 'generation_failed', jobType: 'initial_arc', jobId: 'job-auto', devotionalId: 'dev-auto' },
          { intentId: 'intent-1', status: 'completed', jobId: 'job-auto', devotionalId: 'dev-auto' } as never,
        ),
      ).toEqual({ pathname: '/generating', params: { jobId: 'job-auto', devotionalId: 'dev-auto' } });
    });
  });

  describe('shouldHydrateNotificationResponse', () => {
    it('keeps a tapped cold-start notification eligible even if it was delivered well before the user opened it', () => {
      expect(
        shouldHydrateNotificationResponse({
          notificationDateMs: 1_000,
          nowMs: 1_000 + 30 * 60_000,
        }),
      ).toBe(true);
    });

    it('ignores impossible future-dated notification responses', () => {
      expect(
        shouldHydrateNotificationResponse({
          notificationDateMs: 5_000,
          nowMs: 4_999,
        }),
      ).toBe(false);
    });
  });

  describe('shouldMarkNotificationNavigationReady', () => {
    it('treats the root welcome screen as navigation-ready once the root stack exists so cold-start notifications can replace it', () => {
      expect(
        shouldMarkNotificationNavigationReady({ pathname: '/', rootNavigationKey: 'root-key' }),
      ).toBe(true);
    });

    it('treats unresolved pathname values as not ready', () => {
      expect(
        shouldMarkNotificationNavigationReady({ pathname: '', rootNavigationKey: 'root-key' }),
      ).toBe(false);
    });

    it('waits for the root navigation container before declaring cold-start notification routing ready', () => {
      expect(
        shouldMarkNotificationNavigationReady({ pathname: '/', rootNavigationKey: undefined }),
      ).toBe(false);
    });
  });

  describe('getCompletedUserRedirectDisposition', () => {
    it('skips the completed-user home redirect when notification navigation is pending', () => {
      expect(
        getCompletedUserRedirectDisposition({
          hasPendingNotificationNavigation: true,
          hasSettledInitialNotificationHydration: false,
          startedAtMs: 1_000,
          nowMs: 1_100,
        }),
      ).toBe('skip');
    });

    it('waits briefly while initial notification hydration is still unresolved', () => {
      expect(
        getCompletedUserRedirectDisposition({
          hasPendingNotificationNavigation: false,
          hasSettledInitialNotificationHydration: false,
          startedAtMs: 1_000,
          nowMs: 1_500,
        }),
      ).toBe('wait');
    });

    it('redirects immediately once hydration settles and no notification route is pending', () => {
      expect(
        getCompletedUserRedirectDisposition({
          hasPendingNotificationNavigation: false,
          hasSettledInitialNotificationHydration: true,
          startedAtMs: 1_000,
          nowMs: 1_050,
        }),
      ).toBe('redirect');
    });

    it('redirects after the hydration wait window expires even if hydration never explicitly settles', () => {
      expect(
        getCompletedUserRedirectDisposition({
          hasPendingNotificationNavigation: false,
          hasSettledInitialNotificationHydration: false,
          startedAtMs: 1_000,
          nowMs: 5_100,
        }),
      ).toBe('redirect');
    });

    it('skips the home redirect while a cold-start deep link has another route focused', () => {
      expect(
        getCompletedUserRedirectDisposition({
          hasPendingNotificationNavigation: false,
          hasSettledInitialNotificationHydration: true,
          startedAtMs: 1_000,
          nowMs: 1_050,
          activePathname: '/paywall',
        }),
      ).toBe('skip');
    });

    it('still redirects when index itself is the focused route', () => {
      expect(
        getCompletedUserRedirectDisposition({
          hasPendingNotificationNavigation: false,
          hasSettledInitialNotificationHydration: true,
          startedAtMs: 1_000,
          nowMs: 1_050,
          activePathname: '/',
        }),
      ).toBe('redirect');
    });
  });

  describe('createNotificationNavigationCoordinator', () => {
    const devotionalReadyData = {
      type: 'devotional_ready',
      devotionalId: 'dev-1',
      dayNumber: 3,
      dayTitle: 'Hope',
      seriesTitle: 'Psalm Walk',
      totalDays: 7,
    };

    it('emits coordinator debug events when a notification is queued then flushed', () => {
      const replace = jest.fn();
      const onEvent = jest.fn();
      const coordinator = createNotificationNavigationCoordinator({ replace, onEvent });

      coordinator.queueFromData(devotionalReadyData, 'notif-1');
      coordinator.setNavigationReady(true);

      expect(onEvent.mock.calls).toEqual([
        [
          expect.objectContaining({
            type: 'queued',
            notificationKey: 'notif-1',
            route: expect.objectContaining({ pathname: '/reveal' }),
          }),
        ],
        [
          expect.objectContaining({
            type: 'flush_skipped_not_ready',
            notificationKey: 'notif-1',
            route: expect.objectContaining({ pathname: '/reveal' }),
          }),
        ],
        [
          expect.objectContaining({
            type: 'navigation_ready_changed',
            ready: true,
          }),
        ],
        [
          expect.objectContaining({
            type: 'flushed',
            notificationKey: 'notif-1',
            route: expect.objectContaining({ pathname: '/reveal' }),
          }),
        ],
      ]);
    });

    it('queues a cold-start devotional notification until navigation is ready', () => {
      const replace = jest.fn();
      const coordinator = createNotificationNavigationCoordinator({ replace });

      coordinator.queueFromData(devotionalReadyData);
      expect(replace).not.toHaveBeenCalled();

      coordinator.setNavigationReady(true);

      expect(replace).toHaveBeenCalledWith({
        pathname: '/reveal',
        params: {
          devotionalId: 'dev-1',
          dayNumber: '3',
          dayTitle: 'Hope',
          seriesTitle: 'Psalm Walk',
          totalDays: '7',
        },
      });
    });

    it('queues a cold-start local midday check-in notification until navigation is ready', () => {
      const replace = jest.fn();
      const coordinator = createNotificationNavigationCoordinator({ replace });

      coordinator.queueFromData({ type: 'midday-checkin' });
      expect(replace).not.toHaveBeenCalled();

      coordinator.setNavigationReady(true);

      expect(replace).toHaveBeenCalledWith({
        pathname: '/life-update',
      });
    });

    it('navigates immediately when navigation is already ready', () => {
      const replace = jest.fn();
      const coordinator = createNotificationNavigationCoordinator({ replace });

      coordinator.setNavigationReady(true);
      coordinator.queueFromData(devotionalReadyData);

      expect(replace).toHaveBeenCalledTimes(1);
    });

    it('keeps notification navigation marked active briefly after flushing so startup redirects do not stomp it', () => {
      const replace = jest.fn();
      const coordinator = createNotificationNavigationCoordinator({ replace, recentNavigationWindowMs: 5000 });
      const nowSpy = jest.spyOn(Date, 'now');

      nowSpy.mockReturnValue(1_000);
      coordinator.queueFromData(devotionalReadyData, 'notif-1');
      coordinator.setNavigationReady(true);

      expect(coordinator.hasPendingRoute()).toBe(true);

      nowSpy.mockReturnValue(5_999);
      expect(coordinator.hasPendingRoute()).toBe(true);

      nowSpy.mockReturnValue(6_001);
      expect(coordinator.hasPendingRoute()).toBe(false);

      nowSpy.mockRestore();
    });

    it('deduplicates the same notification key across cold-start and warm handling', () => {
      const replace = jest.fn();
      const onEvent = jest.fn();
      const coordinator = createNotificationNavigationCoordinator({ replace, onEvent });

      coordinator.queueFromData(devotionalReadyData, 'notif-1');
      coordinator.setNavigationReady(true);
      coordinator.queueFromData(devotionalReadyData, 'notif-1');

      expect(replace).toHaveBeenCalledTimes(1);
      expect(onEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'ignored_duplicate',
          notificationKey: 'notif-1',
        }),
      );
    });

    it('H11 passes readAutoTrialIntent into the route builder', () => {
      const replace = jest.fn();
      const coordinator = createNotificationNavigationCoordinator({
        replace,
        readAutoTrialIntent: () => ({
          intentId: 'intent-1',
          status: 'submitted',
          jobId: 'job-auto',
          devotionalId: 'dev-auto',
        } as never),
      });
      coordinator.setNavigationReady(true);
      coordinator.queueFromData({
        type: 'generation_failed',
        jobType: 'initial_arc',
        jobId: 'job-auto',
        devotionalId: 'dev-auto',
      });
      expect(replace).toHaveBeenCalledWith({
        pathname: '/generating',
        params: { jobId: 'job-auto', devotionalId: 'dev-auto' },
      });
    });
  });
});

describe('shouldProceedWithPushRegistration (NET-15)', () => {
  it('never requests permission from background registration', () => {
    expect(shouldProceedWithPushRegistration({ existingStatus: 'undetermined' })).toEqual({ proceed: false, request: false });
    expect(shouldProceedWithPushRegistration({ existingStatus: 'denied' })).toEqual({ proceed: false, request: false });
    expect(shouldProceedWithPushRegistration({ existingStatus: 'granted' })).toEqual({ proceed: true, request: false });
  });
});

describe('shouldPostPushRegistration (NET-15)', () => {
  it('session dedupe', () => {
    expect(shouldPostPushRegistration({ alreadyRegisteredThisSession: true })).toBe(false);
    expect(shouldPostPushRegistration({ alreadyRegisteredThisSession: false })).toBe(true);
  });
});

describe('notificationResponseKey', () => {
  const actReminder = (date: number, dayNumber: number) => ({
    notification: {
      date,
      request: {
        identifier: 'unfold-act-reminder',
        content: { data: { type: 'act_reminder', devotionalId: 'devotional-1', dayNumber } },
      },
    },
  });

  it('opens the next delivery of a reminder that reuses its identifier', () => {
    const replace = jest.fn();
    const coordinator = createNotificationNavigationCoordinator({ replace });
    coordinator.setNavigationReady(true);

    for (const response of [actReminder(1_760_000_000_000, 3), actReminder(1_760_086_400_000, 4)]) {
      coordinator.queueFromData(response.notification.request.content.data, notificationResponseKey(response));
    }

    expect(replace.mock.calls.map(([route]) => route.params?.dayNumber)).toEqual(['3', '4']);
  });

  it('opens one delivery once when the launch response is reported twice', () => {
    const replace = jest.fn();
    const coordinator = createNotificationNavigationCoordinator({ replace });
    coordinator.setNavigationReady(true);
    const response = actReminder(1_760_000_000_000, 3);

    coordinator.queueFromData(response.notification.request.content.data, notificationResponseKey(response));
    coordinator.queueFromData(response.notification.request.content.data, notificationResponseKey(response));

    expect(replace).toHaveBeenCalledTimes(1);
  });

  it('falls back to the identifier when a response has no delivery date', () => {
    expect(notificationResponseKey({ notification: { request: { identifier: 'unfold-act-later' } } })).toBe('unfold-act-later');
    expect(notificationResponseKey(null)).toBeUndefined();
  });
});
