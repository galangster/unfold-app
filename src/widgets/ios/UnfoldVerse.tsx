/**
 * "The hours" — Home Screen (small, medium, large and the full page of iOS 27)
 * and Lock Screen (inline, rectangular, circular). The sun or moon stands where
 * it is now, over a verse for this part of the day.
 *
 * WIDGET RUNTIME CONTRACT: see UnfoldStreak.tsx — fonts, palette and URLs must
 * live inside the function body. Keep backslash escapes out of the body too: the
 * serialized body is cooked as a template literal, which rewrites them. The same
 * goes for array destructuring and spreads, which compile to helpers outside it.
 *
 * The verses come as a prop for the whole week (src/lib/widget-hours.ts), and the
 * layout picks one by the date of its timeline entry. ios/ExpoWidgetsTarget/
 * UnfoldVerse.swift makes an entry for each half hour and names the folder of the
 * drawings, which scripts/widget-art/draw-hours.mjs makes.
 *
 * Nothing personal stands on the Lock Screen: a verse, a reference and the date.
 * It renders in the system's vibrant mode, so every style there is hierarchical
 * (primary / secondary) instead of a palette color.
 */
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import { Text, VStack, HStack, ZStack, Spacer, Image, Gauge, Divider, AccessoryWidgetBackground } from '@expo/ui/swift-ui';
import {
  accessibilityElement,
  accessibilityLabel,
  aspectRatio,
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
  padding,
  resizable,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import type { WidgetSharedProps } from '@/lib/widget-timeline';
import type { hourVerses } from '@/lib/widget-hours';

export type HoursWidgetProps = Pick<
  WidgetSharedProps,
  | 'devotionalTitle'
  | 'dayTitle'
  | 'dayNumber'
  | 'totalDays'
  | 'scriptureReference'
  | 'readingMinutes'
  | 'isSeriesDone'
  | 'seriesReadToday'
> & { hours: ReturnType<typeof hourVerses> };

/** UnfoldVerse.swift adds the folder of the drawings, and iOS 27 a size expo-widgets doesn't list. */
type HoursEnvironment = Omit<WidgetEnvironment, 'widgetFamily'> & {
  widgetFamily: WidgetEnvironment['widgetFamily'] | 'systemExtraLargePortrait';
  showsContainerBackground?: boolean;
  pictures?: string;
};

const HoursWidget = (props: HoursWidgetProps, environment: HoursEnvironment) => {
  'widget';

  // App type, PostScript names (extension bundles these; see ExpoWidgetsTarget
  // Info.plist UIAppFonts). Custom families ignore `weight`, so pick the face.
  const F = {
    display: 'PPEditorialNew-Light',
    ui: 'Inter-Regular',
    uiMedium: 'Inter-Medium',
    uiSemi: 'Inter-SemiBold',
    serif: 'SourceSerifPro-Regular',
  };
  const deepLink = 'unfold://(tabs)/(today)';
  const family = environment.widgetFamily;
  // Text grows with the reader's own size, as far as the widget has room for it.
  const textSize = dynamicTypeSize({ max: family === 'systemExtraLargePortrait' ? 'xxLarge' : 'xLarge' });
  const date = environment.date;
  const hour = date.getHours();

  const PARTS = [
    { from: 0, name: 'Night', symbol: 'moon.stars' as const },
    { from: 5, name: 'Morning', symbol: 'sunrise' as const },
    { from: 11, name: 'Midday', symbol: 'sun.max' as const },
    { from: 14, name: 'Afternoon', symbol: 'sun.max' as const },
    { from: 17, name: 'Sunset', symbol: 'sunset' as const },
    { from: 20, name: 'Evening', symbol: 'moon.stars' as const },
  ];
  const part = PARTS.filter(({ from }) => hour >= from).length - 1;
  const verses = props.hours ?? [];
  /** The verse of this part of the day, or of one of the parts after it. Past midnight is a new day. */
  const verseAt = (steps: number) => {
    const next = part + steps;
    const day = (date.getDay() + Math.floor(next / PARTS.length)) % 7;
    return verses[(next % PARTS.length) * 7 + day] ?? ['', ''];
  };
  const now = verseAt(0);
  const reference = now[0];
  const verse = now[1];
  const spoken = verse !== '' ? `${PARTS[part].name}. ${verse} ${reference}.` : 'Open Unfold.';

  // The light is up from six to seven in the evening, and the moon from then to six.
  const clock = hour + date.getMinutes() / 60;
  const isDay = clock >= 6 && clock < 19;
  const along = isDay ? (clock - 6) / 13 : ((clock + 5) % 24) / 11;

  if (family === 'accessoryInline' || family === 'accessoryRectangular' || family === 'accessoryCircular') {
    const primary = foregroundStyle({ type: 'hierarchical', style: 'primary' });
    const secondary = foregroundStyle({ type: 'hierarchical', style: 'secondary' });
    // The Swift widget turns the system's margins off for the drawing, so they come back here.
    const margins = padding(environment.widgetContentMargins ?? { all: 0 });

    if (family === 'accessoryInline') {
      // One line in the system font.
      return (
        <HStack modifiers={[accessibilityElement('ignore'), accessibilityLabel(spoken), textSize, widgetURL(deepLink)]}>
          <Image systemName={PARTS[part].symbol} size={15} />
          <Text>{reference !== '' ? reference : 'Unfold'}</Text>
        </HStack>
      );
    }

    if (family === 'accessoryRectangular') {
      return (
        <VStack
          alignment="leading"
          spacing={2}
          modifiers={[
            frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'leading' }),
            margins,
            accessibilityElement('ignore'),
            accessibilityLabel(spoken),
            textSize,
            widgetURL(deepLink),
          ]}
        >
          <Text modifiers={[font({ family: F.serif, size: 13 }), primary, lineLimit(3), minimumScaleFactor(0.7)]}>
            {verse !== '' ? verse : 'Open Unfold'}
          </Text>
          {reference !== '' && (
            <Text modifiers={[font({ family: F.uiSemi, size: 11 }), secondary, lineLimit(1)]}>{reference}</Text>
          )}
        </VStack>
      );
    }

    // The gauge's own dot is the sun on its way. The runtime drops a gauge's
    // labels, so the date and the symbol lie over it.
    return (
      <ZStack
        modifiers={[
          margins,
          accessibilityElement('ignore'),
          accessibilityLabel(`${PARTS[part].name}, the ${date.getDate()}. ${reference}`),
          textSize,
          widgetURL(deepLink),
        ]}
      >
        <AccessoryWidgetBackground />
        <Gauge value={along} modifiers={[gaugeStyle('circular')]} />
        <Text modifiers={[font({ family: F.display, size: 24 }), primary, lineLimit(1)]}>{date.getDate()}</Text>
        <VStack modifiers={[frame({ maxHeight: Infinity, alignment: 'bottom' }), padding({ bottom: 5 })]}>
          <Image systemName={isDay ? 'sun.max.fill' : 'moon.fill'} size={11} modifiers={[font({ size: 11 }), secondary]} />
        </VStack>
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
      }
    : {
        bg: '#0A0A0A',
        text: '#F5F0EB',
        textMuted: 'rgba(245,240,235,0.6)',
        accent: '#C8A55C',
      };

  const size = { systemSmall: 's', systemMedium: 'm', systemLarge: 'l' }[family as string] ?? 'x';
  const look = !isPainted ? 'glass' : isLight ? 'light' : 'dark';
  // A picture for every half hour of sun, and for every hour of the moon and of the glass look.
  const half = isDay && isPainted && date.getMinutes() >= 30 ? '30' : '00';
  const picture = `${size}-${look}-${hour < 10 ? '0' : ''}${hour}${half}.webp`;
  const folder = environment.pictures ?? '';

  const day = props.dayNumber ?? 0;
  const total = props.totalDays ?? 0;
  const isRead = props.seriesReadToday ?? false;
  const hasReading = day > 0 && !props.isSeriesDone && (props.scriptureReference ?? '') !== '';
  const minutes = `${props.readingMinutes ?? 5} min`;
  const dayNumber = total > 0 ? Math.min(day, total) : day;
  const dayOf = day > 0 && total > 0 ? `Day ${dayNumber} of ${total}` : (props.devotionalTitle ?? 'Unfold');
  const state = isRead ? 'Read today' : hasReading ? minutes : '';
  const reading = props.dayTitle ?? 'Your daily reading';
  const spokenReading = `Today's reading: ${reading}. ${dayOf}.${state !== '' ? ` ${state}.` : ''}`;

  const muted = foregroundStyle(c.textMuted);
  const ink = foregroundStyle(c.text);
  const long = verse.length > 72;
  const verseFont =
    size === 's'
      ? long
        ? font({ family: F.display, size: 14 })
        : verse.length > 48
          ? font({ family: F.display, size: 15 })
          : font({ family: F.display, size: 18 })
      : size === 'm'
        ? long
          ? font({ family: F.display, size: 18 })
          : font({ family: F.display, size: 20 })
        : long && size === 'l'
          ? font({ family: F.display, size: 24 })
          : font({ family: F.display, size: 28 });

  const words = (
    <VStack alignment="leading" spacing={size === 's' ? 4 : 6}>
      <Text modifiers={[verseFont, kerning(-0.2), ink, minimumScaleFactor(0.75)]}>
        {verse !== '' ? verse : 'Open Unfold'}
      </Text>
      {reference !== '' && (
        <Text modifiers={[size === 's' ? font({ family: F.uiMedium, size: 11 }) : font({ family: F.uiMedium, size: 12 }), muted, lineLimit(1)]}>
          {reference}
        </Text>
      )}
    </VStack>
  );

  const readingRow = (
    <HStack spacing={12}>
      <VStack alignment="leading" spacing={2} modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
        <Text modifiers={[font({ family: F.uiMedium, size: 14 }), ink, lineLimit(1)]}>{reading}</Text>
        <Text modifiers={[font({ family: F.ui, size: 12 }), muted, lineLimit(1)]}>{dayOf}</Text>
      </VStack>
      {state !== '' && (
        <HStack spacing={5}>
          {isRead && (
            <Image systemName="checkmark" size={11} modifiers={[font({ size: 11 }), foregroundStyle(c.accent)]} />
          )}
          <Text modifiers={[font({ family: F.uiMedium, size: 13 }), foregroundStyle(c.accent), lineLimit(1)]}>
            {isRead ? 'Read' : state}
          </Text>
        </HStack>
      )}
    </HStack>
  );

  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const heading = (
    <HStack>
      <Text modifiers={[font({ family: F.uiMedium, size: 13 }), muted, lineLimit(1)]}>
        {`${DAYS[date.getDay()]} ${date.getDate()}`}
      </Text>
      <Spacer />
      <Text modifiers={[font({ family: F.uiMedium, size: 13 }), muted, lineLimit(1)]}>{PARTS[part].name}</Text>
    </HStack>
  );

  const later = [1, 2].map((steps) => (
    <HStack key={steps}>
      <Text modifiers={[font({ family: F.uiMedium, size: 14 }), ink, lineLimit(1)]}>
        {PARTS[(part + steps) % PARTS.length].name}
      </Text>
      <Spacer />
      <Text modifiers={[font({ family: F.ui, size: 13 }), muted, lineLimit(1)]}>{verseAt(steps)[0]}</Text>
    </HStack>
  ));

  return (
    <ZStack
      modifiers={[
        frame({ maxWidth: Infinity, maxHeight: Infinity }),
        containerBackground(c.bg, 'widget'),
        accessibilityElement('ignore'),
        accessibilityLabel(size === 's' || (size === 'm' && state === '') ? spoken : `${spoken} ${spokenReading}`),
        textSize,
        widgetURL(deepLink),
      ]}
    >
      {folder !== '' && (
        <Image
          uiImage={`${folder}${folder.slice(-1) === '/' ? '' : '/'}${picture}`}
          modifiers={[
            resizable(),
            aspectRatio({ contentMode: 'fill' }),
            frame({ minWidth: 0, maxWidth: Infinity, minHeight: 0, maxHeight: Infinity }),
            clipped(),
          ]}
        />
      )}

      {size === 's' && (
        <VStack
          alignment="leading"
          modifiers={[
            padding({ horizontal: 15, bottom: 13 }),
            frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'bottomLeading' }),
          ]}
        >
          <Spacer minLength={54} />
          {words}
        </VStack>
      )}

      {size === 'm' && (
        <HStack
          spacing={0}
          modifiers={[padding({ leading: 18, trailing: 18, vertical: 14 }), frame({ maxWidth: Infinity, maxHeight: Infinity })]}
        >
          <VStack
            alignment="leading"
            modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'leading' })]}
          >
            {words}
          </VStack>
          <VStack modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'bottomTrailing' })]}>
            {state !== '' && (
              <Text modifiers={[font({ family: F.uiMedium, size: 12 }), ink, lineLimit(1)]}>
                {isRead ? state : `Day ${dayNumber} · ${minutes}`}
              </Text>
            )}
          </VStack>
        </HStack>
      )}

      {(size === 'l' || size === 'x') && (
        <VStack
          alignment="leading"
          spacing={size === 'l' ? 12 : 13}
          modifiers={[
            padding({ horizontal: 20, top: 16, bottom: 18 }),
            frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'topLeading' }),
          ]}
        >
          {heading}
          <Spacer />
          {words}
          <Divider />
          {readingRow}
          {size === 'x' && <Divider />}
          {size === 'x' && later}
        </VStack>
      )}
    </ZStack>
  );
};

export default createWidget('UnfoldVerse', HoursWidget);
