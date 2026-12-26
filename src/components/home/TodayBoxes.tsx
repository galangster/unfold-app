import { memo, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import Animated from 'react-native-reanimated';
import { useShallow } from 'zustand/react/shallow';
import { PlusIcon } from '@/components/icons';
import { Breathing } from '@/components/light/Breathing';
import { DayLand } from '@/components/light/DayLand';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { LAND_SHAPE, PictureBox } from '@/components/ui/PictureBox';
import { PressScale } from '@/components/ui/PressScale';
import { Sheet } from '@/components/ui/Sheet';
import { alpha } from '@/components/ui/utils/alpha';
import { Tracking } from '@/constants/fonts';
import { Delay } from '@/constants/animations';
import { Corner, Radius } from '@/constants/radius';
import { Page, PressOpacity, Size, Spacing, Stroke } from '@/constants/spacing';
import { Tint } from '@/constants/tint';
import { TextCap, Type } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useAppForegrounded } from '@/hooks/useAppForegrounded';
import { Arrive } from '@/lib/arrive';
import { beginQuestionAbout } from '@/lib/ask-companion';
import { readerHref, referenceToRoute } from '@/lib/bible-constants';
import { dayOfDate, yearDay } from '@/lib/church-year';
import { useYearChoice } from '@/lib/church-year-choice';
import { useCompanionChatStore } from '@/lib/companion-chat-store';
import { LANDS, type LandName } from '@/lib/day-lands';
import { DOOR_PICTURES } from '@/lib/doors/pictures';
import { doorReader } from '@/lib/doors/reader';
import { suggestDoors } from '@/lib/doors/suggest';
import { Touch } from '@/lib/haptics';
import { isJournalLocked, useJournalLock } from '@/lib/journal-lock';
import { titleWithPeriod } from '@/lib/display-title';
import { plainWords } from '@/lib/plain-words';
import { gatherPrayers } from '@/lib/prayers';
import { savedHref } from '@/lib/saved-link';
import { skyGeometry } from '@/lib/sky-figures';
import { smartQuotes } from '@/lib/smart-quotes';
import { useUnfoldStore, type DevotionalDay } from '@/lib/store';
import { AlwaysDarkTheme, useTheme } from '@/lib/theme';
import {
  everything, footPicture, hasTalked, leftOpen, needsFor, newestChat, partsFor, thingsToDo, thingsToTry, verseFor, waysDeeper,
  type BoxWay, type LeftOpen, type TodayBox, type TodayHour, type TodayPart, type TodayThing,
} from '@/lib/today-boxes';
import { TODAY_PICTURES, type TodayPicture } from '@/lib/today-pictures';
import type { CopyVariation } from '@/lib/variation-bag';
import { useOnScreen } from './useOnScreen';

/** From this width a page has room for a third box beside two. */
const WIDE = 560;
const BOX = { row: { width: 264, minHeight: 208 }, big: 240, half: 216, wide: 192, door: { width: 204, minHeight: 288 }, invite: 440, foot: 400, round: 60 } as const;
/** Everything is a long list, so it opens on a part of it. */
const LISTED = 8;
/** Today's clock catches up a moment after the page is back in front (ms). */
const SETTLES = 1000;

export interface TodayBoxesProps {
  /** The width of the column they stand in. */
  width: number;
  focused: boolean;
  hour: TodayHour;
  now: Date;
  variation: CopyVariation;
  /** The day that was read last, and the series it is in. */
  lastRead: { day: DevotionalDay; devotionalId: string } | null;
  resume: LeftOpen['resume'];
  onResume: () => void;
  remembered: LeftOpen['remembered'];
  onRemembered: () => void;
  /** There is a day the evening can be about. */
  hasEvening: boolean;
  /** The day hasn't been handed over yet. The box for it comes with the evening. */
  offersEvening: boolean;
  onEvening: () => void;
  /** Another series can be started from here. */
  onNewSeries?: () => void;
  music?: ReactNode;
}

