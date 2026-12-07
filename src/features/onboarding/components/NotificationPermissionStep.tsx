import React, { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { images } from '@/assets/images';
import { AppButton, AppText } from '@/components/common';
import {
  getPushPermissionStatus,
  requestPushPermission,
  type PushPermissionState,
} from '@/services/notifications';
import { useTheme } from '@/theme';
import { IntroStep } from './IntroStep';

export function NotificationPermissionStep() {
  const { colors: c } = useTheme();
  const [permissionState, setPermissionState] = useState<PushPermissionState>(
    Platform.OS === 'android' ? 'undetermined' : 'unavailable'
  );
  const [requesting, setRequesting] = useState(false);

  useEffect(() => {
    void getPushPermissionStatus().then(setPermissionState);
  }, []);

  const handleRequest = async () => {
    setRequesting(true);
    try {
      const next = await requestPushPermission();
      setPermissionState(next);
    } finally {
      setRequesting(false);
    }
  };

  return (
    <View style={styles.section}>
      <IntroStep
        image={images.notificationBackground}
        title="Bật nhắc nhở hữu ích"
        text="Cho phép thông báo để Kallo nhắc uống nước, ghi bữa ăn và cảnh báo calo kịp thời. Bạn có thể tùy chỉnh lại bất cứ lúc nào trong Cài đặt."
      />

      {Platform.OS === 'android' && (
        <View style={styles.permissionAction}>
          {permissionState === 'granted' ? (
            <AppText variant="bodySm" color={c.brandPrimary}>
              Đã cấp quyền nhận thông báo trên thiết bị.
            </AppText>
          ) : (
            <AppButton
              label={
                permissionState === 'denied'
                  ? 'Quyền thông báo đang tắt (có thể bật trong Cài đặt)'
                  : 'Cho phép thông báo'
              }
              variant={permissionState === 'denied' ? 'ghost' : 'secondary'}
              loading={requesting}
              disabled={permissionState === 'denied'}
              onPress={() => void handleRequest()}
            />
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 14,
  },
  permissionAction: {
    marginTop: 4,
    alignItems: 'center',
  },
});
