import React, { useEffect, useState } from 'react';
import {
  Image,
  type ImageResizeMode,
  type ImageStyle,
  type StyleProp,
} from 'react-native';
import { getSportImageSource, resolveActivityImageUri } from '../sportImages';

export type ActivityImageProps = {
  imageUrl?: string | null;
  fallbackId?: string;
  fallbackName?: string;
  fallbackCategory?: string;
  style?: StyleProp<ImageStyle>;
  resizeMode?: ImageResizeMode;
  accessibilityLabel?: string;
};

export function ActivityImage({
  imageUrl,
  fallbackId,
  fallbackName,
  fallbackCategory,
  style,
  resizeMode = 'cover',
  accessibilityLabel,
}: ActivityImageProps) {
  const resolvedUri = resolveActivityImageUri(imageUrl);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [resolvedUri]);

  const showRemote = Boolean(resolvedUri) && !failed;
  const source = showRemote
    ? { uri: resolvedUri! }
    : getSportImageSource(fallbackId, fallbackName, fallbackCategory);

  return (
    <Image
      source={source}
      style={style}
      resizeMode={resizeMode}
      onError={showRemote ? () => setFailed(true) : undefined}
      accessibilityLabel={accessibilityLabel}
    />
  );
}