/** Everything under today's reading: what is still open, something new to try, ways further in, and every place there is. */
export function TodayBoxes({ hour, focused, variation, now, ...props }: TodayBoxesProps) {
  // The boxes change, and rise, as Today comes to the front or a reading is done. An evening or a new day
  // that begins while someone is looking waits, so nothing moves under a finger or closes what they read.
  const isInFront = useAppForegrounded() && focused;
  const [isSettled, setIsSettled] = useState(false);
  useEffect(() => {
    if (!isInFront) return;
    const timer = setTimeout(() => setIsSettled(true), SETTLES);
    return () => {
      clearTimeout(timer);
      setIsSettled(false);
    };
  }, [isInFront]);
  const [shown, setShown] = useState({ hour, variation, now, came: 0 });
  const mayChange = isInFront && (!isSettled || (shown.hour === 'before' && hour !== 'before'));
  const isOther = shown.hour !== hour || shown.variation.dayIndex !== variation.dayIndex;
  if (mayChange && isOther) setShown({ hour, variation, now, came: shown.came + 1 });
  return <Boxes key={shown.came} {...props} hour={shown.hour} variation={shown.variation} now={shown.now} />;
}

function Boxes({ width, hour, now, variation, lastRead, resume, onResume, remembered, onRemembered, hasEvening, offersEvening, onEvening, onNewSeries, music }: Omit<TodayBoxesProps, 'focused'>) {
  const router = useRouter();
  const { entering } = useAccessibleAnimation();
  const devotionals = useUnfoldStore((state) => state.devotionals);
  const currentDevotionalId = useUnfoldStore((state) => state.currentDevotionalId);
  const journalEntries = useUnfoldStore((state) => state.journalEntries);
  const bible = useUnfoldStore((state) => state.bibleReadingHistory);
  const highlights = useUnfoldStore((state) => state.highlights);
  const bibleHighlights = useUnfoldStore((state) => state.bibleHighlights);
  const checkIns = useUnfoldStore((state) => state.checkIns);
  const chat = useCompanionChatStore(useShallow((state) => newestChat(state.conversations)));
  const usedChat = useCompanionChatStore((state) => hasTalked(state.conversations));
  const locked = useJournalLock(isJournalLocked);
  const { keep, easter } = useYearChoice();
  const [reading, setReading] = useState<Extract<BoxWay, { read: unknown }>['read'] | null>(null);
  const [isReading, setIsReading] = useState(false);

  const hasRead = useMemo(() => devotionals.some(({ days }) => days.some(({ isRead }) => isRead)), [devotionals]);
  // What they pray for and what they kept stay behind the journal's lock.
  const prayers = useMemo(() => gatherPrayers(journalEntries), [journalEntries]);
  const open = useMemo(
    () => leftOpen({ now: now.getTime(), variation, resume, bible, prayers: locked ? [] : prayers, chat, devotionals, currentDevotionalId, remembered: locked ? null : remembered }),
    [bible, chat, currentDevotionalId, devotionals, locked, now, prayers, remembered, resume, variation],
  );
  const deeper = useMemo(() => waysDeeper(lastRead?.day, lastRead?.devotionalId, variation), [lastRead, variation]);
  const verse = useMemo(() => verseFor(variation), [variation]);
  const today = dayOfDate(now);
  const year = useMemo(() => {
    if (keep === 'none') return null;
    const day = yearDay(today, { keep, easter });
    return { name: keep === 'every' || day.feast ? day.name : 'The year, from here', isFeast: Boolean(day.feast) };
  }, [easter, keep, today]);
  const things = useMemo(() => thingsToDo({
    hasRead,
    lastRead: lastRead ? { devotionalId: lastRead.devotionalId, dayNumber: lastRead.day.dayNumber, reference: lastRead.day.scriptureReference } : null,
    usedBible: bible.length > 0,
    usedChat,
    usedJournal: journalEntries.length > 0,
    usedPrayers: prayers.length > 0,
    usedSaved: highlights.length > 0 || bibleHighlights.length > 0,
    year: year?.name ?? null,
    isFeast: year?.isFeast ?? false,
    hasEvening,
    canGift: Platform.OS === 'ios',
    verse,
  }), [bible.length, bibleHighlights.length, hasEvening, hasRead, highlights.length, journalEntries.length, lastRead, prayers.length, usedChat, verse, year]);
  const invites = useMemo(() => thingsToTry(things, hour, variation), [hour, things, variation]);
  const doors = useMemo(
    () => suggestDoors(doorReader({ devotionals, currentDevotionalId, checkIns, bibleHighlights }, keep), now),
    // The doors change with the day and not with the minute.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bibleHighlights, checkIns, currentDevotionalId, devotionals, keep, today],
  );

  const go = useCallback((way: BoxWay) => {
    Touch.press();
    if ('to' in way) router.push(way.to);
    else if ('read' in way) {
      setReading(way.read);
      setIsReading(true);
    } else if ('chat' in way) {
      useCompanionChatStore.getState().setActiveConversation(way.chat);
      router.push('/(tabs)/(ask)');
    } else if ('ask' in way) {
      beginQuestionAbout({ ...way.ask, translation: '' }, '(today)');
      router.push('/(tabs)/(ask)');
    } else if (way.act === 'resume') onResume();
    else if (way.act === 'remembered') onRemembered();
    else if (way.act === 'evening') onEvening();
    else if (way.act === 'saved') router.push(savedHref());
    else router.push({ pathname: '/(tabs)/(today)/past-devotionals', params: { from: 'home', at: String(Date.now()) } });
  }, [onEvening, onRemembered, onResume, router]);

  const passage = lastRead?.day.scriptureReference;
  const sections: Record<TodayPart, ReactNode> = {
    tonight: hour === 'evening' && offersEvening ? (
      <PictureBox size="lg" picture={TODAY_PICTURES.moon} title="Hand five things over before sleep" line="Lift five small lights out of your day" onPress={() => go({ act: 'evening' })} accessibilityHint="Opens the evening" testID="today-box-evening" style={[styles.inset, { minHeight: BOX.big }]} />
    ) : null,
    open: open.length > 0 ? (
      <Section title={hour === 'evening' ? 'It will all keep until tomorrow' : 'Where you left off'}>
        <Row width={BOX.row.width}>
          {open.map((box) => <Tile key={box.id} box={box} onGo={go} style={BOX.row} />)}
        </Row>
      </Section>
    ) : null,
    try: invites.length > 0 ? <Invitation things={invites} width={width} onGo={go} /> : null,
    deeper: deeper.length > 0 && passage ? (
      <Section title={hour === 'after' ? `Stay a while with ${passage}` : `Go deeper into ${passage}`}>
        <Bento boxes={deeper} wide={width >= WIDE} onGo={go} />
      </Section>
    ) : null,
    doors: onNewSeries ? (
      <Section title="Doors for this week">
        <Row width={BOX.door.width}>
          {doors.map(({ place, name, line }) => (
            <PictureBox key={place} upright picture={DOOR_PICTURES[place]} title={name} line={line} onPress={() => go({ to: { pathname: '/doors', params: { from: place } } })} accessibilityHint="Opens the doors here" testID={`today-door-${place}`} style={BOX.door} />
          ))}
        </Row>
      </Section>
    ) : null,
    need: (
      <Section title="What do you need today?">
        <View style={styles.needs}>
          {needsFor(variation).map(({ word, feeling }) => (
            <Chip key={feeling} variant="suggestion" size="touch" label={word} accessibilityHint="Opens a few lines from the Bible for it" onPress={() => router.push({ pathname: '/feelings', params: { feeling } })} />
          ))}
        </View>
      </Section>
    ),
    everything: <Everything things={everything(things, variation)} wide={width >= WIDE} music={music} onGo={go} />,
  };

  return (
    <View style={styles.page} testID="today-boxes">
      {partsFor(hour, variation.dayIndex).map((part, at) => (sections[part] ? (
        <Animated.View key={part} entering={entering(Arrive.rise(Delay.md * Math.min(at, 3)))}>{sections[part]}</Animated.View>
      ) : null))}
      <Foot picture={footPicture(hour, variation.dayIndex)} words={verse.lockLine} reference={verse.lockReference}>
        {onNewSeries ? (
          <Button
            variant="ghost"
            quiet
            haptic={false}
            label="Start a new series"
            icon={<PlusIcon />}
            onPress={onNewSeries}
            accessibilityLabel="Start a new devotional series"
            accessibilityHint="Your current series stays available until the new one is ready"
          />
        ) : null}
      </Foot>
      <Sheet visible={isReading} onClose={() => setIsReading(false)} bottomPadding={Spacing[6]}>
        {(dismiss) => (reading ? <MoreAbout {...reading} onOpen={(to) => { dismiss(); go({ to }); }} /> : null)}
      </Sheet>
    </View>
  );
}

