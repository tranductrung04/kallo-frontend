import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AuthContext } from '@/features/auth/AuthProvider';
import { IS_DEMO_MODE } from '@/features/auth/localAccount';
import {
  getCachedPushDiagnostic,
  getPushPermissionStatus,
  subscribePushTokenRefresh,
  subscribeToForegroundNotifications,
  syncAndroidDeviceToken,
  type PushDiagnosticState,
  type PushPermissionState,
} from '@/services/notifications';
import { parseRealtimeMessage, RealtimeContext } from '@/services/realtime';
import { getUserScopedStorageKey } from '@/services/storage/userStorage';
import {
  deleteNotificationApi,
  getNotificationsApi,
  getNotificationSettingsApi,
  getSystemApiErrorMessage,
  getUnreadCountApi,
  markAllNotificationsReadApi,
  markNotificationReadApi,
  sendTestPushApi,
  toUpdateNotificationSettingsPayload,
  updateNotificationSettingsApi,
  validateNotificationSettings,
} from './api';
import { formatNotificationTimestamp, mapApiNotification } from './notificationMapper';
import type { AppNotification, NotificationSettings } from './types';

const NOTIFICATIONS_CACHE_PREFIX = IS_DEMO_MODE
  ? '@kallo/notifications-demo-v2'
  : '@kallo/notifications-v2';
const SETTINGS_CACHE_PREFIX = IS_DEMO_MODE
  ? '@kallo/notification-settings-demo-v2'
  : '@kallo/notification-settings-v2';

export const INITIAL_NOTIFICATIONS: AppNotification[] = [
  {
    id: 'notif-1',
    type: 'WATER_REMINDER',
    title: 'Nhắc nhở uống nước',
    body: 'Đã đến giờ nạp thêm một ly nước 250ml để thanh lọc cơ thể và duy trì năng lượng!',
    message: 'Đã đến giờ nạp thêm một ly nước 250ml để thanh lọc cơ thể và duy trì năng lượng!',
    data: {},
    category: 'NUTRITION',
    createdAt: new Date(Date.now() - 10 * 60_000).toISOString(),
    timestamp: '10 phút trước',
    read: false,
    isRead: false,
  },
  {
    id: 'notif-2',
    type: 'CALORIE_OVER',
    title: 'Cảnh báo Calo mục tiêu',
    body: 'Bạn đã nạp vượt 100% mức calo mục tiêu hôm nay. Hãy ưu tiên rau củ và cân bằng vận động nhé!',
    message: 'Bạn đã nạp vượt 100% mức calo mục tiêu hôm nay. Hãy ưu tiên rau củ và cân bằng vận động nhé!',
    data: {},
    category: 'NUTRITION',
    createdAt: new Date(Date.now() - 2 * 3_600_000).toISOString(),
    timestamp: '2 giờ trước',
    read: false,
    isRead: false,
  },
  {
    id: 'notif-3',
    type: 'BADGE_EARNED',
    title: 'Chuỗi Streak ấn tượng',
    body: 'Chúc mừng bạn đã duy trì chuỗi 7 ngày sống khỏe cùng Kallo! Nhận ngay huy hiệu mới.',
    message: 'Chúc mừng bạn đã duy trì chuỗi 7 ngày sống khỏe cùng Kallo! Nhận ngay huy hiệu mới.',
    data: {},
    category: 'SOCIAL',
    createdAt: new Date(Date.now() - 24 * 3_600_000).toISOString(),
    timestamp: 'Hôm qua',
    read: true,
    isRead: true,
  },
  {
    id: 'notif-4',
    type: 'SYSTEM',
    title: 'Chào mừng đến với Kallo',
    body: 'Hãy thiết lập nhắc nhở thông minh để Kallo đồng hành cùng mục tiêu sức khỏe của bạn mỗi ngày.',
    message: 'Hãy thiết lập nhắc nhở thông minh để Kallo đồng hành cùng mục tiêu sức khỏe của bạn mỗi ngày.',
    data: {},
    category: 'SYSTEM',
    createdAt: new Date(Date.now() - 25 * 3_600_000).toISOString(),
    timestamp: 'Hôm qua',
    read: true,
    isRead: true,
  },
];

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  language: 'vi',
  pushEnabled: true,
  waterReminderEnabled: true,
  waterStartTime: '10:00',
  waterEndTime: '18:00',
  waterIntervalMinutes: 240,
  mealReminderEnabled: true,
  mealBreakfastTime: '08:30',
  mealLunchTime: '12:30',
  mealDinnerTime: '19:30',
  calorieAlertEnabled: true,
  calorieAlertThresholdPct: 100,
  socialEnabled: true,
  chatReplyEnabled: true,
  dndEnabled: false,
  dndStartTime: '22:00',
  dndEndTime: '07:00',
};

