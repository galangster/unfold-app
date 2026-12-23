import { useFonts } from 'expo-font';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Daybreak } from './src/Daybreak';
import { F } from './src/theme';

export default function App() {
  const [ready] = useFonts({
    [F.title]: require('./assets/fonts/PPEditorialNew-Light.otf'),
    [F.read]: require('./assets/fonts/SourceSerifPro_400Regular.ttf'),
    [F.ui]: require('./assets/fonts/Inter_400Regular.ttf'),
    [F.uiMedium]: require('./assets/fonts/Inter_500Medium.ttf'),
    [F.uiBold]: require('./assets/fonts/Inter_600SemiBold.ttf'),
  });
  if (!ready) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider><Daybreak /></SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