function Section({ title, beside, children }: { title: string; beside?: ReactNode; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View>
      <View style={styles.head}>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]} maxFontSizeMultiplier={TextCap.control}>{title}</Text>
        {beside}
      </View>
      {children}
    </View>
  );
}

/** Boxes side by side, one after the other under the finger. */
function Row({ width, children }: { width: number; children: ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={width + GAP} decelerationRate="fast" contentContainerStyle={styles.row}>
      {children}
    </ScrollView>
  );
}

const Tile = memo(function Tile({ box, onGo, size, style }: { box: TodayBox; onGo: (way: BoxWay) => void; size?: 'sm' | 'md' | 'lg'; style?: object }) {
  return <PictureBox size={size} picture={TODAY_PICTURES[box.picture]} title={smartQuotes(box.title)} line={box.line} along={box.along} onPress={() => onGo(box.way)} testID={`today-box-${box.id}`} style={style} />;
});

/** One large, two beside each other, and one across. On a wide page the first stands beside the rest. */
function Bento({ boxes, wide, onGo }: { boxes: readonly TodayBox[]; wide: boolean; onGo: (way: BoxWay) => void }) {
  const [first, ...rest] = boxes;
  const halves = rest.slice(0, 2);
  const last = rest[2];
  return (
    <View style={[styles.bento, wide && styles.beside]}>
      <Tile box={first} onGo={onGo} size="lg" style={wide ? styles.half : { minHeight: BOX.big }} />
      <View style={[styles.stack, wide && styles.half]}>
        {halves.length > 0 ? (
          <View style={styles.beside}>
            {halves.map((box) => <Tile key={box.id} box={box} onGo={onGo} size={halves.length > 1 ? 'sm' : 'md'} style={styles.halfBox} />)}
          </View>
        ) : null}
        {last ? <Tile box={last} onGo={onGo} style={{ minHeight: BOX.wide }} /> : null}
      </View>
    </View>
  );
}

