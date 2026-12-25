import { useCallback, useRef, useState } from 'react';
import type { View } from 'react-native';

/** Where a view starts in the window, for something drawn over the whole window from inside it. */
export function useWindowOrigin() {
  const ref = useRef<View>(null);
  const [origin, setOrigin] = useState({ x: 0, y: 0 });
  const onLayout = useCallback(() => {
    ref.current?.measureInWindow((x, y) => {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      setOrigin((current) => (current.x === x && current.y === y ? current : { x, y }));
    });
  }, []);
  return { ref, origin, onLayout };
}
