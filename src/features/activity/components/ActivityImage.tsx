import React, { useEffect, useState } from 'react';
import {
  StyleSheet,
  View,
  type ImageResizeMode,
  type ImageStyle,
  type StyleProp,
} from 'react-native';
import { Image as ExpoImage, type ImageContentFit } from 'expo-image';
import { useTheme } from '@/theme';
import { resolveActivityImageUri, resolveFallbackActivityType } from '../sportImages';
import { ActivityTypeIcon } from './ActivityTypeIcon';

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

function mapResizeModeToContentFit(resizeMode: ImageResizeMode): ImageContentFit {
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

export function ActivityImage({
  imageUrl,
  fallbackId,
  fallbackName,
  fallbackCategory,
  style,
  resizeMode = 'cover',
  priority = 'normal',
  accessibilityLabel,
}: ActivityImageProps) {
  const { colors: c } = useTheme();
  const resolvedUri = resolveActivityImageUri(imageUrl);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    setLoaded(false);
  }, [resolvedUri]);

  const flatStyle = StyleSheet.flatten(style);
  const numericWidth = typeof flatStyle?.width === 'number' ? flatStyle.width : undefined;
  const numericHeight = typeof flatStyle?.height === 'number' ? flatStyle.height : undefined;
  const minDim =
    numericWidth && numericHeight
      ? Math.min(numericWidth, numericHeight)
      : numericHeight ?? numericWidth ?? 44;
  const iconSize = Math.max(18, Math.min(48, Math.round(minDim * 0.44)));

  const fallbackType = resolveFallbackActivityType(fallbackId, fallbackName, fallbackCategory);
  const showRemote = Boolean(resolvedUri) && !failed;

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: c.primarySurface },
        style,
      ]}
      accessibilityLabel={accessibilityLabel}
    >
      {(!showRemote || !loaded) && (
        <View style={styles.placeholderLayer} pointerEvents="none">
          <ActivityTypeIcon type={fallbackType} size={iconSize} color={c.brandPrimary} />
        </View>
      )}
      {showRemote && (
        <ExpoImage
          source={{ uri: resolvedUri! }}
          style={StyleSheet.absoluteFill}
          contentFit={mapResizeModeToContentFit(resizeMode)}
          cachePolicy="memory-disk"
          priority={priority}
          transition={150}
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          accessibilityLabel={accessibilityLabel}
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
  placeholderLayer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