const isLand = (picture: TodayPicture): picture is TodayPicture & LandName => (LANDS as readonly string[]).includes(picture);

/** The land in a picture, its lines flowing. Only while it is seen. */
function Living({ picture, width }: { picture: TodayPicture; width: number }) {
  const { entering, reducedMotion } = useAccessibleAnimation();
  if (!isLand(picture)) return null;
  // Its horizon stands where the still picture has it.
  const height = Math.round((width / LAND_SHAPE) * HORIZON + width - skyGeometry(width, width).horizon);
  return <Animated.View entering={entering(Arrive.page())} style={StyleSheet.absoluteFill}><DayLand key={picture} name={picture} width={width} height={height} over still={reducedMotion} /></Animated.View>;
}

/** One thing to do, with room to say what it is. Another is a touch away. */
function Invitation({ things, width, onGo }: { things: readonly TodayThing[]; width: number; onGo: (way: BoxWay) => void }) {
  const [at, setAt] = useState(0);
  const { ref, seen, onLayout } = useOnScreen();
  const { entering } = useAccessibleAnimation();
  const thing = things[at % things.length];
  const showAnother = () => {
    const next = things[(at + 1) % things.length];
    setAt(at + 1);
    // iPhones don't read out words that change by themselves.
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(`${titleWithPeriod(next.title)} ${next.about}`);
  };
  return (
    <Section title={thing.used === false ? 'Something you haven’t tried' : 'Try this today'}>
      <View ref={ref} onLayout={onLayout} collapsable={false}>
        <AlwaysDarkTheme>
          <InviteBox>
            <Animated.View key={thing.id} entering={at > 0 ? entering(Arrive.page()) : undefined} style={StyleSheet.absoluteFill}>
              <Breathing still={!seen} from={0.8} grow={0.03}><Image source={TODAY_PICTURES[thing.picture]} style={styles.picture} contentFit="cover" /></Breathing>
              {seen ? <Living picture={thing.picture} width={width - Page.gutter * 2} /> : null}
            </Animated.View>
            <InviteWords thing={thing} onGo={onGo} onAnother={things.length > 1 ? showAnother : undefined} arrives={at > 0} />
          </InviteBox>
        </AlwaysDarkTheme>
      </View>
    </Section>
  );
}

