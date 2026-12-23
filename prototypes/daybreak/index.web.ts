import { registerRootComponent } from 'expo';
import { LoadSkiaWeb } from '@shopify/react-native-skia/lib/module/web';

void LoadSkiaWeb({ locateFile: (f: string) => `/${f}` }).then(() => registerRootComponent((require('./App') as typeof import('./App')).default));
