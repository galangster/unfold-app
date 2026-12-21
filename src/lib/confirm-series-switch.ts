import { Alert } from 'react-native';
import { useUnfoldStore } from '@/lib/store';

/** Only the arrival of the replacement pauses this series. Cancelling keeps the reader's place. */
export function confirmSeriesSwitch(currentId: string, beginSetup: () => void) {
  Alert.alert(
    'Start a new series?',
    'Your current series will pause when the new one is ready. You can resume it from Past series anytime.',
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Start new series',
        onPress: () => {
          const state = useUnfoldStore.getState();
          if (state.currentDevotionalId !== currentId) return;
          state.archiveCurrentDevotional();
          beginSetup();
        },
      },
    ],
  );
}
