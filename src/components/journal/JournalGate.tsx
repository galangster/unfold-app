/**
 * Keeps the journal's pages under a cover until the reader opens it, when they
 * have locked it. The pages stay mounted beneath, so words that are being
 * written are still there afterward.
 */
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Keyboard, StyleSheet, View } from 'react-native';
import { useIsFocused } from 'expo-router';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { LockSimpleIcon } from '@/components/icons';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { useAppForegrounded } from '@/hooks/useAppForegrounded';
import { useGuardedBack } from '@/hooks/useGuardedBack';
import { useUnlocksWith } from '@/hooks/useUnlocksWith';
import { Spacing } from '@/constants/spacing';
import { Leave } from '@/lib/arrive';
import { Covered } from '@/lib/covered';
import { isJournalLocked, openJournal, useJournalLock } from '@/lib/journal-lock';
import { useTheme } from '@/lib/theme';

/** For pages opened from elsewhere: the way back is under the cover. */
function BackOut() {
  const back = useGuardedBack();
  return <Button variant="ghost" quiet label="Back" onPress={back} style={styles.back} />;
}

function Cover({ withBack }: { withBack: boolean }) {
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const kind = useUnlocksWith();
  return (
    <Animated.View
      testID="journal-cover"
      accessibilityViewIsModal
      exiting={reducedMotion ? undefined : Leave.quick()}
      style={[styles.cover, { backgroundColor: colors.background }]}
    >
      <EmptyState
        icon={LockSimpleIcon}
        title="Your journal is locked"
        actionLabel={kind && kind !== 'nothing' ? `Open with ${kind}` : 'Open'}
        onAction={() => { void openJournal(); }}
      >
        {withBack ? <BackOut /> : null}
      </EmptyState>
    </Animated.View>
  );
}

/** Set for pages that a gate already stands in front of. */
const BehindGate = createContext(false);

/** True from the first time the journal is open. A page waits for it before it brings up the keyboard. */
export function useHasOpened(): boolean {
  const locked = useJournalLock(isJournalLocked);
  const [hasOpened, setHasOpened] = useState(!locked);
  if (!locked && !hasOpened) setHasOpened(true);
  return hasOpened;
}

export function JournalGate({ withBack = false, children }: { /** The page was opened from outside the journal. */ withBack?: boolean; children: ReactNode }) {
  const behindGate = useContext(BehindGate);
  return behindGate ? children : <Gate withBack={withBack}>{children}</Gate>;
}

function Gate({ withBack, children }: { withBack: boolean; children: ReactNode }) {
  const locked = useJournalLock(isJournalLocked);
  const timesLeft = useJournalLock((lock) => lock.timesLeft);
  const focused = useIsFocused();
  const foregrounded = useAppForegrounded();
  // It asks by itself once for each visit. After a no, the button asks.
  const askedAt = useRef<number | null>(null);

  useEffect(() => {
    if (!focused || !locked) {
      askedAt.current = null;
      return;
    }
    Keyboard.dismiss();
    if (!foregrounded || askedAt.current === timesLeft) return;
    askedAt.current = timesLeft;
    void openJournal();
  }, [focused, foregrounded, locked, timesLeft]);

  return (
    <BehindGate.Provider value>
      <View style={styles.pages}>
        <View
          style={styles.pages}
          pointerEvents={locked ? 'none' : 'auto'}
          accessibilityElementsHidden={locked}
          importantForAccessibility={locked ? 'no-hide-descendants' : 'auto'}
        >
          {/* Unlocked from another tab, a sheet that waited here must not come up over that one. */}
          <Covered.Provider value={locked || !focused}>{children}</Covered.Provider>
        </View>
        {locked ? <Cover withBack={withBack} /> : null}
      </View>
    </BehindGate.Provider>
  );
}

const styles = StyleSheet.create({
  pages: { flex: 1 },
  back: { marginTop: Spacing['2'] },
  cover: { ...StyleSheet.absoluteFill, justifyContent: 'center' },
});