function InviteBox({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return <View style={[styles.invite, { backgroundColor: colors.background, borderColor: alpha(colors.accent, Tint.line) }]}>{children}</View>;
}

function InviteWords({ thing, onGo, onAnother, arrives }: { thing: TodayThing; onGo: (way: BoxWay) => void; onAnother?: () => void; arrives: boolean }) {
  const { colors } = useTheme();
  const { entering } = useAccessibleAnimation();
  return (
    <>
      <LinearGradient pointerEvents="none" colors={[alpha(colors.background, 0), colors.background]} locations={FADES} style={StyleSheet.absoluteFill} />
      <Animated.View key={thing.id} entering={arrives ? entering(Arrive.soft()) : undefined} accessibilityLiveRegion="polite">
        <Text style={[styles.inviteTitle, { color: colors.text }]} maxFontSizeMultiplier={TextCap.display}>{thing.title}</Text>
        <Text style={[styles.inviteLine, { color: colors.textMuted }]} maxFontSizeMultiplier={TextCap.control}>{thing.about}</Text>
      </Animated.View>
      <Button variant="soft" size="lg" fullWidth haptic={false} label="Try it" accessibilityLabel={`Try it. ${thing.name}`} onPress={() => onGo(thing.way)} testID="today-try" />
      {onAnother ? <Button variant="ghost" quiet fullWidth label="Show me another" onPress={onAnother} testID="today-try-another" /> : null}
    </>
  );
}

/** Every place on the page. It opens on a part, another part each day. */
function Everything({ things, wide, music, onGo }: { things: readonly TodayThing[]; wide: boolean; music?: ReactNode; onGo: (way: BoxWay) => void }) {
  const { colors } = useTheme();
  const [all, setAll] = useState(false);
  const listed = wide ? LISTED + 1 : LISTED;
  return (
    <Section title="Everything you can do here" beside={music}>
      <View style={styles.list}>
        {(all ? things : things.slice(0, listed)).map((thing) => (
          <PressScale key={thing.id} activeOpacity={PressOpacity.soft} onPress={() => onGo(thing.way)} accessibilityRole="button" accessibilityLabel={`${titleWithPeriod(thing.name)} ${thing.line}`} testID={`today-thing-${thing.id}`} style={[styles.thing, wide && styles.third]}>
            <View style={[styles.round, { borderColor: alpha(colors.accent, Tint.edge) }]}>
              <Image source={TODAY_PICTURES[thing.picture]} style={styles.roundPicture} contentFit="cover" />
            </View>
            <View style={styles.thingWords}>
              <Text style={[styles.thingName, { color: colors.text }]} maxFontSizeMultiplier={TextCap.body}>{thing.name}</Text>
              <Text style={[styles.thingLine, { color: colors.textMuted }]} maxFontSizeMultiplier={TextCap.body}>{thing.line}</Text>
            </View>
          </PressScale>
        ))}
      </View>
      {!all && things.length > listed ? <Button variant="soft" size="lg" fullWidth label="Show everything" onPress={() => setAll(true)} testID="today-show-everything" style={styles.more} /> : null}
    </Section>
  );
}

/** The page ends on a verse, over the last of the light. */
function Foot({ picture, words, reference, children }: { picture: TodayPicture; words: string; reference: string; children?: ReactNode }) {
  const { ref, seen, onLayout } = useOnScreen();
  return (
    <View ref={ref} onLayout={onLayout} collapsable={false} testID="today-foot">
      <AlwaysDarkTheme><FootBox picture={picture} words={words} reference={reference} seen={seen} /></AlwaysDarkTheme>
      {children ? <View style={styles.footWay}>{children}</View> : null}
    </View>
  );
}

function FootBox({ picture, words, reference, seen }: { picture: TodayPicture; words: string; reference: string; seen: boolean }) {
  const { colors } = useTheme();
  return (
    <View accessible style={[styles.invite, styles.foot, { backgroundColor: colors.background, borderColor: alpha(colors.accent, Tint.line) }]}>
      <Breathing still={!seen} from={0.75} grow={0.03} style={StyleSheet.absoluteFill}><Image source={TODAY_PICTURES[picture]} style={styles.picture} contentFit="cover" /></Breathing>
      <LinearGradient pointerEvents="none" colors={[alpha(colors.background, 0), colors.background]} locations={FADES} style={StyleSheet.absoluteFill} />
      <Text style={[styles.verse, { color: colors.text }]} maxFontSizeMultiplier={TextCap.control}>{words}</Text>
      <Text style={[styles.reference, { color: colors.textMuted }]} maxFontSizeMultiplier={TextCap.control}>{reference}</Text>
    </View>
  );
}

/** What came with a reading, whole. */
function MoreAbout({ title, body, reference, onOpen }: { title: string; body: string; reference: string; onOpen: (to: Extract<BoxWay, { to: unknown }>['to']) => void }) {
  const { colors } = useTheme();
  const route = referenceToRoute(reference);
  return (
    <View>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{title}</Text>
      <Text style={[styles.body, { color: colors.text }]}>{smartQuotes(plainWords(body))}</Text>
      {route ? (
        <Button variant="soft" size="lg" fullWidth haptic={false} label={`Open ${reference}`} onPress={() => onOpen(readerHref(route))} />
      ) : null}
    </View>
  );
}

const GAP = Spacing[3];
const FADES = [0.2, 0.62] as const;
/** How far down a land's picture its horizon is. */
const HORIZON = 0.56;

const styles = StyleSheet.create({
  page: { gap: Spacing[11] },
  inset: { marginHorizontal: Page.gutter },
  head: { flexDirection: 'row', alignItems: 'center', gap: Spacing[3], paddingHorizontal: Page.gutter, marginBottom: Spacing[4] },
  title: { ...Type.block.title.headline, letterSpacing: Tracking.snug, flex: 1 },
  row: { paddingHorizontal: Page.gutter, gap: GAP },
  bento: { paddingHorizontal: Page.gutter, gap: GAP },
  stack: { gap: GAP },
  beside: { flexDirection: 'row', gap: GAP },
  half: { flex: 1 },
  halfBox: { flex: 1, minHeight: BOX.half },
  needs: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing['2.5'], paddingHorizontal: Page.gutter },
  picture: { width: '100%', aspectRatio: LAND_SHAPE },
  invite: {
    marginHorizontal: Page.gutter,
    minHeight: BOX.invite,
    justifyContent: 'flex-end',
    overflow: 'hidden',
    paddingTop: Spacing[48],
    paddingHorizontal: Spacing[6],
    paddingBottom: Spacing[4],
    borderRadius: Corner.sheet,
    borderCurve: 'continuous',
    borderWidth: Stroke.hair,
  },
  inviteTitle: { ...Type.block.title.hero, letterSpacing: Tracking.snug, textAlign: 'center' },
  inviteLine: { ...Type.read.text.subhead, textAlign: 'center', marginTop: Spacing[3], marginBottom: Spacing[6] },
  list: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: Page.gutter, rowGap: Spacing[5] },
  thing: { width: '50%', flexDirection: 'row', alignItems: 'center', gap: Spacing[3], paddingRight: Spacing[2], minHeight: Size.touch },
  third: { width: '33.33%' },
  thingWords: { flex: 1 },
  thingName: { ...Type.block.medium.sm },
  thingLine: { ...Type.block.text.xs, marginTop: Spacing['0.5'] },
  round: { width: BOX.round, height: BOX.round, borderRadius: Radius.full, borderWidth: Stroke.line, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  roundPicture: { width: BOX.round * 2, aspectRatio: LAND_SHAPE },
  more: { marginHorizontal: Page.gutter, marginTop: Spacing[6] },
  foot: { minHeight: BOX.foot, paddingBottom: Spacing[8] },
  verse: { ...Type.block.title['2xl'], textAlign: 'center' },
  reference: { ...Type.line.text.footnote, textAlign: 'center', marginTop: Spacing[3] },
  footWay: { alignItems: 'center', marginTop: Spacing[4] },
  body: { ...Type.read.text.base, marginTop: Spacing[3], marginBottom: Spacing[6] },
});
