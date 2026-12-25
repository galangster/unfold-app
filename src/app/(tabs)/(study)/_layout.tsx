import { ScreenChange } from '@/constants/animations';
import { ROAD_SHEET } from '@/lib/day-road';
import { Stack } from 'expo-router';

/**
 * Study stack. Holds the current series arc, the library, a past series'
 * arc, and a host-local reader so a Devotional day-tap never leaves this tab.
 * Child reader sheets reuse the Today screens via thin aliases.
 */
export default function StudyLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: 'transparent' },
        ...ScreenChange.push,
      }}
    >
      <Stack.Screen name="index" options={ScreenChange.fade} />
      <Stack.Screen name="past-devotionals" options={{ animation: 'ios_from_right', gestureEnabled: true, fullScreenGestureEnabled: false }} />
      <Stack.Screen name="your-sky" options={{ animation: 'ios_from_right', gestureEnabled: true, fullScreenGestureEnabled: false }} />
      <Stack.Screen name="series-detail" options={({ route }) => ({ animation: route.params && 'shelfOpening' in route.params ? 'none' : 'ios_from_right', gestureEnabled: true, fullScreenGestureEnabled: true })} />
      <Stack.Screen name="reading" options={({ route }) => ({ animation: route.params && 'bookOpening' in route.params ? 'none' : 'ios_from_right', gestureEnabled: true, fullScreenGestureEnabled: true, gestureResponseDistance: { end: 24 } })} />
      <Stack.Screen name="journal" options={{ animation: 'ios_from_right', gestureEnabled: true, fullScreenGestureEnabled: true }} />
      <Stack.Screen name="journal-detail" options={{ animation: 'ios_from_right', gestureEnabled: true, fullScreenGestureEnabled: true }} />
      <Stack.Screen name="my-content" options={{ animation: 'ios_from_right', gestureEnabled: true, fullScreenGestureEnabled: true }} />
      <Stack.Screen
        name="day-menu"
        options={{
          presentation: 'formSheet',
          sheetAllowedDetents: [ROAD_SHEET],
          sheetGrabberVisible: true,
          sheetCornerRadius: 24,
          headerShown: false,
        }}
      />
    </Stack>
  );
}
