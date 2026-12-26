import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useWindowDimensions, type View } from 'react-native';

export type Look = () => void;
/** What to ask when the page has moved. `useLookers` fills it. */
export const OnScreen = createContext<Set<Look> | null>(null);

/** Whether a part of the page stands in the window. Put `ref` and `onLayout` on it. `first` is what holds until the page was looked at. */
export function useOnScreen(first = false) {
  const lookers = useContext(OnScreen);
  const { height } = useWindowDimensions();
  const ref = useRef<View>(null);
  const [seen, setSeen] = useState(first);
  const look = useCallback(() => {
    ref.current?.measureInWindow?.((_x, y, _width, tall) => setSeen(tall > 0 && y < height && y + tall > 0));
  }, [height]);
  useEffect(() => {
    if (!lookers) return;
    lookers.add(look);
    return () => { lookers.delete(look); };
  }, [look, lookers]);
  return { ref, seen, onLayout: look };
}
