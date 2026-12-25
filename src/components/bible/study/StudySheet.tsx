import { useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CaretLeftIcon } from '@/components/icons';
import { AppText as Text } from '@/components/ui/AppText';
import { CloseButton } from '@/components/ui/CloseButton';
import { PressScale } from '@/components/ui/PressScale';
import { SegmentTabs, type SegmentTab } from '@/components/ui/SegmentTabs';
import { SheetFrame } from '@/components/ui/SheetFrame';
import { SheetHandle } from '@/components/ui/SheetHandle';
import { useSheetDrag, useSheetMotion } from '@/components/ui/useSheetMotion';
import { IconSize, IconWeight, Page, Size, Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Arrive } from '@/lib/arrive';
import type { BibleTranslation } from '@/lib/bible-db';
import { verseId, versePlace, type VerseId, type VersePlace } from '@/lib/bible-study';
import { Touch } from '@/lib/haptics';
import { useTheme } from '@/lib/theme';
import { StudyCompare } from './StudyCompare';
import { StudyPassages } from './StudyPassages';
import { StudyWords } from './StudyWords';
import { WordDetail } from './WordDetail';

/** The verses the reader chose. */
export interface StudiedPassage {
  bookId: number;
  chapter: number;
  verses: number[];
  /** "John 3:16" */
  reference: string;
}

type Tab = 'passages' | 'words' | 'compare';
const TABS: readonly SegmentTab<Tab>[] = [
  { id: 'passages', label: 'Passages' },
  { id: 'words', label: 'Words' },
  { id: 'compare', label: 'Compare' },
];

/** What stands behind the chosen verses: linked passages, the Hebrew or Greek words, and both translations. */
export function StudySheet({ passage, translation, visible, onClose, onGo }: {
  passage: StudiedPassage | null;
  translation: BibleTranslation;
  visible: boolean;
  onClose: () => void;
  /** The reader opens a verse found here. The sheet has closed by then. */
  onGo: (place: VersePlace) => void;
}) {
  const { colors } = useTheme();
  const { reducedMotion, entering } = useAccessibleAnimation();
  const insets = useSafeAreaInsets();
  const motion = useSheetMotion({ visible, reducedMotion });
  // The next verse opens on the page the reader used last.
  const [tab, setTab] = useState<Tab>('passages');
  const [openWord, setOpenWord] = useState<string | null>(null);
  const ids = useMemo(
    () => (passage ? [...passage.verses].sort((a, b) => a - b).map((verse) => verseId({ ...passage, verse })) : []),
    [passage],
  );

  // A second tap while the sheet slides away does nothing.
  const isLeaving = useRef(false);
  const leave = (after?: () => void) => {
    if (isLeaving.current) return;
    isLeaving.current = true;
    Touch.tap();
    motion.slideOut(() => {
      isLeaving.current = false;
      setOpenWord(null);
      onClose();
      after?.();
    });
  };
  const dismiss = () => leave();
  const closeWord = () => {
    Touch.tap();
    setOpenWord(null);
  };
  const showWord = (strong: string) => {
    Touch.tap();
    setOpenWord(strong);
  };
  const go = (id: VerseId) => leave(() => onGo(versePlace(id)));
  const drag = useSheetDrag(motion, dismiss, { verticalOnly: true });
  const bottom = insets.bottom + Spacing['8'];

  if (!visible || !passage) return null;

  return (
    <SheetFrame
      visible={visible}
      motion={motion}
      // Android's back button and VoiceOver's escape go from a word to its verse first.
      onDismiss={openWord ? closeWord : dismiss}
      onBackdropPress={dismiss}
      testID="bible-study-sheet"
      style={styles.sheet}
    >
      <GestureDetector gesture={drag}>
        <View>
          <SheetHandle />
          <View style={styles.head}>
            {openWord ? (
              <PressScale onPress={closeWord} style={styles.back} accessibilityRole="button" accessibilityLabel={`Back to ${passage.reference}`} testID="bible-study-word-back">
                <CaretLeftIcon size={IconSize.xl} color={colors.text} weight={IconWeight.base} />
              </PressScale>
            ) : null}
            <Text numberOfLines={1} accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{passage.reference}</Text>
            <CloseButton onPress={dismiss} style={styles.close} />
          </View>
        </View>
      </GestureDetector>

      {/* The page stays where it was while a word is open over it. */}
      <View style={[styles.fill, openWord !== null && styles.hidden]}>
        <SegmentTabs tabs={TABS} value={tab} onChange={setTab} inset={false} style={styles.tabs} testID="bible-study-tabs" />
        <Animated.View key={tab} entering={entering(Arrive.soft())} style={styles.fill}>
          {tab === 'passages' ? <StudyPassages ids={ids} translation={translation} bottom={bottom} onOpen={go} /> : null}
          {tab === 'words' ? <StudyWords ids={ids} bottom={bottom} onOpenWord={showWord} /> : null}
          {tab === 'compare' ? <StudyCompare passage={passage} ids={ids} bottom={bottom} /> : null}
        </Animated.View>
      </View>
      {openWord ? (
        <Animated.View key={openWord} entering={entering(Arrive.soft())} style={styles.fill}>
          <WordDetail strong={openWord} bottom={bottom} onOpen={go} />
        </Animated.View>
      ) : null}
    </SheetFrame>
  );
}

const styles = StyleSheet.create({
  // One height for every page of it, so nothing jumps between them.
  sheet: { height: '80%' },
  fill: { flex: 1 },
  hidden: { display: 'none' },
  head: { minHeight: Size.touch, flexDirection: 'row', alignItems: 'center', paddingHorizontal: Page.gutter },
  title: { ...Typography.sheetTitle, flex: 1 },
  back: { width: Size.touch, height: Size.touch, marginLeft: -Spacing['3'], alignItems: 'center', justifyContent: 'center' },
  close: { width: Size.touch, height: Size.touch, marginRight: -Spacing['3'], alignItems: 'center', justifyContent: 'center' },
  tabs: { marginHorizontal: Page.gutter },
});
