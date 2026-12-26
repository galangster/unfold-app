import { useCallback, useRef, useState } from 'react';
import { showDialog } from '@/lib/dialog';
import { useRouter } from 'expo-router';
import { FilePdfIcon, TrashIcon, UploadSimpleIcon } from '@/components/icons';
import { ActionSheet, type SheetAction } from '@/components/ui/ActionSheet';
import { usePremiumAccessPolicy } from '@/hooks/usePremiumAccessPolicy';
import { Touch } from '@/lib/haptics';
import { keptPagesLine } from '@/lib/kept-journal-pages';
import { exportDevotionalToPDF, isPDFExportSupported } from '@/lib/pdf-export';
import { bookDays } from '@/lib/series-book';
import { useUnfoldStore, type Devotional } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { SeriesShareSheet } from './SeriesShareSheet';

/** What can be done with a whole series, from the library and from its own page: share its picture, keep it as a book, delete it. */
export function useSeriesOptions() {
  const router = useRouter();
  const { colors } = useTheme();
  const premiumPolicy = usePremiumAccessPolicy();
  const currentDevotionalId = useUnfoldStore((s) => s.currentDevotionalId);
  const removeDevotional = useUnfoldStore((s) => s.removeDevotional);
  const [optionsFor, setOptionsFor] = useState<Devotional | null>(null);
  const [sharing, setSharing] = useState<Devotional | null>(null);
  const [exportingId, setExportingId] = useState<string | null>(null);
  const exporting = useRef(false);

  const keepAsBook = useCallback(async (series: Devotional) => {
    if (exporting.current) return;
    // Not known yet: a paying reader must not meet the paywall.
    if (premiumPolicy === 'unknown') { showDialog('One moment', 'Checking your subscription'); return; }
    if (premiumPolicy !== 'granted') { router.push('/paywall'); return; }
    if (!isPDFExportSupported()) return;
    exporting.current = true;
    setExportingId(series.id);
    try {
      const state = useUnfoldStore.getState();
      const made = await exportDevotionalToPDF(series, {
        accentColor: colors.accent,
        translation: state.bibleReaderSettings.translation,
        journalEntries: state.journalEntries.filter((entry) => entry.devotionalId === series.id),
        checkIns: state.checkIns.filter((checkIn) => checkIn.devotionalId === series.id),
      });
      if (!made) showDialog('That didn’t export', 'Try again.');
    } finally {
      exporting.current = false;
      setExportingId(null);
    }
  }, [colors.accent, premiumPolicy, router]);

  const remove = useCallback((series: Devotional) => {
    const message = [
      series.id === currentDevotionalId ? 'This is your current series on Today.' : null,
      'Its readings, check-ins, highlights, and bookmarks will be removed. This cannot be undone.',
      keptPagesLine(useUnfoldStore.getState().journalEntries, series.id),
    ].filter(Boolean).join(' ');
    showDialog('Delete this series?', message, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => removeDevotional(series.id) },
    ]);
  }, [currentDevotionalId, removeDevotional]);

  const showOptions = useCallback((series: Devotional) => { Touch.tap(); setOptionsFor(series); }, []);
  const actions: SheetAction[] = optionsFor ? [
    { id: 'share', Icon: UploadSimpleIcon, title: 'Share its picture', detail: 'The sky your days drew', onPress: () => setSharing(optionsFor) },
    // A series with nothing read or written yet has no book to keep.
    ...(isPDFExportSupported() && bookDays(optionsFor.days, useUnfoldStore.getState().journalEntries.filter((entry) => entry.devotionalId === optionsFor.id)).length ? [{ id: 'export', Icon: FilePdfIcon, title: exportingId === optionsFor.id ? 'Making your book…' : 'Keep it as a book', detail: 'A PDF to print, with what you wrote', onPress: () => { void keepAsBook(optionsFor); } }] : []),
    { id: 'delete', Icon: TrashIcon, title: 'Delete series', destructive: true, onPress: () => remove(optionsFor) },
  ] : [];

  return {
    showOptions,
    share: setSharing,
    keepAsBook,
    canKeepAsBook: isPDFExportSupported(),
    exportingId,
    sheets: (
      <>
        <ActionSheet visible={optionsFor !== null} title={optionsFor?.title ?? ''} actions={actions} onClose={() => setOptionsFor(null)} />
        {sharing ? <SeriesShareSheet series={sharing} onClose={() => setSharing(null)} /> : null}
      </>
    ),
  };
}
