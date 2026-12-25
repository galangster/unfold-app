import { JournalGate } from '@/components/journal/JournalGate';
import { ScreenChange } from '@/constants/animations';
import { Stack } from 'expo-router';

export default function JournalLayout() {
  return (
    <JournalGate>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: 'transparent' },
          ...ScreenChange.push,
        }}
      >
        <Stack.Screen name="index" options={ScreenChange.fade} />
        <Stack.Screen name="entry" options={{ animation: 'ios_from_right', gestureEnabled: true, fullScreenGestureEnabled: true }} />
        <Stack.Screen name="journal-detail" options={{ animation: 'ios_from_right', gestureEnabled: true, fullScreenGestureEnabled: true }} />
        <Stack.Screen name="note-detail" options={{ animation: 'ios_from_right', gestureEnabled: true, fullScreenGestureEnabled: true }} />
        <Stack.Screen name="calendar" options={{ animation: 'ios_from_right', gestureEnabled: true, fullScreenGestureEnabled: true }} />
        <Stack.Screen name="prayers" options={{ animation: 'ios_from_right', gestureEnabled: true, fullScreenGestureEnabled: false }} />
        <Stack.Screen name="recently-deleted" options={{ animation: 'ios_from_right', gestureEnabled: true, fullScreenGestureEnabled: true }} />
      </Stack>
    </JournalGate>
  );
}
