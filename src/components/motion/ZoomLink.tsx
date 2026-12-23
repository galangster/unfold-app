import type { ReactElement } from 'react';
import { Platform } from 'react-native';
import { Link, type Href } from 'expo-router';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';

/** iOS draws this from version 18. */
const ZOOM_FROM_IOS = 18;
const canZoom = Platform.OS === 'ios' && parseInt(String(Platform.Version), 10) >= ZOOM_FROM_IOS;

/**
 * A link whose picture or card grows into the next screen, drawn by iOS: it
 * follows the finger back and can be caught halfway. `children` is the one
 * pressable thing that grows.
 *
 * On older systems and under Reduce Motion it is a plain link, with the screen's
 * own change.
 */
export function ZoomLink({ href, children }: { href: Href; children: ReactElement }) {
  const { reducedMotion } = useAccessibleAnimation();
  return (
    <Link href={href} asChild>
      {canZoom && !reducedMotion ? <Link.AppleZoom>{children}</Link.AppleZoom> : children}
    </Link>
  );
}
