import { Arrive } from '@/lib/arrive';
import { memo, useState, useCallback, useMemo, useRef, type ReactElement } from 'react';
import {
  View,
  FlatList,
  Linking,
  Alert,
  StyleSheet,
  type ListRenderItem,
} from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import * as Sharing from 'expo-sharing';
import * as MediaLibrary from 'expo-media-library';
import { cacheDirectory, writeAsStringAsync, EncodingType } from 'expo-file-system/legacy';
import {
  Canvas,
  Group,
  useFonts as useSkiaFonts,
  useImage as useSkiaImage,
  drawAsImage,
  ImageFormat,
} from '@shopify/react-native-skia';
import { CheckIcon, XIcon, UploadSimpleIcon, DownloadSimpleIcon, LockSimpleIcon } from '@/components/icons';
import { FontFamily, FontSize } from '@/constants/fonts';
import { Corner } from '@/constants/radius';
import { Delay } from '@/constants/animations';
import { Glow } from '@/constants/shadows';
import { Page, Spacing, PressOpacity, IconSize, IconWeight, Size, Stroke } from '@/constants/spacing';
import { AlwaysDarkTheme, useTheme } from '@/lib/theme';
import { dismissOr } from '@/lib/navigation';
import { logger } from '@/lib/logger';
import { canUsePremiumFeature } from '@/lib/premium-access-helpers';
import { usePremiumAccessPolicy } from '@/hooks/usePremiumAccessPolicy';
import { Fixed, DarkColors, LightColors } from '@/constants/colors';
import { alpha } from '@/components/ui/utils/alpha';
import { VERSE_CARD, VERSE_LIGHT } from '@/constants/palettes';
import { Button } from '@/components/ui/Button';
import { PressScale } from '@/components/ui/PressScale';
import { mmkvStorage } from '@/lib/mmkv-storage';
import { buildShareCard, SHARE_CARD_FONTS, ShareCardBackground } from '@/lib/share-card-image';
import { SHARE_CARD, fitShareCard, type CardLight } from '@/lib/share-card-layout';
import { Tint, Veil } from '@/constants/tint';
import { Touch } from '@/lib/haptics';

const THEME_KEY = 'unfold.share-card-theme.v1';

// ─── WCAG contrast helpers ────────────────────────────────────────────────────

