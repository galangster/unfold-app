import { View } from 'react-native';
import { showDialog } from '@/lib/dialog';
import { AppText as Text } from '@/components/ui/AppText';
import { Image as ExpoImage } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { documentDirectory, copyAsync, deleteAsync, getInfoAsync } from 'expo-file-system/legacy';
import { ActionSheet } from '@/components/ui/ActionSheet';
import { CameraIcon, ImageIcon, TrashIcon } from '@/components/icons';
import { FontFamily } from '@/constants/fonts';
import { useTheme } from '@/lib/theme';
import { alpha } from '@/components/ui';
import { PressScale } from '@/components/ui/PressScale';
import { useUnfoldStore } from '@/lib/store';
import { useCallback, useEffect, useRef, useState } from 'react';
import { PressOpacity, IconWeight, Stroke, Reach } from '@/constants/spacing';
import { Touch } from '@/lib/haptics';
import { Tint } from '@/constants/tint';
import { TextCap } from '@/constants/typography';

interface ProfileAvatarProps {
  /** Circle diameter in points */
  size?: number;
  /** Show the camera edit overlay badge */
  editable?: boolean;
  /** Called on tap (if not editable, used for navigation) */
  onPress?: () => void;
  /** Test selector for e2e flows */
  testID?: string;
}

function getProfileAvatarFileName(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const segments = trimmed.split('/').filter(Boolean);
  return segments.length ? segments[segments.length - 1] : null;
}

function toDocumentAvatarUri(fileName: string | null): string | null {
  if (!fileName || !documentDirectory) return null;
  return `${documentDirectory}${fileName}`;
}

/**
 * Profile avatar component — shows user photo or initial letter fallback.
 * When `editable`, tapping changes the photo.
 */
