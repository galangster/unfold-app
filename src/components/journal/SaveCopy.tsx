/** Keeps a copy of everything written, as a PDF or a text file, wherever the reader likes. */
import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { ExportIcon, FilePdfIcon, FileTextIcon } from '@/components/icons';
import { ActionSheet } from '@/components/ui/ActionSheet';
import { PressFade } from '@/components/ui/PressFade';
import { Spinner } from '@/components/ui/Spinner';
import { IconSize, Size } from '@/constants/spacing';
import { showDialog } from '@/lib/dialog';
import { Touch } from '@/lib/haptics';
import { exportedPages } from '@/lib/exported-pages';
import { shareJournal, type JournalFormat } from '@/lib/journal-export';
import { isLockedNow } from '@/lib/journal-lock';
import { logger } from '@/lib/logger';
import { isPDFExportSupported } from '@/lib/pdf-export';
import { useUnfoldStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';

/** Lets what was just set be drawn. */
const drawn = () => new Promise<void>((resolve) => { requestAnimationFrame(() => setTimeout(resolve, 0)); });

export function SaveCopy({ asked, onAsked }: { /** Someone asked for a copy elsewhere, such as in a chat. */ asked: boolean; onAsked: () => void }) {
  const { colors } = useTheme();
  const [choosing, setChoosing] = useState(false);
  const [making, setMaking] = useState(false);

  // The calendar may be open already when the reader asks.
  useEffect(() => {
    if (!asked) return;
    onAsked();
    if (!making) setChoosing(true);
  }, [asked, making, onAsked]);

  const make = async (format: JournalFormat) => {
    if (isLockedNow()) return;
    setMaking(true);
    // A long journal takes seconds to put together.
    await drawn();
    try {
      const { journalEntries, notes, devotionals } = useUnfoldStore.getState();
      await shareJournal(exportedPages(journalEntries, notes, devotionals), format, new Date(), () => !isLockedNow());
    } catch (error) {
      logger.error('[journal] could not save a copy', error);
      showDialog('The copy could not be made', 'Everything you wrote is still here. Please try again.');
    } finally {
      setMaking(false);
    }
  };

  return (
    <>
      {making ? (
        <Spinner style={styles.button} accessibilityLabel="Making your copy" />
      ) : (
        <PressFade
          onPress={() => { Touch.tap(); setChoosing(true); }}
          style={styles.button}
          accessibilityRole="button"
          accessibilityLabel="Save a copy of your journal"
        >
          <ExportIcon size={IconSize['2xl']} color={colors.textMuted} />
        </PressFade>
      )}
      <ActionSheet
        visible={choosing}
        title="Save a copy"
        onClose={() => setChoosing(false)}
        actions={[
          ...(isPDFExportSupported() ? [{ id: 'pdf', Icon: FilePdfIcon, title: 'PDF', detail: 'All your entries and notes, to read or print', onPress: () => { void make('pdf'); } }] : []),
          { id: 'markdown', Icon: FileTextIcon, title: 'Text file', detail: 'All your entries and notes, for other writing apps', onPress: () => { void make('markdown'); } },
        ]}
      />
    </>
  );
}

const styles = StyleSheet.create({
  button: { minWidth: Size.touch, minHeight: Size.touch, alignItems: 'center', justifyContent: 'center' },
});
