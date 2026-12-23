import { Arrive } from '@/lib/arrive';
import { Veil } from '@/constants/tint';
import { useState, useCallback } from 'react';
import { View, useWindowDimensions, TextInput } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { adaptiveFrameStyle, adaptivePanesFrameStyle, resolveAdaptivePanes } from '@/lib/adaptive-layout';
import { TouchableOpacity } from 'react-native-gesture-handler';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { useReducedMotion, useSharedValue, useAnimatedScrollHandler, useAnimatedStyle } from 'react-native-reanimated';
import {
  BookOpenIcon,
  BookmarkSimpleIcon,
  CaretLeftIcon,
  CaretRightIcon,
  CrownIcon,
  SparkleIcon,
  ClockCounterClockwiseIcon,
} from '@/components/icons';
import { FontFamily, FontSize, Leading, Tracking } from '@/constants/fonts';
import { Corner } from '@/constants/radius';
import { elevated, Glow } from '@/constants/shadows';
import { useTheme } from '@/lib/theme';
import { useUnfoldStore } from '@/lib/store';
import { logger } from '@/lib/logger';
import { SettingsDoors } from '@/components/settings/SettingsDoors';
import { recapOffer } from '@/lib/recap-stats';
import { StreakDisplay } from '@/components/StreakDisplay';
import { ProfileAvatar } from '@/components/ProfileAvatar';
import { alpha } from '@/components/ui';
import { Spacing, PressOpacity, IconSize, IconWeight, Size, Stroke, Page } from '@/constants/spacing';
import { FROM_TO_ROUTE } from '@/hooks/useCrossTabBack';
import { usePremiumAccessPolicy } from '@/hooks/usePremiumAccessPolicy';
import { useSavedHighlights } from '@/hooks/useSavedHighlights';
import { libraryCountLabel } from '@/lib/saved-items';
import {
  ProfileSettingsSections,
  useSettingsSectionScroll,
} from '@/components/settings/ProfileSettingsSections';
import { Touch } from '@/lib/haptics';

interface MenuItem {
  icon: typeof BookOpenIcon;
  label: string;
  subtitle?: string;
  route: string;
}

