import { useFonts } from 'expo-font';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Daybreak } from './src/Daybreak';
import { FILES } from './src/type';

export default function App() {
  const [ready] = useFonts(FILES);
  if (!ready) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider><Daybreak /></SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