export function ProfileAvatar({ size = 36, editable = false, onPress, testID }: ProfileAvatarProps) {
  const { colors } = useTheme();
  const userName = useUnfoldStore((s) => s.user?.name);
  const profilePicture = useUnfoldStore((s) => s.user?.profilePicture);
  const updateUser = useUnfoldStore((s) => s.updateUser);

  const initial = (userName || '?')[0].toUpperCase();
  const [choosing, setChoosing] = useState(false);
  const [imageLoadFailed, setImageLoadFailed] = useState(false);
  const [resolvedProfilePicture, setResolvedProfilePicture] = useState<string | null>(null);
  const hasRenderableProfilePicture = Boolean(resolvedProfilePicture) && !imageLoadFailed;
  const fontSize = size * 0.42;
  const badgeSize = size * 0.32;
  const badgeIconSize = badgeSize * 0.55;

  useEffect(() => {
    let cancelled = false;

    const reconcileProfilePicture = async () => {
      setImageLoadFailed(false);
      if (!profilePicture) {
        setResolvedProfilePicture(null);
        return;
      }

      const fileName = getProfileAvatarFileName(profilePicture);
      const canonicalUri = toDocumentAvatarUri(fileName);
      const candidates = [profilePicture, canonicalUri].filter(
        (value, index, array): value is string => Boolean(value) && array.indexOf(value) === index,
      );

      for (const candidate of candidates) {
        try {
          const info = await getInfoAsync(candidate);
          if (info.exists) {
            if (cancelled) return;
            setResolvedProfilePicture(candidate);
            if (fileName && profilePicture !== fileName) {
              updateUser({ profilePicture: fileName });
            }
            return;
          }
        } catch {
          // try the next candidate
        }
      }

      if (cancelled) return;
      setResolvedProfilePicture(null);
      updateUser({ profilePicture: null });
    };

    reconcileProfilePicture().catch(() => {
      if (!cancelled) {
        setResolvedProfilePicture(null);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [profilePicture, updateUser]);

  const savePhoto = useCallback(async (uri: string) => {
    try {
      // Resize to 300x300 for efficient storage
      const result = await manipulateAsync(
        uri,
        [{ resize: { width: 300, height: 300 } }],
        { compress: 0.85, format: SaveFormat.JPEG },
      );

      // Copy to persistent documentDirectory
      const fileName = `profile-avatar-${Date.now()}.jpg`;
      const destPath = `${documentDirectory}${fileName}`;
      await copyAsync({ from: result.uri, to: destPath });

      // Delete old photo if exists
      if (profilePicture) {
        try {
          const existingPath = toDocumentAvatarUri(getProfileAvatarFileName(profilePicture)) ?? profilePicture;
          await deleteAsync(existingPath, { idempotent: true });
        } catch {
          // ignore cleanup failures
        }
      }

      updateUser({ profilePicture: fileName });
      setResolvedProfilePicture(destPath);
      Touch.success();
    } catch {
      showDialog('That didn’t work', 'Try another photo.');
    }
  }, [profilePicture, updateUser]);

  // The phone's picker holds one request at a time, so a second tap would lose the first.
  const picking = useRef(false);
  const pickPhoto = useCallback(async () => {
    if (picking.current) return;
    picking.current = true;
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });
      if (!result.canceled && result.assets?.[0]) {
        await savePhoto(result.assets[0].uri);
      }
    } catch {
      showDialog('That didn’t work', 'Try another photo.');
    } finally {
      picking.current = false;
    }
  }, [savePhoto]);

  const removePhoto = useCallback(async () => {
    if (profilePicture) {
      try {
        const existingPath = toDocumentAvatarUri(getProfileAvatarFileName(profilePicture)) ?? profilePicture;
        await deleteAsync(existingPath, { idempotent: true });
      } catch {
        // ignore
      }
    }
    updateUser({ profilePicture: null });
    setResolvedProfilePicture(null);
    setImageLoadFailed(false);
    Touch.tap();
  }, [profilePicture, updateUser]);

  const handleImageError = useCallback(() => {
    setImageLoadFailed(true);
    if (profilePicture) {
      updateUser({ profilePicture: null });
    }
  }, [profilePicture, updateUser]);

  // With no picture there is one thing to do, so it needs no menu.
  const changePicture = () => { if (hasRenderableProfilePicture) setChoosing(true); else void pickPhoto(); };
  const handlePress = editable ? changePicture : onPress;

  return (
    <>
    <PressScale
      activeOpacity={PressOpacity.default}
      onPress={handlePress}
      hitSlop={Reach.close}
      testID={testID}
      accessibilityLabel={editable ? 'Change profile picture' : 'Open profile'}
      accessibilityRole="button"
    >
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: hasRenderableProfilePicture ? 'transparent' : alpha(colors.accent, Tint.firm),
          justifyContent: 'center',
          alignItems: 'center',
          overflow: 'hidden',
        }}
      >
        {hasRenderableProfilePicture ? (
          <ExpoImage
            source={{ uri: resolvedProfilePicture! }}
            style={{ width: size, height: size, borderRadius: size / 2 }}
            contentFit="cover"
            cachePolicy="memory-disk"
            onError={handleImageError}
          />
        ) : (
          <Text
            maxFontSizeMultiplier={TextCap.control}
            style={{
              fontFamily: FontFamily.uiSemiBold,
              fontSize,
              color: colors.accent,
              includeFontPadding: false,
              textAlignVertical: 'center',
            }}
          >
            {initial}
          </Text>
        )}
      </View>

      {/* Edit badge */}
      {editable && (
        <View
          style={{
            position: 'absolute',
            bottom: 0,
            right: 0,
            width: badgeSize,
            height: badgeSize,
            borderRadius: badgeSize / 2,
            backgroundColor: colors.accent,
            justifyContent: 'center',
            alignItems: 'center',
            borderWidth: Stroke.ring,
            borderColor: colors.background,
          }}
        >
          <CameraIcon size={badgeIconSize} color={colors.background} weight={IconWeight.on} />
        </View>
      )}
    </PressScale>
    {editable ? (
      <ActionSheet
        visible={choosing}
        title="Your picture"
        onClose={() => setChoosing(false)}
        actions={[
          { id: 'choose-photo', Icon: ImageIcon, title: 'Choose another', onPress: () => { void pickPhoto(); } },
          { id: 'remove-photo', Icon: TrashIcon, title: 'Remove it', detail: 'Shows your initial instead', destructive: true, onPress: () => { void removePhoto(); } },
        ]}
      />
    ) : null}
    </>
  );
}
