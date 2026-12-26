import { useState } from 'react';
import { LockSimpleIcon } from '@/components/icons';
import { useUnlocksWith } from '@/hooks/useUnlocksWith';
import { DEVICE_WORD } from '@/lib/device-word';
import { PASSCODE, setJournalLock, useJournalLock } from '@/lib/journal-lock';
import { SettingsToggleRow } from './SettingsToggleRow';

/** The switch that locks the journal: one row in a settings card. */
export function JournalLockRow() {
  const enabled = useJournalLock((lock) => lock.enabled);
  const kind = useUnlocksWith();
  const [asking, setAsking] = useState(false);
  const cannotLock = kind === 'nothing' && !enabled;

  return (
    <SettingsToggleRow
      testID="journal-lock"
      icon={LockSimpleIcon}
      label="Lock the journal"
      detail={cannotLock
        ? `Set a ${PASSCODE} on this ${DEVICE_WORD} first`
        : `Locks when you leave the app, and asks for ${kind && kind !== 'nothing' ? kind : `your ${PASSCODE}`} to open it again. While it’s locked, the companion can’t look in your entries, prayers or notebook, only at highlights and Bible notes. What you wrote can still show elsewhere, such as in readings, the Bible and your chats.`}
      hint="Asks who you are before the journal opens"
      disabled={cannotLock || asking}
      value={enabled}
      onValueChange={(next) => {
        setAsking(true);
        void setJournalLock(next).finally(() => setAsking(false));
      }}
    />
  );
}
