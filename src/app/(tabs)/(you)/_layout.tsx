import { ScreenChange } from '@/constants/animations';
import { Stack } from 'expo-router';

export default function YouLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: 'transparent' },
        ...ScreenChange.push,
      }}
    >
      <Stack.Screen name="index" options={ScreenChange.fade} />
      <Stack.Screen name="settings" options={{ animation: 'ios_from_right', gestureEnabled: true }} />
      <Stack.Screen name="bible-translations" options={{ animation: 'ios_from_right', gestureEnabled: true }} />
      <Stack.Screen name="announce" options={{ animation: 'ios_from_right', gestureEnabled: true }} />
      <Stack.Screen name="gifts" options={{ animation: 'ios_from_right', gestureEnabled: true }} />
      <Stack.Screen name="past-devotionals" options={{ animation: 'ios_from_right', gestureEnabled: true }} />
      <Stack.Screen name="your-sky" options={{ animation: 'ios_from_right', gestureEnabled: true }} />
      <Stack.Screen name="my-content" options={{ animation: 'ios_from_right', gestureEnabled: true }} />
      <Stack.Screen name="checkin-schedule" options={{ animation: 'ios_from_right', gestureEnabled: true }} />
      <Stack.Screen name="series-detail" options={({ route }) => ({ animation: route.params && 'shelfOpening' in route.params ? 'none' : 'ios_from_right', gestureEnabled: true })} />
    </Stack>
  );
}
