import { Platform } from 'react-native';
import type { PremiumAccessPolicy } from '@/lib/premium-access-policy';

/** Gifts are bought and claimed through the App Store. */
export const canGift = Platform.OS === 'ios';

/** Whether Settings has a Premium group, and so whether a door may lead to it. */
export function hasPremiumGroup(policy: PremiumAccessPolicy): boolean {
  return policy === 'granted' || canGift;
}
