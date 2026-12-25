/** The real router: what a screen over the tabs leaves behind once it opens a page inside them. */
import { act } from '@testing-library/react-native';
import { Text } from 'react-native';
import { router, Stack, Tabs } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { atItsStart } from '@/lib/visible-tabs';
import { useCrossTabBack } from '../useCrossTabBack';
import { useOneSetOfTabs } from '../useOneSetOfTabs';

// What the router loads that Jest cannot: pictures and native parts.
jest.mock('expo-router/assets/react-navigation/elements/back-icon.png', () => 1);
jest.mock('expo-router/assets/react-navigation/elements/clear-icon.png', () => 1);
jest.mock('expo-router/assets/react-navigation/elements/close-icon.png', () => 1);
jest.mock('expo-router/assets/react-navigation/elements/search-icon.png', () => 1);
jest.mock('expo-router/assets/react-navigation/elements/back-icon-mask.png', () => 1);
jest.mock('standard-navigation', () => ({}));
jest.mock('expo-glass-effect', () => ({ isLiquidGlassAvailable: () => false, GlassView: 'View' }));
jest.mock('expo', () => ({ requireOptionalNativeModule: () => null, requireNativeModule: () => ({}), requireNativeView: () => 'View', isRunningInExpoGo: () => false }));
jest.mock('expo-modules-core', () => ({ requireOptionalNativeModule: () => null, requireNativeModule: () => ({}), requireNativeViewManager: () => 'View', EventEmitter: class {}, NativeModule: class {}, Platform: { OS: 'ios' } }));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: {} }, ExecutionEnvironment: {} }));
jest.mock('expo-linking', () => ({ createURL: (path: string) => path, addEventListener: () => ({ remove: () => undefined }), getInitialURL: async () => null, getLinkingURL: () => null }));
jest.mock('@/lib/sentry', () => ({ addAppBreadcrumb: jest.fn() }));
jest.mock('@/lib/haptics', () => ({ Touch: { tap: jest.fn() } }));

const page = (name: string) => function Page() { return <Text>{name}</Text>; };
function TabLayout() {
  useOneSetOfTabs();
  return <Tabs screenOptions={{ headerShown: false }} />;
}
function PastSeries() {
  useCrossTabBack();
  return <Text>past series</Text>;
}
const app = {
  _layout: () => <Stack screenOptions={{ headerShown: false }} />,
  reveal: page('reveal'),
  '(tabs)/_layout': TabLayout,
  '(tabs)/(today)/_layout': () => <Stack />,
  '(tabs)/(today)/index': page('today'),
  '(tabs)/(today)/reading': page('reading'),
  '(tabs)/(study)/_layout': () => <Stack />,
  '(tabs)/(study)/study': page('study'),
  '(tabs)/(you)/_layout': () => <Stack />,
  '(tabs)/(you)/you': page('you'),
  '(tabs)/(you)/past-devotionals': PastSeries,
};

const go = (step: () => void) => act(() => { step(); jest.advanceTimersByTime(100); });

beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => { jest.useRealTimers(); });

it.each([
  ['from Today', []],
  ['with a page of another tab still open in the covered set', ['/(tabs)/(you)/past-devotionals?from=study', '/(tabs)/(today)']],
])('keeps the reading and one set of tabs %s', (_from, visits) => {
  const screen = renderRouter(app, { initialUrl: '/' });
  for (const href of visits) go(() => router.navigate(href as never));
  go(() => router.push('/reveal' as never));
  go(() => router.replace('/(tabs)/(today)/reading' as never));
  const sets = () => screen.getRouterState()?.routes[0].state?.routes.map((route) => route.name);
  expect(sets()).toEqual(['(tabs)', '(tabs)']);

  act(() => { jest.advanceTimersByTime(2000); });
  expect(sets()).toEqual(['(tabs)']);
  expect(screen.getPathname()).toBe('/reading');
});

it.each([
  ['the first time', []],
  ['after Settings opened from the Bible, before You ever had a first page', ['/(tabs)/(you)/settings?from=bible', '/(tabs)/(today)']],
  ['with old pages between two first pages', ['/(tabs)/(you)', '/(tabs)/(you)/settings', '/(tabs)/(today)', '/(tabs)/(you)?from=journal']],
])('opens You from the lamp at its first page, with nothing under it, %s', (_when, visits) => {
  let lamp: { navigate: (name: string, params: object) => void };
  const screen = renderRouter({
    _layout: () => <Tabs screenOptions={{ headerShown: false }} tabBar={({ navigation }) => { lamp = navigation as never; return null; }} />,
    '(today)/_layout': () => <Stack />,
    '(today)/index': page('today'),
    '(you)/_layout': () => <Stack />,
    '(you)/index': page('you'),
    '(you)/settings': page('settings'),
  }, { initialUrl: '/(today)' });
  const you = () => screen.getRouterState()?.routes[0].state?.routes.find((route) => route.name === '(you)')?.state?.routes
    .map((route) => [route.name, (route.params as { from?: string } | undefined)?.from]);
  for (const href of visits) go(() => router.push(href.replace('/(tabs)', '') as never));
  for (let time = 0; time < 2; time += 1) {
    go(() => lamp.navigate('(you)', atItsStart()));
    expect(you()).toEqual([['index', undefined]]);
    go(() => router.push('/(you)/settings' as never));
  }
  go(() => router.push('/(you)?from=home' as never));
  expect(you()?.at(-1)).toEqual(['index', 'home']);
});
