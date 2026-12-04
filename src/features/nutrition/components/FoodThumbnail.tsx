import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { images } from '@/assets/images';
import { API_BASE_URL } from '@/services/api/client';
import { resolveMediaImageUri } from '@/services/api/apiUtils';
import { useTheme } from '@/theme';

/**
 * Chuẩn hóa URI ảnh món ăn (hỗ trợ URL tuyệt đối, URI local và đường dẫn tương đối từ backend).
 */
export function resolveFoodImageUri(uri?: string | null): string | null {
  return resolveMediaImageUri(uri, API_BASE_URL);
}

export type FoodThumbnailProps = {
  uri?: string | null;
  size?: number;
  borderRadius?: number;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * Ảnh thu nhỏ món ăn thống nhất cho Dashboard, Nhật ký, Tìm kiếm và Chi tiết món ăn.
 */
export function FoodThumbnail({
  uri,
  size = 44,
  borderRadius = 12,
  accessibilityLabel,
  style,
}: FoodThumbnailProps) {
  const { colors } = useTheme();
  const resolvedUri = resolveFoodImageUri(uri);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [resolvedUri]);

  const showRemote = Boolean(resolvedUri) && !failed;

  return (
    <View
      style={[
        styles.container,
        {
          width: size,
          height: size,
          borderRadius,
          backgroundColor: colors.surfaceHigh,
          borderColor: colors.surfaceBorder,
        },
        style,
      ]}
    >
      {showRemote ? (
        <Image
          source={{ uri: resolvedUri! }}
          style={styles.coverImage}
          resizeMode="cover"
          onError={() => setFailed(true)}
          accessibilityLabel={accessibilityLabel}
        />
      ) : (
        <Image
          source={images.foodDefault}
          style={{ width: size * 0.72, height: size * 0.72 }}
          resizeMode="contain"
          accessibilityLabel={accessibilityLabel}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  coverImage: {
    width: '100%',
    height: '100%',
  },
});