export type ActionResult = {
  success: boolean;
  message?: string;
};

export type SystemContextValue = {
  notifications: AppNotification[];
  unreadCount: number;
  unreadOnly: boolean;
  setUnreadOnly: (value: boolean) => void;
  hasMore: boolean;
  isLoading: boolean;
  isRefreshing: boolean;
  isLoadingMore: boolean;
  notificationsError: string | null;
  notificationSettings: NotificationSettings;
  isSettingsLoading: boolean;
  isSettingsSaving: boolean;
  pushPermissionStatus: PushPermissionState;
  pushDiagnostic: PushDiagnosticState;
  refreshNotifications: (options?: {
    silent?: boolean;
    unreadOnly?: boolean;
  }) => Promise<void>;
  loadMoreNotifications: () => Promise<void>;
  refreshUnreadCount: () => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<ActionResult>;
  deleteNotification: (id: string) => Promise<ActionResult>;
  clearAllNotifications: () => void;
  refreshNotificationSettings: () => Promise<void>;
  updateNotificationSettings: (
    changes: Partial<NotificationSettings>
  ) => Promise<ActionResult>;
  requestPushPermissionAndRegister: () => Promise<{
    status: PushPermissionState;
    registered: boolean;
  }>;
  resyncDevicePushToken: () => Promise<PushDiagnosticState>;
  sendTestPush: () => Promise<ActionResult>;
};

export const SystemContext = createContext<SystemContextValue | null>(null);

function mergeNotificationsById(
  existing: AppNotification[],
  incoming: AppNotification[]
): AppNotification[] {
  const seen = new Set(existing.map((n) => n.id));
  const merged = [...existing];
  for (const item of incoming) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      merged.push(item);
    }
  }
  return merged;
}

