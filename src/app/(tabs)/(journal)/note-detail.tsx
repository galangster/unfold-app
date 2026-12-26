import { Arrive, Leave } from '@/lib/arrive';
import { Menu } from '@/components/ui/Menu';
import { useState, useCallback, useRef, useEffect, useImperativeHandle, useMemo, type Ref } from 'react';
import {
  AppState,
  Keyboard,
  View,
  TextInput,
  StyleSheet,
  Platform,
  AccessibilityInfo,
  LayoutChangeEvent,
} from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { PageLight } from '@/components/light/PageLight';
import { Hush, useStillness } from '@/components/journal/Hush';
import { PressFade } from '@/components/ui/PressFade';
import { WritingField } from '@/components/ui/WritingField';
import { useLocalSearchParams, useFocusEffect, useNavigation, useRouter } from 'expo-router';
import { MissingContent } from '@/components/MissingContent';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import {
  DotsThreeIcon,
  TrashIcon,
  ArrowUpRightIcon,
  StarIcon,
  FolderSimpleIcon,
  ArrowsInSimpleIcon,
  ArrowCounterClockwiseIcon,
  ArrowClockwiseIcon,
} from '@/components/icons';
import {
  useEditorBridge,
  RichText,
  TenTapStartKit,
  TaskListBridge,
  HeadingBridge,
  ListItemBridge,
  BlockquoteBridge,
  PlaceholderBridge,
  useBridgeState,
  useKeyboard,
} from '@10play/tentap-editor';
import { FontFamily, Tracking } from '@/constants/fonts';
import { Corner, Radius } from '@/constants/radius';
import { Spacing, PressOpacity, IconSize, IconWeight, Size, Stroke, Page, Reach } from '@/constants/spacing';
import { Type, Typography } from '@/constants/typography';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { adaptiveFrameStyle, PRIMARY_SAFE_AREA_EDGES, resolveAdaptivePanes } from '@/lib/adaptive-layout';
import {
  noteMoreMenuOverlayPlacement,
  sameNoteHeaderFrame,
} from '@/lib/note-more-menu-placement';
import { useTheme } from '@/lib/theme';
import { useGuardedBack } from '@/hooks/useGuardedBack';
import { flushUnfoldStorePersist, useUnfoldStore, READING_FONTS, type Note, type NoteCategory, type ScriptureRef } from '@/lib/store';
import { FacingPanes } from '@/components/ui/FacingPanes';
import { TapAway } from '@/components/ui/TapAway';
import { NotesPage } from '@/components/notebook/NotesPage';
import { notesIn, orderNotes, readNoteOrder } from '@/lib/note-order';
import { ScriptureRefPill } from '@/components/notebook/ScriptureRefPill';
import { ScriptureSearchSheet } from '@/components/notebook/ScriptureSearchSheet';
import { MoveFolderSheet } from '@/components/notebook/MoveFolderSheet';
import { CreateFolderSheet } from '@/components/notebook/CreateFolderSheet';
import { NoteDetailSaveIndicator } from '@/components/notebook/NoteDetailSaveIndicator';
import { CompactEditorToolbar } from '@/components/notebook/CompactEditorToolbar';
import { EditorFormatting, type EditorFormat } from '@/components/notebook/EditorFormatting';
import { isJournalLocked, isLockedNow, useJournalLock } from '@/lib/journal-lock';
import { countWords } from '@/lib/bridge-text';
import { isHtmlContent, plainNoteWords, stripHtml } from '@/lib/note-html';
import { shareNote } from '@/lib/share-note';
import { logger } from '@/lib/logger';
import { alpha } from '@/components/ui';
import { useCreationGate } from '@/hooks/useCreationGate';
import { ExclusiveOfferSheet } from '@/components/ExclusiveOfferSheet';
import { PressScale } from '@/components/ui/PressScale';
import {
  UnfoldEditor,
  type UnfoldEditorRef,
  type UnfoldEditorSelectionState,
  type UnfoldEditorChangeHtmlEvent,
  type UnfoldEditorScriptureRefsEvent,
} from 'unfold-editor';
import { parseCitationSpans, referenceToRoute, routeToReference } from '@/lib/bible-constants';
import {
  NOTEBOOK_TOOLBAR_BOTTOM_PADDING_IOS,
  NOTEBOOK_TOOLBAR_TOTAL_HEIGHT,
  getNativeEditorToolbarInset,
  shouldReuseSelectionFormattingState,
} from '@/lib/notebook-editor-layout';
import {
  getNativeBlockTypeCommand,
  getNativeListCommand,
  getTitleDividerPresentation,
  hasMeaningfulNoteContent,
  legacyMarkdownToHtml,
  normalizeNativeInitialHtml,
  persistNoteSnapshot,
  resolveExternalNoteReload,
} from '@/lib/note-detail-editor';
import { mergeNoteThreeWay } from '@/lib/note-merge';
import { dropNoteDraft, keepNoteDraft } from '@/lib/writing-drafts';
import { buildNoteDraftDockPreview, useNoteDraftDock } from '@/lib/note-draft-dock';
import {
  createAutosaveController,
  shouldFlushAutosaveOnAppState,
  type AutosaveController,
} from '@/lib/autosave-controller';
import { reflectionBodyPx, type ReflectionFontSize } from '@/lib/reflection-typography';
import { useTabBarContentHeight } from '@/hooks/useSideRail';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Tint, Veil } from '@/constants/tint';
import { Touch } from '@/lib/haptics';
import { labelReference } from '@/lib/bible-translations';

/* ─────────────────────────────────────────────────────────
 * Helpers
 * ───────────────────────────────────────────────────────── */

function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Reading-font preference → web font family for the tentap WebView editor.
 * Mirrors the DevotionalWebView map. The default ('source-serif') is
 * intentionally absent so it keeps the existing system UI stack — notes
 * only opt into a serif body when the user actively picked one.
 */
