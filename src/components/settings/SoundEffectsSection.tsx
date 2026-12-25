import { useState } from 'react';
import { SpeakerHighIcon } from '@/components/icons';
import { getSoundEffectsEnabled, setSoundEffectsEnabled } from '@/lib/success-cues';
import { SettingsToggleRow } from './SettingsToggleRow';

/** The sound switch: one row for the end of a settings card. */
export function SoundEffectsRow() {
  const [enabled, setEnabled] = useState(getSoundEffectsEnabled);
  return (
    <SettingsToggleRow
      last
      icon={SpeakerHighIcon}
      label="Sound effects"
      detail="For the light, a new reading and a finished day"
      hint="Plays gentle sounds as you move the light, when a reading appears and when you finish a day"
      value={enabled}
      onValueChange={(next) => {
        setSoundEffectsEnabled(next);
        setEnabled(next);
      }}
    />
  );
}
