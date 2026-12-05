import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/common';
import { UserSingleIcon } from '@/components/icons';
import { useTheme } from '@/theme';

export type LeaderboardAvatarProps = {
  uri?: string;
  name: string;
  size: number;
  isCurrentUser?: boolean;
  borderColor?: string;
  borderWidth?: number;
};

/**
 * Avatar người dùng trên bảng xếp hạng với fallback chữ cái đầu (hoặc icon)
 * khi ảnh đại diện chưa có hoặc tải lỗi.
 */
export function LeaderboardAvatar({
  uri,
  name,
  size,
  isCurrentUser = false,
  borderColor,
  borderWidth = 0,
}: LeaderboardAvatarProps) {
  const { colors: c } = useTheme();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [uri]);

  const cleanName = name.replace(/\s*\(Bạn\)\s*$/i, '').trim();
  const initial = cleanName.charAt(0).toUpperCase();
  const showImage = Boolean(uri) && !failed;

  return (
    <View
      style={[
        styles.container,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderColor,
          borderWidth,
          backgroundColor: isCurrentUser ? c.brandSoftTint : c.surfaceHigh,
        },
      ]}
    >
      {showImage ? (
        <Image
          source={{ uri }}
          style={styles.image}
          onError={() => setFailed(true)}
        />
      ) : initial ? (
        <AppText
          variant="labelLg"
          color={isCurrentUser ? c.brandPrimary : c.textPrimary}
          style={{
            fontSize: Math.round(size * 0.42),
            lineHeight: Math.round(size * 0.52),
            fontWeight: '700',
          }}
        >
          {initial}
        </AppText>
      ) : (
        <UserSingleIcon
          size={Math.round(size * 0.48)}
          color={isCurrentUser ? c.brandPrimary : c.textSecondary}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: {
    width: '100%',
    height: '100%',
  },
});
