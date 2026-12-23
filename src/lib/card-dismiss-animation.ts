import { Platform, UIManager } from 'react-native';
import { easeLayout } from '@/lib/ease-layout';

let hasEnabledAndroidLayoutAnimation = false;

function enableLayoutAnimationIfNeeded() {
  if (Platform.OS !== 'android' || hasEnabledAndroidLayoutAnimation) return;
  UIManager.setLayoutAnimationEnabledExperimental?.(true);
  hasEnabledAndroidLayoutAnimation = true;
}

export function animateCardDismiss() {
  enableLayoutAnimationIfNeeded();
  easeLayout(false);
}
