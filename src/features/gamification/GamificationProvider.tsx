import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AuthContext } from '@/features/auth/AuthProvider';
import { IS_DEMO_MODE } from '@/features/auth/localAccount';
import { NutritionContext } from '@/features/nutrition/NutritionProvider';
import { todayKey } from '@/features/nutrition/utils';
import { API_BASE_URL, refreshAccessToken } from '@/services/api/client';
import { resolveMediaImageUri } from '@/services/api/apiUtils';
import { getAccessToken } from '@/services/api/tokenStorage';
import {
  isJwtExpiringSoon,
  resolveWebSocketUrl,
  StompRealtimeClient,
  type RealtimeConnectionStatus,
} from '@/services/realtime';
import { getUserScopedStorageKey } from '@/services/storage/userStorage';
import {
  cancelFriendRequestApi,
  getBadgesApi,
  getBadgesApiErrorMessage,
  getFriendApiErrorMessage,
  getFriendRequestsApi,
  getFriendsApi,
  getFriendsLeaderboardApi,
  getGameSettings,
  getGameSettingsApiErrorMessage,
  getLeaderboardApiErrorMessage,
  getStreak,
  getStreakApiErrorMessage,
  isLeaderboardMetricDisabledError,
  respondFriendRequestApi,
  searchUsersApi,
  sendFriendRequestApi,
  unfriendApi,
  updateGameSettingsApi,
  type BackendLeaderboardMetric,
  type BadgeApiResponse,
  type FriendApiItem,
  type FriendRequestApiResponse,
  type FriendRequestPayload,
  type LeaderboardEntryApiResponse,
} from './api';
import type {
  Badge,
  Friend,
  FriendRequest,
  GameEvent,
  GameSettings,
  LeaderboardEntry,
  LeaderboardMetric,
  LeaderboardMetricCache,
  LeaderboardPeriod,
  StreakInfo,
  UserSearchResult,
} from './types';
import {
  BADGE_VISUAL_BY_ICON_KEY,
  buildLeaderboard,
  formatBadgeCondition,
  formatBadgeEarnedDate,
  INITIAL_BADGES,
  INITIAL_FRIENDS,
  INITIAL_GAME_SETTINGS,
  INITIAL_INCOMING_REQUESTS,
  INITIAL_OUTGOING_REQUESTS,
  MOCK_SEARCH_USERS,
  resolveCanonicalBadgeIconKey,
} from './utils';

const STORAGE_KEY_PREFIX = IS_DEMO_MODE ? '@kallo/gamification-demo-v4' : '@kallo/gamification-prod-v4';

const createInitialStreak = (): StreakInfo => (IS_DEMO_MODE ? DEMO_STREAK : INITIAL_STREAK);
const createInitialBadges = (): Badge[] => (IS_DEMO_MODE ? INITIAL_BADGES : []);
const createInitialLeaderboards = (): Record<LeaderboardMetric, LeaderboardMetricCache | null> => ({
  points: null,
  streak: null,
  steps: null,
});
const createInitialGameSettings = (): GameSettings =>
  IS_DEMO_MODE
    ? INITIAL_GAME_SETTINGS
    : { ...INITIAL_GAME_SETTINGS, friendCode: '' };

function toBackendLeaderboardMetric(metric: LeaderboardMetric): BackendLeaderboardMetric {
  if (metric === 'streak') return 'STREAK';
  if (metric === 'steps') return 'STEPS';
  return 'POINTS';
}

function fromBackendLeaderboardMetric(metric: unknown): LeaderboardMetric | null {
  if (metric === 'POINTS') return 'points';
  if (metric === 'STREAK') return 'streak';
  if (metric === 'STEPS') return 'steps';
  return null;
}

function mapBadgeFromApi(item: BadgeApiResponse): Badge {
  const baseBadge: Badge = {
    id: item.id,
    title: item.name,
    description: item.description,
    ruleType: item.ruleType,
    threshold: item.threshold ?? null,
    condition: formatBadgeCondition(item.ruleType, item.threshold),
    iconGlyph: '🏆',
    points: item.points,
    isUnlocked: item.earned,
    unlockedAt: formatBadgeEarnedDate(item.earnedAt),
  };
  const canonicalKey = resolveCanonicalBadgeIconKey(baseBadge);
  const palette = BADGE_VISUAL_BY_ICON_KEY[canonicalKey];
  return {
    ...baseBadge,
    iconGlyph: palette.glyph,
    iconName: palette.iconName,
    accentColor: palette.primaryColor,
    secondaryColor: palette.secondaryColor,
    darkCanvasColor: palette.darkCanvasColor,
    glowColor: palette.glowColor,
  };
}

function mapLeaderboardEntryFromApi(
  entry: LeaderboardEntryApiResponse,
  metric: LeaderboardMetric,
  activeUserId: string | null
): LeaderboardEntry {
  const isCurrentUser = Boolean(activeUserId && entry.userId === activeUserId);
  const unit = metric === 'streak' ? 'ngày' : metric === 'steps' ? 'bước' : 'đ';
  const subtitle =
    metric === 'streak'
      ? entry.value > 0
        ? `Chuỗi ${entry.value} ngày`
        : 'Chưa có chuỗi ngày'
      : metric === 'steps'
      ? 'Tuần này'
      : isCurrentUser
      ? 'Tổng điểm tích lũy'
      : 'Thành viên';

  return {
    rank: entry.rank,
    id: entry.userId,
    name: isCurrentUser ? `${entry.displayName} (Bạn)` : entry.displayName,
    avatarGlyph: isCurrentUser ? '⭐' : '👤',
    avatarUrl: resolveMediaImageUri(entry.avatarUrl, API_BASE_URL) ?? undefined,
    score: entry.value,
    unit,
    isCurrentUser,
    streakDays: metric === 'streak' ? entry.value : undefined,
    subtitle,
  };
}

