/** What a tap on a notification from the owner opens: the App Store for a version this phone lacks, else Today. */
import { AppState, Linking } from 'react-native';
import { router } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { setNotificationNavigationReady, setupNotificationListeners } from '../push-notifications';

const mockListeners: ((response: unknown) => void)[] = [];
const mockApplication: { nativeApplicationVersion: string | null } = { nativeApplicationVersion: '1.1.34' };

jest.mock('expo-application', () => ({
  get nativeApplicationVersion() { return mockApplication.nativeApplicationVersion; },
}));
jest.mock('expo-notifications', () => ({
  __esModule: true,
  setNotificationHandler: jest.fn(),
  addNotificationResponseReceivedListener: jest.fn((listener: (response: unknown) => void) => {
    mockListeners.push(listener);
    return { remove: jest.fn() };
  }),
  getLastNotificationResponseAsync: jest.fn(async () => null),
  clearLastNotificationResponseAsync: jest.fn(async () => undefined),
  setNotificationCategoryAsync: jest.fn(async () => undefined),
  setNotificationChannelAsync: jest.fn(async () => undefined),
  AndroidImportance: { MAX: 5, HIGH: 4, DEFAULT: 3, LOW: 2 },
}));
jest.mock('expo-device', () => ({ isDevice: false }));
jest.mock('expo-constants', () => ({ expoConfig: { extra: {} } }));
jest.mock('expo-router', () => ({ router: { replace: jest.fn() } }));
jest.mock('expo-file-system/legacy', () => ({ documentDirectory: 'file:///d/', cacheDirectory: 'file:///c/' }));
jest.mock('@/lib/trial-notification', () => ({ readTrialCheckInSkipDate: jest.fn(() => null) }));
jest.mock('@/lib/auto-trial-intent', () => ({ readAutoTrialIntent: () => null }));
jest.mock('../paywall-diagnostics', () => ({ clearPaywallDiagnosticsFile: jest.fn(async () => undefined) }));
jest.mock('../mmkv-storage', () => ({
  getDeviceId: () => 'install-a',
  mmkvStorage: { getItem: () => null, setItem: jest.fn(), removeItem: jest.fn() },
}));
jest.mock('../api-config', () => ({ PRIMARY_BACKEND_URL: 'https://example.invalid', getAuthHeaders: jest.fn(async () => ({})) }));
jest.mock('../store', () => ({ useUnfoldStore: { getState: () => ({ devotionals: [] }) } }));
jest.mock('../logger', () => ({ logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() } }));
jest.mock('../analytics', () => ({ logEvent: jest.fn() }));

const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
let comeBack: (state: 'active') => void;
jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, listener) => {
  comeBack = listener as typeof comeBack;
  return { remove: jest.fn() } as never;
});
const lastResponse = Notifications.getLastNotificationResponseAsync as jest.Mock;
const clearResponse = Notifications.clearLastNotificationResponseAsync as jest.Mock;
const settle = () => new Promise((resolve) => setImmediate(resolve));

let date = Date.now() - 60_000;
const response = (data: object) => ({
  actionIdentifier: 'default',
  notification: { date: date += 1, request: { identifier: 'remote', content: { data: { type: 'announcement', ...data } } } },
});
const tap = (given: unknown) => mockListeners[mockListeners.length - 1](given);

let cleanup: () => void;
beforeEach(() => {
  jest.clearAllMocks();
  mockApplication.nativeApplicationVersion = '1.1.34';
  cleanup = setupNotificationListeners();
  setNotificationNavigationReady(true);
});
afterEach(() => cleanup());

it('opens the App Store when the phone is behind the announced version', () => {
  tap(response({ kind: 'app_update', version: '1.1.40' }));
  expect(openURL).toHaveBeenCalledWith('https://apps.apple.com/app/id6760814444');
  expect(router.replace).not.toHaveBeenCalled();
  expect(clearResponse).toHaveBeenCalledTimes(1);
});

it('opens Today when the phone already has it', () => {
  mockApplication.nativeApplicationVersion = '1.1.40';
  tap(response({ kind: 'app_update', version: '1.1.40' }));
  expect(openURL).not.toHaveBeenCalled();
  expect(router.replace).toHaveBeenCalledWith({ pathname: '/(tabs)/(today)' });
});

it('opens Today for news', () => {
  tap(response({ kind: 'news' }));
  expect(openURL).not.toHaveBeenCalled();
  expect(router.replace).toHaveBeenCalledWith({ pathname: '/(tabs)/(today)' });
});

it('opens the App Store once when the same tap is reported again on the way back in', async () => {
  const given = response({ kind: 'app_update', version: '1.1.40' });
  await settle();
  tap(given);
  lastResponse.mockResolvedValueOnce(given);
  comeBack('active');
  await settle();
  expect(openURL).toHaveBeenCalledTimes(1);

  tap(response({ kind: 'app_update', version: '1.1.40' }));
  expect(openURL).toHaveBeenCalledTimes(2);
});

it('opens the App Store when the tap is what started the app', async () => {
  cleanup();
  lastResponse.mockResolvedValueOnce(response({ kind: 'app_update', version: '1.2' }));
  cleanup = setupNotificationListeners();
  await settle();
  expect(openURL).toHaveBeenCalledTimes(1);
});

it.each([
  ['no tap started the app', async () => null],
  ['the phone cannot tell', async () => { throw new Error('unavailable'); }],
])('lets the launch go on when %s', async (_case, answer) => {
  let push!: typeof import('../push-notifications');
  let notifications!: typeof Notifications;
  jest.isolateModules(() => {
    notifications = require('expo-notifications');
    push = require('../push-notifications');
  });
  (notifications.getLastNotificationResponseAsync as jest.Mock).mockImplementation(answer);
  const goOn = jest.fn(() => push.hasSettledInitialNotificationHydration());
  void push.initialNotificationHydration.then(goOn);
  await settle();
  expect(goOn).not.toHaveBeenCalled();

  const stop = push.setupNotificationListeners();
  await settle();
  stop();
  expect(goOn).toHaveReturnedWith(true);
});
