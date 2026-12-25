import { useEffect, useRef, useState } from 'react';
import { Input } from '@/components/ui/Input';
import { useUnfoldStore } from '@/lib/store';
import {
  COMPANION_FALLBACK_NAME,
  COMPANION_NAME_MAX_LENGTH,
  resolveCompanionDisplayName,
  resolveCompanionNameToPersist,
} from '@/lib/support-clarity';

/** The companion's name. It saves when the reader is done with it, however they leave the field. */
export function CompanionNameField({ onDone }: { onDone: () => void }) {
  const saved = useUnfoldStore((s) => resolveCompanionDisplayName(s.user?.companionName, s.companionName)) ?? '';
  const updateUser = useUnfoldStore((s) => s.updateUser);
  const setCompanionName = useUnfoldStore((s) => s.setCompanionName);
  const [draft, setDraft] = useState(saved);
  // What was last typed and not saved yet. Null once it is saved, so closing never writes an old name again.
  const unsaved = useRef<string | null>(null);

  const save = () => {
    const typed = unsaved.current;
    unsaved.current = null;
    // Erasing everything empties the store while this is still open. Nothing typed before may outlive that.
    if (typed === null || !useUnfoldStore.getState().user) return;
    const companionName = resolveCompanionNameToPersist(typed);
    updateUser({ companionName });
    setCompanionName(companionName || null);
  };
  const latest = useRef(save);
  useEffect(() => { latest.current = save; });
  useEffect(() => () => latest.current(), []);

  return (
    <Input
      value={draft}
      onChangeText={(name) => {
        unsaved.current = name;
        setDraft(name);
      }}
      onBlur={save}
      onSubmitEditing={() => {
        save();
        onDone();
      }}
      autoFocus
      placeholder={COMPANION_FALLBACK_NAME}
      maxLength={COMPANION_NAME_MAX_LENGTH}
      autoCapitalize="words"
      returnKeyType="done"
      testID="companion-name-field"
      accessibilityLabel="Companion name"
    />
  );
}
