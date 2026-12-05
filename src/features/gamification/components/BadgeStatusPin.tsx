import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { CheckIcon, LockClosedIcon } from '@/components/icons';
import { useTheme } from '@/theme';

export interface BadgeStatusPinProps {
  isUnlocked: boolean;
  size?: 'sm' | 'md';
  style?: StyleProp<ViewStyle>;
}

const PIN_METRICS = {
  sm: { box: 18, checkIcon: 10, lockIcon: 9 },
  md: { box: 20, checkIcon: 11, lockIcon: 10 },
} as const;

export function BadgeStatusPin({
  isUnlocked,
  size = 'md',
  style,
}: BadgeStatusPinProps) {
  const { colors: c } = useTheme();
  const metrics = PIN_METRICS[size];

  return (
    <View
      style={[
        styles.pinBase,
        {
          width: metrics.box,
          height: metrics.box,
          borderRadius: metrics.box / 2,
          borderColor: c.surfaceMid,
          borderWidth: isUnlocked ? 2 : 1.5,
          backgroundColor: isUnlocked ? '#16A34A' : c.surfaceBorder,
        },
        style,
      ]}
    >
      {isUnlocked ? (
        <CheckIcon size={metrics.checkIcon} color="#FFFFFF" />
      ) : (
        <LockClosedIcon size={metrics.lockIcon} color={c.textSecondary} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  pinBase: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
