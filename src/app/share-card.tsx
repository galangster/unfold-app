import { useState, useCallback, useRef } from 'react';
import {
  View,
  FlatList,
  Alert,
  Linking,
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
  useFonts as useSkiaFonts,
  useImage as useSkiaImage,
  drawAsImage,
  ImageFormat,
} from '@shopify/react-native-skia';
import { CheckIcon, XIcon, UploadSimpleIcon, DownloadSimpleIcon, LockSimpleIcon } from '@/components/icons';
import { FontFamily, FontSize } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { Delay, Duration, Ease } from '@/constants/animations';
import { Spacing, PressOpacity, IconSize } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { dismissOr } from '@/lib/navigation';
import { logger } from '@/lib/logger';
import { canUsePremiumFeature } from '@/lib/premium-access-helpers';
import { usePremiumAccessPolicy } from '@/hooks/usePremiumAccessPolicy';
import { Fixed } from '@/constants/colors';
import { alpha, DISABLED_OPACITY } from '@/components/ui/utils';
import { PressScale } from '@/components/ui/PressScale';
import { mmkvStorage } from '@/lib/mmkv-storage';
import { buildShareCard, SHARE_CARD_FONTS } from '@/lib/share-card-image';
import { SHARE_CARD, fitShareCard, verseType } from '@/lib/share-card-layout';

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

