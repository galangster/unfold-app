import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, findNodeHandle, StyleSheet, View, type Text as NativeText } from 'react-native';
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
import { IconSize, IconWeight, Page, Size, Spacing, Stroke } from '@/constants/spacing';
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

interface StudyProps {
  passage: StudiedPassage | null;
  translation: BibleTranslation;
  visible: boolean;
  onClose: () => void;
  /** The reader opens a verse found here. */
  onGo: (place: VersePlace) => void;
  /** The room beside the page, where the window has it. Without it Study opens over the page. */
  beside: {
    width: number;
    /** Room under the last row. */
    bottom: number;
  } | null;
}

function useStudy(passage: StudiedPassage | null) {
  // The next verse opens on the page the reader used last.
  const [tab, setTab] = useState<Tab>('passages');
  const [opened, setOpened] = useState<{ verses: string; strong: string } | null>(null);
  const ids = useMemo(
    () => (passage ? [...passage.verses].sort((a, b) => a - b).map((verse) => verseId({ ...passage, verse })) : []),
    [passage],
  );
  const verses = ids.join();
  return {
    ids,
    verses,
    tab,
    setTab,
    // A word belongs to the verses it was opened from.
    openWord: opened !== null && opened.verses === verses ? opened.strong : null,
    showWord: (strong: string) => {
      Touch.tap();
      setOpened({ verses, strong });
    },
    closeWord: () => {
      Touch.tap();
      setOpened(null);
    },
    forgetWord: () => setOpened(null),
  };
}

type StudyState = ReturnType<typeof useStudy>;

function StudyHead({ study, reference, titleRef, onLeave }: {
  study: StudyState;
  reference: string;
  titleRef?: React.Ref<NativeText>;
  onLeave: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.head}>
      {study.openWord ? (
        <PressScale onPress={study.closeWord} style={styles.back} accessibilityRole="button" accessibilityLabel={`Back to ${reference}`} testID="bible-study-word-back">
          <CaretLeftIcon size={IconSize.xl} color={colors.text} weight={IconWeight.base} />
        </PressScale>
      ) : null}
      <Text ref={titleRef} numberOfLines={1} accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{reference}</Text>
      <CloseButton onPress={onLeave} style={styles.close} />
    </View>
  );
}

function StudyPages({ study, passage, translation, bottom, onOpen }: {
  study: StudyState;
  passage: StudiedPassage;
  translation: BibleTranslation;
  bottom: number;
  onOpen: (id: VerseId) => void;
}) {
  const { entering } = useAccessibleAnimation();
  const { ids, verses, tab, setTab, openWord, showWord } = study;
  return (
    <>
      {/* The page stays where it was while a word is open over it. */}
      <View style={[styles.fill, openWord !== null && styles.hidden]}>
        <SegmentTabs tabs={TABS} value={tab} onChange={setTab} inset={false} style={styles.tabs} testID="bible-study-tabs" />
        {/* Other verses begin at the top of the list. */}
        <Animated.View key={`${tab}:${verses}`} entering={entering(Arrive.soft())} style={styles.fill}>
          {tab === 'passages' ? <StudyPassages ids={ids} translation={translation} bottom={bottom} onOpen={onOpen} /> : null}
          {tab === 'words' ? <StudyWords ids={ids} bottom={bottom} onOpenWord={showWord} /> : null}
          {tab === 'compare' ? <StudyCompare passage={passage} ids={ids} bottom={bottom} /> : null}
        </Animated.View>
      </View>
      {openWord ? (
        <Animated.View key={openWord} entering={entering(Arrive.soft())} style={styles.fill}>
          <WordDetail strong={openWord} bottom={bottom} onOpen={onOpen} />
        </Animated.View>
      ) : null}
    </>
  );
}

type OpenStudyProps = Pick<StudyProps, 'translation' | 'onClose' | 'onGo'> & { study: StudyState; passage: StudiedPassage };

/**
 * What stands behind the chosen verses: linked passages, the Hebrew or Greek words, and both translations.
 * Turning the window moves it between the two forms with its page and its open word.
 */