function formatRequestTimestamp(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return 'Vừa xong';
  if (diffMins < 60) return `Gửi ${diffMins} phút trước`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `Gửi ${diffHours} giờ trước`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Gửi hôm qua';
  if (diffDays < 7) return `Gửi ${diffDays} ngày trước`;
  return `Gửi ngày ${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
}

const DEMO_STREAK: StreakInfo = {
  currentStreak: 7,
  longestStreak: 12,
  freezeDaysRemaining: 2,
  isMaintainedToday: true,
  isFrozenToday: false,
  lastCompletedDate: '2026-10-15',
  todayCompleted: true,
  atRisk: false,
};

const INITIAL_STREAK: StreakInfo = {
  currentStreak: 0,
  longestStreak: 0,
  freezeDaysRemaining: 0,
  isMaintainedToday: false,
  isFrozenToday: false,
  lastCompletedDate: undefined,
  todayCompleted: false,
  atRisk: false,
};

export type SendFriendRequestTarget =
  | string
  | { userId: string; displayName?: string }
  | { friendCode: string; displayName?: string };

export type GamificationContextValue = {
  streak: StreakInfo;
  isStreakLoading: boolean;
  streakError: string | null;
  refreshStreak: (force?: boolean) => Promise<StreakInfo | null>;
  badges: Badge[];
  isBadgesLoading: boolean;
  badgesError: string | null;
  refreshBadges: (force?: boolean) => Promise<Badge[] | null>;
  friends: Friend[];
  isFriendsLoading: boolean;
  refreshFriends: (force?: boolean) => Promise<void>;
  isSharingPrivacy: boolean;
  gameSettings: GameSettings;
  isGameSettingsLoading: boolean;
  gameSettingsError: string | null;
  refreshGameSettings: (force?: boolean) => Promise<GameSettings | null>;
  incomingRequests: FriendRequest[];
  outgoingRequests: FriendRequest[];
  isFriendRequestsLoading: boolean;
  refreshFriendRequests: (force?: boolean) => Promise<void>;
  isLeaderboardLoading: boolean;
  leaderboardError: string | null;
  refreshLeaderboard: (metric?: LeaderboardMetric, force?: boolean) => Promise<void>;
  realtimeStatus: RealtimeConnectionStatus;
  activeToast: GameEvent | null;
  userPoints: number;
  freezeStreak: () => boolean;
  unlockBadge: (badgeId: string) => void;
  sendFriendRequest: (username: string) => boolean;
  sendFriendRequestToUser: (
    target: SendFriendRequestTarget
  ) => Promise<{ success: boolean; message: string }>;
  acceptFriendRequest: (friendId: string) => void;
  respondFriendRequest: (
    requestId: string,
    action: 'ACCEPT' | 'DECLINE'
  ) => Promise<{ success: boolean; message: string }>;
  cancelFriendRequest: (requestId: string) => Promise<{ success: boolean; message: string }>;
  unfriend: (friendId: string) => Promise<{ success: boolean; message: string }>;
  toggleSharingPrivacy: () => void;
  updateGameSettings: (
    newSettings: Partial<GameSettings>
  ) => Promise<{ success: boolean; message?: string }>;
  getLeaderboard: (metric: LeaderboardMetric) => LeaderboardEntry[];
  getLeaderboardMe: (metric: LeaderboardMetric) => LeaderboardEntry | null;
  getLeaderboardPeriod: (metric: LeaderboardMetric) => LeaderboardPeriod | null;
  isLeaderboardMetricDisabled: (metric: LeaderboardMetric) => boolean;
  searchUsers: (query: string) => Promise<UserSearchResult[]>;
  getFriendById: (id: string) => Friend | undefined;
  dismissToast: () => void;
  triggerGameEvent: (event: GameEvent) => void;
};

const GamificationContext = createContext<GamificationContextValue | null>(null);

export function GamificationProvider({ children }: React.PropsWithChildren) {
  const auth = useContext(AuthContext);
  const nutrition = useContext(NutritionContext);
  const activeUserId = auth?.status === 'signedIn' ? (auth.user?.id ?? null) : null;
  const storageKey = getUserScopedStorageKey(STORAGE_KEY_PREFIX, activeUserId);
  const [streak, setStreak] = useState<StreakInfo>(createInitialStreak);

  const [isStreakLoading, setIsStreakLoading] = useState(false);
  const [streakError, setStreakError] = useState<string | null>(null);
  const [isReady, setIsReady] = useState(false);
  const loadedKeyRef = useRef<string | null>(null);

  const [badges, setBadges] = useState<Badge[]>(createInitialBadges);
  const [isBadgesLoading, setIsBadgesLoading] = useState(false);
  const [badgesError, setBadgesError] = useState<string | null>(null);
  const [leaderboards, setLeaderboards] = useState<Record<LeaderboardMetric, LeaderboardMetricCache | null>>(
    createInitialLeaderboards
  );
  const [isLeaderboardLoading, setIsLeaderboardLoading] = useState(false);
  const [leaderboardError, setLeaderboardError] = useState<string | null>(null);
  const [friends, setFriends] = useState<Friend[]>(IS_DEMO_MODE ? INITIAL_FRIENDS : []);
  const [isFriendsLoading, setIsFriendsLoading] = useState(false);
  const [gameSettings, setGameSettings] = useState<GameSettings>(createInitialGameSettings);
  const gameSettingsRef = useRef<GameSettings>(gameSettings);
  gameSettingsRef.current = gameSettings;
  const [isGameSettingsLoading, setIsGameSettingsLoading] = useState(false);
  const [gameSettingsError, setGameSettingsError] = useState<string | null>(null);
  const [incomingRequests, setIncomingRequests] = useState<FriendRequest[]>(
    IS_DEMO_MODE ? INITIAL_INCOMING_REQUESTS : []
  );
  const [outgoingRequests, setOutgoingRequests] = useState<FriendRequest[]>(
    IS_DEMO_MODE ? INITIAL_OUTGOING_REQUESTS : []
  );
  const [isFriendRequestsLoading, setIsFriendRequestsLoading] = useState(false);
  const [activeToast, setActiveToast] = useState<GameEvent | null>(null);
  const [realtimeStatus, setRealtimeStatus] = useState<RealtimeConnectionStatus>('disconnected');

  const friendsRef = useRef<Friend[]>(friends);
  friendsRef.current = friends;
  const incomingRequestsRef = useRef<FriendRequest[]>(incomingRequests);
  incomingRequestsRef.current = incomingRequests;
  const outgoingRequestsRef = useRef<FriendRequest[]>(outgoingRequests);
  outgoingRequestsRef.current = outgoingRequests;
  const leaderboardsRef = useRef(leaderboards);
  leaderboardsRef.current = leaderboards;

  const isSharingPrivacy = gameSettings.sharePoints || gameSettings.shareStreak;

  const todayFoodLogSignature = useMemo(() => {
    if (!nutrition?.ready) return null;
    const today = todayKey();
    const todayLogs = nutrition.state.foodLogs.filter((log) => log.date === today);
    const totalCal = todayLogs.reduce(
      (sum, log) => sum + (Number(log.nutritionSnapshot?.calories) || 0),
      0
    );
    const totalGrams = todayLogs.reduce((sum, log) => sum + (Number(log.grams) || 0), 0);
    return `${today}:${todayLogs.length}:${Math.round(totalCal)}:${Math.round(totalGrams)}`;
  }, [nutrition?.ready, nutrition?.state.foodLogs]);

  const prevFoodLogSignatureRef = useRef<string | null>(null);
  const lastStreakFetchRef = useRef<number>(0);
  const inFlightStreakRef = useRef<Promise<StreakInfo | null> | null>(null);
  const lastBadgesFetchRef = useRef<number>(0);
  const inFlightBadgesRef = useRef<Promise<Badge[] | null> | null>(null);
  const lastLeaderboardFetchRef = useRef<Record<LeaderboardMetric, number>>({
    points: 0,
    streak: 0,
    steps: 0,
  });
  const inFlightLeaderboardRef = useRef<Partial<Record<LeaderboardMetric, Promise<void>>>>({});
  const lastGameSettingsFetchRef = useRef<number>(0);
  const inFlightGameSettingsRef = useRef<Promise<GameSettings | null> | null>(null);
  const lastFriendRequestsFetchRef = useRef<number>(0);
  const inFlightFriendRequestsRef = useRef<Promise<void> | null>(null);
  const lastFriendsFetchRef = useRef<number>(0);
  const inFlightFriendsRef = useRef<Promise<void> | null>(null);

  const refreshStreak = useCallback(async (force = false): Promise<StreakInfo | null> => {
    if (IS_DEMO_MODE) {
      return null;
    }
    if (inFlightStreakRef.current) {
      return inFlightStreakRef.current;
    }
    if (!force && Date.now() - lastStreakFetchRef.current < 5000) {
      return null;
    }

    const promise = (async () => {
      try {
        const token = await getAccessToken();
        if (!token) {
          return null;
        }
        setIsStreakLoading(true);
        setStreakError(null);
        const res = await getStreak();
        const updated: StreakInfo = {
          currentStreak: res.currentStreak,
          longestStreak: res.longestStreak,
          freezeDaysRemaining: 0,
          isMaintainedToday: res.todayCompleted,
          isFrozenToday: false,
          lastCompletedDate: res.lastCompletedDate ?? undefined,
          todayCompleted: res.todayCompleted,
          atRisk: res.atRisk,
        };
        setStreak(updated);
        lastStreakFetchRef.current = Date.now();
        return updated;
      } catch (err) {
        const msg = getStreakApiErrorMessage(err);
        setStreakError(msg);
        console.warn('[GamificationProvider] getStreak failed (offline fallback active):', err);
        return null;
      } finally {
        setIsStreakLoading(false);
        inFlightStreakRef.current = null;
      }
    })();

    inFlightStreakRef.current = promise;
    return promise;
  }, []);

  const refreshBadges = useCallback(async (force = false): Promise<Badge[] | null> => {
    if (IS_DEMO_MODE) {
      return null;
    }
    if (inFlightBadgesRef.current) {
      return inFlightBadgesRef.current;
    }
    if (!force && Date.now() - lastBadgesFetchRef.current < 5000) {
      return null;
    }

    const promise = (async () => {
      try {
        const token = await getAccessToken();
        if (!token) {
          return null;
        }
        setIsBadgesLoading(true);
        setBadgesError(null);
        const res = await getBadgesApi();
        const mapped = (Array.isArray(res) ? res : []).map(mapBadgeFromApi);
        setBadges(mapped);
        lastBadgesFetchRef.current = Date.now();
        return mapped;
      } catch (err) {
        const msg = getBadgesApiErrorMessage(err);
        setBadgesError(msg);
        console.warn('[GamificationProvider] getBadges failed (offline fallback active):', err);
        return null;
      } finally {
        setIsBadgesLoading(false);
        inFlightBadgesRef.current = null;
      }
    })();

    inFlightBadgesRef.current = promise;
    return promise;
  }, []);

  const refreshLeaderboard = useCallback(
    async (metric: LeaderboardMetric = 'points', force = false): Promise<void> => {
      if (IS_DEMO_MODE) {
        return;
      }
      const existing = inFlightLeaderboardRef.current[metric];
      if (existing) {
        return existing;
      }
      if (!force && Date.now() - lastLeaderboardFetchRef.current[metric] < 5000) {
        return;
      }

      const promise = (async () => {
        try {
          const token = await getAccessToken();
          if (!token) {
            return;
          }
          setIsLeaderboardLoading(true);
          setLeaderboardError(null);
          const res = await getFriendsLeaderboardApi(toBackendLeaderboardMetric(metric));
          const currentUserId = activeUserId ?? res.me?.userId ?? null;
          const entries = (Array.isArray(res.entries) ? res.entries : []).map((entry) =>
            mapLeaderboardEntryFromApi(entry, metric, currentUserId)
          );
          const me = res.me ? mapLeaderboardEntryFromApi(res.me, metric, currentUserId) : null;
          setLeaderboards((prev) => ({
            ...prev,
            [metric]: {
              entries,
              me,
              period: res.period ?? null,
              disabled: false,
            },
          }));
          lastLeaderboardFetchRef.current[metric] = Date.now();
        } catch (err) {
          if (isLeaderboardMetricDisabledError(err)) {
            setLeaderboards((prev) => ({
              ...prev,
              [metric]: {
                entries: [],
                me: null,
                period: null,
                disabled: true,
              },
            }));
            lastLeaderboardFetchRef.current[metric] = Date.now();
            return;
          }
          const msg = getLeaderboardApiErrorMessage(err);
          setLeaderboardError(msg);
          console.warn(`[GamificationProvider] getFriendsLeaderboard(${metric}) failed:`, err);
        } finally {
          setIsLeaderboardLoading(false);
          delete inFlightLeaderboardRef.current[metric];
        }
      })();

      inFlightLeaderboardRef.current[metric] = promise;
      return promise;
    },
    [activeUserId]
  );

  // Đồng bộ lại streak, leaderboard & badges thật từ backend khi nhật ký bữa ăn hôm nay thay đổi
  useEffect(() => {
    if (todayFoodLogSignature === null) {
      prevFoodLogSignatureRef.current = null;
      return;
    }
    const previousSignature = prevFoodLogSignatureRef.current;
    prevFoodLogSignatureRef.current = todayFoodLogSignature;
    if (previousSignature === null || previousSignature === todayFoodLogSignature || IS_DEMO_MODE) {
      return;
    }
    void refreshStreak(true);
    void refreshLeaderboard('streak', true);
    void refreshBadges(true);
  }, [todayFoodLogSignature, refreshStreak, refreshLeaderboard, refreshBadges]);

  const refreshGameSettings = useCallback(async (force = false): Promise<GameSettings | null> => {
    if (IS_DEMO_MODE) {
      return null;
    }
    if (inFlightGameSettingsRef.current) {
      return inFlightGameSettingsRef.current;
    }
    if (!force && Date.now() - lastGameSettingsFetchRef.current < 5000) {
      return null;
    }

    const promise = (async () => {
      try {
        const token = await getAccessToken();
        if (!token) {
          return null;
        }
        setIsGameSettingsLoading(true);
        setGameSettingsError(null);
        const res = await getGameSettings();
        setGameSettings((prev) => ({
          ...prev,
          ...res,
          friendCode: res.friendCode ?? prev.friendCode,
        }));
        lastGameSettingsFetchRef.current = Date.now();
        return res;
      } catch (err) {
        const msg = getGameSettingsApiErrorMessage(err);
        setGameSettingsError(msg);
        console.warn('[GamificationProvider] getGameSettings failed (offline fallback active):', err);
        return null;
      } finally {
        setIsGameSettingsLoading(false);
        inFlightGameSettingsRef.current = null;
      }
    })();

    inFlightGameSettingsRef.current = promise;
    return promise;
  }, []);

  const refreshFriendRequests = useCallback(async (force = false): Promise<void> => {
    if (IS_DEMO_MODE) {
      return;
    }
    if (inFlightFriendRequestsRef.current) {
      return inFlightFriendRequestsRef.current;
    }
    if (!force && Date.now() - lastFriendRequestsFetchRef.current < 5000) {
      return;
    }

    const promise = (async () => {
      try {
        const token = await getAccessToken();
        if (!token) {
          return;
        }
        setIsFriendRequestsLoading(true);
        const [incomingRaw, outgoingRaw] = await Promise.all([
          getFriendRequestsApi('incoming'),
          getFriendRequestsApi('outgoing'),
        ]);

        const mapRequest = (
          item: FriendRequestApiResponse,
          direction: 'incoming' | 'outgoing'
        ): FriendRequest => {
          const otherUser = direction === 'incoming' ? item.requester : item.addressee;
          return {
            id: item.id,
            user: {
              id: otherUser.id,
              displayName: otherUser.displayName,
              avatarUrl: resolveMediaImageUri(otherUser.avatarUrl, API_BASE_URL) ?? undefined,
            },
            status: item.status,
            createdAt: formatRequestTimestamp(item.createdAt),
          };
        };

        setIncomingRequests(
          (Array.isArray(incomingRaw) ? incomingRaw : [])
            .filter((r) => r.status === 'PENDING')
            .map((r) => mapRequest(r, 'incoming'))
        );
        setOutgoingRequests(
          (Array.isArray(outgoingRaw) ? outgoingRaw : [])
            .filter((r) => r.status === 'PENDING')
            .map((r) => mapRequest(r, 'outgoing'))
        );
        lastFriendRequestsFetchRef.current = Date.now();
      } catch (err) {
        console.warn('[GamificationProvider] getFriendRequests failed (offline fallback active):', err);
      } finally {
        setIsFriendRequestsLoading(false);
        inFlightFriendRequestsRef.current = null;
      }
    })();

    inFlightFriendRequestsRef.current = promise;
    return promise;
  }, []);

  const refreshFriends = useCallback(async (force = false): Promise<void> => {
    if (IS_DEMO_MODE) {
      return;
    }
    if (inFlightFriendsRef.current) {
      return inFlightFriendsRef.current;
    }
    if (!force && Date.now() - lastFriendsFetchRef.current < 5000) {
      return;
    }

    const promise = (async () => {
      try {
        const token = await getAccessToken();
        if (!token) {
          return;
        }
        setIsFriendsLoading(true);
        const raw = await getFriendsApi();
        const items = Array.isArray(raw)
          ? raw
          : Array.isArray(raw?.items)
          ? raw.items
          : [];
        const mapped: Friend[] = items.map((item: FriendApiItem) => {
          const userObj = item.user;
          const id = userObj?.id ?? item.id;
          const displayName = userObj?.displayName ?? item.displayName ?? item.name ?? 'Người dùng Kallo';
          const avatarUrl = resolveMediaImageUri(userObj?.avatarUrl ?? item.avatarUrl, API_BASE_URL) ?? undefined;
          const sinceRaw = item.since ?? item.friendsSince ?? item.createdAt;
          return {
            id,
            name: displayName,
            username: item.username ?? displayName.toLowerCase().replace(/\s+/g, '_'),
            avatarGlyph: '😊',
            avatarUrl,
            streak: item.streak ?? item.currentStreak ?? 0,
            points: item.points ?? 0,
            weeklySteps: item.weeklySteps ?? 0,
            isSharing: item.isSharing ?? (item.sharePoints !== false || item.shareStreak !== false),
            status: 'friend',
            since: sinceRaw ? formatRequestTimestamp(sinceRaw).replace(/^Gửi\s*/, '') : undefined,
          };
        });
        setFriends(mapped);
        lastFriendsFetchRef.current = Date.now();
      } catch (err) {
        console.warn('[GamificationProvider] getFriends failed (offline fallback active):', err);
      } finally {
        setIsFriendsLoading(false);
        inFlightFriendsRef.current = null;
      }
    })();

    inFlightFriendsRef.current = promise;
    return promise;
  }, []);

  // Restore cache
  useEffect(() => {
    let active = true;
    loadedKeyRef.current = null;
    setIsReady(false);
    setStreak(createInitialStreak());
    setStreakError(null);
    setBadges(createInitialBadges());
    setBadgesError(null);
    setLeaderboards(createInitialLeaderboards());
    setLeaderboardError(null);
    setFriends(IS_DEMO_MODE ? INITIAL_FRIENDS : []);
    setGameSettings(createInitialGameSettings());
    setGameSettingsError(null);
    setIncomingRequests(IS_DEMO_MODE ? INITIAL_INCOMING_REQUESTS : []);
    setOutgoingRequests(IS_DEMO_MODE ? INITIAL_OUTGOING_REQUESTS : []);
    setActiveToast(null);
    lastStreakFetchRef.current = 0;
    inFlightStreakRef.current = null;
    lastBadgesFetchRef.current = 0;
    inFlightBadgesRef.current = null;
    lastLeaderboardFetchRef.current = { points: 0, streak: 0, steps: 0 };
    inFlightLeaderboardRef.current = {};
    lastGameSettingsFetchRef.current = 0;
    inFlightGameSettingsRef.current = null;
    lastFriendRequestsFetchRef.current = 0;
    inFlightFriendRequestsRef.current = null;
    lastFriendsFetchRef.current = 0;
    inFlightFriendsRef.current = null;

    if (!storageKey) {
      return () => {
        active = false;
      };
    }

    void AsyncStorage.getItem(storageKey)
      .then((data) => {
        if (!active) return;
        if (data) {
          try {
            const parsed = JSON.parse(data);
            if (parsed.streak) setStreak(parsed.streak);
            if (Array.isArray(parsed.badges)) setBadges(parsed.badges);
            if (parsed.leaderboards && typeof parsed.leaderboards === 'object') {
              setLeaderboards((prev) => ({ ...prev, ...parsed.leaderboards }));
            }
            if (Array.isArray(parsed.friends)) setFriends(parsed.friends);
            if (parsed.gameSettings) {
              const cachedSettings = parsed.gameSettings as GameSettings;
              setGameSettings(
                !IS_DEMO_MODE && cachedSettings.friendCode === INITIAL_GAME_SETTINGS.friendCode
                  ? { ...cachedSettings, friendCode: '' }
                  : cachedSettings
              );
            }
            if (Array.isArray(parsed.incomingRequests)) setIncomingRequests(parsed.incomingRequests);
            if (Array.isArray(parsed.outgoingRequests)) setOutgoingRequests(parsed.outgoingRequests);
          } catch {
            /* Ignore invalid cache */
          }
        }
        loadedKeyRef.current = storageKey;
        setIsReady(true);
      })
      .catch(() => {
        if (!active) return;
        loadedKeyRef.current = storageKey;
        setIsReady(true);
      });

    return () => {
      active = false;
    };
  }, [storageKey]);

  // Fetch streak, badges, leaderboard, game settings, friend requests & friends list once cache is ready and user is signed in
  useEffect(() => {
    if (isReady && (!auth || auth.status === 'signedIn')) {
      void refreshStreak();
      void refreshBadges();
      void refreshLeaderboard('points');
      void refreshGameSettings();
      void refreshFriendRequests();
      void refreshFriends();
    }
  }, [
    isReady,
    auth?.status,
    activeUserId,
    refreshStreak,
    refreshBadges,
    refreshLeaderboard,
    refreshGameSettings,
    refreshFriendRequests,
    refreshFriends,
  ]);

  // Save changes
  useEffect(() => {
    if (isReady && storageKey && loadedKeyRef.current === storageKey) {
      void AsyncStorage.setItem(
        storageKey,
        JSON.stringify({
          streak,
          badges,
          leaderboards,
          friends,
          gameSettings,
          incomingRequests,
          outgoingRequests,
        })
      ).catch(() => undefined);
    }
  }, [isReady, storageKey, streak, badges, leaderboards, friends, gameSettings, incomingRequests, outgoingRequests]);

  const dismissToast = useCallback(() => {
    setActiveToast(null);
  }, []);

  const triggerGameEvent = useCallback((event: GameEvent) => {
    setActiveToast(event);
  }, []);

  const refreshCallbacksRef = useRef({
    refreshStreak,
    refreshBadges,
    refreshLeaderboard,
    refreshFriends,
    refreshFriendRequests,
    triggerGameEvent,
  });
  refreshCallbacksRef.current = {
    refreshStreak,
    refreshBadges,
    refreshLeaderboard,
    refreshFriends,
    refreshFriendRequests,
    triggerGameEvent,
  };

  // Kết nối STOMP 1.2 WebSocket tới `/ws` để nhận sự kiện game và cập nhật bảng xếp hạng thời gian thực
  useEffect(() => {
    if (
      IS_DEMO_MODE ||
      auth?.status !== 'signedIn' ||
      !activeUserId ||
      auth.user?.emailVerified === false
    ) {
      setRealtimeStatus('disconnected');
      return;
    }

    const wsUrl = resolveWebSocketUrl(
      API_BASE_URL,
      process.env.EXPO_PUBLIC_WS_URL,
      Platform.OS === 'android'
    );

    const debounceTimers = new Map<LeaderboardMetric, ReturnType<typeof setTimeout>>();
    const scheduleLeaderboardRefresh = (metric: LeaderboardMetric) => {
      const existing = debounceTimers.get(metric);
      if (existing) clearTimeout(existing);
      const timer = setTimeout(() => {
        debounceTimers.delete(metric);
        void refreshCallbacksRef.current.refreshLeaderboard(metric, true);
      }, 250);
      debounceTimers.set(metric, timer);
    };

    const resolveKnownUserName = (userId?: string): string | undefined => {
      if (!userId) return undefined;
      const fromFriend = friendsRef.current.find((f) => f.id === userId)?.name;
      if (fromFriend) return fromFriend;
      const fromOutgoing = outgoingRequestsRef.current.find((r) => r.user.id === userId)?.user.displayName;
      if (fromOutgoing) return fromOutgoing;
      const fromIncoming = incomingRequestsRef.current.find((r) => r.user.id === userId)?.user.displayName;
      return fromIncoming;
    };

    const parseGameEvent = (body: string): GameEvent | null => {
      if (!body) return null;
      try {
        const parsed = JSON.parse(body) as Partial<GameEvent>;
        if (!parsed || typeof parsed.type !== 'string') return null;
        return {
          type: parsed.type as GameEvent['type'],
          version: typeof parsed.version === 'number' ? parsed.version : 1,
          ts: typeof parsed.ts === 'string' ? parsed.ts : new Date().toISOString(),
          payload:
            parsed.payload && typeof parsed.payload === 'object'
              ? (parsed.payload as Record<string, unknown>)
              : {},
        };
      } catch {
        return null;
      }
    };

    let lastLoggedError = '';
    let repeatedErrorCount = 0;

    const client = new StompRealtimeClient({
      url: wsUrl,
      forceBinaryFrames: Platform.OS !== 'web',
      appendMissingNullOnIncoming: Platform.OS !== 'web',
      headers:
        Platform.OS !== 'web' && /ngrok/i.test(wsUrl)
          ? { 'ngrok-skip-browser-warning': 'true' }
          : undefined,
      getToken: async (forceRefresh) => {
        let token = await getAccessToken();
        if (forceRefresh || !token || isJwtExpiringSoon(token, 30_000)) {
          try {
            token = await refreshAccessToken();
          } catch {
            return null;
          }
        }
        return token;
      },
      onStatusChange: (nextStatus) => {
        setRealtimeStatus(nextStatus);
      },
      onConnected: (isReconnect) => {
        lastLoggedError = '';
        repeatedErrorCount = 0;
        if (!isReconnect) return;
        const cb = refreshCallbacksRef.current;
        void cb.refreshLeaderboard('points', true);
        void cb.refreshStreak(true);
        void cb.refreshBadges(true);
        void cb.refreshFriends(true);
        void cb.refreshFriendRequests(true);
      },
      onError: (message) => {
        if (message === lastLoggedError) {
          repeatedErrorCount += 1;
        } else {
          lastLoggedError = message;
          repeatedErrorCount = 0;
        }
        if (repeatedErrorCount % 5 === 0) {
          console.warn('[GamificationProvider] WebSocket error:', message);
        }
      },
      subscriptions: [
        {
          destination: '/user/queue/game-events',
          onMessage: (frame) => {
            const event = parseGameEvent(frame.body);
            if (!event) return;
            const cb = refreshCallbacksRef.current;

            switch (event.type) {
              case 'BADGE_EARNED': {
                void cb.refreshBadges(true);
                void cb.refreshLeaderboard('points', true);
                cb.triggerGameEvent(event);
                break;
              }
              case 'STREAK_UPDATED': {
                void cb.refreshStreak(true);
                void cb.refreshLeaderboard('streak', true);
                cb.triggerGameEvent(event);
                break;
              }
              case 'FRIEND_REQUEST_RECEIVED': {
                const rawUser =
                  event.payload.user && typeof event.payload.user === 'object'
                    ? (event.payload.user as Record<string, unknown>)
                    : {};
                const requesterId = typeof rawUser.id === 'string' ? rawUser.id : undefined;
                const displayName =
                  (typeof rawUser.displayName === 'string' && rawUser.displayName) ||
                  resolveKnownUserName(requesterId);
                void cb.refreshFriendRequests(true);
                cb.triggerGameEvent({
                  ...event,
                  payload: {
                    ...event.payload,
                    user: displayName ? { ...rawUser, displayName } : rawUser,
                  },
                });
                break;
              }
              case 'FRIEND_REQUEST_ACCEPTED': {
                const rawUser =
                  event.payload.user && typeof event.payload.user === 'object'
                    ? (event.payload.user as Record<string, unknown>)
                    : {};
                const friendId = typeof rawUser.id === 'string' ? rawUser.id : undefined;
                const displayName =
                  (typeof rawUser.displayName === 'string' && rawUser.displayName) ||
                  resolveKnownUserName(friendId);
                void cb.refreshFriends(true);
                void cb.refreshFriendRequests(true);
                void cb.refreshBadges(true);
                scheduleLeaderboardRefresh('points');
                scheduleLeaderboardRefresh('streak');
                if (leaderboardsRef.current.steps && !leaderboardsRef.current.steps.disabled) {
                  scheduleLeaderboardRefresh('steps');
                }
                cb.triggerGameEvent({
                  ...event,
                  payload: {
                    ...event.payload,
                    user: displayName ? { ...rawUser, displayName } : rawUser,
                  },
                });
                break;
              }
              case 'FRIEND_REQUEST_DECLINED': {
                const requestId =
                  typeof event.payload.requestId === 'string' ? event.payload.requestId : undefined;
                const rawUser =
                  event.payload.user && typeof event.payload.user === 'object'
                    ? (event.payload.user as Record<string, unknown>)
                    : {};
                const declinedByUserId = typeof rawUser.id === 'string' ? rawUser.id : undefined;
                setOutgoingRequests((prev) =>
                  prev.filter(
                    (r) =>
                      (!requestId || r.id !== requestId) &&
                      (!declinedByUserId || r.user.id !== declinedByUserId)
                  )
                );
                void cb.refreshFriendRequests(true);
                break;
              }
              case 'FRIEND_REQUEST_CANCELLED': {
                const requestId =
                  typeof event.payload.requestId === 'string' ? event.payload.requestId : undefined;
                const rawUser =
                  event.payload.user && typeof event.payload.user === 'object'
                    ? (event.payload.user as Record<string, unknown>)
                    : {};
                const cancelledByUserId = typeof rawUser.id === 'string' ? rawUser.id : undefined;
                setIncomingRequests((prev) =>
                  prev.filter(
                    (r) =>
                      (!requestId || r.id !== requestId) &&
                      (!cancelledByUserId || r.user.id !== cancelledByUserId)
                  )
                );
                void cb.refreshFriendRequests(true);
                break;
              }
              case 'FRIEND_REMOVED': {
                const rawUser =
                  event.payload.user && typeof event.payload.user === 'object'
                    ? (event.payload.user as Record<string, unknown>)
                    : {};
                const removedByUserId = typeof rawUser.id === 'string' ? rawUser.id : undefined;
                if (removedByUserId) {
                  setFriends((prev) => prev.filter((f) => f.id !== removedByUserId));
                }
                void cb.refreshFriends(true);
                scheduleLeaderboardRefresh('points');
                scheduleLeaderboardRefresh('streak');
                if (leaderboardsRef.current.steps && !leaderboardsRef.current.steps.disabled) {
                  scheduleLeaderboardRefresh('steps');
                }
                break;
              }
              case 'FRIEND_OVERTAKE': {
                const rawOvertaker =
                  event.payload.overtaker && typeof event.payload.overtaker === 'object'
                    ? (event.payload.overtaker as Record<string, unknown>)
                    : {};
                const overtakerId =
                  typeof rawOvertaker.id === 'string' ? rawOvertaker.id : undefined;
                const displayName =
                  (typeof rawOvertaker.displayName === 'string' && rawOvertaker.displayName) ||
                  resolveKnownUserName(overtakerId);
                const targetMetric =
                  fromBackendLeaderboardMetric(event.payload.metric) ?? 'points';
                scheduleLeaderboardRefresh(targetMetric);
                cb.triggerGameEvent({
                  ...event,
                  payload: {
                    ...event.payload,
                    overtaker: displayName
                      ? { ...rawOvertaker, displayName }
                      : rawOvertaker,
                  },
                });
                break;
              }
              default:
                break;
            }
          },
        },
        {
          destination: '/user/queue/leaderboard',
          onMessage: (frame) => {
            const event = parseGameEvent(frame.body);
            if (
              !event ||
              (event.type !== 'LEADERBOARD_UPDATE' &&
                event.type !== 'LEADERBOARD_VISIBILITY_CHANGED')
            ) {
              return;
            }
            const frontendMetric = fromBackendLeaderboardMetric(event.payload.metric);
            if (frontendMetric) {
              scheduleLeaderboardRefresh(frontendMetric);
              if (
                event.type === 'LEADERBOARD_UPDATE' &&
                frontendMetric === 'streak' &&
                event.payload.userId === activeUserId
              ) {
                void refreshCallbacksRef.current.refreshStreak(true);
              }
            }
          },
        },
      ],
    });

    if (Platform.OS === 'web' || AppState.currentState === 'active') {
      client.start();
    }

    const appStateSub =
      Platform.OS !== 'web'
        ? AppState.addEventListener('change', (nextState) => {
            if (nextState === 'active') {
              client.start();
            } else if (nextState === 'background') {
              client.stop();
            }
          })
        : null;

    return () => {
      appStateSub?.remove();
      for (const timer of debounceTimers.values()) {
        clearTimeout(timer);
      }
      debounceTimers.clear();
      client.stop();
      setRealtimeStatus('disconnected');
    };
  }, [activeUserId, auth?.status, auth?.user?.emailVerified]);

  const freezeStreak = useCallback((): boolean => {
    if (!IS_DEMO_MODE) return false;
    if (streak.freezeDaysRemaining <= 0 || streak.isFrozenToday) return false;
    setStreak((prev) => ({
      ...prev,
      freezeDaysRemaining: prev.freezeDaysRemaining - 1,
      isFrozenToday: true,
      atRisk: false,
    }));
    return true;
  }, [streak.freezeDaysRemaining, streak.isFrozenToday]);

  const unlockBadge = useCallback(
    (badgeId: string) => {
      setBadges((prev) =>
        prev.map((b) => {
          if (b.id === badgeId && !b.isUnlocked) {
            const unlockedBadge = {
              ...b,
              isUnlocked: true,
              unlockedAt: formatBadgeEarnedDate(new Date().toISOString()),
            };
            triggerGameEvent({
              type: 'BADGE_EARNED',
              version: 1,
              ts: new Date().toISOString(),
              payload: {
                badge: {
                  id: b.id,
                  name: b.title,
                  ruleType: b.ruleType,
                  threshold: b.threshold ?? null,
                },
                badgeTitle: b.title,
                iconGlyph: b.iconGlyph,
                points: b.points ?? 0,
              },
            });
            return unlockedBadge;
          }
          return b;
        })
      );
    },
    [triggerGameEvent]
  );

  const sendFriendRequest = useCallback(
    (username: string): boolean => {
      const clean = username.trim().toLowerCase();
      if (!clean) return false;
      const exists = friends.some((f) => f.username.toLowerCase() === clean);
      if (exists) return false;

      const newFriend: Friend = {
        id: `friend-${Date.now()}`,
        name: username,
        username: clean,
        avatarGlyph: '👋',
        streak: 1,
        points: 50,
        weeklySteps: 12000,
        isSharing: true,
        status: 'pending_sent',
        since: 'Hôm nay',
      };

      setFriends((prev) => [...prev, newFriend]);
      setOutgoingRequests((prev) => [
        ...prev,
        {
          id: `req-out-${Date.now()}`,
          user: { id: newFriend.id, displayName: username },
          status: 'PENDING',
          createdAt: 'Vừa xong',
        },
      ]);
      return true;
    },
    [friends]
  );

  const sendFriendRequestToUser = useCallback(
    async (
      target: SendFriendRequestTarget
    ): Promise<{ success: boolean; message: string }> => {
      if (IS_DEMO_MODE) {
        const clean =
          typeof target === 'string'
            ? target.trim()
            : (target.displayName ?? ('friendCode' in target ? target.friendCode : target.userId)).trim();
        if (!clean) return { success: false, message: 'Vui lòng nhập tên hoặc mã kết bạn' };
        if (gameSettings.friendCode && clean.toUpperCase() === gameSettings.friendCode.toUpperCase()) {
          return { success: false, message: 'Bạn không thể tự kết bạn với chính mình' };
        }
        const existing = friends.find(
          (f) => f.name.toLowerCase() === clean.toLowerCase() || f.username.toLowerCase() === clean.toLowerCase()
        );
        if (existing) {
          return { success: false, message: 'Đã có trong danh sách bạn bè' };
        }
        const ok = sendFriendRequest(clean);
        if (ok) {
          return { success: true, message: `Đã gửi lời mời tới ${clean}` };
        }
        return { success: false, message: 'Gửi lời mời thất bại hoặc đã gửi trước đó' };
      }

      let payload: FriendRequestPayload;
      let label: string;

      if (typeof target === 'string') {
        const clean = target.trim();
        if (!clean) {
          return { success: false, message: 'Vui lòng nhập tên hoặc mã kết bạn' };
        }
        if (/^[a-zA-Z0-9]{8}$/.test(clean)) {
          const code = clean.toUpperCase();
          if (gameSettings.friendCode && code === gameSettings.friendCode.toUpperCase()) {
            return { success: false, message: 'Bạn không thể tự kết bạn với chính mình' };
          }
          payload = { friendCode: code };
          label = code;
        } else {
          return {
            success: false,
            message: 'Vui lòng chọn người dùng từ kết quả tìm kiếm hoặc nhập mã kết bạn 8 ký tự',
          };
        }
      } else if ('userId' in target) {
        if (!target.userId) {
          return { success: false, message: 'Thiếu thông tin người dùng' };
        }
        if (activeUserId && target.userId === activeUserId) {
          return { success: false, message: 'Bạn không thể tự kết bạn với chính mình' };
        }
        payload = { userId: target.userId };
        label = target.displayName || 'người dùng này';
      } else {
        const code = target.friendCode.trim().toUpperCase();
        if (!code) {
          return { success: false, message: 'Vui lòng nhập mã kết bạn' };
        }
        if (gameSettings.friendCode && code === gameSettings.friendCode.toUpperCase()) {
          return { success: false, message: 'Bạn không thể tự kết bạn với chính mình' };
        }
        payload = { friendCode: code };
        label = target.displayName || code;
      }

      try {
        const created = await sendFriendRequestApi(payload);
        const addressee = created.addressee;
        const resolvedAvatar = resolveMediaImageUri(addressee.avatarUrl, API_BASE_URL) ?? undefined;
        if (created.status === 'ACCEPTED') {
          setIncomingRequests((prev) =>
            prev.filter((r) => r.id !== created.id && r.user.id !== addressee.id)
          );
          setOutgoingRequests((prev) =>
            prev.filter((r) => r.id !== created.id && r.user.id !== addressee.id)
          );
          void refreshFriends(true);
          void refreshBadges(true);
          void refreshLeaderboard('points', true);
          return {
            success: true,
            message: `Bạn và ${addressee.displayName || label} đã trở thành bạn bè!`,
          };
        }
        setOutgoingRequests((prev) => {
          if (prev.some((r) => r.id === created.id || r.user.id === addressee.id)) {
            return prev;
          }
          return [
            ...prev,
            {
              id: created.id,
              user: {
                id: addressee.id,
                displayName: addressee.displayName,
                avatarUrl: resolvedAvatar,
              },
              status: created.status,
              createdAt: formatRequestTimestamp(created.createdAt),
            },
          ];
        });
        return {
          success: true,
          message: `Đã gửi lời mời tới ${addressee.displayName || label}`,
        };
      } catch (err) {
        return {
          success: false,
          message: getFriendApiErrorMessage(err, 'gửi lời mời kết bạn'),
        };
      }
    },
    [activeUserId, friends, gameSettings.friendCode, refreshBadges, refreshFriends, refreshLeaderboard, sendFriendRequest]
  );

  const acceptFriendRequest = useCallback((friendId: string) => {
    setFriends((prev) =>
      prev.map((f) => (f.id === friendId ? { ...f, status: 'friend' } : f))
    );
  }, []);

  const respondFriendRequest = useCallback(
    async (
      requestId: string,
      action: 'ACCEPT' | 'DECLINE'
    ): Promise<{ success: boolean; message: string }> => {
      const req = incomingRequests.find((r) => r.id === requestId);
      if (!req) {
        return { success: false, message: 'Không tìm thấy lời mời kết bạn' };
      }

      if (!IS_DEMO_MODE) {
        try {
          await respondFriendRequestApi(requestId, action);
        } catch (err) {
          return {
            success: false,
            message: getFriendApiErrorMessage(
              err,
              action === 'ACCEPT' ? 'chấp nhận lời mời' : 'từ chối lời mời'
            ),
          };
        }
      }

      setIncomingRequests((prev) => prev.filter((r) => r.id !== requestId));
      if (action === 'ACCEPT') {
        const newFriend: Friend = {
          id: req.user.id,
          name: req.user.displayName,
          username: req.user.displayName.toLowerCase().replace(/\s+/g, '_'),
          avatarGlyph: '😊',
          avatarUrl: req.user.avatarUrl,
          streak: 0,
          points: 0,
          weeklySteps: 0,
          isSharing: true,
          status: 'friend',
          since: 'Hôm nay',
        };
        setFriends((prev) =>
          prev.some((f) => f.id === newFriend.id) ? prev : [...prev, newFriend]
        );
        if (!IS_DEMO_MODE) {
          void refreshFriends(true);
          void refreshBadges(true);
          void refreshLeaderboard('points', true);
        }
        return {
          success: true,
          message: `Bạn và ${req.user.displayName} đã trở thành bạn bè!`,
        };
      }

      return { success: true, message: 'Đã từ chối lời mời kết bạn' };
    },
    [incomingRequests, refreshBadges, refreshFriends, refreshLeaderboard]
  );

  const cancelFriendRequest = useCallback(
    async (requestId: string): Promise<{ success: boolean; message: string }> => {
      if (!requestId) {
        return { success: false, message: 'Thiếu mã lời mời kết bạn' };
      }
      if (!IS_DEMO_MODE) {
        try {
          await cancelFriendRequestApi(requestId);
        } catch (err) {
          return {
            success: false,
            message: getFriendApiErrorMessage(err, 'huỷ lời mời kết bạn'),
          };
        }
      }
      setOutgoingRequests((prev) => prev.filter((r) => r.id !== requestId));
      return { success: true, message: 'Đã huỷ lời mời kết bạn' };
    },
    []
  );

  const unfriend = useCallback(
    async (friendId: string): Promise<{ success: boolean; message: string }> => {
      if (!friendId) {
        return { success: false, message: 'Thiếu thông tin bạn bè' };
      }
      if (!IS_DEMO_MODE) {
        try {
          await unfriendApi(friendId);
        } catch (err) {
          return {
            success: false,
            message: getFriendApiErrorMessage(err, 'hủy kết bạn'),
          };
        }
      }
      setFriends((prev) => prev.filter((f) => f.id !== friendId));
      if (!IS_DEMO_MODE) {
        void refreshLeaderboard('points', true);
      }
      return { success: true, message: 'Đã hủy kết bạn' };
    },
    [refreshLeaderboard]
  );

  const updateGameSettings = useCallback(
    async (newSettings: Partial<GameSettings>): Promise<{ success: boolean; message?: string }> => {
      const previous = gameSettingsRef.current;
      const next: GameSettings = { ...previous, ...newSettings };
      gameSettingsRef.current = next;
      setGameSettings(next);

      if (IS_DEMO_MODE) {
        return { success: true };
      }

      try {
        setGameSettingsError(null);
        const updated = await updateGameSettingsApi({
          discoverable: next.discoverable,
          shareStreak: next.shareStreak,
          sharePoints: next.sharePoints,
          shareSteps: next.shareSteps,
        });
        const merged: GameSettings = {
          ...next,
          ...updated,
          friendCode: updated.friendCode ?? next.friendCode,
        };
        gameSettingsRef.current = merged;
        setGameSettings(merged);
        void refreshLeaderboard('points', true);
        return { success: true };
      } catch (err) {
        gameSettingsRef.current = previous;
        setGameSettings(previous);
        const msg = getGameSettingsApiErrorMessage(err);
        setGameSettingsError(msg);
        return { success: false, message: msg };
      }
    },
    [refreshLeaderboard]
  );

  const toggleSharingPrivacy = useCallback(() => {
    const current = gameSettingsRef.current;
    void updateGameSettings({
      sharePoints: !current.sharePoints,
      shareStreak: !current.shareStreak,
    });
  }, [updateGameSettings]);

  const searchUsers = useCallback(
    async (query: string): Promise<UserSearchResult[]> => {
      const trimmed = query.trim();
      if (!trimmed) return [];
      if (gameSettings.friendCode && trimmed.toUpperCase() === gameSettings.friendCode.toUpperCase()) {
        return [];
      }

      if (IS_DEMO_MODE) {
        const q = trimmed.toLowerCase();
        return MOCK_SEARCH_USERS.filter((u) => u.displayName.toLowerCase().includes(q));
      }

      if (trimmed.length < 3) {
        return [];
      }

      let found = await searchUsersApi(trimmed);
      // Fallback to uppercase if user typed a lowercase 8-char friendCode and backend search is case-sensitive
      if (
        found.length === 0 &&
        /^[a-zA-Z0-9]{8}$/.test(trimmed) &&
        trimmed !== trimmed.toUpperCase()
      ) {
        found = await searchUsersApi(trimmed.toUpperCase());
      }

      const mapped = found.map((u) => ({
        ...u,
        avatarUrl: resolveMediaImageUri(u.avatarUrl, API_BASE_URL) ?? undefined,
      }));
      return activeUserId ? mapped.filter((u) => u.id !== activeUserId) : mapped;
    },
    [activeUserId, gameSettings.friendCode]
  );

  const getFriendById = useCallback(
    (id: string): Friend | undefined => {
      return friends.find((f) => f.id === id);
    },
    [friends]
  );

  const userPoints = IS_DEMO_MODE ? 720 : (leaderboards.points?.me?.score ?? 0);

  const getLeaderboard = useCallback(
    (metric: LeaderboardMetric): LeaderboardEntry[] => {
      if (IS_DEMO_MODE) {
        return buildLeaderboard(metric, friends, {
          name: auth?.user?.displayName || 'Tôi',
          avatarUrl: auth?.user?.avatarUrl ?? undefined,
          streak: streak.currentStreak,
          points: userPoints,
          weeklySteps: 48500,
          isSharing: gameSettings.sharePoints,
        });
      }
      return leaderboards[metric]?.entries ?? [];
    },
    [auth?.user?.avatarUrl, auth?.user?.displayName, friends, gameSettings.sharePoints, leaderboards, streak.currentStreak, userPoints]
  );

  const getLeaderboardMe = useCallback(
    (metric: LeaderboardMetric): LeaderboardEntry | null => {
      if (IS_DEMO_MODE) {
        return getLeaderboard(metric).find((e) => e.isCurrentUser) ?? null;
      }
      return leaderboards[metric]?.me ?? null;
    },
    [getLeaderboard, leaderboards]
  );

  const getLeaderboardPeriod = useCallback(
    (metric: LeaderboardMetric): LeaderboardPeriod | null => {
      if (IS_DEMO_MODE) {
        return null;
      }
      return leaderboards[metric]?.period ?? null;
    },
    [leaderboards]
  );

  const isLeaderboardMetricDisabled = useCallback(
    (metric: LeaderboardMetric): boolean => {
      if (IS_DEMO_MODE) {
        return false;
      }
      return Boolean(leaderboards[metric]?.disabled);
    },
    [leaderboards]
  );

  const value: GamificationContextValue = {
    streak,
    isStreakLoading,
    streakError,
    refreshStreak,
    badges,
    isBadgesLoading,
    badgesError,
    refreshBadges,
    friends,
    isFriendsLoading,
    refreshFriends,
    isSharingPrivacy,
    gameSettings,
    isGameSettingsLoading,
    gameSettingsError,
    refreshGameSettings,
    incomingRequests,
    outgoingRequests,
    isFriendRequestsLoading,
    refreshFriendRequests,
    isLeaderboardLoading,
    leaderboardError,
    refreshLeaderboard,
    realtimeStatus,
    activeToast,
    userPoints,
    freezeStreak,
    unlockBadge,
    sendFriendRequest,
    sendFriendRequestToUser,
    acceptFriendRequest,
    respondFriendRequest,
    cancelFriendRequest,
    unfriend,
    toggleSharingPrivacy,
    updateGameSettings,
    getLeaderboard,
    getLeaderboardMe,
    getLeaderboardPeriod,
    isLeaderboardMetricDisabled,
    searchUsers,
    getFriendById,
    dismissToast,
    triggerGameEvent,
  };

  return (
    <GamificationContext.Provider value={value}>
      {children}
    </GamificationContext.Provider>
  );
}

export function useGamification() {
  const ctx = useContext(GamificationContext);
  if (!ctx) throw new Error('useGamification must be used inside GamificationProvider');
  return ctx;
}
