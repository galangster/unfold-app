import { Platform } from 'react-native';

/** Gifts are bought and claimed through the App Store. */
export const canGift = Platform.OS === 'ios';