export function Study({ passage, translation, visible, onClose, onGo, beside }: StudyProps) {
  const study = useStudy(passage);
  if (!visible || !passage) return null;
  const close = () => {
    study.forgetWord();
    onClose();
  };
  const open = { study, passage, translation, onClose: close, onGo };
  return beside ? <StudyPane {...open} {...beside} /> : <StudySheet {...open} />;
}

/** Study over the page. It closes before the reader opens a verse found here. */
function StudySheet({ study, passage, translation, onClose, onGo }: OpenStudyProps) {
  const { reducedMotion } = useAccessibleAnimation();
  const insets = useSafeAreaInsets();
  const motion = useSheetMotion({ visible: true, reducedMotion });

  // A second tap while the sheet slides away does nothing.
  const isLeaving = useRef(false);
  const leave = (after?: () => void) => {
    if (isLeaving.current) return;
    isLeaving.current = true;
    Touch.tap();
    motion.slideOut(() => {
      isLeaving.current = false;
      onClose();
      after?.();
    });
  };
  const dismiss = () => leave();
  const drag = useSheetDrag(motion, dismiss, { verticalOnly: true });

  return (
    <SheetFrame
      visible
      motion={motion}
      // Android's back button and VoiceOver's escape go from a word to its verse first.
      onDismiss={study.openWord ? study.closeWord : dismiss}
      onBackdropPress={dismiss}
      testID="bible-study-sheet"
      style={styles.sheet}
    >
      <GestureDetector gesture={drag}>
        <View>
          <SheetHandle />
          <StudyHead study={study} reference={passage.reference} onLeave={dismiss} />
        </View>
      </GestureDetector>
      <StudyPages study={study} passage={passage} translation={translation} bottom={insets.bottom + Spacing['8']} onOpen={(id) => leave(() => onGo(versePlace(id)))} />
    </SheetFrame>
  );
}

/** Study beside the page, where the window has room for two. It stays open while the reader reads on. */
function StudyPane({ study, passage, translation, onClose, onGo, width, bottom }: OpenStudyProps & NonNullable<StudyProps['beside']>) {
  const { colors } = useTheme();
  const { entering } = useAccessibleAnimation();
  const insets = useSafeAreaInsets();
  // A sheet takes VoiceOver with it. The pane has to call it over, since the button that opened it is gone.
  const titleRef = useRef<NativeText>(null);
  useEffect(() => {
    const title = findNodeHandle(titleRef.current);
    if (title) AccessibilityInfo.setAccessibilityFocus(title);
  }, []);
  return (
    <Animated.View
      entering={entering(Arrive.soft())}
      testID="bible-study-pane"
      onAccessibilityEscape={study.openWord ? study.closeWord : onClose}
      style={[styles.pane, { width, paddingTop: insets.top + Spacing['2'], paddingRight: insets.right, backgroundColor: colors.background, borderLeftColor: colors.border }]}
    >
      <StudyHead
        study={study}
        reference={passage.reference}
        titleRef={titleRef}
        onLeave={() => {
          Touch.tap();
          onClose();
        }}
      />
      <StudyPages
        study={study}
        passage={passage}
        translation={translation}
        bottom={bottom}
        onOpen={(id) => {
          Touch.tap();
          onGo(versePlace(id));
        }}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // One height for every page of it, so nothing jumps between them.
  sheet: { height: '80%' },
  pane: { position: 'absolute', top: 0, right: 0, bottom: 0, borderLeftWidth: Stroke.hair },
  fill: { flex: 1 },
  hidden: { display: 'none' },
  head: { minHeight: Size.touch, flexDirection: 'row', alignItems: 'center', paddingHorizontal: Page.gutter },
  title: { ...Typography.sheetTitle, flex: 1 },
  back: { width: Size.touch, height: Size.touch, marginLeft: -Spacing['3'], alignItems: 'center', justifyContent: 'center' },
  close: { width: Size.touch, height: Size.touch, marginRight: -Spacing['3'], alignItems: 'center', justifyContent: 'center' },
  tabs: { marginHorizontal: Page.gutter },
});
