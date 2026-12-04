import React from 'react';
import { type StyleProp, type ViewStyle } from 'react-native';
import { images } from '@/assets/images';
import { WelcomeMascotImage } from './WelcomeMascotImage';

export interface KalloWelcome2MascotProps {
  /** Kích thước chiều ngang/dọc của mascot (mặc định 320) */
  size?: number;
  /** Chế độ hiển thị: 'idle' | 'burst' */
  mode?: 'idle' | 'burst';
  /** Cho phép chạm vào để kích hoạt hiệu ứng tương tác */
  interactive?: boolean;
  /** Callback khi người dùng chạm vào */
  onPress?: () => void;
  /** Style bổ sung cho container */
  style?: StyleProp<ViewStyle>;
  /** Nhãn accessibility */
  accessibilityLabel?: string;
  testID?: string;
}

export function KalloWelcome2Mascot({
  size = 320,
  interactive = true,
  onPress,
  style,
  accessibilityLabel = 'Linh vật Kallo tính calo và dinh dưỡng',
  testID,
}: KalloWelcome2MascotProps) {
  return (
    <WelcomeMascotImage
      lightSource={images.welcome2Light}
      darkSource={images.welcome2}
      width={size}
      height={size}
      interactive={interactive}
      onPress={onPress}
      style={style}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
    />
  );
}

export default KalloWelcome2Mascot;