const MAX_TEXT_LENGTH = 400;
const MARK_OPACITY = 0.35;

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
  const useWhite = shouldUseWhiteText(activeTheme.bg);
  const textColor = useWhite ? 'rgba(245, 240, 235, 0.92)' : 'rgba(28, 23, 16, 0.88)';
  // At least 4.5:1 on every card color. The logo mark stays quieter than the text.
  const subtleColor = useWhite ? 'rgba(245, 240, 235, 0.65)' : 'rgba(28, 23, 16, 0.65)';
  const markColor = useWhite ? '#F5F0EB' : '#1C1710';
  const dividerColor = useWhite ? 'rgba(245, 240, 235, 0.16)' : 'rgba(28, 23, 16, 0.12)';

  const card = fitShareCard(area.width, area.height);
  const scale = card.width / SHARE_CARD.width;
  const verse = verseType(displayText.length);

  // ─── Skia offscreen image generation ──────────────────────────────────────
  const generateImage = useCallback(async (): Promise<string | null> => {
    if (!skiaFonts) {
      logger.log('[ShareCard] Skia fonts not loaded yet');
      return null;
    }

    try {
      const element = buildShareCard({
        text: displayText,
        reference,
        translation,
        ink: { background: activeTheme.bg, text: textColor, subtle: subtleColor, mark: alpha(markColor, MARK_OPACITY), divider: dividerColor },
        fonts: skiaFonts,
        mark,
      });

      const image = await drawAsImage(element, { width: SHARE_CARD.width, height: SHARE_CARD.height });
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
  }, [skiaFonts, mark, activeTheme.bg, textColor, subtleColor, markColor, dividerColor, displayText, reference, translation]);

  const handleShare = useCallback(async () => {
    if (isSharing) return;
    setIsSharing(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      const uri = await generateImage();
      if (!uri) {
        Alert.alert('Could not make the image', 'Please try again.');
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
        Alert.alert('Could not share the image', 'Please try again.');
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
        Alert.alert('Allow access to Photos', 'Unfold needs it to save this image.', [
          { text: 'Not now', style: 'cancel' },
          { text: 'Open Settings', onPress: () => { void Linking.openSettings(); } },
        ]);
        setIsSaving(false);
        return;
      }
      const uri = await generateImage();
      if (!uri) {
        Alert.alert('Could not make the image', 'Please try again.');
        setIsSaving(false);
        return;
      }
      await MediaLibrary.createAssetAsync(uri);
      setSaved(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
      savedTimerRef.current = setTimeout(() => setSaved(false), 2000);
    } catch {
      Alert.alert('Could not save the image', 'Please try again.');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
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
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
            router.push('/paywall');
            return;
          }
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          setChosenTheme(item.id);
          mmkvStorage.setItem(THEME_KEY, item.id);
        }}
        style={s.themeItem}
        accessibilityRole={isLocked ? 'button' : 'radio'}
        accessibilityLabel={isLocked ? `${item.name} background, premium` : `${item.name} background`}
        accessibilityHint={isLocked ? 'Opens the premium plans' : undefined}
        accessibilityState={isLocked ? { disabled: isBusy } : { checked: isActive, disabled: isBusy }}
      >
        <View style={[s.themeRing, isActive && s.themeRingActive]}>
          <View style={[s.themeSwatch, { backgroundColor: item.bg, opacity: isLocked ? 0.5 : 1 }]}>
            {isLocked && (
              <View style={s.lockBadge}>
                <LockSimpleIcon size={IconSize.xs} color={Fixed.white} weight="fill" />
              </View>
            )}
          </View>
        </View>
        <Text
          style={[
            s.themeLabel,
            { color: isActive ? Fixed.white : alpha(Fixed.white, 0.65) },
          ]}
        >
          {item.name}
        </Text>
      </PressScale>
    );
  }, [activeTheme.id, isBusy, isPremium, router]);

  return (
    <View pointerEvents={touchActive} style={[s.container, { backgroundColor: alpha(Fixed.black, 0.94), paddingLeft: insets.left, paddingRight: insets.right }]}>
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
          <XIcon size={IconSize['2xl']} color={alpha(Fixed.white, 0.7)} weight="light" />
        </PressScale>
      </View>

      {/* Card Preview (RN views — just for display, NOT captured) */}
      <View
        style={s.cardWrapper}
        onLayout={({ nativeEvent: { layout } }) => setArea({ width: layout.width, height: layout.height })}
      >
        {card.width > 0 && (
          <Animated.View
            entering={reducedMotion ? undefined : FadeIn.duration(Duration.slow).easing(Ease.out)}
            accessible
            accessibilityRole="image"
            accessibilityLabel={[`Image to share, ${activeTheme.name} background`, displayText, reference, translation].filter(Boolean).join('. ')}
            style={[
              s.card,
              card,
              {
                backgroundColor: activeTheme.bg,
                paddingHorizontal: SHARE_CARD.insetX * scale,
                paddingTop: SHARE_CARD.insetTop * scale,
                paddingBottom: SHARE_CARD.insetBottom * scale,
              },
            ]}
          >
            <View style={s.textContainer}>
              <Text
                allowFontScaling={false}
                style={{
                  fontFamily: FontFamily.display,
                  fontSize: verse.size * scale,
                  lineHeight: verse.line * scale,
                  color: textColor,
                }}
              >
                {displayText}
              </Text>
            </View>

            <View
              style={{
                width: SHARE_CARD.dividerWidth * scale,
                height: SHARE_CARD.dividerHeight * scale,
                marginVertical: SHARE_CARD.dividerGap * scale,
                backgroundColor: reference || translation ? dividerColor : 'transparent',
              }}
            />

            {reference ? (
              <Text
                allowFontScaling={false}
                style={{
                  fontFamily: FontFamily.uiMedium,
                  fontSize: SHARE_CARD.reference.size * scale,
                  lineHeight: SHARE_CARD.reference.line * scale,
                  color: subtleColor,
                }}
              >
                {reference}
              </Text>
            ) : null}
            {translation ? (
              <Text
                allowFontScaling={false}
                style={{
                  fontFamily: FontFamily.ui,
                  fontSize: SHARE_CARD.translation.size * scale,
                  lineHeight: SHARE_CARD.translation.line * scale,
                  marginTop: SHARE_CARD.translation.gapAbove * scale,
                  color: subtleColor,
                }}
              >
                {translation}
              </Text>
            ) : null}

            <ExpoImage
              source={require('@/app/icon-paywall-light.png')}
              style={{
                width: SHARE_CARD.mark.width * scale,
                height: SHARE_CARD.mark.height * scale,
                marginTop: SHARE_CARD.mark.gapAbove * scale,
                opacity: MARK_OPACITY,
              }}
              contentFit="contain"
              tintColor={markColor}
              cachePolicy="memory-disk"
            />
          </Animated.View>
        )}
      </View>

      {/* Theme carousel */}
      <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(Duration.slow).delay(Delay.sm).easing(Ease.out)} style={s.carouselWrapper}>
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
        entering={reducedMotion ? undefined : FadeInUp.duration(Duration.slow).delay(Delay.sm).easing(Ease.out)}
        style={[s.actionsWrapper, { paddingBottom: insets.bottom + 16 }]}
      >
        <View style={s.actionsRow}>
          <PressScale
            activeOpacity={PressOpacity.default}
            onPress={handleSave}
            disabled={isBusy}
            accessibilityLabel={saved ? 'Saved to Photos' : isSaving ? 'Saving image' : 'Save image'}
            accessibilityRole="button"
            accessibilityState={{ disabled: isBusy, busy: isSaving }}
            accessibilityLiveRegion="polite"
            style={[s.actionButton, s.saveButton, { opacity: isBusy ? DISABLED_OPACITY : 1 }]}
          >
            {isSaving ? (
              <ActivityIndicator size="small" color={Fixed.white} />
            ) : (
              <>
                {saved
                  ? <CheckIcon size={IconSize.lg} color={Fixed.white} />
                  : <DownloadSimpleIcon size={IconSize.lg} color={Fixed.white} weight="light" />}
                <Text style={[s.actionText, { color: Fixed.white }]}>{saved ? 'Saved' : 'Save'}</Text>
              </>
            )}
          </PressScale>

          <PressScale
            activeOpacity={PressOpacity.default}
            onPress={handleShare}
            disabled={isBusy}
            accessibilityLabel={isSharing ? 'Preparing image' : 'Share image'}
            accessibilityRole="button"
            accessibilityState={{ disabled: isBusy, busy: isSharing }}
            style={[s.actionButton, s.shareButton, { opacity: isBusy ? DISABLED_OPACITY : 1 }]}
          >
            {isSharing ? (
              <ActivityIndicator size="small" color={Fixed.black} />
            ) : (
              <>
                <UploadSimpleIcon size={IconSize.lg} color={Fixed.black} weight="light" />
                <Text style={[s.actionText, { color: Fixed.black }]}>Share</Text>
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
    width: Spacing[11],
    height: Spacing[11],
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardWrapper: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: Spacing[6],
  },
  card: {
    borderRadius: Radius.lg,
    overflow: 'hidden',
    // Drawn outside the layout, so dark cards stand out and the words still
    // wrap exactly where they do in the image.
    outlineWidth: 1,
    outlineColor: alpha(Fixed.white, 0.16),
  },
  textContainer: {
    flex: 1,
    justifyContent: 'center',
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
  themeRing: {
    padding: Spacing[1],
    borderRadius: Radius.full,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  themeRingActive: {
    borderColor: Fixed.white,
  },
  themeSwatch: {
    width: 36,
    height: 36,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: alpha(Fixed.white, 0.3),
    alignItems: 'center',
    justifyContent: 'center',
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
    fontSize: FontSize.xs,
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
    flex: 1,
    maxWidth: 200,
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing['2'],
    paddingVertical: Spacing[3],
    paddingHorizontal: Spacing[4],
    borderRadius: Radius.full,
  },
  saveButton: {
    backgroundColor: alpha(Fixed.white, 0.14),
  },
  shareButton: {
    backgroundColor: Fixed.white,
  },
  actionText: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.base,
  },
});
