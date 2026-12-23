import { Alert } from 'react-native';
import { holdToday } from '@/lib/follow-newest-series';
import { useUnfoldStore } from '@/lib/store';

/** Only the arrival of the replacement pauses this series. Cancelling keeps the reader's place. */
export function confirmSeriesSwitch(currentId: string, beginSetup: () => void) {
  const release = holdToday();
  Alert.alert(
    'Start a new series?',
    'Your current series will pause when the new one is ready. You can return to it from Past series when its next reading opens.',
    [
      { text: 'Cancel', style: 'cancel', onPress: release },
      {
        text: 'Start new series',
        onPress: () => {
          release();
          const state = useUnfoldStore.getState();
          if (state.currentDevotionalId !== currentId) return;
          state.archiveCurrentDevotional();
          beginSetup();
        },
      },
    ],
    { onDismiss: release },
  );
}
