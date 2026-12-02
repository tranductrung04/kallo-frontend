import { Platform } from 'react-native';
import { Pedometer } from 'expo-sensors';
import type { HealthSyncStatus } from './types';

export type NativeHealthSource = 'HEALTH_CONNECT' | 'APPLE_HEALTH' | 'DEVICE_SENSOR';

export type NativeHealthReadResult = {
  available: boolean;
  steps: number | null;
  heartRateAvg: number | null;
  heartRateMin: number | null;
  heartRateMax: number | null;
  dataOrigin?: string;
  error?: string;
};

async function loadHealthConnect() {
  if (Platform.OS !== 'android') return null;
  try {
    const mod = await import('react-native-health-connect');
    if (!mod || typeof mod.initialize !== 'function') return null;
    return mod;
  } catch {
    return null;
  }
}

export async function requestNativeHealthPermission(
  source: NativeHealthSource
): Promise<HealthSyncStatus> {
  if (source === 'HEALTH_CONNECT') {
    if (Platform.OS !== 'android') return 'NOT_SUPPORTED';
    const hc = await loadHealthConnect();
    if (!hc) return 'NOT_SUPPORTED';

    try {
      const sdkStatus = await hc.getSdkStatus();
      if (sdkStatus !== hc.SdkAvailabilityStatus.SDK_AVAILABLE) {
        return 'NOT_SUPPORTED';
      }
      const initialized = await hc.initialize();
      if (!initialized) return 'NOT_SUPPORTED';

      const granted = await hc.requestPermission([
        { accessType: 'read', recordType: 'Steps' },
        { accessType: 'read', recordType: 'HeartRate' },
      ]);
      const hasAnyRead = granted.some(
        (p) =>
          'recordType' in p &&
          p.accessType === 'read' &&
          (p.recordType === 'Steps' || p.recordType === 'HeartRate')
      );
      return hasAnyRead ? 'CONNECTED' : 'NOT_GRANTED';
    } catch (err) {
      console.warn('[healthNative] Health Connect permission error:', err);
      return 'NOT_GRANTED';
    }
  }

  if (source === 'APPLE_HEALTH' || source === 'DEVICE_SENSOR') {
    if (source === 'APPLE_HEALTH' && Platform.OS !== 'ios') return 'NOT_SUPPORTED';
    if (Platform.OS === 'web') return 'NOT_SUPPORTED';

    try {
      const isAvailable = await Pedometer.isAvailableAsync();
      if (!isAvailable) return 'NOT_SUPPORTED';
      const perm = await Pedometer.requestPermissionsAsync();
      return perm.granted ? 'CONNECTED' : 'NOT_GRANTED';
    } catch (err) {
      console.warn('[healthNative] Pedometer permission error:', err);
      return 'NOT_GRANTED';
    }
  }

  return 'NOT_SUPPORTED';
}