function normalizeServerSettings(
  raw?: Partial<NotificationSettings> | null
): NotificationSettings {
  if (!raw) return DEFAULT_NOTIFICATION_SETTINGS;
  return {
    language: raw.language === 'en' ? 'en' : 'vi',
    pushEnabled: raw.pushEnabled ?? DEFAULT_NOTIFICATION_SETTINGS.pushEnabled,
    waterReminderEnabled:
      raw.waterReminderEnabled ?? DEFAULT_NOTIFICATION_SETTINGS.waterReminderEnabled,
    waterStartTime: raw.waterStartTime || DEFAULT_NOTIFICATION_SETTINGS.waterStartTime,
    waterEndTime: raw.waterEndTime || DEFAULT_NOTIFICATION_SETTINGS.waterEndTime,
    waterIntervalMinutes:
      typeof raw.waterIntervalMinutes === 'number'
        ? raw.waterIntervalMinutes
        : DEFAULT_NOTIFICATION_SETTINGS.waterIntervalMinutes,
    mealReminderEnabled:
      raw.mealReminderEnabled ?? DEFAULT_NOTIFICATION_SETTINGS.mealReminderEnabled,
    mealBreakfastTime:
      raw.mealBreakfastTime !== undefined
        ? raw.mealBreakfastTime
        : DEFAULT_NOTIFICATION_SETTINGS.mealBreakfastTime,
    mealLunchTime:
      raw.mealLunchTime !== undefined
        ? raw.mealLunchTime
        : DEFAULT_NOTIFICATION_SETTINGS.mealLunchTime,
    mealDinnerTime:
      raw.mealDinnerTime !== undefined
        ? raw.mealDinnerTime
        : DEFAULT_NOTIFICATION_SETTINGS.mealDinnerTime,
    calorieAlertEnabled:
      raw.calorieAlertEnabled ?? DEFAULT_NOTIFICATION_SETTINGS.calorieAlertEnabled,
    calorieAlertThresholdPct:
      typeof raw.calorieAlertThresholdPct === 'number'
        ? raw.calorieAlertThresholdPct
        : DEFAULT_NOTIFICATION_SETTINGS.calorieAlertThresholdPct,
    socialEnabled: raw.socialEnabled ?? DEFAULT_NOTIFICATION_SETTINGS.socialEnabled,
    chatReplyEnabled:
      raw.chatReplyEnabled ?? DEFAULT_NOTIFICATION_SETTINGS.chatReplyEnabled,
    dndEnabled: raw.dndEnabled ?? DEFAULT_NOTIFICATION_SETTINGS.dndEnabled,
    dndStartTime: raw.dndStartTime || DEFAULT_NOTIFICATION_SETTINGS.dndStartTime,
    dndEndTime: raw.dndEndTime || DEFAULT_NOTIFICATION_SETTINGS.dndEndTime,
  };
}

