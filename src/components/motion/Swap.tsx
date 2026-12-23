import { useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Presence } from './Presence';

interface SwapProps {
  /** Changes when the content becomes something else: 'loading', 'ready'. */
  id: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * One thing becoming another in the same place: a spinner becoming words, a
 * label becoming a check. The old one fades beneath as the new one arrives, and
 * the space is always the new one's.
 */
export function Swap({ id, children, style }: SwapProps) {
  const current = useRef({ id, children });
  const [leaving, setLeaving] = useState<{ id: string; children: ReactNode } | null>(null);
  const [seen, setSeen] = useState(id);

  if (seen !== id) {
    setSeen(id);
    setLeaving(current.current);
  }
  current.current = { id, children };

  return (
    <View style={style}>
      {leaving && leaving.id !== id ? (
        <Leaving key={`leaving-${leaving.id}`} onLeave={() => setLeaving(null)}>{leaving.children}</Leaving>
      ) : null}
      <Presence key={id} visible from="place" appear={leaving !== null}>{children}</Presence>
    </View>
  );
}

/** Mounts in full view, then goes. */
function Leaving({ children, onLeave }: { children: ReactNode; onLeave: () => void }) {
  const [visible, setVisible] = useState(true);
  return (
    <View style={styles.beneath} pointerEvents="none" onLayout={() => setVisible(false)}>
      <Presence visible={visible} from="place" appear={false} onLeave={onLeave}>{children}</Presence>
    </View>
  );
}

const styles = StyleSheet.create({
  beneath: { ...StyleSheet.absoluteFill },
});
