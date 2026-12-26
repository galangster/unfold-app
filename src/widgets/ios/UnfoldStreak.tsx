/**
 * "The lamp" — Home Screen (small, medium, large and the full page of iOS 27)
 * and Lock Screen (inline, rectangular, circular). One light, and a road from
 * it to Today, Devotional, the Bible, Companion and Journal, with the signs of
 * the app's own lamp, which also leads to You. The light
 * stands at Today while its reading is still to come, and then at the Bible,
 * which opens where the reader stopped.
 *
 * It grew out of the streak widget and keeps its name in iOS, so that placed
 * ones stay.
 *
 * WIDGET RUNTIME CONTRACT: the component body is serialized by
 * babel-preset-expo's widgets-plugin and re-evaluated inside the widget
 * extension's JS runtime. Only `props`, `environment`, and locals defined
 * INSIDE the function exist there — module-scope constants are NOT captured.
 * Keep palettes and URLs inside the function body, and backslash escapes, array
 * destructuring and spreads out of it.
 *
 * The roads and signs are drawn by scripts/widget-art/draw-lamp.mjs. The names
 * are set here, by the same numbers. src/lib/widget-lamp.ts makes the props.
 */
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import { Text, VStack, HStack, ZStack, Image, Link, Capsule, AccessoryWidgetBackground } from '@expo/ui/swift-ui';
import {
  accessibilityElement,
  accessibilityLabel,
  accessibilityHidden,
  aspectRatio,
  clipped,
  containerBackground,
  contentShape,
  dynamicTypeSize,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  minimumScaleFactor,
  padding,
  resizable,
  shapes,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import type { LampProps } from '@/lib/widget-lamp';

/** PictureWidget.swift adds the folder and the size, and iOS 27 a size expo-widgets doesn't list. */
type LampEnvironment = Omit<WidgetEnvironment, 'widgetFamily'> & {
  widgetFamily: WidgetEnvironment['widgetFamily'] | 'systemExtraLargePortrait';
  showsContainerBackground?: boolean;
  pictures?: string;
  width?: number;
  height?: number;
};

const LampWidget = (props: Partial<LampProps>, environment: LampEnvironment) => {
  'widget';

  // App type, PostScript names (extension bundles these; see ExpoWidgetsTarget
  // Info.plist UIAppFonts). Custom families ignore `weight`, so pick the face.
  const F = {
    display: 'PPEditorialNew-Light',
    uiMedium: 'Inter-Medium',
    uiSemi: 'Inter-SemiBold',
  };
  const deepLink = 'unfold://(tabs)/(today)';
  const family = environment.widgetFamily;
  // Text grows with the reader's own size, as far as the widget has room for it.
  const textSize = dynamicTypeSize({ max: family === 'systemExtraLargePortrait' ? 'xxLarge' : 'xLarge' });

  // Until the reader is through the welcome, every road leads there.
  const canOpen = props.canOpen === true;
  const to = (url: string) => (canOpen ? url : 'unfold://');
  const leftOff = props.leftOff;
  const chapter = leftOff?.chapter ?? '';
  const today = to(deepLink);
  const bible = to(leftOff?.url ?? 'unfold://(tabs)/(bible)');
  const journal = to('unfold://(tabs)/(journal)');

  if (family === 'accessoryInline' || family === 'accessoryRectangular' || family === 'accessoryCircular') {
    const primary = foregroundStyle({ type: 'hierarchical', style: 'primary' });
    const secondary = foregroundStyle({ type: 'hierarchical', style: 'secondary' });
    // The Swift widget turns the system's margins off for the drawing, so they come back here.
    const margins = padding(environment.widgetContentMargins ?? { all: 0 });
    const spoken = accessibilityLabel(chapter !== '' ? `Continue ${chapter}` : 'Open the Bible');

    if (family === 'accessoryInline') {
      // One line in the system font.
      return (
        <HStack modifiers={[accessibilityElement('ignore'), spoken, textSize, widgetURL(bible)]}>
          <Image systemName="book" size={15} />
          <Text>{chapter !== '' ? `Continue ${chapter}` : 'Open the Bible'}</Text>
        </HStack>
      );
    }

    if (family === 'accessoryRectangular') {
      return (
        <HStack
          spacing={10}
          modifiers={[
            frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'leading' }),
            margins,
            accessibilityElement('ignore'),
            spoken,
            textSize,
            widgetURL(bible),
          ]}
        >
          <Image systemName="book" size={24} modifiers={[font({ size: 24 }), primary]} />
          <VStack alignment="leading" spacing={2} modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
            {leftOff && <Text modifiers={[font({ family: F.uiMedium, size: 12 }), secondary, lineLimit(1), minimumScaleFactor(0.8)]}>Where you left off</Text>}
            <Text modifiers={[font({ family: F.uiSemi, size: 15 }), primary, lineLimit(2), minimumScaleFactor(0.8)]}>{leftOff?.verse ?? 'Open the Bible'}</Text>
          </VStack>
        </HStack>
      );
    }

    return (
      <ZStack modifiers={[margins, accessibilityElement('ignore'), spoken, textSize, widgetURL(bible)]}>
        <AccessoryWidgetBackground />
        <Image systemName="book" size={24} modifiers={[font({ size: 24 }), primary]} />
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
        accentLine: 'rgba(120,96,43,0.55)',
      }
    : {
        bg: '#0A0A0A',
        text: '#F5F0EB',
        textMuted: 'rgba(245,240,235,0.6)',
        accent: '#C8A55C',
        accentLine: 'rgba(200,165,92,0.6)',
      };

  const size = { systemSmall: 's', systemMedium: 'm', systemLarge: 'l' }[family as string] ?? 'x';
  const look = !isPainted ? 'glass' : isLight ? 'light' : 'dark';
  const folder = environment.pictures ?? '';
  const width = environment.width ?? (size === 's' ? 158 : 338);
  const height = environment.height ?? (size === 'l' ? 354 : size === 'x' ? 550 : 158);

  const muted = foregroundStyle(c.textMuted);
  const ink = foregroundStyle(c.text);
  const gold = foregroundStyle(c.accent);

  const isReadingOpen = props.isReadingOpen === true;
  const lit = size !== 's' && isReadingOpen ? 'today' : 'bible';

  // The picture's own size, and where its light and signs are: PLACES in scripts/widget-art/lamp.html.
  const art = { s: { w: 170, h: 170 }, m: { w: 364, h: 170 }, l: { w: 364, h: 382 }, x: { w: 364, h: 594 } }[size]!;
  const fan = {
    s: { foot: 0.6, wide: 0, inner: 0, up: [0, 0, 0] },
    m: { foot: (art.h + 8) / art.h, wide: 0.405, inner: 0.5, up: [0.47, 0.6, 0.65] },
    l: { foot: 0.955, wide: 0.365, inner: 0.62, up: [0.36, 0.62, 0.735] },
    x: { foot: 0.6, wide: 0.365, inner: 0.62, up: [0.2, 0.36, 0.43] },
  }[size]!;
  /** It fills the widget from its middle, so a little of it may be cut off. */
  const fit = Math.max(width / art.w, height / art.h);
  const down = (part: number) => height / 2 + (part - 0.5) * art.h * fit;
  const places = [
    { name: 'Today', url: today, side: -1, up: fan.up[0], says: `${props.note ?? 'Today'}.${props.title ? ` ${props.title}` : ''}` },
    { name: 'Devotional', url: to('unfold://(tabs)/(study)'), side: -fan.inner, up: fan.up[1], says: 'Devotional' },
    { name: 'Bible', url: bible, side: 0, up: fan.up[2], says: chapter !== '' ? `Bible. Continue ${chapter}` : 'Bible' },
    { name: 'Companion', url: to('unfold://(tabs)/(ask)'), side: fan.inner, up: fan.up[1], says: 'Companion' },
    { name: 'Journal', url: journal, side: 1, up: fan.up[0], says: 'Journal' },
  ];
  /** From the middle of a sign to the top of its name, and to the foot of what can be touched. */
  const above = (size === 'm' ? 33 : 42) * fit + 11;
  const below = (size === 'm' ? 16 : 22) * fit;

  const row = (title: string, note: string, url: string) => (
    <Link destination={url} modifiers={[accessibilityLabel(`${note}. ${title}`)]}>
      <HStack spacing={10} modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'leading' }), contentShape(shapes.rectangle())]}>
        <VStack alignment="leading" spacing={3} modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
          <Text modifiers={[font({ family: F.uiMedium, size: 12 }), muted, lineLimit(1)]}>{note}</Text>
          <Text modifiers={[font({ family: F.display, size: 18 }), ink, lineLimit(1), minimumScaleFactor(0.85)]}>{title}</Text>
        </VStack>
        <Image systemName="chevron.right" size={12} modifiers={[font({ size: 12 }), gold]} />
      </HStack>
    </Link>
  );
  const hairline = <Capsule modifiers={[foregroundStyle(c.accentLine), frame({ height: 0.5 })]} />;

  return (
    <ZStack
      alignment="topLeading"
      modifiers={[
        frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'topLeading' }),
        containerBackground(c.bg, 'widget'),
        textSize,
        // The small size is one place to touch. In the others, this is what lies around the places.
        widgetURL(size === 's' ? bible : today),
      ]}
    >
      {folder !== '' && (
        <Image
          uiImage={`${folder}${folder.slice(-1) === '/' ? '' : '/'}${size}-${look}-${lit}.webp`}
          modifiers={[
            resizable(),
            aspectRatio({ contentMode: 'fill' }),
            frame({ minWidth: 0, maxWidth: Infinity, minHeight: 0, maxHeight: Infinity }),
            clipped(),
            accessibilityHidden(true),
          ]}
        />
      )}

      {size === 's' && (
        <VStack
          spacing={3}
          modifiers={[
            padding({ horizontal: 14, bottom: 16 }),
            frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'bottom' }),
            accessibilityElement('ignore'),
            accessibilityLabel(chapter !== '' ? `Continue ${chapter}` : 'Open the Bible'),
          ]}
        >
          {chapter !== '' && <Text modifiers={[font({ family: F.uiMedium, size: 12 }), muted, lineLimit(1), minimumScaleFactor(0.8)]}>Where you left off</Text>}
          <Text modifiers={[font({ family: F.display, size: 20 }), ink, lineLimit(1), minimumScaleFactor(0.6)]}>{chapter !== '' ? chapter : 'Open the Bible'}</Text>
        </VStack>
      )}

      {size !== 's' &&
        places.map((place, i) => {
          const x = width / 2 + place.side * fan.wide * art.w * fit;
          const y = down(fan.foot - place.up);
          // Names near the edge get less room, so that they stay over their sign. The
          // Bible gets less too, as its short name leaves some to its neighbors.
          const room = Math.min((size === 'm' ? 72 : place.side === 0 ? 70 : 92) * fit, 2 * (x - 5), 2 * (width - x - 5));
          // Over the Bible stands where the reader stopped. The full page says it below.
          const stop = place.name === 'Bible' && size !== 'x' ? chapter : '';
          const top = y - above - (stop === '' ? 0 : size === 'm' ? 7 : 11);
          const face = size === 'm' ? font({ family: F.display, size: 14 }) : font({ family: F.display, size: 17 });
          const color = i === (lit === 'today' ? 0 : 2) ? ink : gold;
          return (
            <Link key={place.name} destination={place.url} modifiers={[accessibilityLabel(place.says), padding({ leading: x - room / 2, top })]}>
              <VStack spacing={2} modifiers={[frame({ width: room, height: y + below - top, alignment: 'top' }), contentShape(shapes.rectangle())]}>
                {(stop === '' || size === 'l') && <Text modifiers={[face, color, lineLimit(1), minimumScaleFactor(0.7)]}>{place.name}</Text>}
                {/* As wide as its neighbors leave it: a little on medium, where their names stand close below, and more on large. */}
                {stop !== '' && (
                  <Text modifiers={[size === 'm' ? face : font({ family: F.uiMedium, size: 12 }), size === 'm' ? color : muted, lineLimit(1), minimumScaleFactor(0.6), frame({ width: (size === 'm' ? 78 : 140) * fit })]}>
                    {stop}
                  </Text>
                )}
              </VStack>
            </Link>
          );
        })}

      {size === 'x' && (
        <VStack
          spacing={0}
          modifiers={[
            padding({ horizontal: 22, top: down(fan.foot) + 30, bottom: 14 }),
            frame({ maxWidth: Infinity, maxHeight: Infinity }),
          ]}
        >
          {row(props.title ?? 'Your daily reading', props.note ?? 'Today', today)}
          {hairline}
          {row(leftOff?.verse ?? 'Open the Bible', leftOff ? 'Where you left off' : 'Bible', bible)}
          {hairline}
          {row('Write about your day', 'Journal', journal)}
        </VStack>
      )}
    </ZStack>
  );
};

export default createWidget('UnfoldStreak', LampWidget);
