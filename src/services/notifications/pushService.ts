import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { IS_DEMO_MODE } from '@/features/auth/localAccount';
import { registerDeviceApi, unregisterDeviceApi } from '@/features/system/api';
import { normalizeNotificationType } from '@/features/system/notificationMapper';
import type { BackendNotificationType } from '@/features/system/types';

const PUSH_DEVICE_STORAGE_KEY = '@kallo/push-device-v1';
const APP_VERSION = '1.0.0';

export type PushPermissionState = 'granted' | 'denied' | 'undetermined' | 'unavailable';

export type CachedPushDevice = {
  deviceId: string;
  token: string;
  userId: string;
  locale: string;
  appVersion: string;
};

export type PushNotificationPayload = {
  type: BackendNotificationType;
  notificationId: string | null;
  data: Record<string, unknown>;
};

let notificationHandlerConfigured = false;
let channelsConfigured = false;

export function configureForegroundNotificationHandler(): void {
  if (Platform.OS !== 'android' || notificationHandlerConfigured) return;
  notificationHandlerConfigured = true;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
  } catch {
    // Ignore on unsupported runtimes
  }
}

export async function ensureAndroidNotificationChannels(): Promise<void> {
  if (Platform.OS !== 'android' || channelsConfigured) return;
  channelsConfigured = true;
  try {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Thông báo chung',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#8B57E8',
      sound: 'default',
    });
    await Notifications.setNotificationChannelAsync('reminders', {
      name: 'Nhắc nhở thông minh',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 200, 150, 200],
      lightColor: '#8B57E8',
      sound: 'default',
    });
    await Notifications.setNotificationChannelAsync('alerts', {
      name: 'Cảnh báo sức khỏe',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 300, 200, 300],
      lightColor: '#EF4444',
      sound: 'default',
    });
  } catch {
    channelsConfigured = false;
  }
}

export async function getPushPermissionStatus(): Promise<PushPermissionState> {
  if (Platform.OS !== 'android') return 'unavailable';
  try {
    const perms = await Notifications.getPermissionsAsync();
    if (perms.granted || perms.status === 'granted') return 'granted';
    if (perms.status === 'denied') return 'denied';
    return 'undetermined';
  } catch {
    return 'unavailable';
  }
}

export async function requestPushPermission(): Promise<PushPermissionState> {
  if (Platform.OS !== 'android') return 'unavailable';
  try {
    await ensureAndroidNotificationChannels();
    const current = await Notifications.getPermissionsAsync();
    if (current.granted || current.status === 'granted') return 'granted';
    const asked = await Notifications.requestPermissionsAsync();
    if (asked.granted || asked.status === 'granted') return 'granted';
    return asked.status === 'denied' ? 'denied' : 'undetermined';
  } catch {
    return 'unavailable';
  }
}

export async function getAndroidFcmToken(): Promise<string | null> {
  if (Platform.OS !== 'android') return null;
  try {
    const result = await Notifications.getDevicePushTokenAsync();
    if (result && typeof result.data === 'string' && result.data.trim().length > 0) {
      return result.data.trim();
    }
    return null;
  } catch {
    return null;
  }
}

