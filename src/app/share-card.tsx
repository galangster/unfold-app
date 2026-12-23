import { useState, useCallback, useRef } from 'react';
import {
  View,
  TouchableOpacity,
  Dimensions,
  FlatList,
  Linking,
  Alert,
  ActivityIndicator,
  StyleSheet,
  type ListRenderItem,
} from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { Image as ExpoImage } from 'expo-image';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn, FadeInUp, useReducedMotion } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import * as Sharing from 'expo-sharing';
import * as MediaLibrary from 'expo-media-library';
import { cacheDirectory, writeAsStringAsync, EncodingType } from 'expo-file-system/legacy';
import {
  Skia,
  useFonts as useSkiaFonts,
  Fill,
  Group,
  Rect,
  Paragraph,
  drawAsImage,
  ImageFormat,
  TextAlign,
} from '@shopify/react-native-skia';
import { XIcon, UploadSimpleIcon, DownloadSimpleIcon, LockSimpleIcon } from '@/components/icons';
import { FontFamily, FontSize, Leading, Tracking } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { Delay, Duration, Ease } from '@/constants/animations';
import { Spacing, PressOpacity, IconSize } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { dismissOr } from '@/lib/navigation';
import { logger } from '@/lib/logger';
import { canUsePremiumFeature } from '@/lib/premium-access-helpers';
import { usePremiumAccessPolicy } from '@/hooks/usePremiumAccessPolicy';
import { Fixed } from '@/constants/colors';
import { alpha } from '@/components/ui/utils/alpha';
import { PressScale } from '@/components/ui/PressScale';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

// ─── Output image dimensions (9:16 Instagram Stories) ─────────────────────────
const IMG_W = 1080;
const IMG_H = 1920;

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

// ─── Preview card dimensions ──────────────────────────────────────────────────

const CARD_ASPECT = 9 / 16;
const CARD_HEIGHT = Math.min(SCREEN_HEIGHT * 0.58, 520);
const CARD_WIDTH = CARD_HEIGHT * CARD_ASPECT;

// ─── Wallpaper themes ─────────────────────────────────────────────────────────

interface CardTheme {
  id: string;
  name: string;
  bg: string;
  premium?: boolean;
}

const CARD_THEMES: CardTheme[] = [
  { id: 'midnight', name: 'Midnight', bg: '#0A0A0A' },
  { id: 'cream', name: 'Cream', bg: '#FAF7F2' },
  { id: 'parchment', name: 'Parchment', bg: '#F5EEE0', premium: true },
  { id: 'ocean', name: 'Ocean', bg: '#0A1628', premium: true },
  { id: 'forest', name: 'Forest', bg: '#0D1A0D', premium: true },
  { id: 'dusk', name: 'Dusk', bg: '#1A0F1E', premium: true },
  { id: 'clay', name: 'Clay', bg: '#2C1E14', premium: true },
  { id: 'slate', name: 'Slate', bg: '#1C2833', premium: true },
];

// ─── Dynamic font sizing (for preview) ───────────────────────────────────────

function getPreviewFontSize(textLength: number): { fontSize: number; lineHeight: number } {
  if (textLength > 300) return { fontSize: FontSize.subhead, lineHeight: Leading[24] };
  if (textLength > 200) return { fontSize: FontSize.subhead, lineHeight: Leading[24] };
  if (textLength > 120) return { fontSize: FontSize.body, lineHeight: Leading[28] };
  if (textLength > 60) return { fontSize: FontSize.xl, lineHeight: Leading[32] };
  return { fontSize: FontSize['2xl'], lineHeight: Leading[36] };
}

// Skia output font sizes (scaled for 1080px canvas; 0.89x of the Gupter-era
// values so the display serif keeps the same optical size in exports)
function getOutputFontSize(textLength: number): number {
  if (textLength > 300) return 37;
  if (textLength > 200) return 43;
  if (textLength > 120) return 50;
  if (textLength > 60) return 57;
  return 64;
}

