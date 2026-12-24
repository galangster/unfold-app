import { ScreenChange } from '@/constants/animations';
import { View } from 'react-native';
import { Stack } from 'expo-router';
import { DevotionalReturnBar } from '@/components/bible/DevotionalReturnBar';
import { QaMethodReadingReturnBar } from '@/components/bible/QaMethodReadingReturnBar';
import { useQaMethodReadingReturn } from '@/lib/qa-method-reading-return';

export function BibleTabReturnBars() {
  const qaReturn = useQaMethodReadingReturn();
  return qaReturn ? <QaMethodReadingReturnBar /> : <DevotionalReturnBar />;
}

export default function BibleLayout() {
  return (
    <View style={{ flex: 1 }}>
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
      <BibleTabReturnBars />
    </View>
  );
}
