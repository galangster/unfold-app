import { useState } from 'react';
import { SpeakerHighIcon, VibrateIcon } from '@/components/icons';
import { onIPad } from '@/lib/adaptive-layout';
import { getSoundEffectsEnabled, setSoundEffectsEnabled } from '@/lib/success-cues';
import { isTouchEnabled, setTouchEnabled } from '@/lib/touch-setting';
import { SettingsToggleRow } from './SettingsToggleRow';

/** What the app may be heard and felt doing: the rows for the end of a settings card. An iPad can't vibrate, so it has only the sound. */
export function SoundEffectsRow() {
  const [sounds, setSounds] = useState(getSoundEffectsEnabled);
  const [vibrates, setVibrates] = useState(isTouchEnabled);
  const still = onIPad();
  return (
    <>
      <SettingsToggleRow
        last={still}
        icon={SpeakerHighIcon}
        label="Sound effects"
        detail="For the light, a new reading and a finished day"
        hint="Plays gentle sounds as you move the light, when a reading appears and when you finish a day"
        value={sounds}
        onValueChange={(next) => {
          setSoundEffectsEnabled(next);
          setSounds(next);
        }}
      />
      {still ? null : (
        <SettingsToggleRow
          last
          icon={VibrateIcon}
          label="Vibration"
          detail="For what you touch, and the light as it moves"
          hint="Lets you feel what you touch, and the light as it moves"
          value={vibrates}
          onValueChange={(next) => {
            setTouchEnabled(next);
            setVibrates(next);
          }}
        />
      )}
    </>
  );
}