const MAX_TEXT_LENGTH = 400;

const themeKeyExtractor = (item: CardTheme) => item.id;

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
  }>();

  const premiumPolicy = usePremiumAccessPolicy();
  const isPremium = canUsePremiumFeature(premiumPolicy);

  const text = params.text ?? '';
  const reference = params.reference ?? '';
  const translation = params.translation ?? '';

  // Prevent orphaned words
  const displayText = text.length > MAX_TEXT_LENGTH
    ? text.slice(0, MAX_TEXT_LENGTH).replace(/\s+\S*$/, '') + '\u2026'
    : text.replace(/\s+(\S+)$/, '\u00A0$1');

  const { fontSize, lineHeight } = getPreviewFontSize(displayText.length);

  const [selectedTheme, setSelectedTheme] = useState(isDark ? 'midnight' : 'cream');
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
    'PP Editorial New': [require('../../assets/fonts/PPEditorialNew-Light.otf')],
    'Inter': [
      require('../../assets/fonts/Inter_400Regular.ttf'),
      require('../../assets/fonts/Inter_500Medium.ttf'),
    ],
  });

  const activeTheme = CARD_THEMES.find((t) => t.id === selectedTheme) ?? CARD_THEMES[0];
  const useWhite = shouldUseWhiteText(activeTheme.bg);
  const textColor = useWhite ? 'rgba(245, 240, 235, 0.92)' : 'rgba(28, 23, 16, 0.88)';
  // At least 4.5:1 on every card colour. The logo mark stays quieter than the text.
  const subtleColor = useWhite ? 'rgba(245, 240, 235, 0.65)' : 'rgba(28, 23, 16, 0.65)';
  const markColor = useWhite ? 'rgba(245, 240, 235, 0.35)' : 'rgba(28, 23, 16, 0.35)';
  const dividerColor = useWhite ? 'rgba(245, 240, 235, 0.08)' : 'rgba(28, 23, 16, 0.06)';

  // ─── Skia offscreen image generation ──────────────────────────────────────
  const generateImage = useCallback(async (): Promise<string | null> => {
    if (!skiaFonts) {
      logger.log('[ShareCard] Skia fonts not loaded yet');
      return null;
    }

    try {
      const theme = CARD_THEMES.find((t) => t.id === selectedTheme) ?? CARD_THEMES[0];
      const white = shouldUseWhiteText(theme.bg);
      const mainColor = white
        ? Skia.Color('rgba(245, 240, 235, 0.92)')
        : Skia.Color('rgba(28, 23, 16, 0.88)');
      const refColor = white
        ? Skia.Color('rgba(245, 240, 235, 0.65)')
        : Skia.Color('rgba(28, 23, 16, 0.65)');
      const brandColor = white
        ? Skia.Color('rgba(245, 240, 235, 0.35)')
        : Skia.Color('rgba(28, 23, 16, 0.35)');
      const divColor = white
        ? Skia.Color('rgba(245, 240, 235, 0.08)')
        : Skia.Color('rgba(28, 23, 16, 0.06)');

      const outFontSize = getOutputFontSize(displayText.length);

      // Build verse paragraph
      const verseParagraphStyle = {
        textAlign: TextAlign.Left,
        textStyle: {
          color: mainColor,
          fontFamilies: ['PP Editorial New'],
          fontSize: outFontSize,
          heightMultiplier: 1.55,
        },
      };
      const verseParagraph = Skia.ParagraphBuilder.Make(verseParagraphStyle, skiaFonts)
        .addText(displayText)
        .build();
      verseParagraph.layout(IMG_W - 160); // padding 80px each side

      // Build reference paragraph
      const refParagraphStyle = {
        textAlign: TextAlign.Left,
        textStyle: {
          color: refColor,
          fontFamilies: ['Inter'],
          fontSize: FontSize['2xl'],
          letterSpacing: Tracking.wider,
        },
      };
      const refBuilder = Skia.ParagraphBuilder.Make(refParagraphStyle, skiaFonts);
      if (reference) refBuilder.addText(reference);
      if (reference && translation) refBuilder.addText(`  ·  ${translation}`);
      else if (translation) refBuilder.addText(translation);
      const refParagraph = refBuilder.build();
      refParagraph.layout(IMG_W - 160);

      // Build branding paragraph
      const brandParagraphStyle = {
        textAlign: TextAlign.Left,
        textStyle: {
          color: brandColor,
          fontFamilies: ['Inter'],
          fontSize: FontSize.lg,
          letterSpacing: Tracking.ornament,
        },
      };
      const brandParagraph = Skia.ParagraphBuilder.Make(brandParagraphStyle, skiaFonts)
        .addText('UNFOLD')
        .build();
      brandParagraph.layout(IMG_W - 160);

      // Calculate verse height and center vertically
      const verseH = verseParagraph.getHeight();
      // Layout: verse centered in top 70%, ref + brand in bottom area
      const contentTop = (IMG_H * 0.5) - (verseH / 2) - 40;
      const refY = contentTop + verseH + 60;
      const brandY = IMG_H - 100;
      const divY = refY - 30;

      // Draw using Skia React elements via drawAsImage
      const element = (
        <Group>
          <Fill color={Skia.Color(theme.bg)} />
          {/* Verse text */}
          <Paragraph paragraph={verseParagraph} x={80} y={Math.max(200, contentTop)} width={IMG_W - 160} />
          {/* Divider line */}
          <Rect x={(IMG_W - 80) / 2} y={divY} width={80} height={1} color={divColor} />
          {/* Reference */}
          <Paragraph paragraph={refParagraph} x={80} y={refY} width={IMG_W - 160} />
          {/* Brand */}
          <Paragraph paragraph={brandParagraph} x={80} y={brandY} width={IMG_W - 160} />
        </Group>
      );

      const image = await drawAsImage(element, { width: IMG_W, height: IMG_H });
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
  }, [skiaFonts, selectedTheme, displayText, reference, translation]);

  const handleShare = useCallback(async () => {
    if (isSharing) return;
    setIsSharing(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      const uri = await generateImage();
      if (!uri) {
        Alert.alert('Error', 'Could not generate the image. Please try again.');
        setIsSharing(false);
        return;
      }
      const isAvailable = await Sharing.isAvailableAsync();
      if (!isAvailable) {
        Alert.alert('Error', 'Sharing is not available on this device');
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
        Alert.alert('Error', 'Could not share the image. Please try again.');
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
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      const { status } = await MediaLibrary.requestPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Photos access is off', 'Turn on Photos for Unfold in Settings to save this card.', [
          { text: 'Not now', style: 'cancel' },
          { text: 'Open Settings', onPress: () => void Linking.openSettings() },
        ]);
        setIsSaving(false);
        return;
      }
      const uri = await generateImage();
      if (!uri) {
        Alert.alert('Error', 'Could not generate the image. Please try again.');
        setIsSaving(false);
        return;
      }
      await MediaLibrary.createAssetAsync(uri);
      setSaved(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
      savedTimerRef.current = setTimeout(() => setSaved(false), 2000);
    } catch {
      Alert.alert('Error', 'Failed to save. Please try again.');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setIsSaving(false);
    }
  }, [isSaving, generateImage]);

  const isBusy = isSharing || isSaving;

  const renderTheme = useCallback<ListRenderItem<CardTheme>>(({ item }) => {
    const isActive = selectedTheme === item.id;
    const isLocked = Boolean(item.premium) && !isPremium;
    return (
      <TouchableOpacity
        activeOpacity={0.7}
        onPress={() => {
          if (isLocked) {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
            router.push('/paywall');
            return;
          }
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          setSelectedTheme(item.id);
        }}
        style={s.themeItem}
        accessibilityRole="button"
        accessibilityLabel={isLocked ? `${item.name} theme, premium only` : `${item.name} theme`}
        accessibilityState={{ selected: isActive, disabled: isLocked }}
      >
        <View
          style={[
            s.themeSwatch,
            {
              backgroundColor: item.bg,
              borderColor: isActive ? Fixed.white : alpha(Fixed.white, 0.2),
              borderWidth: isActive ? 2.5 : 1,
              opacity: isLocked ? 0.5 : 1,
            },
          ]}
        >
          {isLocked && (
            <View style={s.lockBadge}>
              <LockSimpleIcon size={IconSize.xs} color={Fixed.white} weight="fill" />
            </View>
          )}
        </View>
        <Text
          style={[
            s.themeLabel,
            { color: isActive ? Fixed.white : alpha(Fixed.white, 0.65) },
          ]}
        >
          {item.name}
        </Text>
      </TouchableOpacity>
    );
  }, [selectedTheme, isPremium, router]);

  return (
    <View pointerEvents={touchActive} style={[s.container, { backgroundColor: alpha(Fixed.black, 0.94), paddingLeft: insets.left, paddingRight: insets.right }]}>
      {/* Header */}
      <View style={[s.header, { paddingTop: insets.top + Spacing[2] }]}>
        <PressScale
          activeOpacity={PressOpacity.default}
          onPress={() => dismissOr(router, '/(tabs)/(today)')}
          hitSlop={{ top: 16, bottom: 16, left: 16, right: 16 }}
          style={s.closeButton}
          accessibilityLabel="Close share card"
          accessibilityRole="button"
        >
          <XIcon size={IconSize['2xl']} color={alpha(Fixed.white, 0.7)} weight="light" />
        </PressScale>
      </View>

      {/* Card Preview (RN views — just for display, NOT captured) */}
      <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(Duration.slow).easing(Ease.out)} style={s.cardWrapper}>
        <View style={[s.card, { backgroundColor: activeTheme.bg }]}>
          {/* Verse / quote text */}
          <View style={s.textContainer}>
            <Text
              style={{
                fontFamily: FontFamily.display,
                fontSize,
                lineHeight,
                color: textColor,
                textAlign: 'left',
              }}
            >
              {displayText}
            </Text>
          </View>

          {/* Divider */}
          <View style={[s.divider, { backgroundColor: dividerColor, alignSelf: 'flex-start' }]} />

          {/* Reference */}
          <View style={[s.refContainer, { alignItems: 'flex-start' }]}>
            {reference ? (
              <Text
                style={{
                  fontFamily: FontFamily.uiMedium,
                  fontSize: FontSize.micro,
                  color: subtleColor,
                  letterSpacing: Tracking.wide,
                  textAlign: 'left',
                }}
              >
                {reference}
              </Text>
            ) : null}
            {translation ? (
              <Text
                style={{
                  fontFamily: FontFamily.ui,
                  fontSize: FontSize.micro,
                  color: subtleColor,
                  letterSpacing: Tracking.wider,
                  marginTop: Spacing[1],
                  textAlign: 'left',
                }}
              >
                {translation}
              </Text>
            ) : null}
          </View>

          {/* Unfold logo */}
          <View style={[s.brandRow, { alignItems: 'flex-start' }]}>
            <ExpoImage
              source={require('@/app/icon-paywall-light.png')}
              style={[s.brandIcon, { width: 14, height: 14 }]}
              contentFit="contain"
              tintColor={markColor}
              cachePolicy="memory-disk"
            />
          </View>
        </View>
      </Animated.View>

      {/* Theme carousel */}
      <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(Duration.slow).delay(Delay.sm).easing(Ease.out)} style={s.carouselWrapper}>
        <FlatList
          data={CARD_THEMES}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={s.carouselContent}
          renderItem={renderTheme}
          keyExtractor={themeKeyExtractor}
        />
      </Animated.View>

      {/* Action buttons */}
      <Animated.View
        entering={reducedMotion ? undefined : FadeInUp.duration(Duration.slow).delay(Delay.sm).easing(Ease.out)}
        style={[s.actionsWrapper, { paddingBottom: insets.bottom + 16 }]}
      >
        <View style={s.actionsRow}>
          {/* Save */}
          <PressScale
            activeOpacity={0.7}
            onPress={handleSave}
            disabled={isBusy}
            accessibilityLabel={saved ? 'Saved' : 'Save image'}
            accessibilityRole="button"
            style={[s.actionButton, s.saveButton, { opacity: isBusy && !saved ? 0.6 : 1 }]}
          >
            {isSaving ? (
              <ActivityIndicator size="small" color={Fixed.white} />
            ) : (
              <>
                <DownloadSimpleIcon size={17} color={Fixed.white} weight="light" />
                <Text style={s.actionText}>{saved ? 'Saved!' : 'Save'}</Text>
              </>
            )}
          </PressScale>

          {/* Share */}
          <PressScale
            activeOpacity={0.7}
            onPress={handleShare}
            disabled={isBusy}
            accessibilityLabel="Share image"
            accessibilityRole="button"
            style={[s.actionButton, s.shareButton, { opacity: isBusy ? 0.6 : 1 }]}
          >
            {isSharing ? (
              <ActivityIndicator size="small" color={Fixed.white} />
            ) : (
              <>
                <UploadSimpleIcon size={17} color={Fixed.white} weight="light" />
                <Text style={s.actionText}>Share</Text>
              </>
            )}
          </PressScale>
        </View>
      </Animated.View>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: Spacing['5'],
    paddingBottom: Spacing[1],
  },
  closeButton: {
    padding: Spacing['3'],
  },
  cardWrapper: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  card: {
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    borderRadius: Radius.lg,
    overflow: 'hidden',
    paddingHorizontal: Spacing['7'],
    paddingTop: Spacing[12],
    paddingBottom: Spacing['7'],
    justifyContent: 'space-between',
    // Subtle border so dark themes don't disappear into the backdrop
    borderWidth: 1,
    borderColor: alpha(Fixed.white, 0.08),
  },
  textContainer: {
    flex: 1,
    justifyContent: 'center',
  },
  divider: {
    height: 1,
    width: 48,
    alignSelf: 'center',
    marginVertical: Spacing['4'],
  },
  refContainer: {
    alignItems: 'center',
  },
  brandRow: {
    alignItems: 'center',
    marginTop: Spacing[4],
  },
  brandIcon: {
    width: 18,
    height: 18,
    opacity: 0.4,
  },
  carouselWrapper: {
    paddingTop: Spacing['5'],
    paddingBottom: Spacing['4'],
  },
  carouselContent: {
    // Centers the row where every theme fits, and still scrolls where it does not.
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing['6'],
    gap: Spacing['4'],
  },
  themeItem: {
    alignItems: 'center',
    gap: Spacing['1.5'],
  },
  themeSwatch: {
    width: 44,
    height: 44,
    borderRadius: Radius.full,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  lockBadge: {
    width: 20,
    height: 20,
    borderRadius: Radius.full,
    backgroundColor: alpha(Fixed.black, 0.6),
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  themeLabel: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.micro,
    letterSpacing: Tracking.wide,
  },
  actionsWrapper: {
    paddingHorizontal: Spacing['6'],
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing['3'],
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing['2'],
    paddingVertical: Spacing['3.5'],
    paddingHorizontal: Spacing['7'],
    borderRadius: Radius.card,
  },
  saveButton: {
    backgroundColor: alpha(Fixed.white, 0.12),
    borderWidth: 1,
    borderColor: alpha(Fixed.white, 0.2),
  },
  shareButton: {
    backgroundColor: alpha(Fixed.white, 0.15),
    borderWidth: 1,
    borderColor: alpha(Fixed.white, 0.3),
  },
  actionText: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.subhead,
    color: Fixed.white,
  },
});
