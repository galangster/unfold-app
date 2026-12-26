jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('@react-native-community/netinfo', () => require('@react-native-community/netinfo/jest/netinfo-mock'));
jest.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK: 'AFTER_FIRST_UNLOCK',
  getItem: jest.fn(() => null),
  setItem: jest.fn(),
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

// Native-only visual primitives render as the plain View under Jest. Tests
// that need to inspect their props can still override these with a local
// jest.mock.
jest.mock('expo-linear-gradient', () => ({ LinearGradient: require('react-native').View }));
jest.mock('expo-blur', () => ({ BlurView: require('react-native').View }));
jest.mock('@react-native-masked-view/masked-view', () => {
  const View = require('react-native').View;
  return { __esModule: true, default: View, MaskedView: View };
});

// Shared controls play press feedback, so most screens reach this module.
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  selectionAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy', Soft: 'soft' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

// Written touches need the phone. Without them the ones above stand in, as on Android.
jest.mock('./src/lib/unfold-touch', () => ({ unfoldTouch: null }));

jest.mock('expo-background-fetch', () => ({
  BackgroundFetchResult: { NewData: 2, NoData: 1, Failed: 3 },
  registerTaskAsync: jest.fn(async () => undefined),
  unregisterTaskAsync: jest.fn(async () => undefined),
  getStatusAsync: jest.fn(async () => 3),
}));

jest.mock('expo-task-manager', () => ({
  defineTask: jest.fn(),
  isTaskDefined: jest.fn(() => true),
  isTaskRegisteredAsync: jest.fn(async () => false),
}));

jest.mock('expo-notifications', () => require('./jest.expo-notifications-mock'));

jest.mock('expo-audio', () => ({
  PermissionStatus: { GRANTED: 'granted', DENIED: 'denied', UNDETERMINED: 'undetermined' },
  createAudioPlayer: jest.fn(() => ({
    play: jest.fn(),
    pause: jest.fn(),
    remove: jest.fn(),
    replace: jest.fn(),
    seekTo: jest.fn(),
    addListener: jest.fn(() => ({ remove: jest.fn() })),
  })),
  setAudioModeAsync: jest.fn(async () => undefined),
  addAudioInterruptionListener: jest.fn(() => ({ remove: jest.fn() })),
  requestRecordingPermissionsAsync: jest.fn(async () => ({ granted: true })),
  useAudioPlayer: jest.fn(() => ({
    replace: jest.fn(),
    pause: jest.fn(),
    play: jest.fn(),
    seekTo: jest.fn(),
  })),
  useAudioPlayerStatus: jest.fn(() => ({ playing: false, didJustFinish: false })),
  useAudioRecorder: jest.fn(() => ({
    uri: null,
    isRecording: false,
    prepareToRecordAsync: jest.fn(async () => undefined),
    record: jest.fn(),
    stop: jest.fn(async () => undefined),
    getStatus: jest.fn(() => ({ durationMillis: 0 })),
  })),
  useAudioRecorderState: jest.fn(() => ({ isRecording: false })),
  RecordingPresets: { HIGH_QUALITY: {} },
}));

// Press feedback is a visual layer over TouchableOpacity. Suites that mock only
// part of Reanimated render the plain touchable; PressScale.test.tsx covers the
// real one.
jest.mock('@/components/ui/PressScale', () => {
  const { TouchableOpacity } = require('react-native');
  return { PressScale: TouchableOpacity };
});