const READING_FONT_WEB_FAMILY: Record<string, string> = {
  EBGaramond_400Regular: 'EB Garamond',
  Lora_400Regular: 'Lora',
  Inter_400Regular: 'Inter',
  'Inter-Regular': 'Inter',
  CrimsonText_400Regular: 'Crimson Text',
  Merriweather_400Regular: 'Merriweather',
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function buildEditorCSS(colors: any, fontSize: ReflectionFontSize, webFontFamily?: string | null): string {
  const bodyFontSize = reflectionBodyPx(fontSize);
  const fontImport = webFontFamily
    ? `@import url('https://fonts.googleapis.com/css2?family=${encodeURIComponent(webFontFamily)}:ital,wght@0,400;0,600;0,700;1,400&display=swap');`
    : '';
  const bodyFontStack = webFontFamily
    ? `'${webFontFamily}', Georgia, serif`
    : "-apple-system, 'Helvetica Neue', sans-serif";

  return `
    ${fontImport}
    *, *::before, *::after {
      box-sizing: border-box;
    }
    html {
      background-color: ${colors.background} !important;
      height: 100%;
    }
    body {
      font-family: ${bodyFontStack};
      font-size: ${bodyFontSize}px;
      line-height: 1.65;
      color: ${colors.text};
      background-color: ${colors.background} !important;
      padding: 0 ${Spacing['1']}px ${Spacing['48']}px;
      margin: 0;
      width: auto;
      max-width: 100vw;
      overflow-x: hidden;
      /* CRITICAL: use ONLY overflow-wrap:break-word for breaking long
         unbreakable tokens (URLs, long words). DO NOT use
         word-break:break-all — that breaks between any two characters,
         splitting normal words mid-letter at line ends (e.g. "one" →
         "on" + "e", "mistake" → "mistak" + "e"). */
      overflow-wrap: break-word;
      word-wrap: break-word;
      caret-color: ${colors.accent};
      -webkit-text-size-adjust: none;
      min-height: 100%;
    }
    ::selection {
      background: ${colors.accent}33;
    }
    .ProseMirror {
      overflow-anchor: none;
      overflow-wrap: break-word;
      word-wrap: break-word;
      max-width: 100%;
      overflow-x: hidden;
    }
    .tiptap { scroll-padding-bottom: 60vh; }
    p { margin: 0 0 ${Spacing['1']}px 0; }
    h1 { font-size: ${Math.round(bodyFontSize * 1.45)}px; font-weight: 700; margin: ${Spacing['3.5']}px 0 ${Spacing['1']}px; }
    h2 { font-size: ${Math.round(bodyFontSize * 1.25)}px; font-weight: 600; margin: ${Spacing['2.5']}px 0 ${Spacing['1']}px; }
    h3 { font-size: ${Math.round(bodyFontSize * 1.1)}px; font-weight: 600; margin: ${Spacing['2']}px 0 ${Spacing['1']}px; }
    ul, ol { padding-left: ${Spacing['5']}px; margin: ${Spacing['1']}px 0; }
    li { margin: ${Spacing['0.5']}px 0; }
    ul[data-type="taskList"] { padding-left: 0; list-style: none; }
    ul[data-type="taskList"] li { display: flex; align-items: center; gap: ${Spacing['2']}px; margin: ${Spacing['1']}px 0; }
    ul[data-type="taskList"] li > label { flex-shrink: 0; line-height: 1; display: flex; align-items: center; }
    ul[data-type="taskList"] li > label input[type="checkbox"] {
      width: 18px; height: 18px;
      accent-color: ${colors.accent};
      cursor: pointer;
      margin: 0;
    }
    ul[data-type="taskList"] li > div { flex: 1; min-width: 0; }
    ul[data-type="taskList"] li[data-checked="true"] > div {
      text-decoration: line-through;
      color: ${colors.textMuted};
    }
    ul[data-type="taskList"] .is-editor-empty::before,
    ul[data-type="taskList"] .is-empty::before {
      display: none !important;
    }
    blockquote {
      border: 1px solid ${alpha(colors.accent, Tint.line)};
      border-radius: ${Corner.cardNested}px;
      background-color: ${alpha(colors.accent, Tint.faint)};
      padding: ${Spacing['3']}px ${Spacing['3.5']}px;
      margin: ${Spacing['2.5']}px 0;
      color: ${colors.textMuted};
      font-style: normal;
    }
    strong { font-weight: 700; }
    em { font-style: italic; }
    .tiptap p.is-editor-empty:first-child::before {
      color: ${colors.textMuted};
      content: attr(data-placeholder);
      float: left;
      height: 0;
      pointer-events: none;
    }
  `;
}

/**
 * iOS uses the native unfold-editor module (Proton + TextKit 1).
 * Android falls back to tentap (WebView + TipTap). Both hooks
 * always run to avoid conditional-hook violations; the tentap
 * bridge is inert on iOS since <RichText> never mounts.
 */
const IS_NATIVE_EDITOR = Platform.OS === 'ios';

/** How long leaving the page waits for the editor before it saves the mirrored text. */
const EDITOR_ANSWER_MS = 600;
/** Longer than the native editor holds its text back while someone types. */
const EDITOR_QUIET_MS = 700;

const DEFAULT_SELECTION_STATE: UnfoldEditorSelectionState = {
  bold: false,
  italic: false,
  underline: false,
  strikethrough: false,
  code: false,
  hasLink: false,
  linkUrl: null,
  blockType: 'p',
  listType: null,
  start: 0,
  end: 0,
};

const JOURNAL_EDITOR_BOTTOM_BREATHING_ROOM = 24;

/* ─────────────────────────────────────────────────────────
 * Unified Note Screen — always editable (premium users)
 *
 * There is no read/edit mode split: the editor is editable
 * whenever the user is premium, and editing chrome (toolbar,
 * undo/redo, Done) is driven purely by keyboard visibility.
 * The keyboard appears only on tap (or via `startEditing=true`,
 * which now means "focus on open"). Non-premium users get a
 * read-only view (`editable={false}` everywhere).
 * iOS: unfold-editor native module. Android: tentap WebView.
 * ───────────────────────────────────────────────────────── */

function MissingNote() {
  const router = useRouter();
  return (
    <MissingContent
      testID="note-missing"
      title="This note isn’t here"
      message="It may be in Recently deleted."
      actionLabel="Open Recently deleted"
      onAction={() => router.replace('/(tabs)/(journal)/recently-deleted')}
    />
  );
}

type NoteParams = {
  noteId?: string;
  startEditing?: string;
  devotionalId?: string;
  dayNumber?: string;
  bookId?: string;
  chapter?: string;
  verse?: string;
  verseEnd?: string;
  verseText?: string;
  reference?: string;
  /** The folder a new note goes in, and whose notes stand beside the open one. */
  folderId?: string;
  /** Set when the note was opened from the starred ones, which then stand beside it. */
  favorites?: string;
  /** Tells one new note from the next begun on the same screen. */
  begun?: string;
};

/** The verses a new note was begun on, so that they lead to it. "John 3:16, 18" is two places. */
const refsOf = (reference = ''): ScriptureRef[] => (parseCitationSpans(reference) ?? []).map(({ bookId, chapter, verse, verseEnd }) => ({
  reference: routeToReference({ bookId, chapter, verse, verseEnd }) ?? reference, bookId, chapter, verse, verseEnd,
}));

/** What a note was opened with. The next one on the same screen has none of it. */
const OPENED_WITH = {
  noteId: undefined, startEditing: undefined, devotionalId: undefined, dayNumber: undefined, bookId: undefined,
  chapter: undefined, verse: undefined, verseEnd: undefined, verseText: undefined, reference: undefined, begun: undefined,
} satisfies NoteParams;

/**
 * A note, and on two pages the notebook's list beside it. Another note takes
 * the place of the open one on the same screen, so the way back is one step.
 */
export default function NoteDetailScreen() {
  const params = useLocalSearchParams<NoteParams>();
  // This screen's own, so a note that opens late never changes a page the reader has gone to since.
  const navigation = useNavigation<{ setParams: (params: NoteParams) => void }>();
  const exitToJournal = useGuardedBack();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const panes = resolveAdaptivePanes(useAdaptiveLayout());
  const creation = useCreationGate();
  const notes = useUnfoldStore((s) => s.notes);
  const folders = useUnfoldStore((s) => s.folders);
  const [order] = useState(readNoteOrder);

  const editorKey = `${params.noteId ?? 'new'}:${params.begun ?? ''}`;
  // A new note has no id in the route. It gets its row in the list from its first save on.
  // So do words written in a note that another device deleted, which are kept as a new one.
  const [firstSave, setFirstSave] = useState<{ editorKey: string; id: string } | null>(null);
  const openId = firstSave?.editorKey === editorKey ? firstSave.id : params.noteId;
  const openIdRef = useRef(openId);
  useEffect(() => { openIdRef.current = openId; }, [openId]);

  const handleFirstSave = useCallback((id: string) => setFirstSave({ editorKey, id }), [editorKey]);

  const folder = params.folderId ? folders.find(({ id }) => id === params.folderId) : undefined;
  const favorites = params.favorites === 'true';
  const beside = useMemo(
    () => orderNotes(notesIn(notes, { folderId: folder?.id, favorites }), order),
    [notes, folder?.id, favorites, order],
  );

  const editorRef = useRef<NoteEditorHandle>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  // Only the last press counts, when a second one comes before the note is put away.
  const pressRef = useRef(0);
  const putAwayThen = useCallback(async (next: () => void) => {
    pressRef.current += 1;
    const press = pressRef.current;
    await editorRef.current?.putAway();
    if (press === pressRef.current) next();
  }, []);

  const openNote = useCallback((note: Note) => {
    if (note.id === openIdRef.current) pressRef.current += 1;
    else void putAwayThen(() => navigation.setParams({ ...OPENED_WITH, noteId: note.id }));
  }, [putAwayThen, navigation]);

  const { policy, gate } = creation;
  const beginNote = useCallback(() => {
    // While the subscription check has no answer, the page opens. Only a known "no" stops it.
    if (policy !== 'unknown' && !gate()) return;
    // A new note has no star, so it would be missing from the starred ones.
    void putAwayThen(() => navigation.setParams({
      ...OPENED_WITH, folderId: folder?.id, favorites: undefined, startEditing: 'true', begun: String(Date.now()),
    }));
  }, [folder?.id, gate, policy, putAwayThen, navigation]);

  // Beside the list, the next note takes the place of a deleted one.
  const handleGone = () => {
    const at = beside.findIndex(({ id }) => id === openId);
    const next = panes ? beside[at + 1] ?? beside[at - 1] : undefined;
    if (next) navigation.setParams({ ...OPENED_WITH, noteId: next.id });
    else exitToJournal();
  };

  // The light lies behind both pages. The editor hides what is behind it, so it ends above that.
  const [light, setLight] = useState<{ reach: number; strength: number } | null>(null);

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      {light ? <PageLight rises strength={light.strength} reach={insets.top + light.reach} /> : null}
      <SafeAreaView style={styles.flex} edges={PRIMARY_SAFE_AREA_EDGES}>
        <FacingPanes
          panes={panes}
          first={panes ? (
            <>
              <NotesPage
                title={folder?.name ?? (favorites ? 'Favorites' : 'Notes')}
                empty={folder ? 'Empty folder' : favorites ? 'No favorites' : 'No notes yet'}
                notes={beside}
                order={order}
                openId={openId}
                folders={folder ? undefined : folders}
                onBack={() => void putAwayThen(exitToJournal)}
                onOpen={openNote}
                onNew={beginNote}
              />
              {/* The note's menu lies over its own page. A touch on this one closes it too. */}
              {menuOpen ? <TapAway testID="notes-beside-tap-away" onPress={() => editorRef.current?.closeMenu()} /> : null}
            </>
          ) : null}
          // Kept through a turn or a fold, with the words, the keyboard and any sheet open on it.
          second={
            <NoteEditor
              key={editorKey}
              ref={editorRef}
              params={params}
              creation={creation}
              beside={panes !== null}
              onFirstSave={handleFirstSave}
              onGone={handleGone}
              onLight={setLight}
              onMenu={setMenuOpen}
            />
          }
          unpaired="stack"
        />
      </SafeAreaView>
      <ExclusiveOfferSheet
        visible={creation.showExclusiveOffer}
        onDismiss={creation.dismissOffer}
        onPurchaseSuccess={creation.handleOfferVerifiedExit}
        surface="churned_sheet"
        context="churned"
      />
    </View>
  );
}

type NoteEditorHandle = {
  /** Saves what is written, before another page takes its place. */
  putAway: () => Promise<void>;
  closeMenu: () => void;
};

type NoteEditorProps = {
  ref: Ref<NoteEditorHandle>;
  params: NoteParams;
  creation: Pick<ReturnType<typeof useCreationGate>, 'policy' | 'isPremium' | 'gate'>;
  /** The list stands beside it, and has the way back. */
  beside: boolean;
  onFirstSave: (id: string) => void;
  /** The note was deleted, or thrown away before it was saved. */
  onGone: () => void;
  /** How far down the page's light may reach, and how strong it is. */
  onLight: (light: { reach: number; strength: number }) => void;
  /** The menu opened or closed. */
  onMenu: (open: boolean) => void;
};

