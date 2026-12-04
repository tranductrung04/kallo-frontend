import React from 'react';
import type { ImageResizeMode, ImageStyle, StyleProp } from 'react-native';
import { AppImage } from '@/components/common';
import { resolveActivityImageUri } from '../sportImages';

export type ActivityImageProps = {
  imageUrl?: string | null;
  fallbackId?: string;
  fallbackName?: string;
  fallbackCategory?: string;
  style?: StyleProp<ImageStyle>;
  resizeMode?: ImageResizeMode;
  priority?: 'low' | 'normal' | 'high';
  accessibilityLabel?: string;
};

export function ActivityImage({
  imageUrl,
  style,
  resizeMode = 'cover',
  priority = 'normal',
  accessibilityLabel,
}: ActivityImageProps) {
  const resolvedUri = resolveActivityImageUri(imageUrl);

  return (
    <AppImage
      source={resolvedUri ? { uri: resolvedUri } : null}
      style={style}
      resizeMode={resizeMode}
      priority={priority}
      accessibilityLabel={accessibilityLabel}
    />
  );
}