function sRGBtoLinear(c: number): number {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function relativeLuminance(r: number, g: number, b: number): number {
  return 0.2126 * sRGBtoLinear(r) + 0.7152 * sRGBtoLinear(g) + 0.0722 * sRGBtoLinear(b);
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function shouldUseWhiteText(bgHex: string): boolean {
  const [r, g, b] = hexToRgb(bgHex);
  return relativeLuminance(r, g, b) < 0.179;
}

// ─── Wallpaper themes ─────────────────────────────────────────────────────────

interface CardTheme {
  id: keyof typeof VERSE_CARD;
  name: string;
  light: CardLight;
  premium?: boolean;
}

export const CARD_THEMES: CardTheme[] = [
  { id: 'midnight', name: 'Midnight', light: { ...VERSE_LIGHT.midnight, x: 0.5, y: 0.42, reach: 1, rise: 1, strength: 0.78 } },
  { id: 'cream', name: 'Cream', light: { ...VERSE_LIGHT.cream, x: 0.8, y: 0.24, reach: 1.3, rise: 1, strength: 0.95 } },
  { id: 'parchment', name: 'Parchment', light: { ...VERSE_LIGHT.parchment, x: 0.16, y: 0.36, reach: 1.25, rise: 1, strength: 0.8 }, premium: true },
  { id: 'ocean', name: 'Ocean', light: { ...VERSE_LIGHT.ocean, x: 0.7, y: 0.4, reach: 1.15, rise: 1, strength: 0.92 }, premium: true },
  { id: 'forest', name: 'Forest', light: { ...VERSE_LIGHT.forest, x: 0.26, y: 0.08, reach: 1.25, rise: 1.25, strength: 0.88 }, premium: true },
  { id: 'dusk', name: 'Dusk', light: { ...VERSE_LIGHT.dusk, x: 0.5, y: 0.62, reach: 1.45, rise: 0.4, strength: 0.9 }, premium: true },
  { id: 'clay', name: 'Clay', light: { ...VERSE_LIGHT.clay, x: 0.82, y: 0.44, reach: 1.15, rise: 1, strength: 0.88 }, premium: true },
  { id: 'slate', name: 'Slate', light: { ...VERSE_LIGHT.slate, x: 0.28, y: 0.6, reach: 1.45, rise: 0.46, strength: 0.86 }, premium: true },
];

/** At least 4.5:1 for the words on every card color. */
export function cardInks(background: string) {
  const onDark = shouldUseWhiteText(background);
  const ink = onDark ? DarkColors.text : LightColors.text;
  return {
    text: alpha(ink, Veil.nearly),
    subtle: alpha(ink, Veil.muted),
    mark: alpha(ink, Veil.half),
    rule: alpha(ink, Tint.bold),
  };
}

const MAX_TEXT_LENGTH = 400;

const SWATCH = { width: Size.compact, height: Size.field } as const;

const themeKeyExtractor = (item: CardTheme) => item.id;

function CardPicture({ picture, scale }: { picture: ReactElement; scale: number }) {
  return (
    <View style={[StyleSheet.absoluteFill, s.card]}>
      <Canvas style={StyleSheet.absoluteFill}>
        <Group transform={[{ scale }]}>{picture}</Group>
      </Canvas>
    </View>
  );
}

/** A card's color and light, small enough to choose by. */
const CardSwatch = memo(function CardSwatch({ theme }: { theme: CardTheme }) {
  const { width, height } = SWATCH;
  return (
    <Canvas style={SWATCH} pointerEvents="none">
      <Group transform={[{ scaleX: width / SHARE_CARD.width }, { scaleY: height / SHARE_CARD.height }]}>
        <ShareCardBackground color={VERSE_CARD[theme.id]} light={theme.light} verseY={SHARE_CARD.height * Veil.half} />
      </Group>
    </Canvas>
  );
});

// ─── Component ────────────────────────────────────────────────────────────────

export default function ShareCardScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isDark } = useTheme();
  const reducedMotion = useReducedMotion();
  const params = useLocalSearchParams<{
    text: string;
    reference: string;
    translation?: string;
    type?: string;
  }>();

  const premiumPolicy = usePremiumAccessPolicy();
  const isPremium = canUsePremiumFeature(premiumPolicy);

  const text = params.text ?? '';
  const reference = params.reference ?? '';
  const translation = params.translation ?? '';

  // Prevent orphaned words
  const displayText = text.length > MAX_TEXT_LENGTH
    ? text.slice(0, MAX_TEXT_LENGTH).replace(/[\s,;:]+\S*$/, '') + '\u2026'
    : text.replace(/\s+(\S+)$/, '\u00A0$1');

  const [chosenTheme, setChosenTheme] = useState(
    () => mmkvStorage.getItem(THEME_KEY) ?? (isDark ? 'midnight' : 'cream'),
  );
  const [lastTheme, setLastTheme] = useState<CardTheme | null>(null);
  const [area, setArea] = useState({ width: 0, height: 0 });
  const [isSharing, setIsSharing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Toggle pointer events off/on after native share sheet dismisses to
  // reconnect the touch responder chain (iOS share sheet leaves it stale).
  // Unlike key-based re-mount, this avoids re-triggering entering animations.
  const [touchActive, setTouchActive] = useState<'auto' | 'none'>('auto');

  // Load fonts for Skia paragraph rendering
  const skiaFonts = useSkiaFonts({
    [SHARE_CARD_FONTS.verse]: [require('../../assets/fonts/PPEditorialNew-Light.otf')],
    [SHARE_CARD_FONTS.label]: [
      require('../../assets/fonts/Inter_400Regular.ttf'),
      require('../../assets/fonts/Inter_500Medium.ttf'),
    ],
  });

  const mark = useSkiaImage(require('@/app/icon-paywall-light.png'));

  // A remembered premium color falls back once the reader no longer has premium.
  const activeTheme = CARD_THEMES.find((t) => t.id === chosenTheme && (isPremium || !t.premium))
    ?? CARD_THEMES[isDark ? 0 : 1];
  const card = fitShareCard(area.width, area.height);
  const scale = card.width / SHARE_CARD.width;

  // The same drawing at both sizes: the preview is the image.
  const draw = useCallback((theme: CardTheme) => skiaFonts && buildShareCard({
    text: displayText,
    reference,
    translation,
    ink: { background: VERSE_CARD[theme.id], ...cardInks(VERSE_CARD[theme.id]) },
    light: theme.light,
    fonts: skiaFonts,
    mark,
  }), [skiaFonts, displayText, reference, translation, mark]);
  const picture = useMemo(() => draw(activeTheme), [draw, activeTheme]);
  const picturedBefore = useMemo(() => lastTheme && draw(lastTheme), [draw, lastTheme]);

  // ─── Skia offscreen image generation ──────────────────────────────────────
  const generateImage = useCallback(async (): Promise<string | null> => {
    if (!picture) {
      logger.log('[ShareCard] Skia fonts not loaded yet');
      return null;
    }

    try {
      const image = await drawAsImage(picture, { width: SHARE_CARD.width, height: SHARE_CARD.height });
      if (!image) {
        logger.error('[ShareCard] drawAsImage returned null');
        return null;
      }

      // Export to base64 PNG
      const base64 = image.encodeToBase64(ImageFormat.PNG, 100);
      if (!base64) {
        logger.error('[ShareCard] encodeToBase64 returned null');
        return null;
      }

      // Write to temp file
      const path = `${cacheDirectory}share-card-${Date.now()}.png`;
      await writeAsStringAsync(path, base64, {
        encoding: EncodingType.Base64,
      });

      logger.log('[ShareCard] Generated image:', path);
      return path;
    } catch (err) {
      logger.error('[ShareCard] Generation failed:', err);
      return null;
    }
  }, [picture]);

  const handleShare = useCallback(async () => {
    if (isSharing) return;
    setIsSharing(true);
    Touch.press();
    try {
      const uri = await generateImage();
      if (!uri) {
        Alert.alert('That didn’t work', 'Try again.');
        setIsSharing(false);
        return;
      }
      const isAvailable = await Sharing.isAvailableAsync();
      if (!isAvailable) {
        Alert.alert('Sharing is unavailable', 'This device cannot open the share sheet.');
        setIsSharing(false);
        return;
      }
      await Sharing.shareAsync(uri, {
        mimeType: 'image/png',
        dialogTitle: reference || 'Share Quote',
        UTI: 'public.png',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!msg.includes('cancel') && !msg.includes('dismiss')) {
        Alert.alert('That didn’t share', 'Try again.');
      }
    } finally {
      setIsSharing(false);
      // iOS share sheet leaves RN touch handlers stale — toggle pointer events
      // off then on to force the native touch system to re-register handlers
      setTouchActive('none');
      setTimeout(() => setTouchActive('auto'), 50);
    }
  }, [isSharing, generateImage, reference]);

  const handleSave = useCallback(async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const { status } = await MediaLibrary.requestPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Photos access is off', 'Turn it on in Settings to save.', [
          { text: 'Not now', style: 'cancel' },
          { text: 'Open Settings', onPress: () => void Linking.openSettings() },
        ]);
        setIsSaving(false);
        return;
      }
      const uri = await generateImage();
      if (!uri) {
        Alert.alert('That didn’t work', 'Try again.');
        setIsSaving(false);
        return;
      }
      await MediaLibrary.createAssetAsync(uri);
      setSaved(true);
      Touch.success();
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
      savedTimerRef.current = setTimeout(() => setSaved(false), 2000);
    } catch {
      Alert.alert('That didn’t save', 'Try again.');
      Touch.error();
    } finally {
      setIsSaving(false);
    }
  }, [isSaving, generateImage]);

  const isBusy = isSharing || isSaving;

  const renderTheme = useCallback<ListRenderItem<CardTheme>>(({ item }) => {
    const isActive = activeTheme.id === item.id;
    const isLocked = Boolean(item.premium) && !isPremium;
    return (
      <PressScale
        activeOpacity={PressOpacity.default}
        disabled={isBusy}
        onPress={() => {
          if (isLocked) {
            Touch.warning();
            router.push('/paywall');
            return;
          }
          Touch.tap();
          if (item.id === activeTheme.id) return;
          setLastTheme(activeTheme);
          setChosenTheme(item.id);
          mmkvStorage.setItem(THEME_KEY, item.id);
        }}
        accessibilityRole={isLocked ? 'button' : 'radio'}
        accessibilityLabel={isLocked ? `${item.name} background, premium` : `${item.name} background`}
        accessibilityHint={isLocked ? 'Opens the premium plans' : undefined}
        accessibilityState={isLocked ? { disabled: isBusy } : { checked: isActive, disabled: isBusy }}
      >
        <View style={[s.themeRing, isActive && s.themeRingActive]}>
          <View style={s.themeSwatch}>
            <CardSwatch theme={item} />
            {isLocked && (
              <View style={s.lockBadge}>
                <LockSimpleIcon size={IconSize.xs} color={Fixed.white} weight={IconWeight.on} />
              </View>
            )}
          </View>
        </View>
      </PressScale>
    );
  }, [activeTheme, isBusy, isPremium, router]);

  return (
    // The page behind the card is black in both themes, so its buttons are too.
    <AlwaysDarkTheme>
    <View pointerEvents={touchActive} style={[s.container, { backgroundColor: alpha(Fixed.black, Veil.nearly), paddingLeft: insets.left, paddingRight: insets.right }]}>
      {/* Header */}
      <View style={[s.header, { paddingTop: insets.top + Spacing[2] }]}>
        <Text accessibilityRole="header" maxFontSizeMultiplier={1.4} numberOfLines={1} style={s.title}>
          {params.type === 'verse' ? 'Share this verse' : 'Share these words'}
        </Text>
        <PressScale
          activeOpacity={PressOpacity.default}
          onPress={() => dismissOr(router, '/(tabs)/(today)')}
          style={s.closeButton}
          accessibilityLabel="Close share card"
          accessibilityRole="button"
        >
          <XIcon size={IconSize['2xl']} color={alpha(Fixed.white, Veil.glass)} weight={IconWeight.base} />
        </PressScale>
      </View>

      {/* The card, lying in its own light */}
      <View
        style={s.cardWrapper}
        onLayout={({ nativeEvent: { layout } }) => setArea({ width: layout.width, height: layout.height })}
      >
        {card.width > 0 && picture && (
          <Animated.View
            entering={reducedMotion ? undefined : Arrive.page()}
            accessible
            accessibilityRole="image"
            accessibilityLabel={[`Image to share, ${activeTheme.name} background`, displayText, reference, translation].filter(Boolean).join('. ')}
            style={[card, s.cardLight, { shadowColor: VERSE_LIGHT[activeTheme.id].body }]}
          >
            {/* A new background dawns over the last one. */}
            {picturedBefore ? <CardPicture picture={picturedBefore} scale={scale} /> : null}
            <Animated.View
              key={activeTheme.id}
              entering={reducedMotion || !picturedBefore ? undefined : Arrive.page()}
              style={StyleSheet.absoluteFill}
            >
              <CardPicture picture={picture} scale={scale} />
            </Animated.View>
          </Animated.View>
        )}
      </View>

      {/* Theme carousel */}
      <Animated.View entering={reducedMotion ? undefined : Arrive.page(Delay.sm)} style={s.carouselWrapper}>
        <FlatList
          data={CARD_THEMES}
          horizontal
          accessibilityRole="radiogroup"
          accessibilityLabel="Background"
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={s.carouselContent}
          renderItem={renderTheme}
          keyExtractor={themeKeyExtractor}
        />
      </Animated.View>

      {/* Action buttons */}
      <Animated.View
        entering={reducedMotion ? undefined : Arrive.page(Delay.md)}
        style={[s.actionsWrapper, { paddingBottom: insets.bottom + Spacing['4'] }]}
      >
        <View style={s.actionsRow}>
          {/* Save */}
          <Button
            variant="secondary"
            size="hero"
            style={s.action}
            haptic={false}
            icon={saved ? <CheckIcon /> : <DownloadSimpleIcon weight={IconWeight.base} />}
            label={saved ? 'Saved' : 'Save'}
            loading={isSaving}
            disabled={isBusy}
            onPress={handleSave}
          />

          {/* Share */}
          <Button
            size="hero"
            style={s.action}
            haptic={false}
            icon={<UploadSimpleIcon weight={IconWeight.base} />}
            label="Share"
            loading={isSharing}
            disabled={isBusy}
            onPress={handleShare}
          />
        </View>
      </Animated.View>
    </View>
    </AlwaysDarkTheme>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: Spacing[6],
    paddingRight: Spacing[3],
    paddingBottom: Spacing[3],
  },
  title: {
    flexShrink: 1,
    fontFamily: FontFamily.display,
    fontSize: FontSize['2xl'],
    color: Fixed.white,
  },
  closeButton: {
    width: Size.touch,
    height: Size.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardWrapper: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: Page.gutter,
  },
  cardLight: {
    ...Glow.halo,
    shadowOpacity: Tint.ring,
    borderRadius: Corner.cardLead,
  },
  card: {
    borderRadius: Corner.cardLead,
    overflow: 'hidden',
    // Drawn outside the picture, so dark cards stand clear of the page.
    outlineWidth: Stroke.line,
    outlineColor: alpha(Fixed.white, Tint.wash),
  },
  carouselWrapper: {
    paddingTop: Spacing[5],
    paddingBottom: Spacing[5],
  },
  carouselContent: {
    // Centers the row where every theme fits, and still scrolls where it does not.
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: Page.gutter,
  },
  themeRing: {
    padding: Spacing['0.5'],
    borderRadius: Corner.cardNested,
    borderWidth: Stroke.ring,
    borderColor: 'transparent',
  },
  themeRingActive: {
    borderColor: Fixed.white,
  },
  themeSwatch: {
    borderRadius: Corner.rowTight,
    overflow: 'hidden',
  },
  lockBadge: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: alpha(Fixed.black, Tint.ring),
  },
  actionsWrapper: {
    paddingHorizontal: Page.gutter,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: Spacing[3],
  },
  action: {
    flex: 1,
  },
});
