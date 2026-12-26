/**
 * "Your sky" — Home Screen (small, medium, large and the full page of iOS 27)
 * and Lock Screen (inline, rectangular, circular). Every day read is a star, a
 * ring marks today's, and the stars become a picture from scripture. What the
 * picture is stays untold until every day is read.
 *
 * WIDGET RUNTIME CONTRACT: see UnfoldVerse.tsx — everything lives inside the
 * function body, without backslash escapes, array destructuring or spreads.
 *
 * The stars come as a prop (src/lib/widget-sky.ts) and are drawn here, over a
 * ground that scripts/widget-art/draw-sky.mjs draws. ios/ExpoWidgetsTarget/
 * PictureWidget.swift names the folder of the grounds and the widget's size.
 *
 * The Lock Screen never names the series or the reading. It renders in the
 * system's vibrant mode, so every style there is hierarchical.
 */
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import { Text, VStack, HStack, ZStack, Spacer, Image, Gauge, Circle, Capsule, AccessoryWidgetBackground } from '@expo/ui/swift-ui';
import {
  accessibilityElement,
  accessibilityLabel,
  aspectRatio,
  background,
  clipShape,
  clipped,
  containerBackground,
  dynamicTypeSize,
  font,
  foregroundStyle,
  frame,
  gaugeStyle,
  kerning,
  lineLimit,
  minimumScaleFactor,
  multilineTextAlignment,
  offset,
  padding,
  resizable,
  rotationEffect,
  strokeBorder,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import type { WidgetPicture, WidgetSky } from '@/lib/widget-sky';
import type { WidgetSharedProps } from '@/lib/widget-timeline';

export type SkyWidgetProps = Pick<
  WidgetSharedProps,
  | 'dayTitle'
  | 'dayNumber'
  | 'totalDays'
  | 'scriptureReference'
  | 'scriptureText'
  | 'readingMinutes'
  | 'nextDayTitle'
  | 'isSeriesDone'
  | 'seriesReadToday'
> & { sky?: WidgetSky };

/** PictureWidget.swift adds the folder and the size, and iOS 27 a size expo-widgets doesn't list. */
type SkyEnvironment = Omit<WidgetEnvironment, 'widgetFamily'> & {
  widgetFamily: WidgetEnvironment['widgetFamily'] | 'systemExtraLargePortrait';
  showsContainerBackground?: boolean;
  pictures?: string;
  width?: number;
  height?: number;
};

type Style = ReturnType<typeof foregroundStyle>;

const SkyWidget = (props: SkyWidgetProps, environment: SkyEnvironment) => {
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

  const sky = props.sky;
  const total = props.totalDays ?? 0;
  const day = total > 0 ? Math.min(props.dayNumber ?? 0, total) : (props.dayNumber ?? 0);
  const isRead = props.seriesReadToday ?? false;
  const isDone = props.isSeriesDone ?? false;
  const kept = sky?.kept ?? [];
  const drew = sky && sky.name !== '' ? `${total === 1 ? 'Your day' : 'Your days'} drew ${sky.name}` : '';
  const named = (name: string) => `${name.charAt(0).toUpperCase()}${name.slice(1)}`;
  /** Today's reading is still to come. */
  const isOpen = day > 0 && !isRead && !isDone && !kept[day - 1];
  /** The star it lights. */
  const next = isOpen ? day - 1 : -1;
  const reference = props.scriptureReference ?? '';
  const hasReading = isOpen && reference !== '';
  const minutes = `${props.readingMinutes ?? 5} min`;
  const dayOf = day > 0 && total > 0 ? `Day ${day} of ${total}` : '';
  const title = props.dayTitle ?? 'Your daily reading';

  /**
   * A picture as wide as `width`. The lines join days that are read, and the
   * star of today's reading is an open ring. `reach` is how far a star glows.
   */
  const drawing = (
    picture: WidgetPicture,
    { width, dot, lit, ring, reach, ink, line, glow }: {
      width: number;
      dot: number;
      lit?: boolean[];
      ring?: number;
      reach?: number;
      ink: Style;
      line: Style;
      glow?: (radius: number) => Style;
    },
  ) => {
    const scale = width / 100;
    const isLit = (star: number) => !lit || lit[star];
    const stars = picture.stars.filter((_, i) => i % 2 === 0).map((x, i) => ({ x: x * scale, y: picture.stars[i * 2 + 1] * scale }));
    const joins = picture.lines
      .filter((_, i) => i % 2 === 0)
      .map((from, i) => ({ from, to: picture.lines[i * 2 + 1] }))
      .filter(({ from, to }) => isLit(from) && isLit(to));
    const thick = dot * 0.5;
    return (
      <ZStack alignment="topLeading" modifiers={[frame({ width, height: width * 0.7, alignment: 'topLeading' })]}>
        {joins.map(({ from, to }) => {
          const a = stars[from];
          const b = stars[to];
          const long = Math.hypot(b.x - a.x, b.y - a.y);
          return (
            <Capsule
              key={`line-${from}-${to}`}
              modifiers={[
                line,
                frame({ width: long, height: thick }),
                rotationEffect((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI),
                offset({ x: (a.x + b.x - long) / 2, y: (a.y + b.y - thick) / 2 }),
              ]}
            />
          );
        })}
        {glow &&
          stars.map((star, i) => {
            // Today's own star, just lit, glows further.
            const radius = (reach ?? 0) * (isRead && i === day - 1 && drew === '' ? 1.5 : 1);
            return isLit(i) ? (
              <Circle
                key={`glow-${i}`}
                modifiers={[glow(radius), frame({ width: radius * 2, height: radius * 2 }), offset({ x: star.x - radius, y: star.y - radius })]}
              />
            ) : null;
          })}
        {stars.map((star, i) =>
          isLit(i) ? (
            <Circle key={`star-${i}`} modifiers={[ink, frame({ width: dot * 2, height: dot * 2 }), offset({ x: star.x - dot, y: star.y - dot })]} />
          ) : i === ring ? (
            <Circle
              key={`star-${i}`}
              modifiers={[
                foregroundStyle('transparent'),
                frame({ width: dot * 4.2, height: dot * 4.2 }),
                strokeBorder({ style: { lineWidth: dot * 0.7 }, shape: 'circle' }),
                ink,
                offset({ x: star.x - dot * 2.1, y: star.y - dot * 2.1 }),
              ]}
            />
          ) : null,
        )}
      </ZStack>
    );
  };

  if (family === 'accessoryInline' || family === 'accessoryRectangular' || family === 'accessoryCircular') {
    const primary = foregroundStyle({ type: 'hierarchical', style: 'primary' });
    const secondary = foregroundStyle({ type: 'hierarchical', style: 'secondary' });
    // The Swift widget turns the system's margins off for the drawing, so they come back here.
    const margins = padding(environment.widgetContentMargins ?? { all: 0 });
    const headline = drew !== '' && sky ? named(sky.name) : dayOf !== '' && !isDone ? dayOf : 'Open Unfold';
    const detail = drew !== '' && sky ? sky.reference : isRead ? 'Read today' : hasReading ? minutes : '';
    const spoken = `${drew !== '' ? drew : headline}.${detail !== '' ? ` ${detail}.` : ''}`;

    if (family === 'accessoryInline') {
      // One line in the system font.
      const line = drew !== '' || dayOf === '' || isDone ? headline : isRead ? 'Read today' : hasReading ? `Day ${day} · ${minutes}` : dayOf;
      return (
        <HStack modifiers={[accessibilityElement('ignore'), accessibilityLabel(spoken), textSize, widgetURL(deepLink)]}>
          <Image systemName="sparkles" size={15} />
          <Text>{line}</Text>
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
            accessibilityLabel(spoken),
            textSize,
            widgetURL(deepLink),
          ]}
        >
          {sky && kept.length > 0 && drawing(sky, { width: 64, dot: 1.7, lit: kept, ring: next, ink: primary, line: secondary })}
          <VStack alignment="leading" spacing={2} modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
            <Text modifiers={[font({ family: F.uiSemi, size: 13 }), primary, lineLimit(3), minimumScaleFactor(0.8)]}>{headline}</Text>
            {detail !== '' && <Text modifiers={[font({ family: F.uiMedium, size: 12 }), secondary, lineLimit(1)]}>{detail}</Text>}
          </VStack>
        </HStack>
      );
    }

    // The ring fills with the days read. The runtime drops a gauge's labels, so the day lies over it.
    return (
      <ZStack modifiers={[margins, accessibilityElement('ignore'), accessibilityLabel(spoken), textSize, widgetURL(deepLink)]}>
        <AccessoryWidgetBackground />
        <Gauge value={kept.length > 0 ? kept.filter(Boolean).length / kept.length : 0} modifiers={[gaugeStyle('circularCapacity')]} />
        {day > 0 ? (
          <Text modifiers={[font({ family: F.display, size: 24 }), primary, lineLimit(1)]}>{day}</Text>
        ) : (
          <Image systemName="sparkles" size={18} modifiers={[font({ size: 18 }), primary]} />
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
        accentLine: 'rgba(120,96,43,0.55)',
        accentGlow: 'rgba(120,96,43,0.4)',
        accentHalo: 'rgba(120,96,43,0.14)',
        accentGone: 'rgba(120,96,43,0)',
      }
    : {
        bg: '#0A0A0A',
        text: '#F5F0EB',
        textMuted: 'rgba(245,240,235,0.6)',
        accent: '#C8A55C',
        accentLine: 'rgba(200,165,92,0.6)',
        accentGlow: 'rgba(200,165,92,0.7)',
        accentHalo: 'rgba(200,165,92,0.24)',
        accentGone: 'rgba(200,165,92,0)',
      };

  const size = { systemSmall: 's', systemMedium: 'm', systemLarge: 'l' }[family as string] ?? 'x';
  const look = !isPainted ? 'glass' : isLight ? 'light' : 'dark';
  const folder = environment.pictures ?? '';
  const width = environment.width ?? (size === 's' ? 158 : 338);
  const height = environment.height ?? (size === 'l' ? 354 : size === 'x' ? 550 : 158);

  const muted = foregroundStyle(c.textMuted);
  const ink = foregroundStyle(c.text);
  const gold = foregroundStyle(c.accent);
  const line = foregroundStyle(c.accentLine);
  const star = isLight ? gold : ink;
  const glow = (radius: number) =>
    foregroundStyle({
      type: 'radialGradient',
      colors: [c.accentGlow, c.accentHalo, c.accentGone],
      center: { x: 0.5, y: 0.5 },
      startRadius: 0,
      endRadius: radius,
    });

  /** Where the picture stands over the ground, and how large its stars are. */
  const place = {
    s: { x: 0.16, y: 0.12, w: 0.68, dot: 1.6 },
    m: { x: 0.53, y: 0.15, w: 0.41, dot: 1.75 },
    l: { x: 0.19, y: 0.09, w: 0.62, dot: 2.2 },
    x: { x: 0.17, y: 0.1, w: 0.66, dot: 2.3 },
  }[size]!;
  const isLit = isRead || drew !== '';

  // A reader who went back to a skipped day may have read the one after it already.
  const nextReading = kept[day] ? '' : (props.nextDayTitle ?? '');
  const headline = drew !== '' ? drew : isRead ? `Day ${day} is finished` : title;
  const detail =
    drew !== '' && sky ? sky.reference : isRead ? (nextReading !== '' ? `Next, ${nextReading}` : dayOf) : hasReading ? `${dayOf} · ${reference}` : isDone ? '' : dayOf;
  const smallWords = drew !== '' && sky ? named(sky.name) : !isRead && !isDone && dayOf !== '' ? dayOf : headline;
  // The small size can stand on an iPad's Lock Screen, so it speaks no more than it shows.
  const spoken =
    size === 's' ? `${drew !== '' ? drew : smallWords}.` : `${headline}.${detail !== '' ? ` ${detail}.` : ''}${hasReading ? ` ${minutes}.` : ''}`;

  const past = sky?.past ?? [];
  const verse = props.scriptureText ?? '';
  const edge = 20;
  const cell = (width - edge * 2) / 3;

  const isLong = headline.length > 30;
  const middle = (
    <VStack spacing={6}>
      <Text modifiers={[isLong && size === 'l' ? font({ family: F.display, size: 24 }) : font({ family: F.display, size: 28 }), kerning(-0.2), ink, lineLimit(2), minimumScaleFactor(0.7), multilineTextAlignment('center')]}>
        {headline}
      </Text>
      {detail !== '' && (
        <Text modifiers={[font({ family: F.uiMedium, size: 13 }), muted, lineLimit(1), minimumScaleFactor(0.8)]}>{detail}</Text>
      )}
      {hasReading && (
        <Text
          modifiers={[
            font({ family: F.uiSemi, size: 14 }),
            foregroundStyle(isPainted ? c.bg : c.text),
            lineLimit(1),
            padding({ horizontal: 20, vertical: 9 }),
            isPainted ? background(c.accent) : strokeBorder({ color: c.accentLine, style: { lineWidth: 1 }, shape: 'capsule' }),
            clipShape('capsule'),
            padding({ top: 8 }),
          ]}
        >
          {`Read day ${day} · ${minutes}`}
        </Text>
      )}
    </VStack>
  );

  return (
    <ZStack
      alignment="topLeading"
      modifiers={[
        frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'topLeading' }),
        containerBackground(c.bg, 'widget'),
        accessibilityElement('ignore'),
        accessibilityLabel(spoken),
        textSize,
        widgetURL(deepLink),
      ]}
    >
      {folder !== '' && (
        <Image
          uiImage={`${folder}${folder.slice(-1) === '/' ? '' : '/'}${size}-${look}-${isLit ? 'read' : 'open'}.webp`}
          modifiers={[
            resizable(),
            aspectRatio({ contentMode: 'fill' }),
            frame({ minWidth: 0, maxWidth: Infinity, minHeight: 0, maxHeight: Infinity }),
            clipped(),
          ]}
        />
      )}

      {sky && (
        <ZStack modifiers={[offset({ x: width * place.x, y: height * place.y })]}>
          {drawing(sky, { width: width * place.w, dot: place.dot, lit: kept, ring: next, reach: place.dot * 5, ink: star, line, glow })}
        </ZStack>
      )}

      {size === 's' && (
        <VStack
          modifiers={[padding({ horizontal: 14, bottom: 15 }), frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'bottom' })]}
        >
          <Text modifiers={[font({ family: F.display, size: 15 }), ink, lineLimit(2), minimumScaleFactor(0.8), multilineTextAlignment('center')]}>
            {smallWords}
          </Text>
        </VStack>
      )}

      {size === 'm' && (
        <VStack
          alignment="leading"
          spacing={6}
          modifiers={[
            padding({ leading: 18, vertical: 12 }),
            frame({ width: width * 0.52, alignment: 'leading' }),
            frame({ maxHeight: Infinity, alignment: 'leading' }),
          ]}
        >
          {(isRead || (dayOf !== '' && !isDone)) && (
            <Text modifiers={[font({ family: F.uiMedium, size: 12 }), muted, lineLimit(1)]}>{isRead ? 'Read today' : dayOf}</Text>
          )}
          <Text modifiers={[isLong ? font({ family: F.display, size: 20 }) : font({ family: F.display, size: 24 }), kerning(-0.2), ink, lineLimit(3), minimumScaleFactor(0.7)]}>{headline}</Text>
          {hasReading ? (
            <Text
              modifiers={[
                font({ family: F.uiMedium, size: 13 }),
                gold,
                lineLimit(1),
                padding({ horizontal: 12, vertical: 6 }),
                strokeBorder({ color: c.accentLine, style: { lineWidth: 1 }, shape: 'capsule' }),
                padding({ top: 4 }),
              ]}
            >
              {`Read · ${minutes}`}
            </Text>
          ) : (
            (drew !== '' || isRead) && <Text modifiers={[font({ family: F.uiMedium, size: 12 }), muted, lineLimit(2)]}>{detail}</Text>
          )}
        </VStack>
      )}

      {size === 'l' && (
        <VStack
          modifiers={[
            padding({ horizontal: edge, top: height * 0.6, bottom: 14 }),
            frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'center' }),
          ]}
        >
          {middle}
        </VStack>
      )}

      {size === 'x' && (
        <VStack
          spacing={12}
          modifiers={[
            padding({ horizontal: edge, top: height * 0.47, bottom: 22 }),
            frame({ maxWidth: Infinity, maxHeight: Infinity }),
          ]}
        >
          <Spacer />
          {middle}
          <Spacer />
          {past.length > 0 ? (
            <HStack alignment="top" spacing={0}>
              {past.map((picture, i) => (
                <VStack key={i} spacing={8} modifiers={[frame({ width: cell })]}>
                  {drawing(picture, { width: cell * 0.7, dot: 1.3, ink: star, line })}
                  <Text modifiers={[font({ family: F.uiMedium, size: 12 }), muted, lineLimit(2), minimumScaleFactor(0.8), multilineTextAlignment('center')]}>
                    {named(picture.name)}
                  </Text>
                </VStack>
              ))}
            </HStack>
          ) : (
            verse !== '' && (
              <Text modifiers={[font({ family: F.display, size: 18 }), ink, lineLimit(5), minimumScaleFactor(0.8), multilineTextAlignment('center')]}>
                {verse}
              </Text>
            )
          )}
        </VStack>
      )}
    </ZStack>
  );
};

export default createWidget('UnfoldToday', SkyWidget);