function NoteEditor({ ref, params, creation, beside, onFirstSave, onGone, onLight, onMenu }: NoteEditorProps) {
  const reducedMotion = useReducedMotion();
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const adaptiveLayout = useAdaptiveLayout();
  const clusterFrameStyle = adaptiveFrameStyle(adaptiveLayout.clusterMaxWidth);
  const readableFrameStyle = adaptiveFrameStyle(adaptiveLayout.readableMaxWidth);

  const { policy, isPremium, gate } = creation;

  // Store selectors
  const user = useUnfoldStore((s) => s.user);
  const fontSize = user?.fontSize ?? 'medium';
  // Reading-font preference (premium): notes honor the same body font the
  // reader uses. Non-premium/default stays on the existing stacks.
  const readingFontId = isPremium ? (user?.readingFont ?? 'source-serif') : 'source-serif';
  const activeReadingFont = useMemo(
    () => READING_FONTS.find((f) => f.id === readingFontId) ?? READING_FONTS[0],
    [readingFontId],
  );
  const editorWebFontFamily: string | null =
    READING_FONT_WEB_FAMILY[activeReadingFont.regular] ?? null;
  // Title keeps the display face on the default font; a chosen reading font
  // carries through at its semibold weight so title and body agree.
  const titleFontFamily =
    readingFontId === 'source-serif' ? FontFamily.display : activeReadingFont.medium;
  const notes = useUnfoldStore((s) => s.notes);
  const addNote = useUnfoldStore((s) => s.addNote);
  const updateNote = useUnfoldStore((s) => s.updateNote);
  const deleteNote = useUnfoldStore((s) => s.deleteNote);
  const folders = useUnfoldStore((s) => s.folders);
  const addFolder = useUnfoldStore((s) => s.addFolder);
  const moveNoteToFolder = useUnfoldStore((s) => s.moveNoteToFolder);
  const setDraftDock = useNoteDraftDock((s) => s.setDraft);

  // Track the live note ID (may be set after first auto-save for new notes)
  const [noteId, setNoteId] = useState<string | undefined>(params.noteId);
  // Known at once, where the state waits for a render: two saves in between
  // would make two notes of one.
  const noteIdRef = useRef(params.noteId);

  // The note as saved. One begun here has a row from its first save on.
  const existingNote = useMemo(
    () => (noteId ? notes.find((n) => n.id === noteId) : undefined),
    [notes, noteId],
  );

  const noteFolder = useMemo(
    () => (existingNote?.folderId ? folders.find((f) => f.id === existingNote.folderId) : undefined),
    [existingNote?.folderId, folders],
  );

  // Whether this editor changed anything. Opening a note to read it saves nothing.
  const editedRef = useRef(false);
  const category: NoteCategory = existingNote?.category ?? 'general';

  // Initial folder pre-assignment for NEW notes — inherited from the
  // Journal Notebook's currently-selected folder filter. Captured once at
  // mount via ref so later in-editor folder moves (moveNoteToFolder) aren't
  // clobbered by this initial value on subsequent addNote fallbacks. A folder
  // that has been deleted since would hold the note where no list shows it.
  const initialFolderIdRef = useRef<string | undefined>(folders.find(({ id }) => id === params.folderId)?.id);

  // Always-editable model: no read/edit mode state. Non-premium users cannot
  // create or edit notes (defense-in-depth behind the navigation gate).
  // `startEditing=true` means "focus on open" (new-note flow, dock restore).
  const titleInputRef = useRef<TextInput>(null);
  const isNewNote = !params.noteId;
  // Words come before the subscription check. Only a known "no" stops writing.
  const mayWrite = policy === 'granted' || policy === 'unknown';
  const shouldAutoFocus = mayWrite && (isNewNote || params.startEditing === 'true');

  // Title state
  const [title, setTitle] = useState(existingNote?.title ?? '');
  const latestTitleRef = useRef(existingNote?.title ?? '');

  // Auto-save indicator
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  // True from the moment an edit schedules the debounced autosave until the
  // save flushes/completes — keeps the save-indicator slot from going blank
  // during the debounce window.
  const [pendingSave, setPendingSave] = useState(false);
  const savedResetRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pendingAutoSaveHtmlRef = useRef<string | undefined>(undefined);
  const autoSaveAllowEmptyRef = useRef(false);
  // Set by the AppState flush: read the body from refs instead of awaiting a
  // round trip to the editor while the app is being suspended.
  const autoSaveReadFromRefsRef = useRef(false);
  const autoSaveSaveRef = useRef<() => void | Promise<void>>(() => undefined);
  const autoSaveControllerRef = useRef<AutosaveController | null>(null);
  if (!autoSaveControllerRef.current) {
    autoSaveControllerRef.current = createAutosaveController({
      save: () => autoSaveSaveRef.current(),
    });
  }

  const { writing, wrote } = useStillness();

  // Menu state
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [headerFrame, setHeaderFrame] = useState<{ x: number; y: number; width: number; height: number }>({ x: 0, y: 0, width: 0, height: Size.field });
  const [showMoveFolderSheet, setShowMoveFolderSheet] = useState(false);
  const [showCreateFolderSheet, setShowCreateFolderSheet] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const deleteTimeoutRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Scripture search & insert state
  const [showScriptureSheet, setShowScriptureSheet] = useState(false);
  const [showFormatting, setShowFormatting] = useState(false);
  const [pendingScriptureInsert, setPendingScriptureInsert] = useState<{
    reference: string;
    text: string;
  } | null>(null);
  const [scriptureRefs, setScriptureRefs] = useState<ScriptureRef[]>(
    () => existingNote?.scriptureRefs ?? (params.noteId ? [] : refsOf(params.reference)),
  );

  // Convert legacy plain-text/markdown to HTML for TipTap
  const initialContent = existingNote?.content
    ? isHtmlContent(existingNote.content)
      ? existingNote.content
      : legacyMarkdownToHtml(existingNote.content)
    : '<p></p>';
  // Text from another device, put in after the editor opened.
  const [replacedContent, setReplacedContent] = useState<string | null>(null);
  const nativeInitialContent = normalizeNativeInitialHtml(replacedContent ?? initialContent);

  /* ───── Native editor state (iOS) ───── */

  const editorRef = useRef<UnfoldEditorRef>(null);
  const [selectionState, setSelectionState] = useState(DEFAULT_SELECTION_STATE);
  // Tracks latest HTML from onChangeHtml for explicit save (Done/Back)
  const latestHtmlRef = useRef(initialContent);
  // The native editor applies initialHtml once per mount, so reloading an
  // external version of the note is a remount (see the effect below).
  const [nativeEditorInstance, setNativeEditorInstance] = useState(0);
  // Puts text in the editor that did not come from typing.
  const showHtmlRef = useRef<(html: string) => void>(() => {});
  const loadedUpdatedAtRef = useRef(existingNote?.updatedAt);
  // The saved text this editor started from. When the store holds something
  // else, another device wrote it, and the next save merges with it.
  const agreedRef = useRef<Pick<Note, 'title' | 'content' | 'scriptureRefs'>>({
    title: existingNote?.title ?? '', content: existingNote?.content ?? '', scriptureRefs: existingNote?.scriptureRefs ?? [],
  });
  // The native editor sends its text a moment after typing, but its selection
  // at once. That moment is not idle: text put in then would replace the typing.
  const lastSelectionAtRef = useRef(0);
  const isLeavingRef = useRef(false);
  const [reloadChecks, setReloadChecks] = useState(0);
  const isMinimizingRef = useRef(false);
  const appliedStartEditingKeyRef = useRef<string | null>(null);

  // Every keystroke is kept outside the autosave's pause, so a crash in the
  // middle of a sentence cannot take it. A save lets it go.
  const keepDraft = useCallback(() => {
    const id = noteIdRef.current;
    if (!id) return;
    keepNoteDraft({
      id,
      title: latestTitleRef.current,
      content: latestHtmlRef.current,
      baseTitle: agreedRef.current.title,
      base: agreedRef.current.content,
      typedAt: new Date().toISOString(),
    });
  }, []);

  /* ───── TipTap editor bridge (Android / inert on iOS) ───── */

  // IMPORTANT: avoidIosKeyboard is FALSE because we manage keyboard padding
  // ourselves (accounting for the custom toolbar height). The library's internal
  // padding logic does NOT know about our toolbar and would set paddingBottom to
  // just keyboardHeight+10, causing text to scroll behind the toolbar after ~12 lines.
  const editor = useEditorBridge({
    avoidIosKeyboard: false,
    autofocus: false,
    editable: mayWrite,
    initialContent,
    theme: {
      webview: { backgroundColor: colors.background },
      webviewContainer: { backgroundColor: colors.background },
    },
    bridgeExtensions: [
      ...TenTapStartKit,
      TaskListBridge,
      HeadingBridge,
      ListItemBridge,
      BlockquoteBridge,
      PlaceholderBridge.configureExtension({
        placeholder: 'Write',
      }),
    ],
    onChange: () => {
      // Mirror the latest HTML into latestHtmlRef so flush paths (unmount
      // cleanup in particular) can read refs synchronously instead of
      // awaiting the bridge. Checkbox taps also land here and persist —
      // intended: checking a task is an edit.
      if (!IS_NATIVE_EDITOR) {
        editor
          .getHTML()
          .then((html) => {
            latestHtmlRef.current = html;
            keepDraft();
          })
          .catch(() => undefined);
      }
      scheduleAutoSave();
    },
  });

  const editorState = useBridgeState(editor);
  // RN Keyboard-listener based (tentap's hook wraps Keyboard events), so it
  // works for both the native (iOS) and tentap (Android) editor paths.
  const { keyboardHeight, isKeyboardUp } = useKeyboard();
  const [editorToolbarHeight, setEditorToolbarHeight] = useState(NOTEBOOK_TOOLBAR_TOTAL_HEIGHT);
  const nativeEditorToolbarInset = getNativeEditorToolbarInset({
    isKeyboardUp,
    toolbarHeight: editorToolbarHeight,
  });
  const tabBarContentHeight = useTabBarContentHeight();
  const nativeEditorBottomOverlayInset = isKeyboardUp
    ? 0
    : tabBarContentHeight + insets.bottom + JOURNAL_EDITOR_BOTTOM_BREATHING_ROOM;

  const locked = useJournalLock(isJournalLocked);
  // Settled once: turning it on again would bring the keyboard up at every unlock.
  const [mayAutoFocus] = useState(!locked);

  useFocusEffect(
    useCallback(() => {
      isMinimizingRef.current = false;
      if (locked) return;
      const startEditingKey = `${params.noteId ?? 'new'}:${params.startEditing ?? ''}`;
      if (
        mayWrite &&
        params.startEditing === 'true' &&
        !isNewNote &&
        appliedStartEditingKeyRef.current !== startEditingKey
      ) {
        appliedStartEditingKeyRef.current = startEditingKey;
        // "startEditing" means "focus on open": request editor focus so the
        // keyboard comes up (chrome follows keyboard visibility).
        //
        // Existing notes only. The new-note FAB also passes startEditing,
        // and grabbing the body here raced the title's autoFocus — the body
        // stole focus ~100ms in, the native becomeFirstResponder did not
        // take, and the note opened with nothing focused and no keyboard.
        // A new note focuses its title (see note-title-input autoFocus).
        setTimeout(() => {
          if (isLockedNow()) return;
          IS_NATIVE_EDITOR ? editorRef.current?.focus() : editor.focus('end');
        }, 100);
      } else if (mayWrite && isNewNote && appliedStartEditingKeyRef.current !== startEditingKey) {
        appliedStartEditingKeyRef.current = startEditingKey;
        // A new note focuses its title. The TextInput's own autoFocus does not
        // survive the navigation push — the screen mounts mid-transition and
        // the focus is dropped — so claim it once the screen is actually
        // focused. Without this the note opens with nothing focused at all.
        setTimeout(() => {
          if (isLockedNow()) return;
          titleInputRef.current?.focus();
        }, 100);
      }
    }, [locked, mayWrite, params.noteId, params.startEditing, isNewNote, editor]),
  );

  // Overlay covers the WebView until CSS is painted (not needed on native)
  const [editorReady, setEditorReady] = useState(IS_NATIVE_EDITOR);

  // WR-19: the native editor's first frame can render with a stale interface
  // style before its colorScheme prop lands (worst on the first open per
  // launch for light-theme users — a dark flash). Mask it with the JS theme's
  // background for the first frames, then fade out.
  const [nativeEditorMasked, setNativeEditorMasked] = useState(IS_NATIVE_EDITOR);
  useEffect(() => {
    if (!IS_NATIVE_EDITOR) return;
    const mask = setTimeout(() => setNativeEditorMasked(false), 120);
    return () => clearTimeout(mask);
  }, []);

  // Fallback: remove overlay after 1.5s (tentap only — native editor has no WebView flash)
  useEffect(() => {
    if (IS_NATIVE_EDITOR) return;
    const fallback = setTimeout(() => {
      setEditorReady(true);
      editor.injectCSS(buildEditorCSS(colors, fontSize, editorWebFontFamily));
    }, 1500);
    return () => clearTimeout(fallback);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Inject CSS once editor is ready (tentap only)
  useEffect(() => {
    if (IS_NATIVE_EDITOR) return;
    if (!editorState.isReady) return;
    editor.injectCSS(buildEditorCSS(colors, fontSize, editorWebFontFamily));
    // Delay removing overlay until CSS has had time to paint
    setTimeout(() => {
      setEditorReady(true);
    }, 120);
  }, [editorState.isReady]); // eslint-disable-line react-hooks/exhaustive-deps

  // Manage keyboard padding (tentap only — native UITextView handles its own insets)
  useEffect(() => {
    if (IS_NATIVE_EDITOR) return;
    if (!editorState.isReady) return;
    if (isKeyboardUp && keyboardHeight > 0) {
      // Toolbar is anchored above the keyboard whenever it's up
      const totalPadding = keyboardHeight + editorToolbarHeight + 20;
      editor.injectJS(`
        (function() {
          var doc = document.querySelector('.ProseMirror');
          if (doc) doc.style.paddingBottom = '${totalPadding}px';
        })();
      `);
      editor.updateScrollThresholdAndMargin(totalPadding);
    } else {
      editor.injectJS(`
        (function() {
          var doc = document.querySelector('.ProseMirror');
          if (doc) doc.style.paddingBottom = '0px';
        })();
      `);
      editor.updateScrollThresholdAndMargin(0);
    }
  }, [isKeyboardUp, keyboardHeight, editorState.isReady, editorToolbarHeight]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleToolbarLayout = useCallback((event: LayoutChangeEvent) => {
    const nextHeight = Math.ceil(event.nativeEvent.layout.height);
    if (nextHeight > 0) setEditorToolbarHeight(nextHeight);
  }, []);

  // The light behind the page ends above the editor.
  const [editorTop, setEditorTop] = useState(0);
  const handleEditorLayout = useCallback((event: LayoutChangeEvent) => {
    const { y } = event.nativeEvent.layout;
    // It only ever draws in, so a title that wraps while it is written does not redraw it back and forth.
    setEditorTop((top) => (top > 0 ? Math.min(top, y) : y));
  }, []);

  const lightReach = headerFrame.y + headerFrame.height + editorTop;
  const lightStrength = isKeyboardUp ? 0.45 : 1;
  useEffect(() => {
    if (editorTop > 0) onLight({ reach: lightReach, strength: lightStrength });
  }, [editorTop, lightReach, lightStrength, onLight]);

  const handleHeaderLayout = useCallback((event: LayoutChangeEvent) => {
    const { x, y, width, height } = event.nativeEvent.layout;
    const next = { x, y, width, height };
    setHeaderFrame((prev) => (sameNoteHeaderFrame(prev, next) ? prev : next));
  }, []);

  const moreMenuPlacement = useMemo(
    () =>
      noteMoreMenuOverlayPlacement({
        headerX: headerFrame.x,
        headerY: headerFrame.y,
        headerWidth: headerFrame.width,
      }),
    [headerFrame.x, headerFrame.y, headerFrame.width],
  );

  const dismissMoreMenu = useCallback(() => {
    setShowMoreMenu(false);
    setDeleteConfirm(false);
  }, []);

  useEffect(() => {
    if (!showMoreMenu) return;
    onMenu(true);
    return () => onMenu(false);
  }, [showMoreMenu, onMenu]);

  // Cleanup on unmount — flush (not cancel) any pending autosave so edits
  // survive navigation that bypasses handleBack. The save path reads
  // latestHtmlRef/latestTitleRef synchronously (never awaits the editor
  // bridge) so it is safe to run during teardown. Deliberate exits
  // (back/minimize/delete) cancel first, so this is a no-op for them.
  useEffect(() => {
    return () => {
      isLeavingRef.current = true;
      autoSaveControllerRef.current?.flush();
      if (savedResetRef.current) clearTimeout(savedResetRef.current);
      if (deleteTimeoutRef.current) clearTimeout(deleteTimeoutRef.current);
    };
  }, []);

  // Behind the lock's cover nothing may keep the keyboard, or offer to share.
  // `Keyboard.dismiss` does not reach the native editor.
  useEffect(() => {
    if (!locked) return;
    if (IS_NATIVE_EDITOR) editorRef.current?.blur()?.catch(() => {});
    else editor.blur();
    setShowMoreMenu(false);
  }, [editor, locked]);

  showHtmlRef.current = (html) => {
    if (IS_NATIVE_EDITOR) {
      setReplacedContent(html);
      setNativeEditorInstance((instance) => instance + 1);
    } else editor.setContent(html);
  };

  // A version of this note from another device can land while it is open
  // (a push conflict resolved to the server's row, or a pull). The editor
  // read the note once at mount, so it kept showing the stale text and the
  // next autosave wrote it back over the server's. Reload from the store
  // when updatedAt moves and nothing local is pending; our own saves move
  // updatedAt too, but then the store already matches the editor.
  useEffect(() => {
    if (!existingNote || existingNote.updatedAt === loadedUpdatedAtRef.current) return;
    const quietFor = Date.now() - lastSelectionAtRef.current;
    if (quietFor < EDITOR_QUIET_MS && existingNote.content !== agreedRef.current.content) {
      const timer = setTimeout(() => setReloadChecks((checks) => checks + 1), EDITOR_QUIET_MS - quietFor);
      return () => clearTimeout(timer);
    }
    loadedUpdatedAtRef.current = existingNote.updatedAt;
    const reload = resolveExternalNoteReload({
      storeTitle: existingNote.title,
      storeHtml: initialContent,
      editorTitle: latestTitleRef.current,
      editorHtml: latestHtmlRef.current,
      hasPendingEdit: autoSaveControllerRef.current?.hasPending() ?? false,
    });
    if (autoSaveControllerRef.current?.hasPending()) return;
    agreedRef.current = existingNote;
    setScriptureRefs(existingNote.scriptureRefs);
    if (!reload) return;
    if (reload.title !== undefined) {
      latestTitleRef.current = reload.title;
      setTitle(reload.title);
    }
    if (reload.html !== undefined) {
      latestHtmlRef.current = reload.html;
      showHtmlRef.current(reload.html);
    }
  }, [existingNote, initialContent, editor, reloadChecks]);

  /* ───── Scripture insertion via pending prop ───── */

  const handleNativeScriptureInsert = useCallback(
    async (reference: string, text: string) => {
      await editorRef.current?.insertScripture(reference, text);
      latestHtmlRef.current = (await editorRef.current?.getHtml()) ?? latestHtmlRef.current;
    },
    [],
  );

  useEffect(() => {
    if (!pendingScriptureInsert) return;

    if (IS_NATIVE_EDITOR) {
      const { reference, text } = pendingScriptureInsert;
      setPendingScriptureInsert(null);
      handleNativeScriptureInsert(reference, text).then(() => {
        scheduleAutoSave(latestHtmlRef.current);
      });
      return;
    }

    // tentap path: inject into ProseMirror
    if (!editorState.isReady) return;
    const { reference, text } = pendingScriptureInsert;

    const escapedRef = reference.replace(/'/g, "\\'");
    const escapedText = text.replace(/'/g, "\\'").replace(/\n/g, ' ');

    editor.injectJS(`
      (function() {
        var pos = typeof window.__savedSelection === 'number'
          ? window.__savedSelection
          : window.editor.state.doc.content.size - 1;
        var maxPos = window.editor.state.doc.content.size - 1;
        if (pos > maxPos) pos = maxPos;
        if (pos < 0) pos = 0;
        window.editor
          .chain()
          .focus()
          .setTextSelection(pos)
          .insertContent({
            type: 'blockquote',
            content: [
              {
                type: 'paragraph',
                content: [
                  { type: 'text', text: '${escapedText}' },
                ],
              },
              {
                type: 'paragraph',
                content: [
                  {
                    type: 'text',
                    text: '\\u2014 ${escapedRef}',
                  },
                ],
              },
            ],
          })
          .run();
        delete window.__savedSelection;
      })();
    `);

    setPendingScriptureInsert(null);
    scheduleAutoSave();
  }, [pendingScriptureInsert, editorState.isReady]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ───── Debounced auto-save ───── */

  // Deliberately NOT gated. The creation gate belongs on the actions that
  // create or open a note (the hub's FAB, Minimize, folder creation); running
  // it per keystroke dropped the save whenever it answered no — which it does
  // for the whole time the premium policy is still 'unknown' — and on a
  // churned account each keystroke also tried to raise a paywall. Words
  // already typed into an open editor are always persisted.
  const scheduleAutoSave = useCallback((htmlFromEvent?: string) => {
    editedRef.current = true;
    wrote();
    keepDraft();
    pendingAutoSaveHtmlRef.current = htmlFromEvent;
    autoSaveAllowEmptyRef.current = false;
    if (savedResetRef.current) clearTimeout(savedResetRef.current);
    setPendingSave(true);
    autoSaveControllerRef.current?.schedule();
    // The first words make the note at once. Until it exists there is nothing
    // to keep a draft against.
    if (!noteIdRef.current && hasMeaningfulNoteContent({
      title: latestTitleRef.current,
      html: htmlFromEvent ?? latestHtmlRef.current,
    })) autoSaveControllerRef.current?.flush();
  }, [keepDraft, wrote]);

  // Every change is mirrored in latestHtmlRef, so that stands in when the
  // editor cannot answer: leaving the page must never hang or lose the text.
  const getCurrentEditorHtml = useCallback(async () => {
    const before = latestHtmlRef.current;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const html = await Promise.race([
        IS_NATIVE_EDITOR ? editorRef.current?.getHtml() : editor.getHTML(),
        new Promise<undefined>((resolve) => { timer = setTimeout(() => resolve(undefined), EDITOR_ANSWER_MS); }),
      ]);
      // Text that came in while the editor answered is newer than its answer.
      return latestHtmlRef.current === before ? html ?? before : latestHtmlRef.current;
    } catch {
      return latestHtmlRef.current;
    } finally {
      clearTimeout(timer);
    }
  }, [editor]);

  const persistCurrentSnapshot = useCallback(({
    title,
    html,
    allowEmpty = false,
    newNoteLog,
  }: {
    title: string;
    html: string;
    allowEmpty?: boolean;
    newNoteLog?: string;
  }): string | undefined => {
    // A saved note can be cleared. Only a new one with nothing in it is not kept.
    if (!allowEmpty && !noteIdRef.current && !hasMeaningfulNoteContent({ title, html })) {
      return undefined;
    }

    // A save writes the whole note. What another device wrote since this editor
    // last agreed with the store is taken in first, or kept as a note of its
    // own when both rewrote the text.
    const stored = useUnfoldStore.getState().notes.find((note) => note.id === noteIdRef.current);
    const agreed = agreedRef.current;
    if (noteIdRef.current && !stored) {
      dropNoteDraft(noteIdRef.current);
      // Another device deleted it while it was open here. It stays deleted,
      // unless there are words written since: those go in a note of their own.
      const isUnchanged = title === agreed.title && html === agreed.content;
      if (isUnchanged || !hasMeaningfulNoteContent({ title, html })) return undefined;
      noteIdRef.current = undefined;
    }
    let toSave = { title, html, category, scriptureRefs };
    if (stored && (
      stored.title !== agreed.title || stored.content !== agreed.content || stored.scriptureRefs !== agreed.scriptureRefs
    )) {
      const { title: agreedTitle, content: agreedContent, scriptureRefs: agreedRefs } = agreed;
      const base: Note = { ...stored, title: agreedTitle, content: agreedContent, scriptureRefs: agreedRefs };
      const typed: Note = { ...base, title, content: html, scriptureRefs, updatedAt: new Date().toISOString() };
      const { note, otherCopy } = mergeNoteThreeWay(base, typed, stored);
      if (otherCopy) {
        const { id: _id, createdAt: _createdAt, updatedAt: _updatedAt, ...copy } = otherCopy;
        addNote(copy);
      }
      toSave = { title: note.title, html: note.content, category: note.category, scriptureRefs: note.scriptureRefs };
      latestTitleRef.current = note.title;
      setTitle(note.title);
      setScriptureRefs(note.scriptureRefs);
      if (note.content !== html) {
        latestHtmlRef.current = note.content;
        showHtmlRef.current(note.content);
      }
    }

    const id = persistNoteSnapshot({
      noteId: noteIdRef.current,
      input: {
        ...toSave,
        devotionalId: params.devotionalId,
        dayNumber: params.dayNumber,
        bookId: params.bookId,
        chapter: params.chapter,
        folderId: initialFolderIdRef.current,
      },
      allowEmpty: allowEmpty || Boolean(noteIdRef.current),
      addNote,
      updateNote,
    });
    if (id) {
      dropNoteDraft(id);
      const saved = useUnfoldStore.getState().notes.find((note) => note.id === id);
      if (saved) agreedRef.current = saved;
    }

    if (id && !noteIdRef.current) {
      noteIdRef.current = id;
      setNoteId(id);
      onFirstSave(id);
      if (newNoteLog) {
        logger.log(newNoteLog, id);
      }
    }

    return id;
  }, [updateNote, category, scriptureRefs, addNote, params, onFirstSave]);

  const persistScheduledAutoSave = useCallback(async () => {
    // A merge puts new text in the editor. While someone types there, the
    // editor may hold letters it has not sent, so the merge waits for a pause.
    // Their words are on disk as a draft meanwhile. Leaving does not wait.
    const stored = useUnfoldStore.getState().notes.find((note) => note.id === noteIdRef.current);
    if (
      stored && stored.content !== agreedRef.current.content
      && Date.now() - lastSelectionAtRef.current < EDITOR_QUIET_MS
      && !autoSaveReadFromRefsRef.current && !isLeavingRef.current
    ) {
      autoSaveControllerRef.current?.schedule();
      return;
    }
    const htmlFromEvent = pendingAutoSaveHtmlRef.current;
    pendingAutoSaveHtmlRef.current = undefined;
    const allowEmpty = autoSaveAllowEmptyRef.current;
    autoSaveAllowEmptyRef.current = false;
    const readFromRefs = autoSaveReadFromRefsRef.current;
    autoSaveReadFromRefsRef.current = false;

    // Native path: HTML pushed via onChangeHtml event. tentap: mirrored into
    // latestHtmlRef from onChange. Reading refs (not the editor bridge) keeps
    // the normal debounced path safe to run from unmount cleanup — and on a
    // background flush it is the only safe read: awaiting the bridge as iOS
    // suspends the app can simply never come back, losing the edit.
    const html = allowEmpty && !readFromRefs
      ? await getCurrentEditorHtml()
      : htmlFromEvent ?? latestHtmlRef.current;
    const titleVal = latestTitleRef.current;

    if (!allowEmpty && !noteIdRef.current && !hasMeaningfulNoteContent({ title: titleVal, html })) {
      setPendingSave(false);
      return;
    }

    setSaveState('saving');

    persistCurrentSnapshot({
      title: titleVal,
      html,
      allowEmpty,
      newNoteLog: '[NoteDetail] Auto-saved new note:',
    });

    setTimeout(() => {
      setSaveState('saved');
      setPendingSave(false);
      AccessibilityInfo.announceForAccessibility('Note saved');
      savedResetRef.current = setTimeout(() => setSaveState('idle'), 2000);
    }, 150);
  }, [getCurrentEditorHtml, persistCurrentSnapshot]);
  autoSaveSaveRef.current = persistScheduledAutoSave;

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      // Ungated flush: the controller no-ops when idle, so backgrounding
      // without pending edits costs nothing.
      if (!shouldFlushAutosaveOnAppState(nextState)) return;

      pendingAutoSaveHtmlRef.current = undefined;
      autoSaveAllowEmptyRef.current = true;
      autoSaveReadFromRefsRef.current = true;
      if (!autoSaveControllerRef.current?.flush()) {
        autoSaveAllowEmptyRef.current = false;
        autoSaveReadFromRefsRef.current = false;
      }
      // The store's own persist flush (registered at module load) already ran,
      // so land the write this flush just made instead of leaving it in the
      // 1000 ms coalescing window (WR-23).
      flushUnfoldStorePersist();
    });

    return () => subscription.remove();
  }, []);

  const handleTitleChange = useCallback(
    (text: string) => {
      latestTitleRef.current = text;
      setTitle(text);
      scheduleAutoSave();
    },
    [scheduleAutoSave],
  );

  /* ───── Keyboard dismissal ───── */

  const handleDismissKeyboard = useCallback(async () => {
    Touch.tap();

    // Blur EVERY possible first responder, not just the rich-text editor.
    // Dino (build 245) reported Done doing nothing; the old handler never
    // blurred the TITLE input, so with the title focused it relied entirely
    // on Keyboard.dismiss() — which can no-op (keyboard-controller installed,
    // and it can never resign the native editor's UITextView, which RN does
    // not track). Blur each responder explicitly; Keyboard.dismiss() stays as
    // belt-and-braces. The native blur is async — swallow rejections so a
    // bridge hiccup can't surface as an unhandled rejection with the keyboard
    // stuck up.
    titleInputRef.current?.blur();
    if (IS_NATIVE_EDITOR) {
      await Promise.resolve(editorRef.current?.blur()).catch(() => {
        // Native blur failed — Keyboard.dismiss below is the only fallback.
      });
    } else {
      editor.blur();
    }
    Keyboard.dismiss();
    // Flush (don't cancel) any pending autosave so the latest keystrokes are
    // persisted immediately; editing chrome follows keyboard visibility.
    autoSaveControllerRef.current?.flush();
  }, [editor]);

  /* ───── Navigation ───── */

  // Every exit from the editor lands here. note-detail is deep-link
  // allowlisted, so an arrival from an `unfold://` link has no stack to pop.
  const exitToJournal = useGuardedBack();

  // Text written here stays in front of the reader when another device deletes the note.
  const isMissing = useCallback(() => (
    Boolean(params.noteId) && !existingNote && !editedRef.current
  ), [params.noteId, existingNote]);

  const putAway = useCallback(async () => {
    // Nothing was written, and there is no editor to ask.
    if (isMissing()) return;
    const html = await getCurrentEditorHtml();
    const titleVal = latestTitleRef.current;
    // What is saved below is the freshest there is, so the waiting autosave is
    // not needed.
    autoSaveControllerRef.current?.cancel();
    setPendingSave(false);
    pendingAutoSaveHtmlRef.current = undefined;

    const id = noteIdRef.current;
    // Reading a note must not save it. The editor's own text decides too, in
    // case it never told us about a change.
    const changed = editedRef.current || stripHtml(html) !== stripHtml(latestHtmlRef.current);
    if (changed && id && isNewNote && !hasMeaningfulNoteContent({ title: titleVal, html })) {
      // A note begun here and then emptied was never wanted.
      dropNoteDraft(id);
      deleteNote(id);
    } else if (changed) {
      persistCurrentSnapshot({
        title: titleVal,
        html,
        newNoteLog: '[NoteDetail] Saved new note on back:',
      });
    }
  }, [isMissing, getCurrentEditorHtml, persistCurrentSnapshot, deleteNote, isNewNote]);
  useImperativeHandle(ref, () => ({ putAway, closeMenu: dismissMoreMenu }), [putAway, dismissMoreMenu]);

  const handleBack = useCallback(async () => {
    await putAway();
    exitToJournal();
  }, [exitToJournal, putAway]);

  const handleMinimize = useCallback(async () => {
    if (!gate() || isMinimizingRef.current) return;
    isMinimizingRef.current = true;
    Touch.tap();

    try {
      const html = await getCurrentEditorHtml();
      const titleVal = latestTitleRef.current;
      const id = persistCurrentSnapshot({
        title: titleVal,
        html,
        allowEmpty: true,
        newNoteLog: '[NoteDetail] Saved note before minimizing to dock:',
      });
      if (!id) {
        isMinimizingRef.current = false;
        return;
      }

      const dockCopy = buildNoteDraftDockPreview({
        title: titleVal,
        plainText: stripHtml(html),
      });
      setDraftDock({
        noteId: id,
        title: dockCopy.title,
        preview: dockCopy.preview,
        updatedAt: new Date().toISOString(),
      });

      // Cancel — NOT flush — the pending autosave: the allowEmpty snapshot
      // above already captured the freshest state; a flush would double-write.
      autoSaveControllerRef.current?.cancel();
      pendingAutoSaveHtmlRef.current = undefined;
      setSaveState('idle');
      setPendingSave(false);
      IS_NATIVE_EDITOR ? editorRef.current?.blur() : editor.blur();
      // Return to wherever the user came from — the draft dock floats above
      // every tab (rendered in (tabs)/_layout), so no tab switch is needed.
      exitToJournal();
    } catch (error) {
      isMinimizingRef.current = false;
      logger.error('[NoteDetail] Failed to minimize note:', error);
    }
  }, [editor, gate, getCurrentEditorHtml, persistCurrentSnapshot, exitToJournal, setDraftDock]);

  /* ───── Menu actions ───── */

  /**
   * Ensure the note has been persisted to the store and return its ID.
   * If the note hasn't been saved yet (new/empty), creates it immediately.
   */
  const ensureNoteSaved = useCallback(async (): Promise<string> => {
    if (noteIdRef.current) return noteIdRef.current;
    const html = await getCurrentEditorHtml();
    const titleVal = latestTitleRef.current;
    const id = persistCurrentSnapshot({
      title: titleVal,
      html,
      allowEmpty: true,
      newNoteLog: '[NoteDetail] Saved note via menu action:',
    });
    if (!id) {
      throw new Error('Expected note to be persisted before menu action');
    }
    return id;
  }, [getCurrentEditorHtml, persistCurrentSnapshot]);

  const handleToggleFavorite = useCallback(async () => {
    Touch.tap();
    const id = await ensureNoteSaved();
    const currentNote = notes.find((n) => n.id === id);
    if (currentNote) {
      updateNote(id, { isFavorite: !currentNote.isFavorite });
    } else {
      // Note was just created — toggle it to favorite
      updateNote(id, { isFavorite: true });
    }
    setShowMoreMenu(false);
  }, [ensureNoteSaved, notes, updateNote]);

  const handleShare = useCallback(async () => {
    Touch.tap();
    setShowMoreMenu(false);
    // What is on the page now, which the saved note may not have yet.
    const content = await getCurrentEditorHtml();
    // An empty note gets an answer in the middle of the screen, which the
    // editor's own keyboard would cover.
    if (IS_NATIVE_EDITOR) await Promise.resolve(editorRef.current?.blur()).catch(() => {});
    else editor.blur();
    if (isLockedNow()) return;
    await shareNote({ title: latestTitleRef.current, content });
  }, [editor, getCurrentEditorHtml]);

  const handleDelete = useCallback(() => {
    if (!noteId) {
      // Discarding an unsaved note — cancel any pending autosave so the
      // unmount flush can't recreate what the user just threw away.
      autoSaveControllerRef.current?.cancel();
      pendingAutoSaveHtmlRef.current = undefined;
      setShowMoreMenu(false);
      onGone();
      return;
    }

    if (!deleteConfirm) {
      setDeleteConfirm(true);
      Touch.press();
      deleteTimeoutRef.current = setTimeout(() => {
        setDeleteConfirm(false);
      }, 3000);
      return;
    }

    Touch.gone();
    // Cancel any pending autosave BEFORE deleting — the unmount flush would
    // otherwise write the note again as a new one.
    autoSaveControllerRef.current?.cancel();
    pendingAutoSaveHtmlRef.current = undefined;
    deleteNote(noteId);
    dropNoteDraft(noteId);
    setShowMoreMenu(false);
    onGone();
  }, [noteId, deleteConfirm, deleteNote, onGone]);

  const handleMoveToFolder = useCallback(() => {
    setShowMoreMenu(false);
    setTimeout(() => {
      setShowMoveFolderSheet(true);
    }, 100);
  }, []);

  const handleMoveFolderSelect = useCallback(
    async (folderId: string | null) => {
      const id = await ensureNoteSaved();
      moveNoteToFolder(id, folderId);
      Touch.kept();
    },
    [ensureNoteSaved, moveNoteToFolder],
  );

  // Where the new folder goes: the one the folder sheet was looking into.
  const [newFolderParent, setNewFolderParent] = useState<{ id: string; name: string } | null>(null);
  const handleCreateFolderFromSheet = useCallback((parentId: string | null) => {
    if (!gate()) return;
    const parent = folders.find((folder) => folder.id === parentId);
    setNewFolderParent(parent ? { id: parent.id, name: parent.name } : null);
    setShowCreateFolderSheet(true);
  }, [folders, gate]);

  const handleCreateFolderSubmit = useCallback(
    async (name: string, color?: string, parentId?: string) => {
      if (!gate()) return;
      const folderId = addFolder(name, color, parentId);
      const id = await ensureNoteSaved();
      moveNoteToFolder(id, folderId);
      Touch.kept();
    },
    [addFolder, ensureNoteSaved, moveNoteToFolder, gate],
  );

  /* ───── Scripture actions ───── */

  const handleScripturePress = useCallback(() => {
    Touch.tap();
    if (!IS_NATIVE_EDITOR) {
      // tentap: save cursor position before the sheet steals focus
      editor.injectJS(`window.__savedSelection = window.editor.state.selection.anchor;`);
    }
    // Native editor: scripture insert uses remount approach, no cursor save needed
    setShowScriptureSheet(true);
  }, [editor]);

  const handleScriptureInsert = useCallback(
    (data: { reference: string; text: string; translation?: string; scriptureRef: ScriptureRef }) => {
      setPendingScriptureInsert({
        reference: labelReference(data.reference, data.translation),
        text: data.text,
      });

      // Check for duplicate before updating state — avoids calling
      // updateNote inside the setScriptureRefs updater, which would
      // trigger a Zustand store mutation during React's render phase
      const exists = scriptureRefs.some(
        (r) =>
          r.bookId === data.scriptureRef.bookId &&
          r.chapter === data.scriptureRef.chapter &&
          r.verse === data.scriptureRef.verse &&
          r.verseEnd === data.scriptureRef.verseEnd,
      );

      if (!exists) {
        const updated = [...scriptureRefs, data.scriptureRef];
        setScriptureRefs(updated);

        if (noteId) {
          updateNote(noteId, { scriptureRefs: updated });
        }
      }

      setShowScriptureSheet(false);
    },
    [noteId, updateNote, scriptureRefs],
  );

  const router = useRouter();
  /** The references above the note open the Bible, as ScriptureRefPill does on Android. */
  const openScripture = useCallback((event: { nativeEvent: { rawText: string } }) => {
    const route = referenceToRoute(event.nativeEvent.rawText);
    if (!route) return;
    Touch.tap();
    // The native editor keeps its keyboard over the next page unless it is blurred.
    void editorRef.current?.blur().catch(() => {});
    router.push({
      pathname: '/(tabs)/(bible)/reader',
      params: {
        bookId: String(route.bookId),
        chapter: String(route.chapter),
        ...(route.verse != null ? { verse: String(route.verse) } : {}),
      },
    });
  }, [router]);

  /** Auto-detect: native editor fires onScriptureRefs on every text change.
   *  Parse rawText → ScriptureRef, deduplicate, and persist new ones. */
  const handleNativeScriptureRefs = useCallback(
    (event: UnfoldEditorScriptureRefsEvent) => {
      const nativeRefs = event.nativeEvent.refs;

      const parsed: ScriptureRef[] = [];
      for (const nr of nativeRefs) {
        const route = referenceToRoute(nr.rawText);
        if (!route) continue;
        parsed.push({
          reference: routeToReference(route) ?? nr.rawText,
          bookId: route.bookId,
          chapter: route.chapter,
          verse: route.verse,
          verseEnd: route.verseEnd,
        });
      }

      // Only add refs not already tracked (additive — never removes manual refs)
      const newRefs = parsed.filter(
        (p) =>
          !scriptureRefs.some(
            (r) =>
              r.bookId === p.bookId &&
              r.chapter === p.chapter &&
              r.verse === p.verse &&
              r.verseEnd === p.verseEnd,
          ),
      );

      if (newRefs.length === 0) return;

      const updated = [...scriptureRefs, ...newRefs];
      setScriptureRefs(updated);

      // Opening a note reports its references too. Reading must not change it;
      // the first save after an edit stores them.
      if (noteId && editedRef.current) {
        updateNote(noteId, { scriptureRefs: updated });
      }
    },
    [scriptureRefs, noteId, updateNote],
  );

  /* ───── Toolbar actions ───── */

  const handleUndo = useCallback(() => {
    Touch.tap();
    IS_NATIVE_EDITOR ? editorRef.current?.undo() : editor.undo();
  }, [editor]);

  const handleRedo = useCallback(() => {
    Touch.tap();
    IS_NATIVE_EDITOR ? editorRef.current?.redo() : editor.redo();
  }, [editor]);

  const handleFormat = useCallback((format: EditorFormat) => {
    Touch.tap();
    if (!IS_NATIVE_EDITOR) {
      ({
        bold: editor.toggleBold,
        italic: editor.toggleItalic,
        underline: editor.toggleUnderline,
        strikethrough: editor.toggleStrike,
        h1: () => editor.toggleHeading(1),
        h2: () => editor.toggleHeading(2),
        h3: () => editor.toggleHeading(3),
        blockquote: editor.toggleBlockquote,
        bullet: editor.toggleBulletList,
        ordered: editor.toggleOrderedList,
        checklist: editor.toggleTaskList,
        indent: editor.sink,
        outdent: editor.lift,
      })[format]();
      return;
    }
    const native = editorRef.current;
    if (!native) return;
    if (format === 'bold') void native.toggleBold();
    else if (format === 'italic') void native.toggleItalic();
    else if (format === 'underline') void native.toggleUnderline();
    else if (format === 'strikethrough') void native.toggleStrikethrough();
    else if (format === 'indent') void native.indentList();
    else if (format === 'outdent') void native.outdentList();
    else {
      // Pull fresh state from native — `didChangeSelectionAt` doesn't
      // always fire on tap-to-reposition, so the cached selectionState
      // can be stale. This guarantees correct toggle direction.
      void native.getSelectionState().then((state) => {
        if (format === 'bullet' || format === 'ordered' || format === 'checklist') {
          const command = getNativeListCommand(state.listType, format);
          return command.kind === 'clear-list' ? native.clearList() : native.setList(command.value);
        }
        return native.setBlockType(getNativeBlockTypeCommand(state.blockType, format));
      });
    }
  }, [editor]);

  const activeFormats = useMemo(() => new Set<EditorFormat>(IS_NATIVE_EDITOR ? [
    ...(['bold', 'italic', 'underline', 'strikethrough'] as const).filter((format) => selectionState[format]),
    ...(['h1', 'h2', 'h3', 'blockquote'] as const).filter((format) => selectionState.blockType === format),
    ...(['bullet', 'ordered', 'checklist'] as const).filter((format) => selectionState.listType === format),
  ] : ([
    ['bold', editorState.isBoldActive],
    ['italic', editorState.isItalicActive],
    ['underline', editorState.isUnderlineActive],
    ['strikethrough', editorState.isStrikeActive],
    ['h1', editorState.headingLevel === 1],
    ['h2', editorState.headingLevel === 2],
    ['h3', editorState.headingLevel === 3],
    ['blockquote', editorState.isBlockquoteActive],
    ['bullet', editorState.isBulletListActive],
    ['ordered', editorState.isOrderedListActive],
    ['checklist', editorState.isTaskListActive],
  ] as const).filter(([, isActive]) => isActive).map(([format]) => format)), [editorState, selectionState]);
  const disabledFormats = useMemo(() => new Set<EditorFormat>(IS_NATIVE_EDITOR ? [] : [
    ...(editorState.canSink || editorState.canSinkTaskListItem ? [] : ['indent' as const]),
    ...(editorState.canLift || editorState.canLiftTaskListItem ? [] : ['outdent' as const]),
  ]), [editorState]);

  /* ───── Derived data ───── */

  // Use the reactive note from the store for metadata display (reflects live updates)
  const liveNote = useMemo(
    () => (noteId ? notes.find((n) => n.id === noteId) : undefined),
    [notes, noteId],
  );

  const currentDate = formatDate(
    liveNote?.createdAt ?? existingNote?.createdAt ?? new Date().toISOString(),
  );
  const currentFolder = useMemo(
    () => {
      // A note begun inside a folder says so before its first save.
      const fId = liveNote ? liveNote.folderId : params.folderId;
      return fId ? folders.find((f) => f.id === fId) : undefined;
    },
    [liveNote, params.folderId, folders],
  );
  const wordCount = useMemo(() => countWords(plainNoteWords(liveNote?.content ?? '')), [liveNote?.content]);
  const wordsLabel = wordCount > 0 ? ` \u00B7 ${wordCount.toLocaleString('en-US')} ${wordCount === 1 ? 'word' : 'words'}` : '';
  const isFavorite = liveNote?.isFavorite ?? existingNote?.isFavorite ?? false;

  // Get live scripture refs from the store
  const liveScriptureRefs = liveNote?.scriptureRefs ?? existingNote?.scriptureRefs ?? [];

  /* ───── Render: Note not found ───── */

  if (isMissing()) {
    return (
      <View style={styles.flex}>
        <View style={[clusterFrameStyle, styles.headerAnchor]}>
          <ScreenHeader onBack={beside ? undefined : exitToJournal} />
        </View>
        <MissingNote />
      </View>
    );
  }

  /* ───── Render: Main screen ───── */

  return (
    <View style={styles.flex}>
        {/* ── Header ── */}
        <View
          style={[clusterFrameStyle, styles.headerAnchor]}
          onLayout={handleHeaderLayout}
        >
        <ScreenHeader
          onBack={beside ? undefined : handleBack}
          right={<View style={styles.headerRight}>
            {isKeyboardUp && (
              <>
                <PressFade
                  onPress={handleUndo}
                  disabled={!IS_NATIVE_EDITOR && !editorState.canUndo}
                  style={styles.headerButton}
                  hitSlop={Reach.base}
                  activeOpacity={!IS_NATIVE_EDITOR && !editorState.canUndo ? PressOpacity.none : PressOpacity.default}
                  accessibilityRole="button"
                  accessibilityLabel="Undo note edit"
                  accessibilityState={{ disabled: !IS_NATIVE_EDITOR && !editorState.canUndo }}
                >
                  <ArrowCounterClockwiseIcon
                    size={IconSize.xl}
                    color={!IS_NATIVE_EDITOR && !editorState.canUndo ? colors.textHint : colors.textMuted}
                    weight={IconWeight.base}
                  />
                </PressFade>

                <PressFade
                  onPress={handleRedo}
                  disabled={!IS_NATIVE_EDITOR && !editorState.canRedo}
                  style={styles.headerButton}
                  hitSlop={Reach.base}
                  activeOpacity={!IS_NATIVE_EDITOR && !editorState.canRedo ? PressOpacity.none : PressOpacity.default}
                  accessibilityRole="button"
                  accessibilityLabel="Redo note edit"
                  accessibilityState={{ disabled: !IS_NATIVE_EDITOR && !editorState.canRedo }}
                >
                  <ArrowClockwiseIcon
                    size={IconSize.xl}
                    color={!IS_NATIVE_EDITOR && !editorState.canRedo ? colors.textHint : colors.textMuted}
                    weight={IconWeight.base}
                  />
                </PressFade>

                <PressFade
                  onPress={handleMinimize}
                  style={styles.headerButton}
                  hitSlop={Reach.base}
                  accessibilityRole="button"
                  accessibilityLabel="Minimize note"
                >
                  <ArrowsInSimpleIcon size={IconSize['2xl']} color={colors.textMuted} weight={IconWeight.base} />
                </PressFade>

                {/* Done — dismisses the keyboard and flushes the pending save */}
                <PressFade
                  onPress={handleDismissKeyboard}
                  style={styles.actionButton}
                  accessibilityRole="button"
                  accessibilityLabel="Done editing"
                >
                  <Text style={[styles.actionText, { color: colors.accent }]}>
                    Done
                  </Text>
                </PressFade>
              </>
            )}

            {/* More menu button */}
            <PressScale
              onPress={() => {
                Touch.tap();
                setShowMoreMenu(!showMoreMenu);
                setDeleteConfirm(false);
              }}
              style={styles.headerButton}
              hitSlop={Reach.base}
              activeOpacity={PressOpacity.default}
              testID="note-more-button"
              accessibilityRole="button"
              accessibilityLabel="More options"
            >
              <DotsThreeIcon size={IconSize['2xl']} color={colors.textMuted} weight={IconWeight.base} />
            </PressScale>
          </View>}
        />
        </View>

        <View style={[readableFrameStyle, styles.editorColumn]}>
        {/* ── Metadata row ── */}
        <Hush quiet={writing}>
        <View style={styles.metadataRow}>
          <Text style={[styles.metadataText, { color: colors.textMuted }]}>
            {currentDate}{wordsLabel}
          </Text>
          {currentFolder && (
            <View style={styles.metadataGroup}>
              <Text style={[styles.metadataDot, { color: colors.textMuted }]}>
                {'\u00B7'}
              </Text>
              {currentFolder.color && (
                <View
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: Radius.full,
                    backgroundColor: currentFolder.color,
                  }}
                />
              )}
              <Text style={[styles.metadataText, { color: colors.textMuted }]}>
                {currentFolder.name}
              </Text>
            </View>
          )}
          {isFavorite && (
            <View style={styles.metadataGroup}>
              <Text style={[styles.metadataDot, { color: colors.textMuted }]}>
                {'\u00B7'}
              </Text>
              <StarIcon size={IconSize.xs} color={colors.accent} weight={IconWeight.on} />
            </View>
          )}

          <NoteDetailSaveIndicator
            isKeyboardUp={isKeyboardUp}
            saveState={saveState}
            pendingSave={pendingSave}
            reducedMotion={!!reducedMotion}
            textColor={colors.textMuted}
            iconColor={colors.textMuted}
          />
        </View>
        </Hush>

        {/* ── Scripture references (keyboard down only, non-native — native uses chip strip) ── */}
        {!isKeyboardUp && !IS_NATIVE_EDITOR && liveScriptureRefs.length > 0 && (
          <Animated.View
            entering={reducedMotion ? undefined : Arrive.soft()}
            exiting={reducedMotion ? undefined : Leave.quick()}
            style={styles.scriptureSection}
          >
            {liveScriptureRefs.map((ref, idx) => (
              <ScriptureRefPill key={`${ref.reference}-${idx}`} reference={ref} size="regular" />
            ))}
          </Animated.View>
        )}

        {/* ── Title — always a TextInput (read-only for non-premium) ── */}
        <WritingField
          ref={titleInputRef}
          testID="note-title-input"
          value={title}
          onChangeText={handleTitleChange}
          placeholder="Title"
          editable={mayWrite}
          autoFocus={isNewNote && mayWrite && mayAutoFocus}
          style={[
            styles.titleInput,
            { color: colors.text, fontFamily: titleFontFamily },
          ]}
          returnKeyType="next"
          onSubmitEditing={() => {
            IS_NATIVE_EDITOR ? editorRef.current?.focus() : editor.focus('end');
          }}
          blurOnSubmit={false}
          maxLength={200}
          accessibilityLabel="Note title"
          accessibilityHint={mayWrite ? 'Edits the note title' : 'Shows the note title'}
          accessibilityValue={{ text: title }}
        />

        {/* ── Accent divider ── */}
        <View
          style={[
            styles.titleDivider,
            getTitleDividerPresentation({
              isKeyboardUp,
              accentColor: colors.accent,
              borderColor: colors.border,
            }),
          ]}
        />

        {/* ── Editor body ── */}
        <View onLayout={handleEditorLayout} style={[styles.editorContainer, { backgroundColor: colors.background }]}>
          {IS_NATIVE_EDITOR ? (
            <>
            <UnfoldEditor
              key={nativeEditorInstance}
              ref={editorRef}
              initialHtml={nativeInitialContent}
              onChangeHtml={(e: UnfoldEditorChangeHtmlEvent) => {
                latestHtmlRef.current = e.nativeEvent.html;
                scheduleAutoSave(e.nativeEvent.html);
              }}
              onScriptureRefs={handleNativeScriptureRefs}
              onScripturePress={openScripture}
              onEditorFocus={() => { /* native editor focused */ }}
              onEditorBlur={() => { /* native editor blurred */ }}
              onEditorSelectionChange={(e: { nativeEvent: UnfoldEditorSelectionState }) => {
                // Skip setState when only `start`/`end` changed (rapid typing
                // at a fixed format). Nothing in this screen reads them and
                // the toolbar only re-renders off the formatting fields — so
                // short-circuiting here avoids ~60 React re-renders per second
                // during fast typing (root cause of the visible micro-jump).
                const next = e.nativeEvent;
                lastSelectionAtRef.current = Date.now();
                setSelectionState(prev =>
                  shouldReuseSelectionFormattingState(prev, next)
                    ? prev
                    : next,
                );
              }}
              placeholder={'Write'}
              editable={mayWrite}
              // Only on opening: text from another device must not take the keyboard.
              autoFocus={shouldAutoFocus && !isNewNote && nativeEditorInstance === 0 && mayAutoFocus}
              keyboardAppearance={isDark ? 'dark' : 'light'}
              colorScheme={isDark ? 'dark' : 'light'}
              keyboardToolbarHeight={nativeEditorToolbarInset}
              bottomOverlayInset={nativeEditorBottomOverlayInset}
              accessibilityLabel="Note body"
              accessibilityHint={mayWrite ? 'Edits the note body' : 'Shows the note body'}
              accessibilityValue={{ text: stripHtml(latestHtmlRef.current) }}
              style={styles.richText}
            />
            {nativeEditorMasked && (
              <Animated.View
                exiting={reducedMotion ? undefined : Leave.quick()}
                pointerEvents="none"
                style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]}
              />
            )}
            </>
          ) : (
            <>
              <RichText
                editor={editor}
                style={[styles.richText, { backgroundColor: colors.background }]}
              />
              {/* Solid overlay hides WebView white flash */}
              {!editorReady && (
                <Animated.View
                  exiting={reducedMotion ? undefined : Leave.quick()}
                  pointerEvents="none"
                  style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]}
                />
              )}
            </>
          )}
        </View>

        {/* ── Tags section (keyboard down only) ── */}
        {!isKeyboardUp && liveNote && liveNote.tags.length > 0 && (
          <Animated.View
            entering={reducedMotion ? undefined : Arrive.soft()}
            exiting={reducedMotion ? undefined : Leave.quick()}
            style={styles.tagsSection}
          >
            <View style={styles.tagsWrap}>
              {liveNote.tags.map((tag) => (
                <View
                  key={tag}
                  style={[
                    styles.tagPill,
                    {
                      backgroundColor: alpha(colors.accent, Tint.soft),
                      borderColor: alpha(colors.accent, Tint.line),
                    },
                  ]}
                >
                  <Text style={[styles.tagPillText, { color: colors.accent }]}>
                    #{tag}
                  </Text>
                </View>
              ))}
            </View>
          </Animated.View>
        )}
        </View>

        {/* ── Compact editor actions (whenever the keyboard is up) ── */}
        {mayWrite && (IS_NATIVE_EDITOR || editorState.isReady) && isKeyboardUp && (
          <View
            testID="note-editor-toolbar"
            onLayout={handleToolbarLayout}
            style={[
              styles.toolbar,
              {
                position: 'absolute',
                bottom: keyboardHeight,
                left: 0,
                right: 0,
                borderTopColor: colors.border,
                backgroundColor: alpha(colors.background, Veil.nearly),
              },
            ]}
          >
            <View style={clusterFrameStyle}>
            {showFormatting ? <EditorFormatting active={activeFormats} disabled={disabledFormats} onPress={handleFormat} /> : null}
            <CompactEditorToolbar
              formattingExpanded={showFormatting}
              onOpenFormatting={() => setShowFormatting((visible) => !visible)}
              onInsertScripture={handleScripturePress}
            />
            </View>
          </View>
        )}

      {showMoreMenu && (
        <Menu
          testID="note-more-menu-overlay"
          backdropTestID="note-more-menu-backdrop"
          closeLabel="Dismiss more options"
          onClose={dismissMoreMenu}
          place={moreMenuPlacement}
          items={[
            {
              key: 'share',
              label: 'Share',
              icon: <ArrowUpRightIcon />,
              onPress: handleShare,
              testID: 'note-more-share',
              accessibilityLabel: 'Share note',
              accessibilityHint: 'Opens the share sheet for this note',
            },
            {
              key: 'favorite',
              label: isFavorite ? 'Remove favorite' : 'Favorite',
              icon: <StarIcon />,
              selected: isFavorite,
              onPress: handleToggleFavorite,
              testID: 'note-more-toggle-favorite',
              accessibilityLabel: isFavorite ? 'Remove favorite' : 'Add to favorites',
              accessibilityHint: isFavorite ? 'Removes this note from favorites' : 'Marks this note as a favorite',
            },
            {
              key: 'move',
              label: currentFolder ? `Folder: ${currentFolder.name}` : 'Move',
              icon: <FolderSimpleIcon />,
              onPress: handleMoveToFolder,
              testID: 'note-more-move-to-folder',
              accessibilityLabel: currentFolder ? `Move note from ${currentFolder.name}` : 'Move to folder',
              accessibilityHint: 'Opens the folder picker for this note',
            },
            {
              key: 'delete',
              label: deleteConfirm ? 'Tap again to delete' : noteId ? 'Delete note' : 'Discard note',
              icon: <TrashIcon />,
              destructive: true,
              onPress: handleDelete,
              testID: 'note-more-delete',
              accessibilityLabel: deleteConfirm ? 'Confirm delete note' : noteId ? 'Delete note' : 'Discard note',
              accessibilityHint: deleteConfirm ? 'Deletes this note. Tap outside the menu to cancel.' : 'Shows a confirmation before deleting',
            },
          ]}
        />
      )}

      {/* Scripture search bottom sheet */}
      <ScriptureSearchSheet
        visible={showScriptureSheet}
        onClose={() => setShowScriptureSheet(false)}
        onInsert={handleScriptureInsert}
        existingRefs={scriptureRefs}
      />

      {/* Move to Folder sheet */}
      <MoveFolderSheet
        visible={showMoveFolderSheet}
        onClose={() => setShowMoveFolderSheet(false)}
        folders={folders}
        currentFolderId={currentFolder?.id}
        onSelect={handleMoveFolderSelect}
        onCreateFolder={handleCreateFolderFromSheet}
      />

      <CreateFolderSheet
        visible={showCreateFolderSheet}
        onClose={() => setShowCreateFolderSheet(false)}
        onSubmit={handleCreateFolderSubmit}
        parentFolderId={newFolderParent?.id}
        parentFolderName={newFolderParent?.name}
      />
    </View>
  );
}

