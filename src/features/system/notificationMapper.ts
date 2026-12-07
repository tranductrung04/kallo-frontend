import { todayKey } from '@/features/nutrition/utils';
import type { RootStackParamList } from '@/navigation/types';
import type {
  AppNotification,
  BackendNotificationType,
  NotificationApiItem,
  NotificationDomainCategory,
} from './types';

export type NotificationNavigationTarget = {
  screen: keyof RootStackParamList;
  params?: Record<string, unknown>;
};

const VALID_TYPES: ReadonlySet<string> = new Set<BackendNotificationType>([
  'WATER_REMINDER',
  'MEAL_REMINDER',
  'CALORIE_OVER',
  'BADGE_EARNED',
  'FRIEND_REQUEST',
  'FRIEND_OVERTAKE',
  'CHAT_REPLY',
  'FOOD_SUBMISSION_APPROVED',
  'FOOD_SUBMISSION_REJECTED',
  'SYSTEM',
]);

export function normalizeNotificationType(raw?: string | null): BackendNotificationType {
  if (raw && VALID_TYPES.has(raw)) {
    return raw as BackendNotificationType;
  }
  return 'SYSTEM';
}

export function mapNotificationTypeToCategory(
  type: BackendNotificationType
): NotificationDomainCategory {
  switch (type) {
    case 'WATER_REMINDER':
    case 'MEAL_REMINDER':
    case 'CALORIE_OVER':
      return 'NUTRITION';
    case 'BADGE_EARNED':
    case 'FRIEND_REQUEST':
    case 'FRIEND_OVERTAKE':
      return 'SOCIAL';
    case 'CHAT_REPLY':
    case 'FOOD_SUBMISSION_APPROVED':
    case 'FOOD_SUBMISSION_REJECTED':
    case 'SYSTEM':
    default:
      return 'SYSTEM';
  }
}

export function resolveNotificationTarget(
  type: BackendNotificationType,
  data?: Record<string, unknown> | null
): NotificationNavigationTarget | null {
  switch (type) {
    case 'WATER_REMINDER':
      return { screen: 'MainTabs', params: { screen: 'Home' } };
    case 'MEAL_REMINDER':
    case 'CALORIE_OVER':
      return { screen: 'MainTabs', params: { screen: 'Diary' } };
    case 'BADGE_EARNED':
      return { screen: 'Badges' };
    case 'FRIEND_REQUEST':
      return { screen: 'FriendRequests' };
    case 'FRIEND_OVERTAKE':
      return { screen: 'FriendsLeaderboard' };
    case 'CHAT_REPLY': {
      const conversationId =
        typeof data?.conversationId === 'string' && data.conversationId.trim()
          ? data.conversationId.trim()
          : undefined;
      return {
        screen: 'NutritionChat',
        params: conversationId ? { conversationId } : undefined,
      };
    }
    case 'FOOD_SUBMISSION_APPROVED':
    case 'FOOD_SUBMISSION_REJECTED': {
      const foodId =
        typeof data?.foodId === 'string' && data.foodId.trim() ? data.foodId.trim() : undefined;
      if (foodId) {
        return {
          screen: 'FoodDetail',
          params: { foodId, date: todayKey(), meal: 'LUNCH' },
        };
      }
      return { screen: 'MainTabs', params: { screen: 'Diary' } };
    }
    case 'SYSTEM':
    default:
      return null;
  }
}

export function formatNotificationTimestamp(isoString?: string | null): string {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;

  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  if (diffMs < 60_000) return 'Vừa xong';

  const diffMinutes = Math.floor(diffMs / 60_000);
  if (diffMinutes < 60) return `${diffMinutes} phút trước`;

  const diffHours = Math.floor(diffMs / 3_600_000);
  const isSameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (isSameDay && diffHours < 24) {
    return `${diffHours} giờ trước`;
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate();
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  if (isYesterday) return `Hôm qua, ${hh}:${mm}`;

  const dd = String(date.getDate()).padStart(2, '0');
  const mo = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mo}/${yyyy} ${hh}:${mm}`;
}

export function mapApiNotification(item: NotificationApiItem): AppNotification {
  const type = normalizeNotificationType(item.type);
  const body = item.body ?? '';
  const read = Boolean(item.read);
  return {
    id: item.id,
    type,
    title: item.title ?? '',
    body,
    message: body,
    data: item.data && typeof item.data === 'object' ? item.data : {},
    category: mapNotificationTypeToCategory(type),
    createdAt: item.createdAt,
    timestamp: formatNotificationTimestamp(item.createdAt),
    read,
    isRead: read,
  };
}
