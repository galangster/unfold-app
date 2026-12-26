/**
 * "Prayer lights" — Home Screen (small, medium, large and the full page of iOS
 * 27) and Lock Screen (inline, rectangular, circular). A piece of the app's wall
 * of lamps: one for each open prayer. A lamp burns low and never goes out. A tap
 * while praying makes it bright until midnight. Prayers can't be marked as
 * answered here, only in the app, and then their lamp is a window.
 *
 * WIDGET RUNTIME CONTRACT: see UnfoldStreak.tsx — fonts, palette and URLs must
 * live inside the function body. Keep backslash escapes out of the body too: the
 * serialized body is cooked as a template literal, which rewrites them. The same
 * goes for array destructuring and spreads, which compile to helpers outside it.
 *
 * A tap doesn't open the app. The extension calls the button's `onPress` and
 * keeps what it returns among the props, and src/lib/widget-bridge.ts takes it
 * over when the app is next in use.
 *
 * The wall and its niches are made by scripts/widget-art/draw-prayers.mjs, and
 * ios/ExpoWidgetsTarget/UnfoldPrayers.swift names their folder.
 */
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import { Text, VStack, HStack, ZStack, Image, Button, Link, AccessoryWidgetBackground } from '@expo/ui/swift-ui';
import {
  accessibilityElement,
  accessibilityHidden,
  accessibilityHint,
  accessibilityLabel,
  aspectRatio,
  buttonStyle,
  clipped,
  containerBackground,
  contentShape,
  dynamicTypeSize,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  minimumScaleFactor,
  multilineTextAlignment,
  padding,
  privacySensitive,
  resizable,
  shapes,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import type { PrayedToday, PrayerLight, PrayersProps } from '@/lib/widget-prayers';

/** UnfoldPrayers.swift adds the folder of the drawings, and iOS 27 a size expo-widgets doesn't list. */
type PrayersEnvironment = Omit<WidgetEnvironment, 'widgetFamily'> & {
  widgetFamily: WidgetEnvironment['widgetFamily'] | 'systemExtraLargePortrait';
  showsContainerBackground?: boolean;
  pictures?: string;
  width?: number;
  height?: number;
  /** How much larger than usual the reader's type is, 1 for iOS's own size. */
  textScale?: number;
  /** Buttons work in widgets from iOS 17 on. */
  taps?: boolean;
  /** Shown in the gallery, which other people may be looking at too. */
  preview?: boolean;
  /** iOS is covering what is private, as on a locked phone. */
  redacted?: boolean;
};

const PrayersWidget = (props: Partial<PrayersProps>, environment: PrayersEnvironment) => {
  'widget';

  // App type, PostScript names (extension bundles these; see ExpoWidgetsTarget
  // Info.plist UIAppFonts). Custom families ignore `weight`, so pick the face.
  const F = {
    display: 'PPEditorialNew-Light',
    uiMedium: 'Inter-Medium',
    uiSemi: 'Inter-SemiBold',
  };
  const family = environment.widgetFamily;
  // Text grows with the reader's own size, as far as the widget has room for it.
  const textSize = dynamicTypeSize({ max: 'xLarge' });
  const scale = Math.min(environment.textScale ?? 1, 19 / 17);
  const date = environment.date;
  const dayOf = (moment: Date) =>
    `${moment.getFullYear()}-${`0${moment.getMonth() + 1}`.slice(-2)}-${`0${moment.getDate()}`.slice(-2)}`;
  const today = dayOf(date);

  // Until the reader is through the welcome, the widget leads there.
  const wall = props.canOpen === true ? 'unfold://(tabs)/(journal)/prayers' : 'unfold://';
  const lights: PrayerLight[] = environment.preview
    ? [
        { id: 'a', words: 'A friend who is ill', day: '' },
        { id: 'b', words: 'Peace at home', day: '' },
        { id: 'c', words: 'Courage for Monday', day: '' },
        { id: 'd', words: 'A way through', day: '', isAnswered: true, morning: 0 },
      ]
    : (props.lights ?? []);
  const open = lights.filter((light) => !light.isAnswered);
  const windows = lights.filter((light) => light.isAnswered);
  const prayed = environment.preview ? ['a'] : props.prayedOn === today ? (props.prayed ?? []) : [];
  const isBright = (light: PrayerLight) => prayed.indexOf(light.id) >= 0;
  const bright = open.filter(isBright).length;

  if (family === 'accessoryInline' || family === 'accessoryRectangular' || family === 'accessoryCircular') {
    // No words of a prayer here: anyone can see a Lock Screen.
    const primary = foregroundStyle({ type: 'hierarchical', style: 'primary' });
    // The Swift widget turns the system's margins off for the drawing, so they come back here.
    const margins = padding(environment.widgetContentMargins ?? { all: 0 });
    const line =
      open.length === 0
        ? 'Light a lamp'
        : bright === 0
          ? `${open.length} ${open.length === 1 ? 'lamp' : 'lamps'} burning`
          : open.length > 9
            ? `${bright} prayed for today`
            : `${bright} of ${open.length} prayed for`;
    const flame = bright > 0 ? 'flame.fill' : 'flame';

    if (family === 'accessoryInline') {
      // One line in the system font.
      return (
        <HStack modifiers={[accessibilityElement('ignore'), accessibilityLabel(`Prayers. ${line}`), textSize, widgetURL(wall)]}>
          <Image systemName={flame} size={15} />
          <Text>{line}</Text>
        </HStack>
      );
    }

    if (family === 'accessoryRectangular') {
      const row = Math.min(5, Math.max(1, open.length));
      return (
        <VStack
          alignment="leading"
          spacing={5}
          modifiers={[
            frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'leading' }),
            margins,
            accessibilityElement('ignore'),
            accessibilityLabel(`Prayers. ${line}`),
            textSize,
            widgetURL(wall),
          ]}
        >
          <HStack spacing={7}>
            {[0, 1, 2, 3, 4].slice(0, row).map((i) => (
              <Image key={`flame-${i}`} systemName={i < bright ? 'flame.fill' : 'flame'} size={20} modifiers={[font({ size: 20 }), primary]} />
            ))}
          </HStack>
          <Text modifiers={[font({ family: F.uiSemi, size: 14 }), primary, lineLimit(1), minimumScaleFactor(0.7)]}>{line}</Text>
        </VStack>
      );
    }

    return (
      <ZStack modifiers={[margins, accessibilityElement('ignore'), accessibilityLabel(`Prayers. ${line}`), textSize, widgetURL(wall)]}>
        <AccessoryWidgetBackground />
        <VStack spacing={1}>
          <Image systemName={flame} size={22} modifiers={[font({ size: 22 }), primary]} />
          {bright > 0 && <Text modifiers={[font({ family: F.uiSemi, size: 12 }), primary, lineLimit(1)]}>{open.length > 9 ? `${bright}` : `${bright} of ${open.length}`}</Text>}
        </VStack>
      </ZStack>
    );
  }

  // Tinted and clear Home Screens and StandBy take the ground away and paint
  // what is left by its strength, so they get white strokes on nothing.
  const isPainted = environment.widgetRenderingMode !== 'accented' && environment.showsContainerBackground !== false;
  const isLight = environment.colorScheme === 'light' && isPainted;
  // The small size also stands on an iPad's Lock Screen, in StandBy and in a car,
  // where anyone can see it. As on the Lock Screen, no words of a prayer there,
  // nor on any size that iOS shows while the phone is locked.
  const isInOpen =
    environment.redacted === true ||
    environment.widgetRenderingMode === 'vibrant' ||
    (environment.widgetRenderingMode !== 'accented' && environment.showsContainerBackground === false);
  const wordsOf = (light: PrayerLight) => (isInOpen ? '' : light.words);
  const c = isLight
    ? {
        bg: '#FAF7F2',
        text: '#1C1710',
        textMuted: 'rgba(28,23,16,0.68)',
        accent: '#78602B',
      }
    : {
        bg: '#0A0A0A',
        text: '#F5F0EB',
        textMuted: 'rgba(245,240,235,0.6)',
        accent: '#C8A55C',
      };

  const size = { systemSmall: 's', systemMedium: 'm', systemLarge: 'l' }[family as string] ?? 'x';
  const look = !isPainted ? 'glass' : isLight ? 'light' : 'dark';
  const folder = environment.pictures ?? '';
  const picture = (state: string) => `${folder}${folder.slice(-1) === '/' ? '' : '/'}${size}-${look}-${state}.webp`;
  const width = environment.width ?? (size === 's' ? 158 : 338);
  const height = environment.height ?? (size === 'l' ? 354 : size === 'x' ? 550 : 158);

  const muted = foregroundStyle(c.textMuted);
  const ink = foregroundStyle(c.text);
  const gold = foregroundStyle(c.accent);

  // Three niches side by side, as on the wall in the app.
  const columns = size === 's' ? 1 : 3;
  const rows = { s: 1, m: 1, l: 2, x: 3 }[size]!;
  const places = columns * rows;
  /**
   * With more prayers than places, those of today come first: written or
   * answered on this day. The others take turns, so that each has its days.
   */
  const shown = (): PrayerLight[] => {
    if (open.length + windows.length <= places) return lights;
    const isNew = (light: PrayerLight) => light.day === today;
    const fresh = open.filter(isNew).concat(windows.filter(isNew)).slice(0, places);
    const others = open.filter((light) => !isNew(light));
    const left = places - fresh.length;
    if (others.length <= left) return fresh.concat(others, windows.filter((light) => !isNew(light))).slice(0, places);
    const days = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
    const turn = others.map((_, i) => others[(days * left + i) % others.length]);
    return fresh.concat(turn.slice(0, left));
  };
  const onWall = shown();
  const isEmpty = lights.length === 0;

  // From the top of the widget: the niche, then up to two lines for its prayer.
  const margin = size === 's' || size === 'm' ? 0 : 6;
  const tall = (height - margin * 2) / rows;
  const wide = size === 's' ? width : (width - 12) / columns;
  const words = { s: 15, m: 13, l: 14, x: 14 }[size]!;
  const status = size === 's' ? 15 * scale : 0;
  const face = { s: font({ family: F.display, size: 15 }), m: font({ family: F.display, size: 13 }), l: font({ family: F.display, size: 14 }), x: font({ family: F.display, size: 14 }) }[size]!;
  const caption = words * 1.2 * 2 * scale;
  /** The size of a niche, whose picture has 110 points above its foot and 14 below. */
  const fit = Math.min((tall - caption - status - 19) / 110, wide / 104, 1.15);
  const above = Math.max(3, (tall - 110 * fit - caption - status - 13) / 2);
  const under = above + 110 * fit + 7;

  const niche = (key: string, state: string, light?: PrayerLight) => {
    const says = !light ? '' : wordsOf(light);
    const note = !light ? '' : light.isAnswered ? 'Answered' : isBright(light) ? 'Prayed for today' : environment.taps ? 'Tap as you pray' : 'Burning';
    const color = !light ? muted : light.isAnswered ? gold : isBright(light) ? ink : muted;
    // Where the words stay in the app, a lamp still says whether it was prayed for.
    const hasNote = size === 's' || (light && says === '' && (light.isAnswered || isBright(light)));
    return (
      <ZStack key={key} alignment="top" modifiers={[frame({ width: wide, height: tall, alignment: 'top' }), contentShape(shapes.rectangle())]}>
        {folder !== '' && (
          <Image
            uiImage={picture(state)}
            modifiers={[resizable(), frame({ width: 112 * fit, height: 124 * fit }), padding({ top: above }), accessibilityHidden(true)]}
          />
        )}
        <VStack spacing={2} modifiers={[padding({ top: under, horizontal: size === 's' ? 12 : 4 }), frame({ width: wide, alignment: 'top' })]}>
          {says !== '' && (
            <Text
              modifiers={[
                face,
                size === 's' && !light?.isAnswered ? ink : color,
                lineLimit(2),
                minimumScaleFactor(0.85),
                multilineTextAlignment('center'),
                privacySensitive(),
              ]}
            >
              {says}
            </Text>
          )}
          {hasNote && light && <Text modifiers={[font({ family: F.uiMedium, size: 11 }), muted, lineLimit(1), minimumScaleFactor(0.8)]}>{note}</Text>}
        </VStack>
      </ZStack>
    );
  };

  // A tap runs with the date the widget was drawn for, which may be yesterday's.
  const pray = (light: PrayerLight) => (): PrayedToday => {
    const day = dayOf(new Date());
    return { prayedOn: day, prayed: (props.prayedOn === day ? (props.prayed ?? []) : []).concat([light.id]) };
  };
  const windowOf = (light: PrayerLight) => ['hills', 'peaks', 'water'][light.morning ?? 0];
  const place = (i: number) => {
    const light = onWall[i];
    if (!light) return niche(`place-${i}`, isEmpty && i === (size === 's' ? 0 : 1) ? 'low' : 'empty');
    const name = wordsOf(light) !== '' ? wordsOf(light) : light.isAnswered ? 'A window' : 'A lamp';
    if (!light.isAnswered && !isBright(light) && environment.taps && !environment.preview) {
      return (
        <Button
          key={light.id}
          target={light.id}
          onPress={pray(light)}
          modifiers={[buttonStyle('plain'), accessibilityLabel(`${name}. Burning low`), accessibilityHint('Makes its lamp burn bright until midnight')]}
        >
          {niche('lamp', 'low', light)}
        </Button>
      );
    }
    const lamp = niche(light.id, light.isAnswered ? windowOf(light) : isBright(light) ? 'bright' : 'low', light);
    const spoken = accessibilityLabel(`${name}${light.isAnswered ? '. Answered' : isBright(light) ? '. Prayed for today' : ''}`);
    // The small widget is one place to touch, and links work from medium on.
    return size === 's' ? (
      <VStack key={light.id} modifiers={[accessibilityElement('ignore'), spoken]}>{lamp}</VStack>
    ) : (
      <Link key={light.id} destination={wall} modifiers={[spoken]}>{lamp}</Link>
    );
  };

  return (
    <ZStack
      alignment="top"
      modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'top' }), containerBackground(c.bg, 'widget'), textSize, widgetURL(wall)]}
    >
      {folder !== '' && (
        <Image
          uiImage={picture('wall')}
          modifiers={[
            resizable(),
            aspectRatio({ contentMode: 'fill' }),
            frame({ minWidth: 0, maxWidth: Infinity, minHeight: 0, maxHeight: Infinity }),
            clipped(),
            accessibilityHidden(true),
          ]}
        />
      )}
      <VStack spacing={0} modifiers={[padding({ top: margin })]}>
        {[0, 1, 2].slice(0, rows).map((row) => (
          <HStack key={`row-${row}`} spacing={0}>
            {[0, 1, 2].slice(0, columns).map((column) => place(row * columns + column))}
          </HStack>
        ))}
      </VStack>
      {isEmpty && (
        <Text
          modifiers={[
            size === 's' ? font({ family: F.display, size: 15 }) : font({ family: F.display, size: 17 }),
            ink,
            lineLimit(2),
            minimumScaleFactor(0.8),
            multilineTextAlignment('center'),
            padding({ top: margin + under, horizontal: 14 }),
          ]}
        >
          {folder === '' ? 'Open Unfold' : 'Light your first lamp'}
        </Text>
      )}
    </ZStack>
  );
};

export default createWidget('UnfoldPrayers', PrayersWidget);
