export type BackendNotificationType =
  | 'WATER_REMINDER'
  | 'MEAL_REMINDER'
  | 'CALORIE_OVER'
  | 'BADGE_EARNED'
  | 'FRIEND_REQUEST'
  | 'FRIEND_OVERTAKE'
  | 'CHAT_REPLY'
  | 'FOOD_SUBMISSION_APPROVED'
  | 'FOOD_SUBMISSION_REJECTED'
  | 'SYSTEM';

export type NotificationDomainCategory = 'NUTRITION' | 'SOCIAL' | 'SYSTEM';

export type NotificationCategory = 'ALL' | 'UNREAD' | NotificationDomainCategory;

export type NotificationApiItem = {
  id: string;
  type: BackendNotificationType;
  title: string;
  body: string;
  data: Record<string, unknown> | null;
  read: boolean;
  createdAt: string;
};

export type NotificationPageApiResponse = {
  items: NotificationApiItem[];
  nextCursor: string | null;
  unreadCount: number;
};

export type AppNotification = {
  id: string;
  type: BackendNotificationType;
  title: string;
  body: string;
  message: string;
  data: Record<string, unknown>;
  category: NotificationDomainCategory;
  createdAt: string;
  timestamp: string;
  read: boolean;
  isRead: boolean;
};

export type NotificationLanguage = 'vi' | 'en';

export type NotificationSettings = {
  language: NotificationLanguage;
  pushEnabled: boolean;
  waterReminderEnabled: boolean;
  waterStartTime: string;
  waterEndTime: string;
  waterIntervalMinutes: number;
  mealReminderEnabled: boolean;
  mealBreakfastTime: string | null;
  mealLunchTime: string | null;
  mealDinnerTime: string | null;
  calorieAlertEnabled: boolean;
  calorieAlertThresholdPct: number;
  socialEnabled: boolean;
  chatReplyEnabled: boolean;
  dndEnabled: boolean;
  dndStartTime: string;
  dndEndTime: string;
};

export type UpdateNotificationSettingsPayload = {
  language: NotificationLanguage;
  pushEnabled: boolean;
  waterReminderEnabled: boolean;
  waterStartTime: string;
  waterEndTime: string;
  waterIntervalMinutes: number;
  mealReminderEnabled: boolean;
  mealBreakfastTime: string | null;
  mealLunchTime: string | null;
  mealDinnerTime: string | null;
  calorieAlertEnabled: boolean;
  calorieAlertThresholdPct: number;
  socialEnabled: boolean;
  chatReplyEnabled: boolean;
  dndEnabled: boolean;
  dndStartTime: string;
  dndEndTime: string;
};

export type DevicePlatform = 'ANDROID' | 'IOS';

export type RegisterDevicePayload = {
  token: string;
  platform: DevicePlatform;
  locale?: string;
  appVersion?: string;
};

export type DeviceApiResponse = {
  id: string;
};
