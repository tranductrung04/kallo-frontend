import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

type VoiceWaveformProps = {
  active: boolean;
  /** Normalized volume level from 0 to 1 */
  volumeLevel: number;
  color: string;
  barCount?: number;
  height?: number;
};

const BAR_WEIGHTS = [0.42, 0.72, 1.0, 0.84, 0.52, 0.9, 0.6];

export function VoiceWaveform({
  active,
  volumeLevel,
  color,
  barCount = 7,
  height = 44,
}: VoiceWaveformProps) {
  const animsRef = useRef<Animated.Value[]>(
    Array.from({ length: barCount }, () => new Animated.Value(0.18))
  );

  useEffect(() => {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(volumeLevel) ? volumeLevel : 0));
    const animations = animsRef.current.map((anim, index) => {
      const weight = BAR_WEIGHTS[index % BAR_WEIGHTS.length];
      const jitter = active ? 0.18 + clamped * 0.82 * weight : 0.14;
      return Animated.timing(anim, {
        toValue: Math.min(1, Math.max(0.14, jitter)),
        duration: active ? 110 : 200,
        useNativeDriver: true,
      });
    });
    Animated.parallel(animations).start();
  }, [active, volumeLevel]);

  return (
    <View
      style={[styles.row, { height }]}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      {animsRef.current.map((anim, index) => (
        <Animated.View
          key={index}
          style={[
            styles.bar,
            {
              height,
              backgroundColor: color,
              opacity: active ? 0.92 : 0.35,
              transform: [{ scaleY: anim }],
            },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  bar: {
    width: 5,
    borderRadius: 3,
  },
});