async function readCachedDevice(): Promise<CachedPushDevice | null> {
  try {
    const raw = await AsyncStorage.getItem(PUSH_DEVICE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedPushDevice>;
    if (parsed?.deviceId && parsed?.token && parsed?.userId) {
      return {
        deviceId: parsed.deviceId,
        token: parsed.token,
        userId: parsed.userId,
        locale: parsed.locale ?? 'vi',
        appVersion: parsed.appVersion ?? APP_VERSION,
      };
    }
    return null;
  } catch {
    return null;
  }
}

async function writeCachedDevice(device: CachedPushDevice): Promise<void> {
  await AsyncStorage.setItem(PUSH_DEVICE_STORAGE_KEY, JSON.stringify(device)).catch(() => undefined);
}

async function registerTokenWithBackend(
  userId: string,
  token: string,
  locale: string
): Promise<CachedPushDevice | null> {
  const normalizedLocale = locale === 'en' ? 'en' : 'vi';
  const cached = await readCachedDevice();
  if (
    cached &&
    cached.userId === userId &&
    cached.token === token &&
    cached.locale === normalizedLocale &&
    cached.appVersion === APP_VERSION
  ) {
    return cached;
  }

  const response = await registerDeviceApi({
    token,
    platform: 'ANDROID',
    locale: normalizedLocale,
    appVersion: APP_VERSION,
  });

  if (!response?.id) return null;

  const next: CachedPushDevice = {
    deviceId: response.id,
    token,
    userId,
    locale: normalizedLocale,
    appVersion: APP_VERSION,
  };
  await writeCachedDevice(next);
  return next;
}

export async function syncAndroidDeviceToken(
  userId: string,
  locale = 'vi',
  options?: { requestPermission?: boolean }
): Promise<{ status: PushPermissionState; registered: boolean }> {
  if (Platform.OS !== 'android' || IS_DEMO_MODE || !userId) {
    return { status: Platform.OS === 'android' ? 'undetermined' : 'unavailable', registered: false };
  }

  configureForegroundNotificationHandler();
  await ensureAndroidNotificationChannels();

  const status = options?.requestPermission
    ? await requestPushPermission()
    : await getPushPermissionStatus();

  if (status !== 'granted') {
    return { status, registered: false };
  }

  const token = await getAndroidFcmToken();
  if (!token) {
    return { status, registered: false };
  }

  try {
    const device = await registerTokenWithBackend(userId, token, locale);
    return { status, registered: Boolean(device) };
  } catch {
    return { status, registered: false };
  }
}

export function subscribePushTokenRefresh(
  userId: string,
  locale = 'vi'
): () => void {
  if (Platform.OS !== 'android' || IS_DEMO_MODE || !userId) {
    return () => undefined;
  }

  try {
    const subscription = Notifications.addPushTokenListener((nextToken) => {
      if (typeof nextToken?.data === 'string' && nextToken.data.trim().length > 0) {
        void registerTokenWithBackend(userId, nextToken.data.trim(), locale).catch(() => undefined);
      }
    });
    return () => {
      subscription.remove();
    };
  } catch {
    return () => undefined;
  }
}

export async function unregisterCurrentDevice(): Promise<void> {
  if (IS_DEMO_MODE) {
    await AsyncStorage.removeItem(PUSH_DEVICE_STORAGE_KEY).catch(() => undefined);
    return;
  }

  const cached = await readCachedDevice();
  await AsyncStorage.removeItem(PUSH_DEVICE_STORAGE_KEY).catch(() => undefined);
  if (!cached?.deviceId) return;

  try {
    await Promise.race([
      unregisterDeviceApi(cached.deviceId),
      new Promise<void>((resolve) => setTimeout(resolve, 2500)),
    ]);
  } catch {
    // Best-effort unregister on sign out
  }
}

export function extractPushPayload(
  response: Notifications.NotificationResponse | null | undefined
): PushNotificationPayload | null {
  if (!response) return null;
  const rawData = response.notification?.request?.content?.data;
  const dataObj =
    rawData && typeof rawData === 'object' ? (rawData as Record<string, unknown>) : {};
  const type = normalizeNotificationType(
    typeof dataObj.type === 'string' ? dataObj.type : undefined
  );
  const notificationId =
    typeof dataObj.notificationId === 'string' && dataObj.notificationId.trim()
      ? dataObj.notificationId.trim()
      : null;

  return {
    type,
    notificationId,
    data: dataObj,
  };
}

export function getLastNotificationResponseSafe(): Notifications.NotificationResponse | null {
  if (Platform.OS !== 'android') return null;
  try {
    return Notifications.getLastNotificationResponse();
  } catch {
    return null;
  }
}

export function clearLastNotificationResponseSafe(): void {
  if (Platform.OS !== 'android') return;
  try {
    Notifications.clearLastNotificationResponse();
  } catch {
    // Ignore
  }
}

export function subscribeToNotificationResponses(
  handler: (payload: PushNotificationPayload) => void
): () => void {
  if (Platform.OS !== 'android') return () => undefined;
  try {
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const payload = extractPushPayload(response);
      if (payload) {
        handler(payload);
      }
    });
    return () => {
      sub.remove();
    };
  } catch {
    return () => undefined;
  }
}

export function subscribeToForegroundNotifications(
  handler: () => void
): () => void {
  if (Platform.OS !== 'android') return () => undefined;
  try {
    const sub = Notifications.addNotificationReceivedListener(() => {
      handler();
    });
    return () => {
      sub.remove();
    };
  } catch {
    return () => undefined;
  }
}
