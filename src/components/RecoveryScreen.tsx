/**
 * Shown when the app started while the phone was locked and could not open the
 * store it keeps everything in, so this session runs on an empty throwaway
 * namespace (see mmkv-storage.ts / mmkv-open-mode.ts).
 *
 * Without this screen the session is indistinguishable from a fresh install:
 * an onboarded person is dropped back into onboarding with an empty library and
 * nothing on screen explains why. Their data is untouched on disk — the app
 * simply could not read the key that opens it — so the copy says exactly that
 * and asks for the one action that fixes it.
 *
 * COPY RULES: never name the storage internals (Keychain, MMKV, encryption,
 * recovery, namespace) and never imply the data is gone. The person needs to
 * unlock their phone and reopen Unfold, nothing more.
 *
 * It shares RecoveryPage and RecoveryButton with ErrorBoundary's fallback.
 */
import type { ColorTheme } from '@/constants/colors';
import { RecoveryButton } from '@/components/RecoveryButton';
import { RecoveryMessage, RecoveryPage } from '@/components/RecoveryPage';
import { DEVICE_WORD } from '@/lib/device-word';

export interface RecoveryScreenProps {
  /** Theme colours, same shape the rest of the app renders against. */
  colors: ColorTheme;
  /**
   * 'locked' is the state the session actually booted in. 'ready' is shown
   * after the retry proves the Keychain reads again: the open plan is fixed at
   * module init, so this session still cannot recover and the only honest
   * instruction is to relaunch.
   */
  variant?: 'locked' | 'ready';
  /** Re-run the boot path. The caller decides how (reload, remount, exit). */
  onRetry: () => void;
}

export function RecoveryScreen({ colors, variant = 'locked', onRetry }: RecoveryScreenProps) {
  const isReady = variant === 'ready';
  return (
    <RecoveryPage colors={colors} title={isReady ? 'Try again now' : 'Your reading is safe'} testID="storage-locked-screen">
      <RecoveryMessage color={colors.textMuted}>
        {isReady
          ? 'Close Unfold and open it again.'
          : `Your ${DEVICE_WORD} was locked when Unfold opened. Everything is still here.`}
      </RecoveryMessage>
      {isReady ? null : (
        <>
          <RecoveryMessage color={colors.textMuted}>Unlock it and open Unfold again.</RecoveryMessage>
          <RecoveryButton primary label="Try again" onPress={onRetry} colors={colors} testID="storage-locked-retry" />
        </>
      )}
    </RecoveryPage>
  );
}

export default RecoveryScreen;
