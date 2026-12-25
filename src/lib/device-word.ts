import { Platform } from 'react-native';

/** What the reader calls the thing in their hand, as in "Saved on this phone". */
export const DEVICE_WORD = Platform.OS === 'ios' && Platform.isPad ? 'iPad' : 'phone';
