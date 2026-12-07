import { api } from '@/services/api/client';
import { getApiErrorMessage, unwrapApiResponse, type ApiResponse } from '@/services/api/apiUtils';
import type {
  DeviceApiResponse,
  NotificationPageApiResponse,
  NotificationSettings,
  RegisterDevicePayload,
  UpdateNotificationSettingsPayload,
} from './types';

const TIME_24H_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

function toMinutesOfDay(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function validateNotificationSettings(settings: NotificationSettings): string | null {
  if (!TIME_24H_REGEX.test(settings.waterStartTime)) {
    return 'Giờ bắt đầu nhắc uống nước phải có định dạng HH:mm.';
  }
  if (!TIME_24H_REGEX.test(settings.waterEndTime)) {
    return 'Giờ kết thúc nhắc uống nước phải có định dạng HH:mm.';
  }
  if (toMinutesOfDay(settings.waterEndTime) <= toMinutesOfDay(settings.waterStartTime)) {
    return 'Giờ kết thúc nhắc uống nước phải lớn hơn giờ bắt đầu.';
  }
  if (
    !Number.isInteger(settings.waterIntervalMinutes) ||
    settings.waterIntervalMinutes < 30 ||
    settings.waterIntervalMinutes > 720
  ) {
    return 'Chu kỳ nhắc uống nước phải nằm trong khoảng 30 đến 720 phút.';
  }

  for (const [label, value] of [
    ['bữa sáng', settings.mealBreakfastTime],
    ['bữa trưa', settings.mealLunchTime],
    ['bữa tối', settings.mealDinnerTime],
  ] as const) {
    if (value !== null && value !== '' && !TIME_24H_REGEX.test(value)) {
      return `Giờ nhắc ${label} phải có định dạng HH:mm.`;
    }
  }

  if (
    !Number.isInteger(settings.calorieAlertThresholdPct) ||
    settings.calorieAlertThresholdPct < 100 ||
    settings.calorieAlertThresholdPct > 200
  ) {
    return 'Ngưỡng cảnh báo calo phải nằm trong khoảng 100% đến 200%.';
  }

  if (!TIME_24H_REGEX.test(settings.dndStartTime) || !TIME_24H_REGEX.test(settings.dndEndTime)) {
    return 'Khung giờ Không làm phiền phải có định dạng HH:mm.';
  }
  if (settings.dndStartTime === settings.dndEndTime) {
    return 'Giờ bắt đầu và kết thúc Không làm phiền không được trùng nhau.';
  }

  return null;
}

export function toUpdateNotificationSettingsPayload(
  settings: NotificationSettings
): UpdateNotificationSettingsPayload {
  return {
    language: settings.language === 'en' ? 'en' : 'vi',
    pushEnabled: Boolean(settings.pushEnabled),
    waterReminderEnabled: Boolean(settings.waterReminderEnabled),
    waterStartTime: settings.waterStartTime,
    waterEndTime: settings.waterEndTime,
    waterIntervalMinutes: Math.round(settings.waterIntervalMinutes),
    mealReminderEnabled: Boolean(settings.mealReminderEnabled),
    mealBreakfastTime: settings.mealBreakfastTime || null,
    mealLunchTime: settings.mealLunchTime || null,
    mealDinnerTime: settings.mealDinnerTime || null,
    calorieAlertEnabled: Boolean(settings.calorieAlertEnabled),
    calorieAlertThresholdPct: Math.round(settings.calorieAlertThresholdPct),
    socialEnabled: Boolean(settings.socialEnabled),
    chatReplyEnabled: Boolean(settings.chatReplyEnabled),
    dndEnabled: Boolean(settings.dndEnabled),
    dndStartTime: settings.dndStartTime,
    dndEndTime: settings.dndEndTime,
  };
}

export async function getNotificationsApi(params?: {
  cursor?: string | null;
  limit?: number;
  unreadOnly?: boolean;
}): Promise<NotificationPageApiResponse> {
  const response = await api.get<ApiResponse<NotificationPageApiResponse>>('/notifications', {
    params: {
      cursor: params?.cursor || undefined,
      limit: params?.limit ?? 20,
      unreadOnly: params?.unreadOnly ?? false,
    },
  });
  return unwrapApiResponse<NotificationPageApiResponse>(response);
}

export async function getUnreadCountApi(): Promise<number> {
  const response = await api.get<ApiResponse<{ count: number }>>('/notifications/unread-count');
  const data = unwrapApiResponse<{ count: number }>(response);
  return typeof data?.count === 'number' ? data.count : 0;
}

export async function markNotificationReadApi(id: string): Promise<void> {
  await api.put(`/notifications/${encodeURIComponent(id)}/read`);
}

export async function markAllNotificationsReadApi(): Promise<void> {
  await api.put('/notifications/read-all');
}

export async function deleteNotificationApi(id: string): Promise<void> {
  await api.delete(`/notifications/${encodeURIComponent(id)}`);
}

export async function getNotificationSettingsApi(): Promise<NotificationSettings> {
  const response = await api.get<ApiResponse<NotificationSettings>>('/notification-settings');
  return unwrapApiResponse<NotificationSettings>(response);
}

export async function updateNotificationSettingsApi(
  payload: UpdateNotificationSettingsPayload
): Promise<NotificationSettings> {
  const response = await api.put<ApiResponse<NotificationSettings>>(
    '/notification-settings',
    payload
  );
  return unwrapApiResponse<NotificationSettings>(response);
}

export async function registerDeviceApi(
  payload: RegisterDevicePayload
): Promise<DeviceApiResponse> {
  const response = await api.post<ApiResponse<DeviceApiResponse>>('/devices', payload);
  return unwrapApiResponse<DeviceApiResponse>(response);
}

export async function unregisterDeviceApi(deviceId: string): Promise<void> {
  await api.delete(`/devices/${encodeURIComponent(deviceId)}`);
}

export async function sendTestPushApi(): Promise<void> {
  await api.post('/devices/test-push');
}

export function getSystemApiErrorMessage(error: unknown, fallback?: string): string {
  return getApiErrorMessage(error, fallback);
}
