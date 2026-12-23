/**
 * Unfold Streak Widget — systemSmall + accessoryCircular
 * Shows current reading streak with a flame icon.
 * Designed for quick glances that motivate daily reading.
 *
 * WIDGET RUNTIME CONTRACT: the component body is serialized by
 * babel-preset-expo's widgets-plugin and re-evaluated inside the widget
 * extension's JS runtime. Only `props`, `environment`, and locals defined
 * INSIDE the function exist there — module-scope constants are NOT captured.
 * Keep palettes and URLs inside the function body.
 */
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import {
  Text,
  VStack,
  HStack,
  ZStack,
  Image,
  Spacer,
  AccessoryWidgetBackground,
} from '@expo/ui/swift-ui';
import {
  font,
  foregroundStyle,
  frame,
  padding,
  containerBackground,
  lineLimit,
  truncationMode,
  kerning,
  minimumScaleFactor,
  accessibilityLabel,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';

type StreakWidgetProps = {
  streakCount: number;
  streakLongest: number;
  hasReadToday: boolean;
  devotionalTitle: string;
  dayNumber: number;
  totalDays: number;
};

const StreakWidget = (
  props: StreakWidgetProps,
  environment: WidgetEnvironment
) => {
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

  const streak = props.streakCount ?? 0;
  const hasRead = props.hasReadToday ?? false;
  const title = props.devotionalTitle ?? 'Start your series';
  const day = props.dayNumber ?? 0;
  const total = props.totalDays ?? 0;

  // Tap target: Today tab (no params — bare tab link cannot re-anchor the
  // active series). Matches push-notification-helpers' canonical route.
  const deepLink = 'unfold://(tabs)/(today)';

  // System-appearance palette. Dark = original shipped values; light mirrors
  // src/constants/colors.ts LightColors (module-scope imports are unavailable
  // inside 'widget' functions; design-token-mirrors.test.ts pins the values). Unknown scheme → dark.
  const isLight = environment.colorScheme === 'light';
  const c = isLight
    ? {
        bg: '#FAF7F2',
        text: '#1C1710',
        textMuted: 'rgba(28,23,16,0.68)',
        textSubtle: 'rgba(28,23,16,0.62)',
        accent: '#78602B',
      }
    : {
        bg: '#0A0A0A',
        text: '#F5F0EB',
        textMuted: 'rgba(245,240,235,0.6)',
        textSubtle: 'rgba(245,240,235,0.5)',
        accent: '#C8A55C',
      };

  if (environment.widgetFamily === 'accessoryCircular') {
    // Lock screen circular — the number is the hero, flame is the label.
    // Hierarchical styles so the system can tint/vibrant-render it.
    return (
      <ZStack
        modifiers={[
          accessibilityLabel(
            `${streak} day streak. ${hasRead ? 'Read today.' : 'Not yet read today.'}`
          ),
          widgetURL(deepLink),
        ]}
      >
        <AccessoryWidgetBackground />
        <VStack spacing={0}>
          <Image
            systemName={hasRead ? 'flame.fill' : 'flame'}
            size={11}
            modifiers={[
              foregroundStyle({ type: 'hierarchical', style: 'secondary' }),
            ]}
          />
          <Text
            modifiers={[
              font({ family: F.display, size: 20 }),
              foregroundStyle({ type: 'hierarchical', style: 'primary' }),
              kerning(-0.5),
              lineLimit(1),
              minimumScaleFactor(0.6),
            ]}
          >
            {streak}
          </Text>
        </VStack>
      </ZStack>
    );
  }

  // systemSmall — full widget
  return (
    <VStack
      modifiers={[
        padding({ all: 14 }),
        frame({ maxWidth: Infinity, maxHeight: Infinity }),
        // containerBackground paints the whole widget container. A plain
        // background() leaves the system material visible in the automatic
        // content margins as a lighter/darker frame (QA 2026-09-09).
        containerBackground(c.bg, 'widget'),
        accessibilityLabel(
          `${streak} day reading streak. ${hasRead ? 'Read today.' : 'Not yet read today.'} ${total > 0 ? `Day ${day} of ${total}. ` : ''}${title}`
        ),
        widgetURL(deepLink),
      ]}
    >
      {/* Streak number — hero element */}
      <VStack alignment="leading" modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
        <HStack>
          <Image
            systemName={hasRead ? 'flame.fill' : 'flame'}
            size={18}
            color={c.accent}
          />
          <Text
            modifiers={[
              font({ family: F.uiMedium, size: 11 }),
              foregroundStyle(hasRead ? c.accent : c.textMuted),
              padding({ leading: 2 }),
            ]}
          >
            {hasRead ? 'day streak' : 'not read yet'}
          </Text>
        </HStack>

        <Text
          modifiers={[
            font({ family: F.display, size: 36 }),
            foregroundStyle(c.text),
            kerning(-1),
          ]}
        >
          {streak}
        </Text>
      </VStack>

      <Spacer />

      {/* Series progress — bottom section */}
      <VStack alignment="leading" modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
        {total > 0 && (
          <Text
            modifiers={[
              font({ family: F.uiMedium, size: 12 }),
              foregroundStyle(c.textMuted),
            ]}
          >
            Day {day} of {total}
          </Text>
        )}

        <Text
          modifiers={[
            font({ family: F.ui, size: 11 }),
            foregroundStyle(c.textSubtle),
            lineLimit(1),
            truncationMode('tail'),
          ]}
        >
          {title}
        </Text>
      </VStack>
    </VStack>
  );
};

export default createWidget('UnfoldStreak', StreakWidget);