// Light is decoration: VoiceOver never sees it and no state depends on it. Many
// tests replace react-native-reanimated with only the parts their own screen
// uses, so the light is left out here. Its own tests in components/light load
// the real pieces with jest.requireActual.
for (const piece of [
  'Breathing', 'Caught', 'ChatThread', 'FirstDaysRoad', 'FirstLight', 'Flood', 'FocusLight', 'HeldLight', 'DaySky', 'DayFinish', 'DayLand', 'DayRoad', 'Kindled', 'NightSky', 'PrayerMark', 'PrayerWallLight', 'TimeLeft', 'ReadingStar', 'LightOver', 'LightPass',
  'HourSky', 'LitProgress', 'LitRing', 'LitRule', 'MarginThread', 'RisingSun', 'MarkGlow', 'PageLight', 'RimLight', 'Sheen', 'SeriesPicture', 'SeriesPlate', 'SheetLight', 'SkyPicture', 'SoundBars', 'SoundRings', 'StarTouch', 'StreakSky', 'SunMark', 'TimeRing', 'TravelingLine', 'Unfolding', 'VerseLights', 'WeekThread',
]) {
  jest.doMock(`@/components/light/${piece}`, () => ({ [piece]: () => null }));
}
jest.doMock('@/components/light/TouchLight', () => ({
  TouchLight: () => null,
  useTouchLight: () => ({ answers: true, state: {}, touch: { onPressIn: () => {}, onPressOut: () => {} } }),
}));
jest.doMock('@/components/light/LightFigure', () => ({ LightFigure: () => null }));
jest.doMock('@/components/light/MoonGlow', () => ({ MoonGlow: ({ children }) => children }));
jest.doMock('@/components/light/DimsAway', () => ({ DimsAway: ({ children }) => children }));
jest.doMock('@/components/light/InkStroke', () => ({
  INK_DRIES: 0,
  InkStroke: ({ style, children }) => require('react').createElement(require('react-native').View, { style }, children),
}));
// Marks that show a state keep a view the tests can find.
for (const [piece, isOn, testID] of [
  ['ChosenCheck', (props) => props.chosen, 'chosen-mark'],
  ['RadioMark', (props) => props.selected, 'chosen-mark'],
  ['EmberDots', () => true, 'working-mark'],
]) {
  jest.doMock(`@/components/light/${piece}`, () => ({
    [piece]: (props) => (isOn(props) ? require('react').createElement(require('react-native').View, { testID }) : null),
  }));
}
// How far a page has been read or a reading heard, for the ring of the lamp.
jest.doMock('@/lib/lamp-read', () => ({ lampRead: { value: 0 }, lampHeard: { value: 0 }, useLampRead: () => {}, useLampHeard: () => {} }));
// There is no graphics chip here to make a land for.
jest.doMock('@/components/light/land-shaders', () => ({ landEffect: jest.fn(() => ({})) }));
// The land a new series is made in, with the light always where it was asked to be.
jest.doMock('@/components/light/PathLand', () => ({ PathLand: () => null }));
jest.doMock('@/components/light/usePathLand', () => ({
  giveLasts: () => 0,
  usePathLand: ({ goals }) => ({
    now: { value: { at: goals } }, seconds: { value: 0 }, uniforms: { value: {} }, carry: () => {}, letGo: () => {}, ring: () => {}, give: () => {},
  }),
}));
// A breath to follow. Its clock needs all of Reanimated.
jest.doMock('@/components/light/BreathRing', () => ({ BreathRing: () => null }));
jest.doMock('@/components/light/useBreath', () => ({
  useBreath: () => ({ breath: { value: 0 }, on: { value: 0 }, seconds: { value: 0 }, words: { value: 1 } }),
}));
// Words that arrive or climb are plain words.
jest.doMock('@/components/light/Unveil', () => ({
  Unveil: ({ text, style, containerStyle, maxFontSizeMultiplier, testID }) => require('react').createElement(
    require('@/components/ui/AppText').AppText,
    { accessibilityRole: 'header', style: [style, containerStyle], maxFontSizeMultiplier, testID },
    text,
  ),
}));
jest.doMock('@/components/light/LightWords', () => ({
  LightWords: ({ text, style, header, onArrive, testID }) => {
    // Its words are there at once.
    require('react').useEffect(() => { onArrive?.(); }, [text]);
    return require('react').createElement(require('@/components/ui/AppText').AppText, { accessibilityRole: header ? 'header' : 'text', style, testID }, text);
  },
}));
jest.doMock('@/components/light/RollingNumber', () => ({
  RollingNumber: ({ value, ...rest }) => require('react').createElement(require('@/components/ui/AppText').AppText, rest, value),
}));

// No test may reach a live server. A test that needs an answer mocks fetch itself.
global.fetch = () => Promise.reject(new Error('Tests have no network. Mock fetch in this test.'));
