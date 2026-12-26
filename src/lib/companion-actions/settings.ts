/** Reminders, how the app looks and reads, and the companion itself. */
import { onIPad } from '@/lib/adaptive-layout';
import { DEVICE_WORD } from '@/lib/device-word';
import { ACCENT_THEMES, type AccentThemeId } from '@/constants/colors';
import {
  COMPANION_HALOS,
  COMPANION_SHAPES,
  COMPANION_SHAPE_LABELS,
  COMPANION_TONE_LABELS,
  COMPANION_TONE_NAMES,
  useCompanionLook,
  type CompanionHalo,
  type CompanionShape,
  type CompanionTone,
} from '@/lib/companion-look';
import { COMPANION_FORM_SHAPES, COMPANION_FORMS, type CompanionForm } from '@/lib/companion-forms';
import { COMPANION_PERSONALITIES, resolveCompanionPersonality, type CompanionPersonality } from '@/lib/companion-personality';
import { commitDailyReminderSetting, requestNotificationPermissions } from '@/lib/notifications';
import { chooseYear, useYearChoice, YEAR_KEEP_WORDS, YEAR_KEEPS, type YearEaster, type YearKeep } from '@/lib/church-year-choice';
import { FONT_SIZE_VALUES } from '@/lib/reading-size';
import { PASSCODE, setJournalLock, unlocksWith, useJournalLock } from '@/lib/journal-lock';
import { getSoundEffectsEnabled, setSoundEffectsEnabled } from '@/lib/success-cues';
import { isTouchEnabled, setTouchEnabled } from '@/lib/touch-setting';
import { COMPANION_NAME_MAX_LENGTH, resolveCompanionDisplayName } from '@/lib/support-clarity';
import type { ReadingMargin } from '@/lib/reading-margins';
import { READING_FONTS, useUnfoldStore, type FontSize, type ReadingFontId, type ThemeMode, type UserProfile } from '@/lib/store';
import type { ActionArgs, ActionOutcome, CompanionActionDefinition } from './types';
import { tidy } from './values';

type WritingStyle = UserProfile['writingStyle'];

const state = () => useUnfoldStore.getState();
const user = () => state().user;
const said = (value: unknown) => String(value ?? '');

const SETTINGS = (section?: string) => ({ pathname: '/(tabs)/(you)/settings', ...(section ? { params: { section } } : {}) });

const premium = (title: string, text: string): ActionOutcome => ({
  state: 'opened', text, title, detail: 'Part of Premium', open: { label: 'See Premium', href: { pathname: '/paywall' } }, mood: 'gentle',
});

const choose = (id: string, title: string, text: string, choices: readonly { label: string; value: string }[], arg = 'value'): ActionOutcome => ({
  state: 'offered', title, text, options: choices.map(({ label, value }) => ({ label, call: { id, args: { [arg]: value } } })), keep: 'Leave it',
});

/** A setting with a word for each value: asks when it has no value, and undoes to the old one. */
function setting<T extends string>({ id, title, ask, choices, read, write, text, icon, group, example, needsPremium, free }: {
  id: string;
  title: string;
  example: string;
  ask: string;
  icon: CompanionActionDefinition['icon'];
  group: CompanionActionDefinition['group'];
  choices: readonly { label: string; value: T }[];
  read: () => T;
  write: (value: T) => void;
  text: (label: string, value: T) => string;
  needsPremium?: string;
  /** The one value that doesn't need it. */
  free?: T;
}): CompanionActionDefinition {
  return {
    id, group, icon, title, example, member: Boolean(needsPremium),
    run: ({ value }, { isPremium }) => {
      if (needsPremium && !isPremium && value !== free) return premium(title, needsPremium);
      const next = choices.find((choice) => choice.value === value);
      if (!next) return choose(id, title, ask, choices);
      const before = read();
      if (before === next.value) return { state: 'done', title, detail: next.label, text: 'It’s already set that way.' };
      write(next.value);
      return {
        state: 'done', title, detail: next.label, text: text(next.label, next.value),
        undo: { id, args: { value: before } }, reaction: 'nod',
      };
    },
  };
}

