import { LayoutAnimation, Platform, UIManager } from 'react-native';
import { Duration } from '@/constants/animations';

let hasEnabledAndroidLayoutAnimation = false;

function enableLayoutAnimationIfNeeded() {
  if (Platform.OS !== 'android' || hasEnabledAndroidLayoutAnimation) return;
  UIManager.setLayoutAnimationEnabledExperimental?.(true);
  hasEnabledAndroidLayoutAnimation = true;
}

export function animateCardDismiss() {
  enableLayoutAnimationIfNeeded();
  LayoutAnimation.configureNext({
    duration: Duration.normal,
    create: {
      type: LayoutAnimation.Types.easeInEaseOut,
      property: LayoutAnimation.Properties.opacity,
    },
    update: {
      type: LayoutAnimation.Types.easeInEaseOut,
    },
    delete: {
      type: LayoutAnimation.Types.easeInEaseOut,
      property: LayoutAnimation.Properties.opacity,
    },
  });
}
