import axios from 'axios';
import { api } from '@/services/api/client';
import type { BadgeRuleType, GameSettings, UserSearchResult } from './types';

export type StreakResponse = {
  currentStreak: number;
  longestStreak: number;
  lastCompletedDate: string | null;
  todayCompleted: boolean;
  atRisk: boolean;
};

type ApiEnvelope<T> = {
  data?: T;
  success?: boolean;
  error?: { code?: string; message?: string; details?: unknown } | null;
  message?: string;
};

function unwrap<T>(response: { data: ApiEnvelope<T> | T }): T {
  const payload = response.data as ApiEnvelope<T>;
  return (payload && typeof payload === 'object' && 'data' in payload ? payload.data : payload) as T;
}

export function getStreak(): Promise<StreakResponse> {
  return api.get<ApiEnvelope<StreakResponse>>('/streak').then(unwrap);
}

export type UpdateGameSettingsPayload = {
  discoverable: boolean;
  shareStreak: boolean;
  sharePoints: boolean;
  shareSteps: boolean;
};

export function getGameSettings(): Promise<GameSettings> {
  return api.get<ApiEnvelope<GameSettings>>('/users/me/game-settings').then(unwrap);
}

export function updateGameSettingsApi(payload: UpdateGameSettingsPayload): Promise<GameSettings> {
  return api.put<ApiEnvelope<GameSettings>>('/users/me/game-settings', payload).then(unwrap);
}

export type BadgeApiResponse = {
  id: string;
  name: string;
  description: string;
  ruleType: BadgeRuleType;
  threshold: number | null;
  points: number;
  earned: boolean;
  earnedAt: string | null;
};

export function getBadgesApi(): Promise<BadgeApiResponse[]> {
  return api.get<ApiEnvelope<BadgeApiResponse[]>>('/badges').then(unwrap);
}

export type BackendLeaderboardMetric = 'POINTS' | 'STREAK' | 'STEPS';

export type LeaderboardEntryApiResponse = {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  rank: number;
  value: number;
};

export type LeaderboardApiResponse = {
  metric: BackendLeaderboardMetric;
  period: {
    from: string;
    to: string;
  } | null;
  me: LeaderboardEntryApiResponse;
  entries: LeaderboardEntryApiResponse[];
};

export function getFriendsLeaderboardApi(
  metric: BackendLeaderboardMetric
): Promise<LeaderboardApiResponse> {
  return api
    .get<ApiEnvelope<LeaderboardApiResponse>>('/leaderboard/friends', {
      params: { metric },
    })
    .then(unwrap);
}

export type FriendRequestPayload = { userId: string } | { friendCode: string };

export type FriendRequestApiResponse = {
  id: string;
  requester: UserSearchResult;
  addressee: UserSearchResult;
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED';
  createdAt: string;
  respondedAt: string | null;
};

export function searchUsersApi(query: string): Promise<UserSearchResult[]> {
  return api
    .get<ApiEnvelope<UserSearchResult[]>>('/users/search', {
      params: { q: query },
    })
    .then(unwrap);
}

export function sendFriendRequestApi(
  payload: FriendRequestPayload
): Promise<FriendRequestApiResponse> {
  return api
    .post<ApiEnvelope<FriendRequestApiResponse>>('/friends/requests', payload)
    .then(unwrap);
}

export function getFriendRequestsApi(
  direction: 'incoming' | 'outgoing'
): Promise<FriendRequestApiResponse[]> {
  return api
    .get<ApiEnvelope<FriendRequestApiResponse[]>>('/friends/requests', {
      params: { direction },
    })
    .then(unwrap);
}

export function cancelFriendRequestApi(requestId: string): Promise<void> {
  return api
    .delete(`/friends/requests/${encodeURIComponent(requestId)}`)
    .then(() => undefined);
}

export function respondFriendRequestApi(
  requestId: string,
  action: 'ACCEPT' | 'DECLINE'
): Promise<FriendRequestApiResponse | void> {
  return api
    .put<ApiEnvelope<FriendRequestApiResponse>>(
      `/friends/requests/${encodeURIComponent(requestId)}`,
      { action }
    )
    .then(unwrap);
}

