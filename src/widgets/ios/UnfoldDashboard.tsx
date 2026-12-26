/**
 * "By heart" — Home Screen (small, medium, large and the full page of iOS 27)
 * and Lock Screen (inline, rectangular, circular). One verse, from which a few
 * more words go at each of seven steps, until the reader has all of them.
 *
 * It grew out of the large reading widget and keeps its name in iOS, so that
 * placed ones stay.
 *
 * WIDGET RUNTIME CONTRACT: see UnfoldStreak.tsx — fonts, palette and URLs must
 * live inside the function body. Keep backslash escapes out of the body too: the
 * serialized body is cooked as a template literal, which rewrites them. The same
 * goes for array destructuring and spreads, which compile to helpers outside it.
 *
 * A tap doesn't open the app. The extension calls the button's `onPress` and
 * keeps what it returns among the props, so the reader's place lives there, and
 * src/lib/widget-bridge.ts hands it back whenever it sends the verses anew.
 *
 * The drawings behind it are made by scripts/widget-art/draw-heart.mjs, one for
 * each step, and ios/ExpoWidgetsTarget/UnfoldDashboard.swift names their folder.
 */
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import { Text, VStack, HStack, ZStack, Spacer, Image, Gauge, Button, Capsule, AccessoryWidgetBackground } from '@expo/ui/swift-ui';
import {
  accessibilityElement,
  accessibilityHidden,
  accessibilityHint,
  accessibilityLabel,
  aspectRatio,
  background,
  buttonStyle,
  clipped,
  containerBackground,
  contentShape,
  dynamicTypeSize,
  fixedSize,
  font,
  foregroundStyle,
  frame,
  gaugeStyle,
  lineLimit,
  minimumScaleFactor,
  offset,
  padding,
  resizable,
  shadow,
  shapes,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import type { HeartProgress, HeartProps } from '@/lib/widget-heart';

/** UnfoldDashboard.swift adds the folder of the drawings, and iOS 27 a size expo-widgets doesn't list. */
type HeartEnvironment = Omit<WidgetEnvironment, 'widgetFamily'> & {
  widgetFamily: WidgetEnvironment['widgetFamily'] | 'systemExtraLargePortrait';
  showsContainerBackground?: boolean;
  pictures?: string;
  width?: number;
  height?: number;
  /** How much larger than usual the reader's type is, 1 for iOS's own size. */
  textScale?: number;
  /** Buttons work in widgets from iOS 17 on. */
  taps?: boolean;
  /** Shown in the gallery, where nobody has tapped yet. */
  preview?: boolean;
};

type Style = ReturnType<typeof foregroundStyle>;

const HeartWidget = (props: Partial<HeartProps>, environment: HeartEnvironment) => {
  'widget';

  // App type, PostScript names (extension bundles these; see ExpoWidgetsTarget
  // Info.plist UIAppFonts). Custom families ignore `weight`, so pick the face.
  const F = {
    display: 'PPEditorialNew-Light',
    uiMedium: 'Inter-Medium',
    uiSemi: 'Inter-SemiBold',
    serif: 'SourceSerifPro-Regular',
  };
  const deepLink = 'unfold://(tabs)/(today)';
  const family = environment.widgetFamily;
  // Text grows with the reader's own size, as far as the widget has room for it.
  const textSize = dynamicTypeSize({ max: family === 'systemExtraLargePortrait' ? 'xxLarge' : 'xLarge' });
  const date = environment.date;
  const dayOf = (moment: Date) => `${moment.getFullYear()}-${moment.getMonth() + 1}-${moment.getDate()}`;

  const STEPS = 7;
  const verses = props.verses ?? [];
  const canTap = environment.taps === true;
  // Without buttons it is a verse a week. Day 0 of the clock was a Thursday.
  const week = Math.floor((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000 + 3) / 7);
  const place = canTap ? (props.place ?? 0) : week;
  const step = !canTap ? 1 : environment.preview ? 4 : Math.min(STEPS, Math.max(1, props.step ?? 1));
  const now = verses.length > 0 ? verses[place % verses.length] : ['', ''];
  const reference = now[0];
  const verse = now[1];
  const hasVerse = verse !== '';
  const isShown = step > 1 && props.shownOn === dayOf(date) && !environment.preview;
  const isLast = step === STEPS;

  const words = verse.split(' ');
  // Words leave from all over the verse, never two neighbors in a row at first.
  const leaving = words
    .map((_, i) => i)
    .sort((a, b) => ((a * 0.6180339887) % 1) - ((b * 0.6180339887) % 1))
    .slice(0, Math.round((words.length * (step - 1)) / (STEPS - 1)));
  const isGone = (i: number) => leaving.includes(i);
  const hasBlanks = leaving.length > 0 && !isShown;
  /** A word without the marks around it, which stay. */
  const core = (word: string) => word.match(/[A-Za-z].*[A-Za-z]|[A-Za-z]/)?.[0] ?? word;

  // How wide each letter is, in hundredths of the type's size, as in the fonts' own tables.
  const LETTERS = '!,-.:;ABCDGHIJLMORSTWYabcdefghijklmnoprstuvwxy';
  const DISPLAY = [21, 22, 43, 20, 20, 22, 67, 61, 64, 71, 70, 75, 34, 45, 58, 92, 67, 63, 50, 60, 95, 65, 44, 48, 39, 48, 42, 30, 46, 51, 26, 24, 50, 25, 74, 52, 47, 48, 36, 36, 33, 49, 48, 68, 46, 46];
  const SERIF = [29, 30, 31, 30, 30, 30, 66, 63, 63, 71, 68, 79, 37, 37, 60, 90, 71, 65, 51, 60, 96, 63, 51, 58, 49, 57, 51, 35, 52, 60, 30, 28, 55, 30, 90, 61, 55, 58, 42, 43, 32, 58, 50, 76, 53, 51];
  const SPACE = 0.22;
  const wide = (text: string, letters: number[]) =>
    text.split('').reduce((sum, letter) => sum + (letters[LETTERS.indexOf(letter)] ?? 50), 0) / 100;
  /** iOS makes type larger by this much for the reader, up to where `textSize` stops it. */
  const scale = Math.min(environment.textScale ?? 1, family === 'systemExtraLargePortrait' ? 21 / 17 : 19 / 17);
  /**
   * The verse, each word a text of its own, since a widget can't give one part
   * of a text another look. So the lines are broken here, in the largest of
   * `sizes` that fits `room` by `tall`. A hidden word keeps its place, and a
   * line of light stands under it.
   */
  const set = ({ sizes, letters, room, tall, ink, light, glow, back, under }: {
    sizes: { size: number; face: Style }[];
    letters: number[];
    room: number;
    tall: number;
    ink: Style;
    light: Style;
    glow?: string;
    back: Style;
    /** From the middle of a word down to its line, in parts of the type's size. */
    under: number;
  }) => {
    const LEADING = 1.16;
    // A little less than there is, in case iOS sets a letter wider.
    const linesAt = (size: number, most: number) => {
      const lines: number[][] = [];
      let used = 0;
      words.forEach((word, i) => {
        const long = wide(word, letters) * size * scale;
        if (lines.length === 0 || used + SPACE * size * scale + long > most) {
          lines.push([i]);
          used = long;
        } else {
          lines[lines.length - 1].push(i);
          used += SPACE * size * scale + long;
        }
      });
      return lines;
    };
    const fits = sizes.filter(({ size }) =>
      linesAt(size, room * 0.97).length * LEADING * size * scale <= tall
      && words.every((word) => wide(word, letters) * size * scale <= room * 0.97));
    const chosen = fits.length > 0 ? fits[0] : sizes[sizes.length - 1];
    const size = chosen.size;
    const em = size * scale;
    // Lines of about the same length look calmer than a full one over a short one.
    let most = room * 0.97;
    const count = linesAt(size, most).length;
    while (most > room * 0.5 && linesAt(size, most * 0.97).length === count) most *= 0.97;
    const piece = (key: string, text: string, style: Style) => (
      <Text key={key} modifiers={[chosen.face, style, lineLimit(1), fixedSize({ horizontal: true, vertical: true })]}>{text}</Text>
    );
    return (
      <VStack alignment="leading" spacing={0}>
        {linesAt(size, most).map((line) => (
          <HStack key={`line-${line[0]}`} spacing={SPACE * em} modifiers={[frame({ height: LEADING * em })]}>
            {line.map((i) => {
              const word = words[i];
              if (!isGone(i)) return piece(`word-${i}`, word, ink);
              const inner = core(word);
              const start = word.indexOf(inner);
              const before = word.slice(0, start);
              const after = word.slice(start + inner.length);
              const long = Math.max(4, wide(inner, letters) * em - 2);
              return (
                <HStack key={`word-${i}`} spacing={0}>
                  {before !== '' && piece('before', before, ink)}
                  <ZStack>
                    {piece('word', inner, isShown ? back : foregroundStyle('transparent'))}
                    {!isShown && (
                      <Capsule
                        modifiers={[light, frame({ width: long, height: 1.2 }), shadow({ radius: glow ? 3 : 0, color: glow }), offset({ y: under * em })]}
                      />
                    )}
                  </ZStack>
                  {after !== '' && piece('after', after, ink)}
                </HStack>
              );
            })}
          </HStack>
        ))}
      </VStack>
    );
  };
  const heard = words.map((word, i) => (isGone(i) && !isShown ? word.replace(core(word), 'blank') : word)).join(' ');
  const spoken = !hasVerse ? 'Open Unfold.' : !canTap ? `${verse} ${reference}.` : `${heard} ${reference}, step ${step} of ${STEPS}.`;

  // Each button has a `target`, since without one it is found again by its number
  // in the layout, and a quick second tap would reach another button.
  // A tap runs with the date the widget was drawn for, which may be yesterday's.
  const turnOver = (): HeartProgress => ({ shownOn: isShown ? '' : dayOf(new Date()) });
  const next = (): HeartProgress => (isLast ? { place: (place + 1) % verses.length, step: 1, shownOn: '' } : { place, step: step + 1, shownOn: '' });

  if (family === 'accessoryInline' || family === 'accessoryRectangular' || family === 'accessoryCircular') {
    const primary = foregroundStyle({ type: 'hierarchical', style: 'primary' });
    const secondary = foregroundStyle({ type: 'hierarchical', style: 'secondary' });
    // The Swift widget turns the system's margins off for the drawing, so they come back here.
    const margins = padding(environment.widgetContentMargins ?? { all: 0 });
    const inset = (margin: number | undefined) => margin ?? 0;
    const heading = !hasVerse ? 'Open Unfold' : reference;

    if (family === 'accessoryInline') {
      // One line in the system font.
      return (
        <HStack modifiers={[accessibilityElement('ignore'), accessibilityLabel(hasVerse && canTap ? `By heart: ${reference}, step ${step} of ${STEPS}.` : spoken), textSize, widgetURL(deepLink)]}>
          <Image systemName="heart" size={15} />
          <Text>{hasVerse && canTap ? `${reference}, step ${step}` : heading}</Text>
        </HStack>
      );
    }

    if (family === 'accessoryRectangular') {
      const verseLines = (
        <VStack
          alignment="leading"
          spacing={2}
          modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'leading' }), margins, contentShape(shapes.rectangle())]}
        >
          {hasVerse ? (
            set({
              sizes: [
                { size: 14, face: font({ family: F.serif, size: 14 }) },
                { size: 13, face: font({ family: F.serif, size: 13 }) },
                { size: 12, face: font({ family: F.serif, size: 12 }) },
                { size: 11, face: font({ family: F.serif, size: 11 }) },
              ],
              letters: SERIF,
              room: (environment.width ?? 160) - inset(environment.widgetContentMargins?.leading) - inset(environment.widgetContentMargins?.trailing),
              tall: (environment.height ?? 76) - inset(environment.widgetContentMargins?.top) - inset(environment.widgetContentMargins?.bottom) - 16 * scale,
              ink: primary,
              light: primary,
              back: primary,
              under: 0.39,
            })
          ) : (
            <Text modifiers={[font({ family: F.serif, size: 13 }), primary, lineLimit(1)]}>Open Unfold</Text>
          )}
          {hasVerse && (
            <Text modifiers={[font({ family: F.uiSemi, size: 11 }), secondary, lineLimit(1)]}>
              {canTap ? `${reference} · ${step} of ${STEPS}` : reference}
            </Text>
          )}
        </VStack>
      );
      // Here is room for one button: it brings the words back, and then takes a few more.
      return hasVerse && canTap ? (
        <Button
          target={hasBlanks ? 'look' : 'next'}
          onPress={hasBlanks ? turnOver : next}
          modifiers={[
            buttonStyle('plain'),
            accessibilityLabel(spoken),
            accessibilityHint(hasBlanks ? 'Shows the whole verse' : isLast ? 'Goes to the next verse' : 'Hides a few more words'),
            textSize,
            widgetURL(deepLink),
          ]}
        >
          {verseLines}
        </Button>
      ) : (
        <VStack modifiers={[accessibilityElement('ignore'), accessibilityLabel(spoken), textSize, widgetURL(deepLink)]}>{verseLines}</VStack>
      );
    }

    // The ring fills with the steps. The runtime drops a gauge's labels, so the step lies over it.
    return (
      <ZStack
        modifiers={[
          margins,
          accessibilityElement('ignore'),
          accessibilityLabel(hasVerse && canTap ? `By heart: ${reference}, step ${step} of ${STEPS}.` : spoken),
          textSize,
          widgetURL(deepLink),
        ]}
      >
        <AccessoryWidgetBackground />
        <Gauge value={hasVerse && canTap ? step / STEPS : 0} modifiers={[gaugeStyle('circularCapacity')]} />
        {hasVerse && canTap ? (
          <Text modifiers={[font({ family: F.display, size: 24 }), primary, lineLimit(1)]}>{step}</Text>
        ) : (
          <Image systemName="heart" size={18} modifiers={[font({ size: 18 }), primary]} />
        )}
      </ZStack>
    );
  }

  // Tinted and clear Home Screens and StandBy take the ground away and paint
  // what is left by its strength, so they get white strokes on nothing.
  const isPainted = environment.widgetRenderingMode !== 'accented' && environment.showsContainerBackground !== false;
  const isLight = environment.colorScheme === 'light' && isPainted;
  const c = isLight
    ? {
        bg: '#FAF7F2',
        text: '#1C1710',
        textMuted: 'rgba(28,23,16,0.68)',
        accent: '#78602B',
        accentSoft: 'rgba(120,96,43,0.12)',
        accentGlow: 'rgba(120,96,43,0.4)',
      }
    : {
        bg: '#0A0A0A',
        text: '#F5F0EB',
        textMuted: 'rgba(245,240,235,0.6)',
        accent: '#C8A55C',
        accentSoft: 'rgba(200,165,92,0.14)',
        accentGlow: 'rgba(200,165,92,0.7)',
      };

  const size = { systemSmall: 's', systemMedium: 'm', systemLarge: 'l' }[family as string] ?? 'x';
  const look = !isPainted ? 'glass' : isLight ? 'light' : 'dark';
  const folder = environment.pictures ?? '';
  const picture = `${size}-${look}-${step}.webp`;

  const muted = foregroundStyle(c.textMuted);
  const ink = foregroundStyle(c.text);
  const gold = foregroundStyle(c.accent);
  // Where the verse has to end: over the foot, or over the rings.
  const width = environment.width ?? (size === 's' ? 158 : 338);
  const height = environment.height ?? (size === 'l' ? 354 : size === 'x' ? 550 : 158);
  const room = size === 's' ? width - 27 : size === 'm' ? width * 0.66 - 18 : width - 40;
  const tall = size === 's' ? height - 68 : size === 'm' ? height - 42 : size === 'l' ? height * 0.33 : height * 0.32;
  const faces = [
    { size: 44, face: font({ family: F.display, size: 44 }) },
    { size: 36, face: font({ family: F.display, size: 36 }) },
    { size: 32, face: font({ family: F.display, size: 32 }) },
    { size: 28, face: font({ family: F.display, size: 28 }) },
    { size: 24, face: font({ family: F.display, size: 24 }) },
    { size: 20, face: font({ family: F.display, size: 20 }) },
    { size: 18, face: font({ family: F.display, size: 18 }) },
    { size: 16, face: font({ family: F.display, size: 16 }) },
    { size: 15, face: font({ family: F.display, size: 15 }) },
    { size: 14, face: font({ family: F.display, size: 14 }) },
    { size: 13, face: font({ family: F.display, size: 13 }) },
    { size: 12, face: font({ family: F.display, size: 12 }) },
    { size: 11, face: font({ family: F.display, size: 11 }) },
  ].filter((face) => face.size <= { s: 20, m: 24, l: 36, x: 44 }[size]!);

  const verseText = hasVerse ? (
    set({
      sizes: faces,
      letters: DISPLAY,
      room,
      tall,
      ink,
      light: gold,
      glow: c.accentGlow,
      back: gold,
      under: 0.47,
    })
  ) : (
    <Text modifiers={[size === 's' ? font({ family: F.display, size: 18 }) : font({ family: F.display, size: 24 }), ink, lineLimit(1)]}>Open Unfold</Text>
  );
  const verseBlock =
    hasVerse && step > 1 && canTap ? (
      <Button
        target="look"
        onPress={turnOver}
        modifiers={[
          buttonStyle('plain'),
          accessibilityLabel(spoken),
          accessibilityHint(isShown ? 'Hides the words again' : 'Shows the whole verse'),
        ]}
      >
        {verseText}
      </Button>
    ) : (
      <VStack modifiers={[accessibilityElement('ignore'), accessibilityLabel(spoken)]}>{verseText}</VStack>
    );

  const nextLabel = isLast ? 'Next verse' : 'I know it';
  const nextHint = isLast ? 'Goes to the next verse' : 'Hides a few more words';
  /** The small sizes have room for a sign only. */
  const nextSign = hasVerse && canTap && (
    <Button target="next" onPress={next} modifiers={[buttonStyle('plain'), accessibilityLabel(nextLabel), accessibilityHint(nextHint)]}>
      <ZStack modifiers={[frame({ width: 44, height: 44 }), contentShape(shapes.rectangle())]}>
        <Image
          systemName={isLast ? 'arrow.right' : 'checkmark'}
          size={13}
          modifiers={[font({ size: 13 }), gold, frame({ width: 32, height: 32 }), background(c.accentSoft, shapes.circle())]}
        />
      </ZStack>
    </Button>
  );
  const pill = (label: string) => (
    <Text
      modifiers={[
        font({ family: F.uiMedium, size: 13 }),
        gold,
        lineLimit(1),
        padding({ horizontal: 14, vertical: 9 }),
        background(c.accentSoft, shapes.capsule()),
        contentShape(shapes.capsule()),
      ]}
    >
      {label}
    </Text>
  );

  return (
    <ZStack
      modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity }), containerBackground(c.bg, 'widget'), textSize, widgetURL(deepLink)]}
    >
      {folder !== '' && (
        <Image
          uiImage={`${folder}${folder.slice(-1) === '/' ? '' : '/'}${picture}`}
          modifiers={[
            resizable(),
            aspectRatio({ contentMode: 'fill' }),
            frame({ minWidth: 0, maxWidth: Infinity, minHeight: 0, maxHeight: Infinity }),
            clipped(),
            accessibilityHidden(),
          ]}
        />
      )}

      {size === 's' && (
        <VStack
          alignment="leading"
          spacing={0}
          modifiers={[padding({ leading: 15, trailing: 9, top: 15, bottom: 6 }), frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'topLeading' })]}
        >
          {verseBlock}
          <Spacer minLength={2} />
          <HStack spacing={4} modifiers={[frame({ height: 44 })]}>
            <Text modifiers={[font({ family: F.uiMedium, size: 11 }), muted, lineLimit(1), minimumScaleFactor(0.7), accessibilityHidden()]}>{reference}</Text>
            <Spacer minLength={0} />
            {nextSign}
          </HStack>
        </VStack>
      )}

      {size === 'm' && (
        <HStack
          alignment="top"
          spacing={10}
          modifiers={[padding({ leading: 18, trailing: 10, vertical: 10 }), frame({ maxWidth: Infinity, maxHeight: Infinity })]}
        >
          <VStack alignment="leading" spacing={6} modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'leading' })]}>
            {verseBlock}
            {hasVerse && (
              <Text modifiers={[font({ family: F.uiMedium, size: 12 }), muted, lineLimit(1), accessibilityHidden()]}>
                {canTap ? `${reference} · Step ${step} of ${STEPS}` : reference}
              </Text>
            )}
          </VStack>
          {nextSign}
        </HStack>
      )}

      {(size === 'l' || size === 'x') && (
        <VStack
          alignment="leading"
          spacing={size === 'l' ? 14 : 22}
          modifiers={[
            padding({ horizontal: 20, top: 18, bottom: 16 }),
            frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'topLeading' }),
          ]}
        >
          <HStack modifiers={[accessibilityHidden()]}>
            <Text modifiers={[font({ family: F.uiMedium, size: 13 }), muted, lineLimit(1)]}>{reference}</Text>
            <Spacer />
            {hasVerse && canTap && (
              <Text modifiers={[font({ family: F.uiMedium, size: 13 }), muted, lineLimit(1)]}>{`Step ${step} of ${STEPS}`}</Text>
            )}
          </HStack>
          {verseBlock}
          <Spacer />
          {hasVerse && canTap && (
            <HStack>
              {step === 1 ? (
                <Text modifiers={[font({ family: F.uiMedium, size: 13 }), muted, lineLimit(1)]}>Read it slowly</Text>
              ) : (
                <Button target="look" onPress={turnOver} modifiers={[buttonStyle('plain'), accessibilityHint(isShown ? 'Hides the words again' : 'Shows the whole verse')]}>
                  {pill(isShown ? 'Hide it' : 'Tap to see it')}
                </Button>
              )}
              <Spacer />
              <Button target="next" onPress={next} modifiers={[buttonStyle('plain'), accessibilityHint(nextHint)]}>
                {pill(nextLabel)}
              </Button>
            </HStack>
          )}
        </VStack>
      )}
    </ZStack>
  );
};

export default createWidget('UnfoldDashboard', HeartWidget);
