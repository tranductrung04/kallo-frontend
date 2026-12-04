import React, { useEffect, useState } from 'react';
import { type ImageResizeMode, type ImageStyle, type StyleProp } from 'react-native';
import {
  Image as ExpoImage,
  type ImageContentFit,
  type ImageSource,
} from 'expo-image';
import { images } from '@/assets/images';
import { useTheme } from '@/theme';

export type AppImageProps = {
  source?: ImageSource | string | number | null;
  style?: StyleProp<ImageStyle>;
  contentFit?: ImageContentFit;
  resizeMode?: ImageResizeMode;
  priority?: 'low' | 'normal' | 'high';
  cachePolicy?: 'none' | 'disk' | 'memory' | 'memory-disk';
  transition?: number;
  accessibilityLabel?: string;
  onLoad?: () => void;
  onError?: () => void;
};

function mapResizeModeToContentFit(resizeMode?: ImageResizeMode): ImageContentFit {
  switch (resizeMode) {
    case 'contain':
      return 'contain';
    case 'stretch':
      return 'fill';
    case 'center':
      return 'none';
    case 'cover':
    default:
      return 'cover';
  }
}

/**
 * Component ảnh dùng chung toàn project trên nền expo-image:
 * tự động hiển thị ảnh tạm (placeholder) theo giao diện sáng/tối khi chờ tải ảnh hoặc khi ảnh lỗi.
 */
export function AppImage({
  source,
  style,
  contentFit,
  resizeMode = 'cover',
  priority = 'normal',
  cachePolicy = 'memory-disk',
  transition = 150,
  accessibilityLabel,
  onLoad,
  onError,
}: AppImageProps) {
  const theme = useTheme();
  const placeholderSource =
    theme.scheme === 'dark' ? images.imagePlaceholderDark : images.imagePlaceholderLight;

  const [failed, setFailed] = useState(false);

  const sourceKey =
    typeof source === 'string' || typeof source === 'number'
      ? String(source)
      : source && typeof source === 'object' && 'uri' in source
      ? source.uri ?? ''
      : '';

  useEffect(() => {
    setFailed(false);
  }, [sourceKey]);

  const hasValidSource = Boolean(source) && !failed;
  const resolvedFit = contentFit ?? mapResizeModeToContentFit(resizeMode);

  return (
    <ExpoImage
      source={hasValidSource ? source! : placeholderSource}
      placeholder={placeholderSource}
      placeholderContentFit="cover"
      contentFit={hasValidSource ? resolvedFit : 'cover'}
      cachePolicy={cachePolicy}
      priority={priority}
      transition={transition}
      style={style}
      accessibilityLabel={accessibilityLabel}
      onLoad={onLoad}
      onError={() => {
        setFailed(true);
        onError?.();
      }}
    />
  );
}
