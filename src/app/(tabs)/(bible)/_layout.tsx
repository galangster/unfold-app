import { ScreenChange } from '@/constants/animations';
import { Stack } from 'expo-router';

export default function BibleLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: 'transparent' },
        ...ScreenChange.push,
      }}
    >
      <Stack.Screen name="index" options={ScreenChange.fade} />
      {/* A swipe across the page turns to the last chapter, so only the edge goes back. */}
      <Stack.Screen name="reader" options={{ ...ScreenChange.page, gestureEnabled: true, fullScreenGestureEnabled: false }} />
      <Stack.Screen name="search" options={{ animation: 'ios_from_right', gestureEnabled: true, fullScreenGestureEnabled: true }} />
    </Stack>
  );
}
