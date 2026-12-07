import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { IS_DEMO_MODE } from '@/features/auth/localAccount';
import {
  getSystemApiErrorMessage,
  registerDeviceApi,
  unregisterDeviceApi,
} from '@/features/system/api';
import { normalizeNotificationType } from '@/features/system/notificationMapper';
import type { BackendNotificationType } from '@/features/system/types';

const PUSH_DEVICE_STORAGE_KEY = '@kallo/push-device-v1';
const PUSH_AUTO_PROMPTED_KEY = '@kallo/push-auto-prompted-v1';
const APP_VERSION = '1.0.0';

export type PushPermissionState = 'granted' | 'denied' | 'undetermined' | 'unavailable';

export type PushDiagnosticState = {
  permissionStatus: PushPermissionState;
  tokenPreview: string | null;
  deviceId: string | null;
  registered: boolean;
  lastError: string | null;
};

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

export function formatTokenPreview(token?: string | null): string | null {
  if (!token) return null;
  const trimmed = token.trim();
  if (!trimmed) return null;
  if (trimmed.length <= 14) return trimmed;
  return `${trimmed.slice(0, 8)}...${trimmed.slice(-6)}`;
}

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
  } catch (err) {
    notificationHandlerConfigured = false;
    if (__DEV__) {
      console.warn('[PushService] setNotificationHandler failed:', err);
    }
  }
}

// Configure foreground banner handling immediately when loaded on Android
configureForegroundNotificationHandler();

export async function ensureAndroidNotificationChannels(): Promise<void> {
  if (Platform.OS !== 'android' || channelsConfigured) return;
  channelsConfigured = true;
  try {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Thông báo chung',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#8B57E8',
    });
    await Notifications.setNotificationChannelAsync('reminders', {
      name: 'Nhắc nhở thông minh',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 200, 150, 200],
      lightColor: '#8B57E8',
    });
    await Notifications.setNotificationChannelAsync('alerts', {
      name: 'Cảnh báo sức khỏe',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 300, 200, 300],
      lightColor: '#EF4444',
    });
  } catch (err) {
    channelsConfigured = false;
    if (__DEV__) {
      console.warn('[PushService] ensureAndroidNotificationChannels failed:', err);
    }
  }
}

function mapPermissionResponse(
  perms: Notifications.NotificationPermissionsStatus
): PushPermissionState {
  if (perms.granted || perms.status === 'granted') return 'granted';
  if (perms.canAskAgain !== false) return 'undetermined';
  return 'denied';
}

export async function getPushPermissionStatus(): Promise<PushPermissionState> {
  if (Platform.OS !== 'android') return 'unavailable';
  try {
    const perms = await Notifications.getPermissionsAsync();
    return mapPermissionResponse(perms);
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
    return mapPermissionResponse(asked);
  } catch {
    return 'unavailable';
  }
}

async function getAndroidFcmTokenDetailed(): Promise<{
  token: string | null;
  error: string | null;
}> {
  if (Platform.OS !== 'android') {
    return { token: null, error: 'Push FCM chỉ hỗ trợ trên Android.' };
  }
  try {
    const result = await Notifications.getDevicePushTokenAsync();
    if (result && typeof result.data === 'string' && result.data.trim().length > 0) {
      return { token: result.data.trim(), error: null };
    }
    return { token: null, error: 'Thiết bị trả về FCM token rỗng.' };
  } catch (err) {
    const msg =
      err instanceof Error && err.message
        ? err.message
        : 'Không thể lấy FCM token từ thiết bị.';
    if (__DEV__) {
      console.warn('[PushService] getDevicePushTokenAsync failed:', err);
    }
    return { token: null, error: msg };
  }
}

export async function getAndroidFcmToken(): Promise<string | null> {
  const res = await getAndroidFcmTokenDetailed();
  return res.token;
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
  await AsyncStorage.setItem(PUSH_DEVICE_STORAGE_KEY, JSON.stringify(device)).catch(
    () => undefined
  );
}

export async function getCachedPushDiagnostic(
  userId?: string | null
): Promise<PushDiagnosticState> {
  const [permissionStatus, cached] = await Promise.all([
    getPushPermissionStatus(),
    readCachedDevice(),
  ]);
  const matchesUser = Boolean(cached && (!userId || cached.userId === userId));
  return {
    permissionStatus,
    tokenPreview: matchesUser ? formatTokenPreview(cached?.token) : null,
    deviceId: matchesUser ? (cached?.deviceId ?? null) : null,
    registered: Boolean(matchesUser && cached?.deviceId),
    lastError: null,
  };
}

