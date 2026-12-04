import React from 'react';
import { type StyleProp, type ViewStyle } from 'react-native';
import { images } from '@/assets/images';
import { WelcomeMascotImage } from './WelcomeMascotImage';

export type ChampionMascotMode = 'idle' | 'burst' | 'victory';

export interface ChampionMascotRNProProps {
  /** Kích thước chiều ngang của mascot (mặc định 300) */
  size?: number;
  /** Chế độ hiển thị: 'idle' | 'burst' | 'victory' */
  mode?: ChampionMascotMode;
  /** Cho phép chạm vào linh vật để kích hoạt hiệu ứng tương tác */
  interactive?: boolean;
  /** Callback khi người dùng chạm vào linh vật */
  onPress?: () => void;
  /** Style bổ sung cho container */
  style?: StyleProp<ViewStyle>;
  /** Nhãn accessibility cho linh vật */
  accessibilityLabel?: string;
  testID?: string;
}

export function ChampionMascotRNPro({
  size = 300,
  interactive = true,
  onPress,
  style,
  accessibilityLabel = 'Linh vật Champion Kallo',
  testID,
}: ChampionMascotRNProProps) {
  return (
    <WelcomeMascotImage
      lightSource={images.welcome1Light}
      darkSource={images.welcome1}
      width={size}
      height={size * 1.04}
      interactive={interactive}
      onPress={onPress}
      style={style}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
    />
  );
}

export default ChampionMascotRNPro;
