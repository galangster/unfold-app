import { useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Platform, type StyleProp, type ViewStyle } from 'react-native';
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { GlassSurface } from '@/components/ui/GlassSurface';
import { Corner } from '@/constants/radius';
import { useTheme } from '@/lib/theme';

interface GlassProps {
  children: ReactNode;
  radius?: number;
  /** It answers a finger with iOS's own shimmer. For controls only. */
  interactive?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const hasGlass = isLiquidGlassAvailable() && isGlassEffectAPIAvailable();

/**
 * iOS's own glass, for controls that float over content: a bar, a round
 * button, a player. Never behind Scripture or long text.
 *
 * Before iOS 26, on Android, and when the reader asks for less transparency, it
 * is the app's frosted surface.
 */
export function Glass({ children, radius = Corner.cardLead, interactive = false, style, testID }: GlassProps) {
  const { isDark } = useTheme();
  const solid = useReduceTransparency();
  if (!hasGlass || solid) return <GlassSurface radius={radius} style={style} testID={testID}>{children}</GlassSurface>;
  return (
    <GlassView
      testID={testID}
      glassEffectStyle="regular"
      colorScheme={isDark ? 'dark' : 'light'}
      isInteractive={interactive}
      style={[{ borderRadius: radius }, style]}
    >
      {children}
    </GlassView>
  );
}

function useReduceTransparency() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    let mounted = true;
    void AccessibilityInfo.isReduceTransparencyEnabled().then((enabled) => {
      if (mounted) setReduced(enabled);
    });
    const subscription = AccessibilityInfo.addEventListener('reduceTransparencyChanged', setReduced);
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);
  return reduced;
}