async function registerTokenWithBackend(
  userId: string,
  token: string,
  locale: string,
  forceRegister = false
): Promise<CachedPushDevice | null> {
  const normalizedLocale = locale === 'en' ? 'en' : 'vi';
  const cached = await readCachedDevice();
  if (
    !forceRegister &&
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
  options?: {
    requestPermission?: boolean;
    requestIfUndetermined?: boolean;
    forceRegister?: boolean;
  }
): Promise<PushDiagnosticState> {
  if (Platform.OS !== 'android') {
    return {
      permissionStatus: 'unavailable',
      tokenPreview: null,
      deviceId: null,
      registered: false,
      lastError: null,
    };
  }

  if (IS_DEMO_MODE || !userId) {
    const status = await getPushPermissionStatus();
    return {
      permissionStatus: status,
      tokenPreview: null,
      deviceId: null,
      registered: false,
      lastError: null,
    };
  }

  configureForegroundNotificationHandler();
  await ensureAndroidNotificationChannels();

  const requestIfUndetermined = options?.requestIfUndetermined ?? true;
  let status = await getPushPermissionStatus();
  if (options?.requestPermission) {
    status = await requestPushPermission();
  } else if (status === 'undetermined' && requestIfUndetermined) {
    const alreadyAutoPrompted = await AsyncStorage.getItem(PUSH_AUTO_PROMPTED_KEY).catch(
      () => null
    );
    if (!alreadyAutoPrompted) {
      await AsyncStorage.setItem(PUSH_AUTO_PROMPTED_KEY, 'true').catch(() => undefined);
      status = await requestPushPermission();
    }
  }

  if (status === 'granted') {
    await AsyncStorage.removeItem(PUSH_AUTO_PROMPTED_KEY).catch(() => undefined);
  }

  if (status !== 'granted') {
    return {
      permissionStatus: status,
      tokenPreview: null,
      deviceId: null,
      registered: false,
      lastError:
        status === 'denied'
          ? 'Quyền thông báo Android đang bị từ chối.'
          : 'Chưa cấp quyền thông báo trên thiết bị Android.',
    };
  }

  const { token, error: tokenError } = await getAndroidFcmTokenDetailed();
  if (!token) {
    return {
      permissionStatus: status,
      tokenPreview: null,
      deviceId: null,
      registered: false,
      lastError: tokenError ?? 'Không thể lấy FCM token từ thiết bị.',
    };
  }

  const tokenPreview = formatTokenPreview(token);
  try {
    const device = await registerTokenWithBackend(
      userId,
      token,
      locale,
      Boolean(options?.forceRegister)
    );
    return {
      permissionStatus: status,
      tokenPreview,
      deviceId: device?.deviceId ?? null,
      registered: Boolean(device?.deviceId),
      lastError: device?.deviceId ? null : 'Máy chủ không trả về mã thiết bị.',
    };
  } catch (err) {
    const msg = getSystemApiErrorMessage(
      err,
      'Không thể đăng ký thiết bị với máy chủ.'
    );
    if (__DEV__) {
      console.warn('[PushService] registerDeviceApi failed:', msg, err);
    }
    return {
      permissionStatus: status,
      tokenPreview,
      deviceId: null,
      registered: false,
      lastError: msg,
    };
  }
}

export function subscribePushTokenRefresh(
  userId: string,
  locale = 'vi',
  onTokenSynced?: (diag: PushDiagnosticState) => void
): () => void {
  if (Platform.OS !== 'android' || IS_DEMO_MODE || !userId) {
    return () => undefined;
  }

  try {
    const subscription = Notifications.addPushTokenListener((nextToken) => {
      if (typeof nextToken?.data === 'string' && nextToken.data.trim().length > 0) {
        const cleanToken = nextToken.data.trim();
        void registerTokenWithBackend(userId, cleanToken, locale, true)
          .then((device) => {
            onTokenSynced?.({
              permissionStatus: 'granted',
              tokenPreview: formatTokenPreview(cleanToken),
              deviceId: device?.deviceId ?? null,
              registered: Boolean(device?.deviceId),
              lastError: device?.deviceId ? null : 'Máy chủ không trả về mã thiết bị.',
            });
          })
          .catch((err) => {
            onTokenSynced?.({
              permissionStatus: 'granted',
              tokenPreview: formatTokenPreview(cleanToken),
              deviceId: null,
              registered: false,
              lastError: getSystemApiErrorMessage(
                err,
                'Không thể làm mới đăng ký thiết bị.'
              ),
            });
          });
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
