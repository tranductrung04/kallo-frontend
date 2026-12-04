import React, { useRef } from 'react';
import {
  Animated,
  Image,
  Pressable,
  StyleSheet,
  type ImageSourcePropType,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useTheme } from '@/theme';

export interface WelcomeMascotImageProps {
  /** Ảnh hiển thị ở chế độ sáng (light mode) */
  lightSource: ImageSourcePropType;
  /** Ảnh hiển thị ở chế độ tối (dark mode) */
  darkSource: ImageSourcePropType;
  /** Chiều rộng khung ảnh */
  width: number;
  /** Chiều cao khung ảnh */
  height: number;
  /** Cho phép chạm để tạo hiệu ứng nhún nhẹ */
  interactive?: boolean;
  /** Callback khi người dùng chạm vào ảnh */
  onPress?: () => void;
  /** Style bổ sung cho container */
  style?: StyleProp<ViewStyle>;
  /** Nhãn accessibility */
  accessibilityLabel: string;
  testID?: string;
}

/** Hiển thị ảnh mascot onboarding tương ứng với giao diện sáng/tối hiện tại. */
export function WelcomeMascotImage({
  lightSource,
  darkSource,
  width,
  height,
  interactive = true,
  onPress,
  style,
  accessibilityLabel,
  testID,
}: WelcomeMascotImageProps) {
  const theme = useTheme();
  const isDark = theme.scheme === 'dark';
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const handlePress = () => {
    if (interactive) {
      scaleAnim.setValue(0.95);
      Animated.spring(scaleAnim, {
        toValue: 1,
        friction: 5,
        tension: 120,
        useNativeDriver: true,
      }).start();
    }
    onPress?.();
  };

  return (
    <Pressable
      onPress={interactive || onPress ? handlePress : undefined}
      disabled={!interactive && !onPress}
      accessibilityRole={interactive || onPress ? 'button' : 'image'}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      style={[styles.container, { width, height }, style]}
    >
      <Animated.View style={[styles.imageWrapper, { transform: [{ scale: scaleAnim }] }]}>
        <Image
          source={isDark ? darkSource : lightSource}
          style={styles.image}
          resizeMode="contain"
          accessibilityLabel={accessibilityLabel}
        />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageWrapper: {
    width: '100%',
    height: '100%',
  },
  image: {
    width: '100%',
    height: '100%',
  },
});