const THEMES = [{ label: 'Light', value: 'light' }, { label: 'Dark', value: 'dark' }, { label: `Match my ${DEVICE_WORD}`, value: 'system' }] as const;
const DURATIONS = [{ label: '5 minutes', value: '5' }, { label: '15 minutes', value: '15' }, { label: '30 minutes', value: '30' }] as const;
const TONES = [{ label: 'Like a friend', value: 'warm' }, { label: 'Straight to the point', value: 'direct' }, { label: 'With beauty', value: 'poetic' }] as const;
const DEPTHS = [{ label: 'Keep it simple', value: 'simple' }, { label: 'A good balance', value: 'balanced' }, { label: 'Take me deeper', value: 'theological' }] as const;
const TRANSLATIONS = [{ label: 'BSB', value: 'BSB' }, { label: 'KJV', value: 'KJV' }] as const;
const SIZE_LABELS: Record<FontSize, string> = { small: 'Small', medium: 'Medium', large: 'Large', xlarge: 'Extra large', xxlarge: 'Largest' };
const SIZES = Object.keys(FONT_SIZE_VALUES) as FontSize[];
const MARGINS = [{ label: 'Narrow', value: 'narrow' }, { label: 'Medium', value: 'medium' }, { label: 'Wide', value: 'wide' }] as const;
const nameOf = (form: CompanionForm) => (form in COMPANION_SHAPE_LABELS ? COMPANION_SHAPE_LABELS[form as CompanionShape] : cap(form));
const HALO_LABELS: Record<CompanionHalo, string> = { ring: 'Ring', twin: 'Two rings', stars: 'Stars', laurel: 'Laurel' };
const cap = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

const HOLY_NAME = /\b(?:god|jesus|christ|lord|holy spirit|yahweh|jehovah|messiah)\b/i;

const style = (): WritingStyle => ({
  ...user()?.writingStyle,
  tone: user()?.writingStyle?.tone ?? 'warm',
  depth: user()?.writingStyle?.depth ?? 'balanced',
  faithBackground: user()?.writingStyle?.faithBackground ?? 'growing',
} as WritingStyle);

const update = (changes: Partial<UserProfile>) => state().updateUser(changes);
const isOff = ({ on }: ActionArgs) => on === false;

/** "7:30 PM" to the 24-hour text that check-in times are kept in. */
function toClock(time: string): string {
  const [, hour, minute, half] = time.match(/^(\d{1,2}):(\d{2}) (AM|PM)$/) ?? [];
  return `${String((Number(hour) % 12) + (half === 'PM' ? 12 : 0)).padStart(2, '0')}:${minute}`;
}

const notificationsOff = (title: string): ActionOutcome => ({
  state: 'failed', title, text: `Notifications are off for Unfold on this ${DEVICE_WORD}. Turn them on in Settings and ask me again.`,
  open: { label: 'Open Settings', href: { pathname: 'settings:' } },
});

function checkIn(kind: 'midday' | 'evening'): CompanionActionDefinition {
  const id = `reminder.${kind}`;
  const title = kind === 'midday' ? 'Midday check-in' : 'Evening wind-down';
  return {
    id, group: 'reminders', icon: kind === 'midday' ? 'sun' : 'moon', title, member: true,
    example: kind === 'midday' ? 'Turn on my midday check-in' : 'Remind me to wind down at 9 pm',
    run: async (args, { isPremium }) => {
      if (!isPremium) return premium(title, kind === 'midday' ? 'A midday check-in comes with Premium.' : 'The evening wind-down comes with Premium.');
      const store = state();
      const wasOn = kind === 'midday' ? store.middayCheckInEnabled : store.eveningWindDownEnabled;
      const wasAt = kind === 'midday' ? store.middayCheckInTime : store.eveningWindDownTime;
      const setOn = kind === 'midday' ? store.setMiddayCheckInEnabled : store.setEveningWindDownEnabled;
      const setAt = kind === 'midday' ? store.setMiddayCheckInTime : store.setEveningWindDownTime;
      const byDay = kind === 'midday' ? store.middayCheckInByDay : store.eveningWindDownByDay;
      const setByDay = kind === 'midday' ? store.setMiddayCheckInByDay : store.setEveningWindDownByDay;
      const time = args.clock ? said(args.clock) : args.time ? toClock(said(args.time)) : null;
      const on = !isOff(args);
      if (on && !args.undo && !await requestNotificationPermissions()) return notificationsOff(title);
      // Days that kept the usual time move with it, as they do on the schedule page.
      if (args.days) setByDay(JSON.parse(said(args.days)) as typeof byDay);
      else if (time && byDay) setByDay(Object.fromEntries(Object.entries(byDay).map(([day, at]) => [day, at === wasAt ? time : at])));
      if (time) setAt(time);
      setOn(on);
      const varies = on && byDay !== null && Object.values(byDay).some((at) => at !== wasAt);
      return {
        state: 'done', title, detail: on ? (args.time ? said(args.time) : 'On') : 'Off',
        wordsMatter: varies,
        text: varies ? 'It’s on. Some days have a time of their own, and those stay.' : on ? 'I’ll look out for you.' : 'It’s off. You can bring it back any time.',
        undo: { id, args: { on: wasOn, clock: wasAt, undo: true, ...(byDay ? { days: JSON.stringify(byDay) } : {}) } },
        open: { label: 'Schedule', href: { pathname: '/(tabs)/(you)/checkin-schedule', params: { type: kind } } },
        form: on ? (kind === 'midday' ? 'sun' : 'moon') : undefined, mood: kind === 'evening' && on ? 'sleepy' : undefined,
      };
    },
  };
}