export function SystemProvider({ children }: React.PropsWithChildren) {
  const auth = useContext(AuthContext);
  const realtime = useContext(RealtimeContext);
  const activeUserId = auth?.status === 'signedIn' ? (auth.user?.id ?? null) : null;
  const isBackendSignedIn =
    !IS_DEMO_MODE &&
    auth?.status === 'signedIn' &&
    Boolean(activeUserId) &&
    auth.user?.emailVerified !== false;

  const notificationsCacheKey = IS_DEMO_MODE
    ? NOTIFICATIONS_CACHE_PREFIX
    : getUserScopedStorageKey(NOTIFICATIONS_CACHE_PREFIX, activeUserId);
  const settingsCacheKey = IS_DEMO_MODE
    ? SETTINGS_CACHE_PREFIX
    : getUserScopedStorageKey(SETTINGS_CACHE_PREFIX, activeUserId);

  const [notifications, setNotifications] = useState<AppNotification[]>(
    IS_DEMO_MODE ? INITIAL_NOTIFICATIONS : []
  );
  const [unreadCount, setUnreadCount] = useState<number>(
    IS_DEMO_MODE ? INITIAL_NOTIFICATIONS.filter((n) => !n.read).length : 0
  );
  const [unreadOnly, setUnreadOnlyState] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [notificationsError, setNotificationsError] = useState<string | null>(null);

  const [notificationSettings, setNotificationSettings] = useState<NotificationSettings>(
    DEFAULT_NOTIFICATION_SETTINGS
  );
  const [isSettingsLoading, setIsSettingsLoading] = useState(false);
  const [isSettingsSaving, setIsSettingsSaving] = useState(false);
  const [pushPermissionStatus, setPushPermissionStatus] = useState<PushPermissionState>(
    Platform.OS === 'android' ? 'undetermined' : 'unavailable'
  );
  const [pushDiagnostic, setPushDiagnostic] = useState<PushDiagnosticState>({
    permissionStatus: Platform.OS === 'android' ? 'undetermined' : 'unavailable',
    tokenPreview: null,
    deviceId: null,
    registered: false,
    lastError: null,
  });

  const notificationsRef = useRef<AppNotification[]>(notifications);
  notificationsRef.current = notifications;
  const unreadCountRef = useRef<number>(unreadCount);
  unreadCountRef.current = unreadCount;
  const unreadOnlyRef = useRef<boolean>(unreadOnly);
  unreadOnlyRef.current = unreadOnly;
  const settingsRef = useRef<NotificationSettings>(notificationSettings);
  settingsRef.current = notificationSettings;
  const nextCursorRef = useRef<string | null>(nextCursor);
  nextCursorRef.current = nextCursor;
  const isLoadingMoreRef = useRef<boolean>(false);

  // Hydrate cache per user
  useEffect(() => {
    if (!IS_DEMO_MODE && auth?.status === 'signedOut') {
      setNotifications([]);
      setUnreadCount(0);
      setNextCursor(null);
      setNotificationsError(null);
      setNotificationSettings(DEFAULT_NOTIFICATION_SETTINGS);
      return;
    }

    let cancelled = false;
    if (notificationsCacheKey) {
      void AsyncStorage.getItem(notificationsCacheKey).then((raw) => {
        if (cancelled || !raw) return;
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            const hydrated = parsed.map((item: AppNotification) => ({
              ...item,
              timestamp: item.createdAt
                ? formatNotificationTimestamp(item.createdAt)
                : item.timestamp,
            }));
            setNotifications(hydrated);
            if (IS_DEMO_MODE) {
              setUnreadCount(hydrated.filter((n) => !n.read).length);
            }
          }
        } catch {
          // Ignore cache parse error
        }
      });
    }

    if (settingsCacheKey) {
      void AsyncStorage.getItem(settingsCacheKey).then((raw) => {
        if (cancelled || !raw) return;
        try {
          const parsed = JSON.parse(raw) as Partial<NotificationSettings>;
          setNotificationSettings(normalizeServerSettings(parsed));
        } catch {
          // Ignore cache parse error
        }
      });
    }

    return () => {
      cancelled = true;
    };
  }, [auth?.status, notificationsCacheKey, settingsCacheKey]);

  // Persist cache
  useEffect(() => {
    if (!notificationsCacheKey) return;
    void AsyncStorage.setItem(
      notificationsCacheKey,
      JSON.stringify(notifications.slice(0, 50))
    ).catch(() => undefined);
  }, [notifications, notificationsCacheKey]);

  useEffect(() => {
    if (!settingsCacheKey) return;
    void AsyncStorage.setItem(
      settingsCacheKey,
      JSON.stringify(notificationSettings)
    ).catch(() => undefined);
  }, [notificationSettings, settingsCacheKey]);

  const refreshUnreadCount = useCallback(async () => {
    if (!isBackendSignedIn) {
      if (IS_DEMO_MODE) {
        setUnreadCount(notificationsRef.current.filter((n) => !n.read).length);
      }
      return;
    }
    try {
      const count = await getUnreadCountApi();
      setUnreadCount(count);
    } catch {
      // Keep last known count on transient network failure
    }
  }, [isBackendSignedIn]);

  const refreshNotifications = useCallback(
    async (options?: { silent?: boolean; unreadOnly?: boolean }) => {
      if (!isBackendSignedIn) {
        setNotificationsError(null);
        return;
      }

      const targetUnreadOnly = options?.unreadOnly ?? unreadOnlyRef.current;
      const silent = Boolean(options?.silent);
      if (!silent) {
        if (notificationsRef.current.length === 0) {
          setIsLoading(true);
        } else {
          setIsRefreshing(true);
        }
      }

      try {
        const page = await getNotificationsApi({
          limit: 20,
          unreadOnly: targetUnreadOnly,
        });
        const mapped = (page.items ?? []).map(mapApiNotification);
        setNotifications(mapped);
        setNextCursor(page.nextCursor ?? null);
        if (typeof page.unreadCount === 'number') {
          setUnreadCount(page.unreadCount);
        }
        setNotificationsError(null);
      } catch (err) {
        if (!silent) {
          setNotificationsError(
            getSystemApiErrorMessage(err, 'Không thể tải danh sách thông báo.')
          );
        }
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [isBackendSignedIn]
  );

  const loadMoreNotifications = useCallback(async () => {
    if (!isBackendSignedIn) return;
    const cursor = nextCursorRef.current;
    if (!cursor || isLoadingMoreRef.current) return;

    isLoadingMoreRef.current = true;
    setIsLoadingMore(true);
    try {
      const page = await getNotificationsApi({
        cursor,
        limit: 20,
        unreadOnly: unreadOnlyRef.current,
      });
      const mapped = (page.items ?? []).map(mapApiNotification);
      setNotifications((prev) => mergeNotificationsById(prev, mapped));
      setNextCursor(page.nextCursor ?? null);
      if (typeof page.unreadCount === 'number') {
        setUnreadCount(page.unreadCount);
      }
    } catch {
      // Ignore pagination failure; user can scroll again
    } finally {
      isLoadingMoreRef.current = false;
      setIsLoadingMore(false);
    }
  }, [isBackendSignedIn]);

  const setUnreadOnly = useCallback(
    (value: boolean) => {
      setUnreadOnlyState(value);
      unreadOnlyRef.current = value;
      setNextCursor(null);
      if (isBackendSignedIn) {
        void refreshNotifications({ unreadOnly: value });
      }
    },
    [isBackendSignedIn, refreshNotifications]
  );

  const refreshNotificationSettings = useCallback(async () => {
    if (!isBackendSignedIn) return;
    setIsSettingsLoading(true);
    try {
      const serverSettings = await getNotificationSettingsApi();
      setNotificationSettings(normalizeServerSettings(serverSettings));
    } catch {
      // Keep cached/default settings if offline
    } finally {
      setIsSettingsLoading(false);
    }
  }, [isBackendSignedIn]);

  // Initial load + AppState foreground sync
  useEffect(() => {
    if (!isBackendSignedIn) return;
    void refreshNotifications({ silent: false });
    void refreshUnreadCount();
    void refreshNotificationSettings();

    if (Platform.OS === 'web') return;
    let prevState = AppState.currentState;
    const sub = AppState.addEventListener('change', (nextState) => {
      if (prevState !== 'active' && nextState === 'active') {
        void refreshUnreadCount();
        void refreshNotifications({ silent: true });
        if (activeUserId) {
          void syncAndroidDeviceToken(activeUserId, settingsRef.current.language, {
            requestIfUndetermined: false,
          }).then((diag) => {
            setPushPermissionStatus(diag.permissionStatus);
            setPushDiagnostic(diag);
          });
        } else {
          void getPushPermissionStatus().then(setPushPermissionStatus);
        }
      }
      prevState = nextState;
    });
    return () => {
      sub.remove();
    };
  }, [isBackendSignedIn, activeUserId, refreshNotifications, refreshNotificationSettings, refreshUnreadCount]);

  // Subscribe STOMP /user/queue/notifications + reconnect resync
  useEffect(() => {
    if (!realtime || !isBackendSignedIn) return;

    let refreshTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleNotificationRefresh = () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => {
        refreshTimer = null;
        void refreshNotifications({ silent: true });
      }, 300);
    };

    const unsubNotifications = realtime.subscribe('/user/queue/notifications', (frame) => {
      const envelope = parseRealtimeMessage<{ id?: string; unreadCount?: number }>(
        frame.body
      );
      if (!envelope || envelope.type !== 'NOTIFICATION_CREATED') return;
      if (typeof envelope.payload?.unreadCount === 'number') {
        setUnreadCount(envelope.payload.unreadCount);
      } else {
        setUnreadCount((prev) => prev + 1);
      }
      scheduleNotificationRefresh();
    });

    const unsubReconnect = realtime.addReconnectListener(() => {
      void refreshUnreadCount();
      void refreshNotifications({ silent: true });
    });

    const unsubForegroundPush = subscribeToForegroundNotifications(() => {
      void refreshUnreadCount();
      scheduleNotificationRefresh();
    });

    return () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      unsubNotifications();
      unsubReconnect();
      unsubForegroundPush();
    };
  }, [realtime, isBackendSignedIn, refreshNotifications, refreshUnreadCount]);

  // Sync Android FCM device token & permission status when signed in
  useEffect(() => {
    let active = true;
    void getCachedPushDiagnostic(activeUserId).then((diag) => {
      if (active) {
        setPushPermissionStatus(diag.permissionStatus);
        setPushDiagnostic(diag);
      }
    });

    if (!isBackendSignedIn || !activeUserId) {
      return () => {
        active = false;
      };
    }

    void syncAndroidDeviceToken(activeUserId, notificationSettings.language, {
      requestIfUndetermined: true,
    }).then((diag) => {
      if (active) {
        setPushPermissionStatus(diag.permissionStatus);
        setPushDiagnostic(diag);
      }
    });

    const unsubTokenRefresh = subscribePushTokenRefresh(
      activeUserId,
      notificationSettings.language,
      (diag) => {
        if (active) {
          setPushPermissionStatus(diag.permissionStatus);
          setPushDiagnostic(diag);
        }
      }
    );

    return () => {
      active = false;
      unsubTokenRefresh();
    };
  }, [isBackendSignedIn, activeUserId, notificationSettings.language]);

  const markAsRead = useCallback(
    async (id: string) => {
      const target = notificationsRef.current.find((n) => n.id === id);
      if (target?.read) return;

      const prevNotifications = notificationsRef.current;
      const prevUnread = unreadCountRef.current;

      setNotifications((prev) => {
        const updated = prev.map((n) =>
          n.id === id ? { ...n, read: true, isRead: true } : n
        );
        return unreadOnlyRef.current ? updated.filter((n) => !n.read) : updated;
      });
      setUnreadCount((prev) => Math.max(0, prev - 1));

      if (!isBackendSignedIn) return;
      try {
        await markNotificationReadApi(id);
      } catch {
        setNotifications(prevNotifications);
        setUnreadCount(prevUnread);
      }
    },
    [isBackendSignedIn]
  );

  const markAllAsRead = useCallback(async (): Promise<ActionResult> => {
    const prevNotifications = notificationsRef.current;
    const prevUnread = unreadCountRef.current;

    setNotifications((prev) => {
      const updated = prev.map((n) => ({ ...n, read: true, isRead: true }));
      return unreadOnlyRef.current ? [] : updated;
    });
    setUnreadCount(0);

    if (!isBackendSignedIn) return { success: true };

    try {
      await markAllNotificationsReadApi();
      return { success: true };
    } catch (err) {
      setNotifications(prevNotifications);
      setUnreadCount(prevUnread);
      return {
        success: false,
        message: getSystemApiErrorMessage(err, 'Không thể đánh dấu tất cả là đã đọc.'),
      };
    }
  }, [isBackendSignedIn]);

  const deleteNotification = useCallback(
    async (id: string): Promise<ActionResult> => {
      const prevNotifications = notificationsRef.current;
      const prevUnread = unreadCountRef.current;
      const removed = prevNotifications.find((n) => n.id === id);

      setNotifications((prev) => prev.filter((n) => n.id !== id));
      if (removed && !removed.read) {
        setUnreadCount((prev) => Math.max(0, prev - 1));
      }

      if (!isBackendSignedIn) return { success: true };

      try {
        await deleteNotificationApi(id);
        return { success: true };
      } catch (err) {
        setNotifications(prevNotifications);
        setUnreadCount(prevUnread);
        return {
          success: false,
          message: getSystemApiErrorMessage(err, 'Không thể xóa thông báo.'),
        };
      }
    },
    [isBackendSignedIn]
  );

  const clearAllNotifications = useCallback(() => {
    if (!IS_DEMO_MODE) return;
    setNotifications([]);
    setUnreadCount(0);
  }, []);

  const updateNotificationSettings = useCallback(
    async (changes: Partial<NotificationSettings>): Promise<ActionResult> => {
      const previous = settingsRef.current;
      const candidate = normalizeServerSettings({ ...previous, ...changes });

      const validationError = validateNotificationSettings(candidate);
      if (validationError) {
        return { success: false, message: validationError };
      }

      setNotificationSettings(candidate);
      if (!isBackendSignedIn) {
        return { success: true };
      }

      setIsSettingsSaving(true);
      try {
        const saved = await updateNotificationSettingsApi(
          toUpdateNotificationSettingsPayload(candidate)
        );
        setNotificationSettings(normalizeServerSettings(saved));
        return { success: true };
      } catch (err) {
        setNotificationSettings(previous);
        return {
          success: false,
          message: getSystemApiErrorMessage(
            err,
            'Không thể lưu cài đặt thông báo.'
          ),
        };
      } finally {
        setIsSettingsSaving(false);
      }
    },
    [isBackendSignedIn]
  );

  const resyncDevicePushToken = useCallback(async (): Promise<PushDiagnosticState> => {
    if (!activeUserId) {
      const status = await getPushPermissionStatus();
      const emptyDiag: PushDiagnosticState = {
        permissionStatus: status,
        tokenPreview: null,
        deviceId: null,
        registered: false,
        lastError: 'Chưa đăng nhập tài khoản.',
      };
      setPushPermissionStatus(status);
      setPushDiagnostic(emptyDiag);
      return emptyDiag;
    }
    const diag = await syncAndroidDeviceToken(
      activeUserId,
      settingsRef.current.language,
      { requestPermission: true, forceRegister: true }
    );
    setPushPermissionStatus(diag.permissionStatus);
    setPushDiagnostic(diag);
    return diag;
  }, [activeUserId]);

  const requestPushPermissionAndRegister = useCallback(async () => {
    const diag = await resyncDevicePushToken();
    return { status: diag.permissionStatus, registered: diag.registered };
  }, [resyncDevicePushToken]);

  const sendTestPush = useCallback(async (): Promise<ActionResult> => {
    if (!isBackendSignedIn) {
      return { success: false, message: 'Chức năng chỉ khả dụng khi kết nối máy chủ.' };
    }
    try {
      await sendTestPushApi();
      return { success: true };
    } catch (err) {
      return {
        success: false,
        message: getSystemApiErrorMessage(
          err,
          'Không thể gửi thông báo thử nghiệm (kiểm tra profile dev trên backend).'
        ),
      };
    }
  }, [isBackendSignedIn]);

  const value = useMemo<SystemContextValue>(
    () => ({
      notifications,
      unreadCount,
      unreadOnly,
      setUnreadOnly,
      hasMore: Boolean(nextCursor),
      isLoading,
      isRefreshing,
      isLoadingMore,
      notificationsError,
      notificationSettings,
      isSettingsLoading,
      isSettingsSaving,
      pushPermissionStatus,
      pushDiagnostic,
      refreshNotifications,
      loadMoreNotifications,
      refreshUnreadCount,
      markAsRead,
      markAllAsRead,
      deleteNotification,
      clearAllNotifications,
      refreshNotificationSettings,
      updateNotificationSettings,
      requestPushPermissionAndRegister,
      resyncDevicePushToken,
      sendTestPush,
    }),
    [
      notifications,
      unreadCount,
      unreadOnly,
      setUnreadOnly,
      nextCursor,
      isLoading,
      isRefreshing,
      isLoadingMore,
      notificationsError,
      notificationSettings,
      isSettingsLoading,
      isSettingsSaving,
      pushPermissionStatus,
      pushDiagnostic,
      refreshNotifications,
      loadMoreNotifications,
      refreshUnreadCount,
      markAsRead,
      markAllAsRead,
      deleteNotification,
      clearAllNotifications,
      refreshNotificationSettings,
      updateNotificationSettings,
      requestPushPermissionAndRegister,
      resyncDevicePushToken,
      sendTestPush,
    ]
  );

  return <SystemContext.Provider value={value}>{children}</SystemContext.Provider>;
}

export function useSystem(): SystemContextValue {
  const ctx = useContext(SystemContext);
  if (!ctx) throw new Error('useSystem must be used inside SystemProvider');
  return ctx;
}
