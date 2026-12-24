import type { ComponentPropsWithRef } from 'react';
import Animated from 'react-native-reanimated';
import { nativeBreaks, useAppCap, useLineBreaks, type WrapProps } from './AppText';

type Props = Omit<ComponentPropsWithRef<typeof Animated.Text>, keyof WrapProps> & WrapProps;

export function AnimatedText(props: Props) {
  return <Animated.Text {...nativeBreaks} {...props} maxFontSizeMultiplier={useAppCap(props.maxFontSizeMultiplier as number | null | undefined)} {...useLineBreaks(props)} />;
}
