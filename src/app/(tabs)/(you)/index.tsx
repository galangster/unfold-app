import { useState, useCallback } from 'react';
import { View, useWindowDimensions, TextInput } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { adaptiveFrameStyle, adaptivePanesFrameStyle, resolveAdaptivePanes } from '@/lib/adaptive-layout';
import { TouchableOpacity } from 'react-native-gesture-handler';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeIn, useReducedMotion, useSharedValue, useAnimatedScrollHandler, useAnimatedStyle } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { Duration, Ease } from '@/constants/animations';
import * as Haptics from 'expo-haptics';
import {
  BookOpenIcon,
  PencilLineIcon,
  CaretLeftIcon,
  CaretRightIcon,
  CrownIcon,
  SparkleIcon,
} from '@/components/icons';
import { FontFamily, FontSize, Tracking } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { Shadow, Glow } from '@/constants/shadows';
import { useTheme } from '@/lib/theme';
import { useUnfoldStore } from '@/lib/store';
import { logger } from '@/lib/logger';
import { StreakDisplay } from '@/components/StreakDisplay';
import { ProfileAvatar } from '@/components/ProfileAvatar';
import { alpha } from '@/components/ui';
import { Spacing, PressOpacity, IconSize } from '@/constants/spacing';
import { FROM_TO_ROUTE } from '@/hooks/useCrossTabBack';
import { usePremiumAccessPolicy } from '@/hooks/usePremiumAccessPolicy';
import { useSavedHighlights } from '@/hooks/useSavedHighlights';
import { libraryCountLabel } from '@/lib/saved-items';
import {
  ProfileSettingsSections,
  useSettingsSectionScroll,
} from '@/components/settings/ProfileSettingsSections';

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
  const youRowsColumnStyle = youPanes ? { width: youPanes.second } : undefined;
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
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const { section, from } = useLocalSearchParams<{ section?: string; from?: string }>();
  /** You has no tab of its own to press, so it leads back to the tab it was opened from. */
  const leaveYou = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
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
  const bookmarks = useUnfoldStore((s) => s.bookmarks);
  const saved = useSavedHighlights();
  const isPremium = usePremiumAccessPolicy() === 'granted';

  const menuItems: MenuItem[] = [
    {
      icon: BookOpenIcon,
      label: 'Past devotionals',
      subtitle: devotionals.length === 0
        ? 'None yet'
        : `${devotionals.length} ${devotionals.length === 1 ? 'devotional' : 'devotionals'}`,
      route: '/(tabs)/(you)/past-devotionals',
    },
    {
      icon: PencilLineIcon,
      label: 'My library',
      subtitle: libraryCountLabel(saved.count.all + bookmarks.length),
      route: '/(tabs)/(you)/my-content',
    },
  ];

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
            entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)}
            style={{
              paddingHorizontal: Spacing['6'],
              paddingTop: Spacing['4'],
              paddingBottom: Spacing['5'],
              alignItems: 'center',
            }}
          >
            <View style={{ position: 'absolute', zIndex: 1, top: Spacing['2'], left: Spacing['3'] }}>
              <TouchableOpacity
                activeOpacity={PressOpacity.default}
                onPress={leaveYou}
                accessibilityRole="button"
                accessibilityLabel="Go back"
                style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
              >
                <CaretLeftIcon size={IconSize['2xl']} color={colors.textMuted} />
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
                  minHeight: 44,
                  paddingHorizontal: Spacing[3],
                  paddingVertical: Spacing[1],
                  borderBottomWidth: 1,
                  borderBottomColor: colors.accent,
                }}
              />
            ) : (
              <TouchableOpacity
                activeOpacity={PressOpacity.default}
                onPress={() => {
                  setNameDraft(user?.name ?? '');
                  setIsEditingName(true);
                  Haptics.selectionAsync();
                }}
                accessibilityRole="button"
                accessibilityLabel="Edit your name"
                accessibilityHint="Tap to change your display name"
                style={{
                  minWidth: 120,
                  minHeight: 44,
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
            <View style={{ marginTop: Spacing['2'] }}>
              <StreakDisplay compact />
            </View>
          </Animated.View>

          {!isPremium && (
            <View style={{ paddingHorizontal: Spacing['6'], marginBottom: Spacing['5'] }}>
              <TouchableOpacity
                accessibilityRole="button"
                activeOpacity={PressOpacity.default}
                onPress={() => {
                  logger.log('[YOU] Premium banner tapped!');
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                  router.push('/paywall');
                }}
              >
                <View
                  style={{
                    borderRadius: Radius.xl,
                    overflow: 'hidden',
                    shadowColor: colors.accent,
                    ...Glow.action,
                  }}
                >
                  <LinearGradient
                    colors={[colors.accent, alpha(colors.accent, 0.80)]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={{
                      padding: Spacing[6],
                      borderRadius: Radius.xl,
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing[2], flexShrink: 1 }}>
                        <CrownIcon size={IconSize.xl} color={colors.background} weight="fill" />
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
                      <SparkleIcon size={IconSize.md} color={alpha(colors.background, 0.67)} weight="fill" />
                    </View>
                  </LinearGradient>
                </View>
              </TouchableOpacity>
            </View>
          )}

          <View style={{ paddingHorizontal: Spacing['6'], marginBottom: Spacing['6'] }}>
            <View
              style={{
                backgroundColor: colors.backgroundElevated,
                borderRadius: Radius.lg,
                borderWidth: 1,
                borderColor: colors.border,
                ...Shadow.sm,
                overflow: 'hidden',
              }}
            >
              {menuItems.map((item, index) => (
                <TouchableOpacity
                  activeOpacity={PressOpacity.default}
                  key={item.label}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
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
                      borderBottomWidth: index < menuItems.length - 1 ? 1 : 0,
                      borderBottomColor: colors.border,
                    }}
                  >
                    <View
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: Radius.chip,
                        backgroundColor: colors.buttonBackground,
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginRight: Spacing['3.5'],
                      }}
                    >
                      <item.icon size={18} color={colors.text} weight="light" />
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
                            fontSize: FontSize.footnote,
                            color: colors.textMuted,
                            marginTop: Spacing['0.5'],
                          }}
                        >
                          {item.subtitle}
                        </Text>
                      )}
                    </View>
                    <CaretRightIcon size={IconSize.md} color={colors.textSubtle} weight="light" />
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
          <ProfileSettingsSections onSectionLayout={handleSectionLayout} />
          </View>
          </View>
        </Animated.ScrollView>
      </SafeAreaView>
    </View>
  );
}