export default function YouScreen() {
  const { fontScale } = useWindowDimensions();
  const adaptiveLayout = useAdaptiveLayout();
  // Two pages that meet on the window midline, where a folding display bends.
  const youPanes = resolveAdaptivePanes(adaptiveLayout);
  const youFrameStyle = youPanes
    ? {
        ...adaptivePanesFrameStyle(youPanes),
        flexDirection: 'row' as const,
        alignItems: 'flex-start' as const,
        gap: youPanes.gutter,
      }
    : adaptiveFrameStyle(adaptiveLayout.clusterMaxWidth);
  const youProfileColumnStyle = youPanes ? { width: youPanes.first } : undefined;
  // Beside the profile, the settings start level with it.
  const youRowsColumnStyle = youPanes ? { width: youPanes.second, paddingTop: Spacing['4'] } : undefined;
  const [profileHeight, setProfileHeight] = useState(0);
  const profileScrollY = useSharedValue(0);
  const handleProfileScroll = useAnimatedScrollHandler({
    onScroll: (event) => { profileScrollY.value = event.contentOffset.y; },
  });
  const canKeepProfileVisible = youPanes !== null && profileHeight > 0 &&
    profileHeight <= adaptiveLayout.availableHeight - 100;
  const profileStickyStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: canKeepProfileVisible ? Math.max(0, profileScrollY.value) : 0 }],
  }));
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const reducedMotion = useReducedMotion();
  const { section, from } = useLocalSearchParams<{ section?: string; from?: string }>();
  /** You has no tab of its own to press, so it leads back to the tab it was opened from. */
  const leaveYou = () => {
    Touch.tap();
    router.navigate((from && from !== 'you' && FROM_TO_ROUTE[from]) || FROM_TO_ROUTE.home);
  };
  const [settingsWrapperY, setSettingsWrapperY] = useState(0);
  const { scrollViewRef, handleScrollLayout, handleSectionLayout } = useSettingsSectionScroll(
    section,
    settingsWrapperY,
  );
  const user = useUnfoldStore((s) => s.user);
  const updateUser = useUnfoldStore((s) => s.updateUser);
  const [isEditingName, setIsEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const commitNameEdit = useCallback(() => {
    const trimmed = nameDraft.trim();
    if (trimmed.length > 0 && trimmed !== user?.name) {
      updateUser({ name: trimmed });
    }
    setIsEditingName(false);
  }, [nameDraft, user?.name, updateUser]);
  const devotionals = useUnfoldStore((s) => s.devotionals);
  const daysRead = devotionals.reduce((sum, devotional) => sum + devotional.days.filter((day) => day.isRead).length, 0);
  const bookmarks = useUnfoldStore((s) => s.bookmarks);
  const saved = useSavedHighlights();
  const isPremium = usePremiumAccessPolicy() === 'granted';

  const menuItems: MenuItem[] = [
    {
      icon: BookOpenIcon,
      label: 'Past devotionals',
      subtitle: devotionals.length === 0
        ? 'Every series you start stays here'
        : `${devotionals.length} ${devotionals.length === 1 ? 'devotional' : 'devotionals'}${daysRead > 0 ? ` · ${daysRead} ${daysRead === 1 ? 'day' : 'days'} read` : ''}`,
      route: '/(tabs)/(you)/past-devotionals',
    },
    {
      icon: BookmarkSimpleIcon,
      label: 'Saved',
      subtitle: libraryCountLabel(saved.count.all + bookmarks.length),
      route: '/(tabs)/(you)/my-content',
    },
  ];

  const storySoFar = recapOffer(devotionals);
  if (storySoFar) {
    menuItems.push({ icon: ClockCounterClockwiseIcon, label: 'Your story', subtitle: storySoFar, route: '/unfolded' });
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }} testID="you-screen">
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right']}>
        <Animated.ScrollView
          key={fontScale}
          ref={scrollViewRef}
          automaticallyAdjustKeyboardInsets
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          onLayout={handleScrollLayout}
          onScroll={handleProfileScroll}
          scrollEventThrottle={16}
          contentContainerStyle={{ paddingBottom: Spacing[24] }}
          showsVerticalScrollIndicator={false}
        >
          <View style={youFrameStyle}>
          <Animated.View
            style={[youProfileColumnStyle, profileStickyStyle]}
            onLayout={(event) => setProfileHeight(event.nativeEvent.layout.height)}
          >
          <Animated.View
            entering={reducedMotion ? undefined : Arrive.soft()}
            style={{
              paddingHorizontal: Page.gutter,
              paddingTop: Spacing['4'],
              paddingBottom: Spacing['8'],
              alignItems: 'center',
            }}
          >
            <View style={{ position: 'absolute', zIndex: 1, top: Spacing['2'], left: Spacing['3'] }}>
              <TouchableOpacity
                activeOpacity={PressOpacity.default}
                onPress={leaveYou}
                accessibilityRole="button"
                accessibilityLabel="Go back"
                style={{ width: Size.touch, height: Size.touch, alignItems: 'center', justifyContent: 'center' }}
              >
                <CaretLeftIcon size={IconSize['2xl']} color={colors.text} weight={IconWeight.base} />
              </TouchableOpacity>
            </View>
            <ProfileAvatar size={64} editable />
            {isEditingName ? (
              <TextInput
                value={nameDraft}
                onChangeText={setNameDraft}
                onBlur={commitNameEdit}
                onSubmitEditing={commitNameEdit}
                autoFocus
                selectTextOnFocus
                maxLength={40}
                returnKeyType="done"
                placeholder="Your name"
                placeholderTextColor={colors.textMuted}
                selectionColor={colors.accent}
                cursorColor={colors.accent}
                style={{
                  fontFamily: FontFamily.display,
                  fontSize: FontSize['2xl'],
                  color: colors.text,
                  letterSpacing: Tracking.snug,
                  marginTop: Spacing['2.5'],
                  textAlign: 'center',
                  minWidth: 120,
                  minHeight: Size.touch,
                  paddingHorizontal: Spacing[3],
                  paddingVertical: Spacing[1],
                  borderBottomWidth: Stroke.line,
                  borderBottomColor: colors.accent,
                }}
              />
            ) : (
              <TouchableOpacity
                activeOpacity={PressOpacity.default}
                onPress={() => {
                  setNameDraft(user?.name ?? '');
                  setIsEditingName(true);
                  Touch.select();
                }}
                accessibilityRole="button"
                accessibilityLabel="Edit your name"
                accessibilityHint="Tap to change your display name"
                style={{
                  minWidth: 120,
                  minHeight: Size.touch,
                  marginTop: Spacing['2.5'],
                  paddingHorizontal: Spacing[3],
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text
                  accessibilityRole="header"
                  style={{
                    fontFamily: FontFamily.display,
                    fontSize: FontSize['2xl'],
                    color: colors.text,
                    letterSpacing: Tracking.snug,
                    textAlign: 'center',
                  }}
                >
                  {user?.name ?? 'Add your name'}
                </Text>
              </TouchableOpacity>
            )}
            {/* The name's own touch area already leaves a small gap, so the pill stays with it. */}
            <View>
              <StreakDisplay compact />
            </View>
          </Animated.View>

          {!isPremium && (
            <View style={{ paddingHorizontal: Page.gutter, marginBottom: Spacing['5'] }}>
              <TouchableOpacity
                accessibilityRole="button"
                activeOpacity={PressOpacity.default}
                onPress={() => {
                  logger.log('[YOU] Premium banner tapped!');
                  Touch.press();
                  router.push('/paywall');
                }}
              >
                <View
                  style={{
                    borderRadius: Corner.cardLead,
                    overflow: 'hidden',
                    shadowColor: colors.accent,
                    ...Glow.action,
                  }}
                >
                  <View
                    style={{
                      backgroundColor: colors.accent,
                      padding: Spacing[6],
                      borderRadius: Corner.cardLead,
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing[2], flexShrink: 1 }}>
                        <CrownIcon size={IconSize.xl} color={colors.background} weight={IconWeight.on} />
                        <Text
                          style={{
                            fontFamily: FontFamily.uiSemiBold,
                            fontSize: FontSize.body,
                            color: colors.background,
                            letterSpacing: Tracking.snug,
                            flexShrink: 1,
                          }}
                        >
                          Upgrade to Premium
                        </Text>
                      </View>
                      <SparkleIcon size={IconSize.md} color={alpha(colors.background, Veil.muted)} weight={IconWeight.on} />
                    </View>
                  </View>
                </View>
              </TouchableOpacity>
            </View>
          )}

          <View style={{ paddingHorizontal: Page.gutter, marginBottom: Spacing['6'] }}>
            <View
              style={{
                backgroundColor: colors.backgroundElevated,
                borderRadius: Corner.cardPanel,
                borderWidth: Stroke.line,
                borderColor: colors.border,
                ...elevated('sm', isDark),
                overflow: 'hidden',
              }}
            >
              {menuItems.map((item, index) => (
                <TouchableOpacity
                  activeOpacity={PressOpacity.default}
                  key={item.label}
                  onPress={() => {
                    Touch.tap();
                    router.push(item.route as never);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={item.subtitle ? `${item.label}, ${item.subtitle}` : item.label}
                >
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      paddingVertical: Spacing['3.5'],
                      paddingHorizontal: Spacing['4'],
                      borderBottomWidth: index < menuItems.length - 1 ? Stroke.line : 0,
                      borderBottomColor: colors.border,
                    }}
                  >
                    <View
                      style={{
                        width: Size.compact,
                        height: Size.compact,
                        borderRadius: Corner.wellSmall,
                        backgroundColor: colors.buttonBackground,
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginRight: Spacing['3.5'],
                      }}
                    >
                      <item.icon size={IconSize.lg} color={colors.text} weight={IconWeight.base} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text
                        style={{
                          fontFamily: FontFamily.ui,
                          fontSize: FontSize.subhead,
                          color: colors.text,
                        }}
                      >
                        {item.label}
                      </Text>
                      {item.subtitle && (
                        <Text
                          style={{
                            fontFamily: FontFamily.ui,
                            fontSize: FontSize.footnote, lineHeight: Leading[18],
                            color: colors.textMuted,
                            marginTop: Spacing['0.5'],
                          }}
                        >
                          {item.subtitle}
                        </Text>
                      )}
                    </View>
                    <CaretRightIcon size={IconSize.md} color={colors.textSubtle} weight={IconWeight.base} />
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          </View>
          </Animated.View>

          <View
            style={youRowsColumnStyle}
            onLayout={(event) => {
              const nextY = event.nativeEvent.layout.y;
              setSettingsWrapperY((prev) => (prev === nextY ? prev : nextY));
            }}
          >
          {youPanes ? <ProfileSettingsSections onSectionLayout={handleSectionLayout} /> : <SettingsDoors />}
          </View>
          </View>
        </Animated.ScrollView>
      </SafeAreaView>
    </View>
  );
}