export type FriendApiItem = {
  id: string;
  displayName?: string;
  name?: string;
  username?: string;
  avatarUrl?: string | null;
  streak?: number;
  currentStreak?: number;
  points?: number;
  weeklySteps?: number;
  isSharing?: boolean;
  shareStreak?: boolean;
  sharePoints?: boolean;
  since?: string;
  friendsSince?: string;
  createdAt?: string;
  user?: {
    id: string;
    displayName?: string;
    avatarUrl?: string | null;
  };
};

export type FriendPageResponse = {
  items: FriendApiItem[];
  page: number;
  size: number;
  hasNext: boolean;
};

export function getFriendsApi(): Promise<FriendPageResponse | FriendApiItem[]> {
  return api
    .get<ApiEnvelope<FriendPageResponse | FriendApiItem[]>>('/friends')
    .then(unwrap);
}

export function unfriendApi(friendUserId: string): Promise<void> {
  return api
    .delete(`/friends/${encodeURIComponent(friendUserId)}`)
    .then(() => undefined);
}

const GAMIFICATION_ERROR_MESSAGES: Record<string, string> = {
  CANNOT_FRIEND_SELF: 'Bạn không thể tự kết bạn với chính mình.',
  ALREADY_FRIENDS: 'Hai bạn đã là bạn bè rồi.',
  FRIEND_REQUEST_PENDING: 'Lời mời kết bạn đang chờ phản hồi.',
  FRIEND_REQUEST_COOLDOWN: 'Vui lòng chờ trước khi gửi lại lời mời kết bạn cho người này.',
  FRIEND_LIMIT_REACHED: 'Đã đạt giới hạn số lượng bạn bè hoặc lời mời đang chờ.',
  EMAIL_NOT_VERIFIED: 'Vui lòng xác thực email để sử dụng tính năng này.',
  TOO_MANY_REQUESTS: 'Bạn thao tác quá nhanh, vui lòng thử lại sau ít phút.',
};

export function isLeaderboardMetricDisabledError(error: unknown): boolean {
  if (!axios.isAxiosError(error) || error.response?.status !== 400) return false;
  const data = error.response.data as ApiEnvelope<unknown> | undefined;
  return data?.error?.code === 'INVALID_PARAMETER';
}

function formatGamificationApiError(error: unknown, resourceLabel: string): string {
  if (!axios.isAxiosError(error)) {
    return error instanceof Error ? error.message : `Có lỗi xảy ra khi lấy dữ liệu ${resourceLabel}.`;
  }
  if (!error.response) {
    return 'Không thể kết nối đến máy chủ. Đang sử dụng dữ liệu ngoại tuyến.';
  }
  const status = error.response.status;
  const data = error.response.data as ApiEnvelope<unknown> | undefined;
  const errorCode = data?.error?.code;
  if (errorCode && GAMIFICATION_ERROR_MESSAGES[errorCode]) {
    return GAMIFICATION_ERROR_MESSAGES[errorCode];
  }
  const serverMsg = data?.error?.message ?? data?.message;
  if (serverMsg) return serverMsg;

  switch (status) {
    case 401:
      return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
    case 403:
      return `Bạn không có quyền truy cập thông tin ${resourceLabel}.`;
    case 404:
      return `Không tìm thấy dữ liệu ${resourceLabel}.`;
    case 429:
      return GAMIFICATION_ERROR_MESSAGES.TOO_MANY_REQUESTS;
    case 500:
    case 502:
    case 503:
      return 'Máy chủ đang bận, vui lòng thử lại sau.';
    default:
      return `Có lỗi xảy ra khi tải dữ liệu ${resourceLabel}. Vui lòng thử lại.`;
  }
}

export function getStreakApiErrorMessage(error: unknown): string {
  return formatGamificationApiError(error, 'chuỗi ngày');
}

export function getGameSettingsApiErrorMessage(error: unknown): string {
  return formatGamificationApiError(error, 'cài đặt trò chơi');
}

export function getFriendApiErrorMessage(error: unknown, actionLabel = 'kết bạn'): string {
  return formatGamificationApiError(error, actionLabel);
}

export function getBadgesApiErrorMessage(error: unknown): string {
  return formatGamificationApiError(error, 'huy hiệu');
}

export function getLeaderboardApiErrorMessage(error: unknown): string {
  return formatGamificationApiError(error, 'bảng xếp hạng');
}