export async function readNativeHealthData(
  source: NativeHealthSource,
  startDate: Date,
  endDate: Date
): Promise<NativeHealthReadResult> {
  const empty: NativeHealthReadResult = {
    available: false,
    steps: null,
    heartRateAvg: null,
    heartRateMin: null,
    heartRateMax: null,
  };

  if (source === 'HEALTH_CONNECT') {
    if (Platform.OS !== 'android') {
      return { ...empty, error: 'Google Health Connect chỉ hỗ trợ trên Android.' };
    }
    const hc = await loadHealthConnect();
    if (!hc) {
      return {
        ...empty,
        error: 'Health Connect chưa khả dụng trong bản build này. Vui lòng dùng bản Android dev build.',
      };
    }

    try {
      const sdkStatus = await hc.getSdkStatus();
      if (sdkStatus !== hc.SdkAvailabilityStatus.SDK_AVAILABLE) {
        return {
          ...empty,
          error: 'Thiết bị chưa cài đặt hoặc cần cập nhật ứng dụng Google Health Connect.',
        };
      }

      const initialized = await hc.initialize();
      if (!initialized) {
        return { ...empty, error: 'Không thể khởi tạo Google Health Connect.' };
      }

      const granted = await hc.getGrantedPermissions();
      const canReadSteps = granted.some(
        (p) => 'recordType' in p && p.accessType === 'read' && p.recordType === 'Steps'
      );
      const canReadHeartRate = granted.some(
        (p) => 'recordType' in p && p.accessType === 'read' && p.recordType === 'HeartRate'
      );

      if (!canReadSteps && !canReadHeartRate) {
        return {
          ...empty,
          error: 'Chưa có quyền đọc bước chân hoặc nhịp tim từ Health Connect.',
        };
      }

      const timeRangeFilter = {
        operator: 'between' as const,
        startTime: startDate.toISOString(),
        endTime: endDate.toISOString(),
      };

      let steps: number | null = null;
      let heartRateAvg: number | null = null;
      let heartRateMin: number | null = null;
      let heartRateMax: number | null = null;
      let dataOrigin: string | undefined;

      if (canReadSteps) {
        const stepsAgg = await hc.aggregateRecord({
          recordType: 'Steps',
          timeRangeFilter,
        });
        steps = Math.max(0, Math.round(Number(stepsAgg.COUNT_TOTAL ?? 0)));
        if (stepsAgg.dataOrigins?.length) {
          dataOrigin = stepsAgg.dataOrigins[0];
        }
      }

      if (canReadHeartRate) {
        const hrAgg = await hc.aggregateRecord({
          recordType: 'HeartRate',
          timeRangeFilter,
        });
        if (hrAgg.MEASUREMENTS_COUNT > 0 && Number.isFinite(hrAgg.BPM_AVG) && hrAgg.BPM_AVG > 0) {
          heartRateAvg = Math.round(hrAgg.BPM_AVG);
          heartRateMin = Number.isFinite(hrAgg.BPM_MIN) ? Math.round(hrAgg.BPM_MIN) : null;
          heartRateMax = Number.isFinite(hrAgg.BPM_MAX) ? Math.round(hrAgg.BPM_MAX) : null;
          if (!dataOrigin && hrAgg.dataOrigins?.length) {
            dataOrigin = hrAgg.dataOrigins[0];
          }
        }
      }

      return {
        available: true,
        steps,
        heartRateAvg,
        heartRateMin,
        heartRateMax,
        dataOrigin,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Không thể đọc dữ liệu từ Health Connect.';
      console.warn('[healthNative] Health Connect read error:', err);
      return { ...empty, error: message };
    }
  }

  if (source === 'APPLE_HEALTH' || source === 'DEVICE_SENSOR') {
    if (Platform.OS !== 'ios') {
      return {
        ...empty,
        error:
          Platform.OS === 'android'
            ? 'Cảm biến bước chân không hỗ trợ đọc tổng bước theo ngày trên Android. Vui lòng dùng Google Health Connect.'
            : 'Nền tảng hiện tại không hỗ trợ đọc dữ liệu sức khoẻ trực tiếp.',
      };
    }

    try {
      const isAvailable = await Pedometer.isAvailableAsync();
      if (!isAvailable) {
        return { ...empty, error: 'Thiết bị không hỗ trợ cảm biến đếm bước chân.' };
      }
      const perm = await Pedometer.getPermissionsAsync();
      if (!perm.granted) {
        return { ...empty, error: 'Chưa có quyền truy cập cảm biến vận động (Motion & Fitness).' };
      }
      const result = await Pedometer.getStepCountAsync(startDate, endDate);
      return {
        available: true,
        steps: Math.max(0, Math.round(Number(result.steps ?? 0))),
        heartRateAvg: null,
        heartRateMin: null,
        heartRateMax: null,
        dataOrigin: 'com.apple.coremotion',
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Không thể đọc dữ liệu bước chân từ thiết bị.';
      console.warn('[healthNative] Pedometer read error:', err);
      return { ...empty, error: message };
    }
  }

  return { ...empty, error: 'Nguồn dữ liệu sức khoẻ không được hỗ trợ.' };
}
