import { holdToday } from '@/lib/follow-newest-series';
import { showDialog } from '@/lib/dialog';
import { useUnfoldStore } from '@/lib/store';

/** Only the arrival of the replacement pauses this series. Cancelling keeps the reader's place. */
export function confirmSeriesSwitch(currentId: string, beginSetup: () => void) {
  const release = holdToday();
  showDialog(
    'Start a new series?',
    'This one pauses. You can come back to it.',
    [
      { text: 'Cancel', style: 'cancel', onPress: release },
      {
        text: 'Start',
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