export const SETTING_ACTIONS: CompanionActionDefinition[] = [
  {
    id: 'reminder.daily',
    group: 'reminders',
    icon: 'bell',
    title: 'Set my daily reminder',
    example: 'Remind me every day at 7 am',
    run: async (args) => {
      const before = { on: user()?.dailyReminderEnabled ?? Boolean(user()?.reminderTime), time: user()?.reminderTime ?? '8:00 AM' };
      const title = 'Daily reminder';
      if (isOff(args)) {
        if (!await commitDailyReminderSetting(false, before.time, update)) return { state: 'failed', title, text: 'That didn’t work. Try again.' };
        if (args.undo && args.time) update({ reminderTime: said(args.time) });
        return {
          state: 'done', title, detail: 'Off', text: 'No more reminders. I’ll still be here.',
          undo: { id: 'reminder.daily', args: { on: true, time: before.time, undo: true } },
        };
      }
      const wanted = args.time ? said(args.time) : null;
      if (!wanted && args.on !== true) {
        return choose('reminder.daily', title, 'When should I find you?', ['6:00 AM', '8:00 AM', '12:00 PM', '9:00 PM'].map((time) => ({ label: time, value: time })), 'time');
      }
      const time = wanted ?? before.time;
      if (!await commitDailyReminderSetting(true, time, update)) {
        return notificationsOff(title);
      }
      return {
        state: 'done', title, detail: `Every day at ${time}`, text: `I’ll find you at ${time}.`,
        undo: { id: 'reminder.daily', args: { on: before.on, time: before.time, undo: true } }, form: 'bell', reaction: 'nod',
      };
    },
  },
  checkIn('midday'),
  checkIn('evening'),
  setting<ThemeMode>({
    id: 'look.theme', group: 'look', icon: 'moon', title: 'Light or dark', example: 'Switch to light mode',
    ask: 'Which would you like?', choices: THEMES, read: () => user()?.themeMode ?? 'dark', write: (themeMode) => update({ themeMode }),
    text: (_label, value) => (value === 'light' ? 'Bright and clear.' : value === 'dark' ? 'Easy on the eyes.' : `I’ll follow your ${DEVICE_WORD}.`),
  }),
  setting<AccentThemeId>({
    id: 'look.accent', group: 'look', icon: 'palette', title: 'Accent color', example: 'Change the accent to rose',
    ask: 'Pick a color.', choices: ACCENT_THEMES.map(({ id, name }) => ({ label: name, value: id })),
    read: () => user()?.accentTheme ?? 'gold', write: (accentTheme) => update({ accentTheme }),
    text: (label) => `${label} it is.`, needsPremium: 'Accent colors come with Premium.', free: 'gold',
  }),
  setting<ReadingFontId>({
    id: 'look.font', group: 'look', icon: 'text', title: 'Reading font', example: 'Change the reading font to Lora',
    ask: 'Which one reads best to you?', choices: READING_FONTS.map(({ id, name }) => ({ label: name, value: id })),
    read: () => user()?.readingFont ?? 'source-serif', write: (readingFont) => update({ readingFont }),
    text: (label) => `Your readings are in ${label} now.`, needsPremium: 'Reading fonts come with Premium.',
  }),
  setting<ReadingMargin>({
    id: 'look.margins', group: 'look', icon: 'text', title: 'Margins in my readings', example: 'Make the margins wider',
    ask: 'How much space beside the words?', choices: MARGINS, read: () => state().readingMargin, write: (margin) => state().setReadingMargin(margin),
    text: (_label, value) => (value === 'narrow' ? 'More words on each line now.' : value === 'wide' ? 'More room around the words now.' : 'Back to the middle.'),
  }),
  {
    id: 'look.size', group: 'look', icon: 'text', title: 'Text size', example: 'Make the text bigger',
    run: ({ value, step }) => {
      const before = user()?.fontSize ?? 'medium';
      const at = SIZES.indexOf(before);
      const next = step ? SIZES[Math.min(SIZES.length - 1, Math.max(0, at + Number(step)))] : SIZES.find((size) => size === value);
      if (!next) return choose('look.size', 'Text size', 'How big?', SIZES.map((size) => ({ label: SIZE_LABELS[size], value: size })));
      if (next === before) return { state: 'done', title: 'Text size', detail: SIZE_LABELS[next], wordsMatter: true, text: step && Number(step) > 0 ? 'That’s as large as it goes.' : 'It’s already that size.' };
      update({ fontSize: next });
      return {
        state: 'done', title: 'Text size', detail: SIZE_LABELS[next], text: SIZES.indexOf(next) > at ? 'Bigger.' : 'Smaller.',
        undo: { id: 'look.size', args: { value: before } }, reaction: 'nod',
      };
    },
  },
  {
    id: 'look.sound', group: 'look', icon: 'sound', title: 'Sound effects', example: 'Turn off sounds',
    run: (args) => {
      const before = getSoundEffectsEnabled();
      const on = !isOff(args);
      setSoundEffectsEnabled(on);
      return { state: 'done', title: 'Sound effects', detail: on ? 'On' : 'Off', text: on ? 'Sounds are on.' : 'Quiet now.', undo: { id: 'look.sound', args: { on: before } } };
    },
  },
  {
    id: 'journal.lock', group: 'journal', icon: 'gear', title: 'Lock my journal', example: 'Lock my journal',
    run: async (args) => {
      const title = 'Journal lock';
      const before = useJournalLock.getState().enabled;
      const on = !isOff(args);
      if (before === on) return { state: 'done', title, detail: on ? 'On' : 'Off', text: on ? 'It’s locked already.' : 'It isn’t locked.' };
      if (on && await unlocksWith().catch(() => 'nothing') === 'nothing') {
        return { state: 'failed', title, text: `Set a ${PASSCODE} on this ${DEVICE_WORD} first. Then I can lock it.` };
      }
      if (!await setJournalLock(on)) return { state: 'dismissed', title, text: on ? 'I left it open.' : 'It stays locked.' };
      return {
        state: 'done', title, detail: on ? 'On' : 'Off',
        text: on ? 'It locks when you leave the app, and then only you can open it. While it’s locked, I can’t look in your entries, prayers or notebook. What you wrote can still show elsewhere, such as in readings, the Bible and here with me.' : 'It opens without asking now.', wordsMatter: true,
        undo: { id: 'journal.lock', args: { on: before } },
      };
    },
  },
  {
    id: 'look.touch', group: 'look', icon: 'vibration', title: 'Vibration', example: 'Turn off vibration',
    run: (args) => {
      if (onIPad()) return { state: 'done', title: 'Vibration', detail: 'Not on iPad', wordsMatter: true, text: 'An iPad can’t vibrate, so there is nothing to change here.' };
      const before = isTouchEnabled();
      const on = !isOff(args);
      setTouchEnabled(on);
      return { state: 'done', title: 'Vibration', detail: on ? 'On' : 'Off', text: on ? 'Vibration is on.' : 'Vibration is off.', undo: { id: 'look.touch', args: { on: before } } };
    },
  },
  setting<YearKeep>({
    id: 'year.keep', group: 'look', icon: 'sun', title: 'How you keep the church year', example: 'Change how I keep the church year',
    ask: 'How do you keep the year?', choices: YEAR_KEEPS.map((value) => ({ value, label: YEAR_KEEP_WORDS[value].label })), read: () => useYearChoice.getState().keep,
    write: (keep) => chooseYear({ keep }), text: (_label, value) => (value === 'none' ? 'I’ve taken the year off Today.' : 'The year will show it that way.'),
  }),
  setting<YearEaster>({
    id: 'year.easter', group: 'look', icon: 'sun', title: 'Which Easter you keep', example: 'Follow the Orthodox Easter',
    ask: 'Which Easter do you keep?', choices: [{ label: 'Western', value: 'western' }, { label: 'Orthodox', value: 'eastern' }], read: () => useYearChoice.getState().easter,
    write: (easter) => chooseYear({ easter }), text: (label) => `The year follows the ${label} dates now.${useYearChoice.getState().keep === 'none' ? ' It’s still off, so ask me to turn on the church year to see it.' : ''}`,
  }),
  setting<'5' | '15' | '30'>({
    id: 'reading.length', group: 'readings', icon: 'clock', title: 'How long my readings are', example: 'Make my readings shorter',
    ask: 'How long would you like to sit with it?', choices: DURATIONS, read: () => String(user()?.readingDuration ?? 15) as '5' | '15' | '30',
    write: (value) => update({ readingDuration: Number(value) as 5 | 15 | 30 }), text: (label) => `New days will be about ${label}.`,
  }),
  setting<NonNullable<WritingStyle['tone']>>({
    id: 'reading.tone', group: 'readings', icon: 'chat', title: 'How my readings sound', example: 'Make my readings more direct',
    ask: 'How should they speak to you?', choices: TONES, read: () => style().tone, write: (tone) => update({ writingStyle: { ...style(), tone } }),
    text: () => 'New days will sound that way.',
  }),
  setting<NonNullable<WritingStyle['depth']>>({
    id: 'reading.depth', group: 'readings', icon: 'compass', title: 'How deep they go', example: 'Take my readings deeper',
    ask: 'How deep shall we go?', choices: DEPTHS, read: () => style().depth, write: (depth) => update({ writingStyle: { ...style(), depth } }),
    text: () => 'New days will go there.',
  }),
  {
    id: 'bible.translation', group: 'bible', icon: 'book', title: 'Bible translation', example: 'Switch to KJV',
    run: ({ value, readings }) => {
      const title = 'Bible translation';
      const next = TRANSLATIONS.find((choice) => choice.value === value);
      if (!next) return choose('bible.translation', title, 'Which translation?', TRANSLATIONS);
      // The Bible and the readings each keep one, and they can differ.
      const before = { bible: state().bibleReaderSettings.translation, readings: user()?.bibleTranslation ?? 'BSB' };
      const written = readings ? said(readings) as typeof before.readings : next.value;
      if (before.bible === next.value && before.readings === written) return { state: 'done', title, detail: next.label, text: 'It’s already set that way.' };
      state().updateBibleReaderSettings({ translation: next.value });
      update({ bibleTranslation: written });
      return {
        state: 'done', title, detail: next.label, text: `Your Bible is in ${next.label} now.`,
        undo: { id: 'bible.translation', args: { value: before.bible, readings: before.readings } }, reaction: 'nod',
      };
    },
  },
  setting<CompanionPersonality>({
    id: 'companion.manner', group: 'companion', icon: 'chat', title: 'How you talk with me', example: 'Be more encouraging',
    ask: 'How would you like me to be?', choices: COMPANION_PERSONALITIES.map(({ label, value }) => ({ label, value })),
    read: () => resolveCompanionPersonality(user()?.companionPersonality), write: (companionPersonality) => update({ companionPersonality }),
    text: (_label, value) => (value === 'thoughtful' ? 'I’ll bring my questions.' : value === 'encouraging' ? 'I’m with you. Let’s go.' : 'Softly, then.'),
  }),
  setting<CompanionShape>({
    id: 'companion.shape', group: 'companion', icon: 'spark', title: 'Your shape', example: 'Be a star from now on',
    ask: 'What shall I be from now on?', choices: COMPANION_SHAPES.map((value) => ({ label: COMPANION_SHAPE_LABELS[value], value })),
    read: () => useCompanionLook.getState().shape, write: (shape) => useCompanionLook.getState().setShape(shape),
    text: () => 'This feels like me.',
  }),
  setting<CompanionTone>({
    id: 'companion.tone', group: 'companion', icon: 'palette', title: 'Your color', example: 'Turn blue',
    ask: 'What color am I?', choices: COMPANION_TONE_NAMES.map((value) => ({ label: COMPANION_TONE_LABELS[value], value })),
    read: () => useCompanionLook.getState().tone, write: (tone) => useCompanionLook.getState().setTone(tone),
    text: (label) => `How do I look in ${label.toLowerCase()}?`,
  }),
  setting<CompanionHalo>({
    id: 'companion.halo', group: 'companion', icon: 'spark', title: 'Your halo', example: 'Give yourself a laurel halo',
    ask: 'Which halo suits me?', choices: COMPANION_HALOS.map((value) => ({ label: HALO_LABELS[value], value })),
    read: () => useCompanionLook.getState().halo, write: (halo) => useCompanionLook.getState().setHalo(halo),
    text: () => (COMPANION_FORM_SHAPES[useCompanionLook.getState().shape].halo
      ? 'I like it up here.'
      : `I’ll keep it. ${COMPANION_SHAPE_LABELS[useCompanionLook.getState().shape]} shines without a halo, so you’ll see it in another shape.`),
  }),
  {
    id: 'companion.turn', group: 'companion', icon: 'spark', title: 'Turn into something', example: 'Turn into a star',
    run: ({ form }) => {
      const next = COMPANION_FORMS.find((name) => name === form);
      if (!next) {
        const names = COMPANION_FORMS.filter((name) => name !== 'pearl');
        return choose('companion.turn', 'Turn into something', 'Watch this. What shall I be?', names.map((name) => ({ label: nameOf(name), value: name })), 'form');
      }
      // Itself is the shape its reader chose.
      const becomes = next === 'pearl' ? useCompanionLook.getState().shape : next;
      return { state: 'dismissed', text: next === 'pearl' ? 'Just me again.' : 'Ta-da.', title: nameOf(becomes), form: becomes, mood: 'playful' };
    },
  },
  {
    id: 'companion.rename', group: 'companion', icon: 'user', title: 'Give you a name', example: 'I’ll call you Theo',
    run: ({ name, clear }) => {
      const before = resolveCompanionDisplayName(user()?.companionName, state().companionName);
      const next = clear ? '' : tidy(said(name)).slice(0, COMPANION_NAME_MAX_LENGTH);
      if (!next && !clear) {
        return { state: 'asking', ask: 'name', text: 'I’d love that. What will you call me?', title: 'My name', keep: 'Not now', mood: 'joyful' };
      }
      if (HOLY_NAME.test(next)) {
        return { state: 'asking', ask: 'name', text: 'That name is God’s, not mine. What else could you call me?', title: 'My name', keep: 'Not now', mood: 'gentle' };
      }
      const undoArgs: ActionArgs = before ? { name: before } : { clear: true };
      update({ companionName: next });
      state().setCompanionName(next || null);
      return {
        state: 'done', title: 'My name', detail: next || 'Companion', text: next ? `${next}. I like that.` : 'Just Companion, then.',
        undo: { id: 'companion.rename', args: undoArgs }, reaction: 'hug', mood: 'joyful',
      };
    },
  },
  {
    id: 'you.rename', group: 'you', icon: 'user', title: 'Change my name', example: 'Call me Sam',
    run: ({ name }) => {
      const before = user()?.name ?? '';
      const next = tidy(said(name)).slice(0, COMPANION_NAME_MAX_LENGTH);
      if (!next) return { state: 'asking', ask: 'name', text: 'What should I call you?', title: 'Your name', keep: 'Never mind', mood: 'listening' };
      update({ name: next });
      return {
        state: 'done', title: 'Your name', detail: next, text: `Good to know you, ${next}.`,
        ...(before ? { undo: { id: 'you.rename', args: { name: before } } } : {}), reaction: 'greet',
      };
    },
  },
  {
    id: 'settings.open', group: 'you', icon: 'gear', title: 'Open Settings', example: 'Open settings',
    run: ({ section }) => ({
      state: 'opened', go: true, text: 'Here you go.', title: 'Settings', open: { label: 'Open', href: SETTINGS(section ? said(section) : undefined) },
    }),
  },
  {
    id: 'account.reset', group: 'you', icon: 'trash', title: 'Delete my data', example: 'Delete all my data',
    run: () => ({
      state: 'opened', text: 'That one is only yours to do, so I’ll take you to it. It explains what goes, and asks twice.',
      title: 'Privacy and your data', open: { label: 'Take me there', href: SETTINGS('data') }, mood: 'tender',
    }),
  },
];