/* ─────────────────────────────────────────────────────────
 * Styles
 * ───────────────────────────────────────────────────────── */

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  headerAnchor: {
    position: 'relative',
  },
  editorColumn: {
    flex: 1,
  },
  headerButton: {
    width: Size.touch,
    height: Size.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['1'],
  },
  actionButton: {
    minWidth: Size.touch,
    minHeight: Size.touch,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing['2'],
    paddingVertical: Spacing['2'],
  },
  actionText: {
    ...Type.line.medium.base,
  },
  metadataRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing['1.5'],
    paddingHorizontal: Page.gutter,
    marginTop: Spacing['2'],
    marginBottom: Spacing['1'],
  },
  metadataGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    maxWidth: '100%',
    gap: Spacing['1.5'],
  },
  metadataDot: {
    ...Type.line.medium.xs,
  },
  metadataText: {
    flexShrink: 1,
    ...Type.line.medium.xs,
    letterSpacing: Tracking.wide,
  },
  scriptureSection: {
    paddingHorizontal: Page.gutter,
    marginTop: Spacing['2'],
    marginBottom: Spacing['1'],
    gap: Spacing['2'],
  },
  titleInput: {
    ...Typography.displayLg,
    paddingHorizontal: Page.gutter,
    paddingTop: Spacing['4'],
    paddingBottom: Spacing['3'],
  },
  titleDivider: {
    width: 40,
    height: Stroke.strong,
    borderRadius: Radius.full,
    marginHorizontal: Page.gutter,
    marginBottom: Spacing['1'],
  },
  editorContainer: {
    flex: 1,
    position: 'relative',
    paddingHorizontal: Spacing['2'],
  },
  richText: {
    flex: 1,
  },
  tagsSection: {
    paddingHorizontal: Page.gutter,
    marginTop: Spacing['2'],
    paddingBottom: Spacing['6'],
  },
  tagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing['2'],
  },
  tagPill: {
    paddingHorizontal: Spacing['3'],
    paddingVertical: Spacing['1.5'],
    borderRadius: Corner.badgeLarge,
    borderWidth: Stroke.line,
  },
  tagPillText: {
    ...Type.line.medium.xs,
  },
  toolbar: {
    borderTopWidth: Stroke.hair,
    paddingBottom: Platform.OS === 'ios' ? NOTEBOOK_TOOLBAR_BOTTOM_PADDING_IOS : 0,
  },
});
