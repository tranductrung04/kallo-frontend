import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AuthContext } from '@/features/auth/AuthProvider';
import { IS_DEMO_MODE } from '@/features/auth/localAccount';
import { NutritionContext } from '@/features/nutrition/NutritionProvider';
import { todayKey } from '@/features/nutrition/utils';
import { getAccessToken } from '@/services/api/tokenStorage';
import { getUserScopedStorageKey } from '@/services/storage/userStorage';
import {
  cancelFriendRequestApi,
  getFriendApiErrorMessage,
  getFriendRequestsApi,
  getFriendsApi,
  getGameSettings,
  getGameSettingsApiErrorMessage,
  getStreak,
  getStreakApiErrorMessage,
  respondFriendRequestApi,
  searchUsersApi,
  sendFriendRequestApi,
  unfriendApi,
  type FriendApiItem,
  type FriendRequestApiResponse,
  type FriendRequestPayload,
} from './api';
import type {
  Badge,
  Challenge,
  Friend,
  FriendRequest,
  GameEvent,
  GameSettings,
  LeaderboardEntry,
  LeaderboardMetric,
  StreakInfo,
  UserSearchResult,
} from './types';
import {
  buildLeaderboard,
  INITIAL_BADGES,
  INITIAL_CHALLENGES,
  INITIAL_FRIENDS,
  INITIAL_GAME_SETTINGS,
  INITIAL_INCOMING_REQUESTS,
  INITIAL_OUTGOING_REQUESTS,
  MOCK_SEARCH_USERS,
} from './utils';

const STORAGE_KEY_PREFIX = IS_DEMO_MODE ? '@kallo/gamification-demo-v1' : '@kallo/gamification-prod-v1';

const createInitialStreak = (): StreakInfo => (IS_DEMO_MODE ? DEMO_STREAK : INITIAL_STREAK);
const createInitialBadges = (): Badge[] =>
  IS_DEMO_MODE
    ? INITIAL_BADGES
    : INITIAL_BADGES.map((b) => ({ ...b, isUnlocked: false, unlockedAt: undefined }));
const createInitialChallenges = (): Challenge[] =>
  IS_DEMO_MODE
    ? INITIAL_CHALLENGES
    : INITIAL_CHALLENGES.map((c) => ({ ...c, isJoined: false, isCompleted: false, currentProgress: 0 }));
const createInitialGameSettings = (): GameSettings =>
  IS_DEMO_MODE
    ? INITIAL_GAME_SETTINGS
    : { ...INITIAL_GAME_SETTINGS, friendCode: '' };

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
  freezeDaysRemaining: 2,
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
  refreshStreak: () => Promise<StreakInfo | null>;
  badges: Badge[];
  challenges: Challenge[];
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
  activeToast: GameEvent | null;
  userPoints: number;
  freezeStreak: () => boolean;
  unlockBadge: (badgeId: string) => void;
  joinChallenge: (challengeId: string) => void;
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
  updateGameSettings: (newSettings: Partial<GameSettings>) => void;
  getLeaderboard: (metric: LeaderboardMetric) => LeaderboardEntry[];
  searchUsers: (query: string) => Promise<UserSearchResult[]>;
  getChallengeById: (id: string) => Challenge | undefined;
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
  const [challenges, setChallenges] = useState<Challenge[]>(createInitialChallenges);
  const [friends, setFriends] = useState<Friend[]>(IS_DEMO_MODE ? INITIAL_FRIENDS : []);
  const [isFriendsLoading, setIsFriendsLoading] = useState(false);
  const [gameSettings, setGameSettings] = useState<GameSettings>(createInitialGameSettings);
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

  const isSharingPrivacy = gameSettings.sharePoints || gameSettings.shareStreak;

  // Tự động kiểm tra và cập nhật streak khi có món ăn được ghi nhận hôm nay (Offline-First)
  useEffect(() => {
    if (!nutrition?.ready) return;
    const today = todayKey();
    const hasMealToday = nutrition.state.foodLogs.some((log) => log.date === today);

    if (hasMealToday) {
      setStreak((prev) => {
        if (prev.todayCompleted && prev.currentStreak > 0) return prev;
        const newCurrent = prev.currentStreak > 0 ? prev.currentStreak : 1;
        return {
          ...prev,
          currentStreak: newCurrent,
          longestStreak: Math.max(prev.longestStreak, newCurrent),
          todayCompleted: true,
          isMaintainedToday: true,
          atRisk: false,
          lastCompletedDate: today,
        };
      });
    }
  }, [nutrition?.ready, nutrition?.state.foodLogs]);

  const foodLogsRef = useRef(nutrition?.state.foodLogs);
  foodLogsRef.current = nutrition?.state.foodLogs;
  const lastStreakFetchRef = useRef<number>(0);
  const inFlightStreakRef = useRef<Promise<StreakInfo | null> | null>(null);
  const lastGameSettingsFetchRef = useRef<number>(0);
  const inFlightGameSettingsRef = useRef<Promise<GameSettings | null> | null>(null);
  const lastFriendRequestsFetchRef = useRef<number>(0);
  const inFlightFriendRequestsRef = useRef<Promise<void> | null>(null);
  const lastFriendsFetchRef = useRef<number>(0);
  const inFlightFriendsRef = useRef<Promise<void> | null>(null);

  const refreshStreak = useCallback(async (): Promise<StreakInfo | null> => {
    if (IS_DEMO_MODE) {
      return null;
    }
    if (inFlightStreakRef.current) {
      return inFlightStreakRef.current;
    }
    if (Date.now() - lastStreakFetchRef.current < 5000) {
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
        let updated: StreakInfo | null = null;
        setStreak((prev) => {
          const today = todayKey();
          const hasMealToday = foodLogsRef.current?.some((log) => log.date === today) ?? false;
          const isTodayDone = res.todayCompleted || hasMealToday;
          const current =
            res.currentStreak > 0
              ? res.currentStreak
              : hasMealToday
              ? Math.max(prev.currentStreak, 1)
              : 0;
          const longest = Math.max(res.longestStreak, current, prev.longestStreak);

          updated = {
            ...prev,
            currentStreak: current,
            longestStreak: longest,
            lastCompletedDate: isTodayDone ? today : (res.lastCompletedDate ?? undefined),
            todayCompleted: isTodayDone,
            isMaintainedToday: isTodayDone,
            atRisk: isTodayDone ? false : res.atRisk,
          };
          return updated;
        });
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
              avatarUrl: otherUser.avatarUrl ?? undefined,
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
          const avatarUrl = (userObj?.avatarUrl ?? item.avatarUrl) || undefined;
          const sinceRaw = item.since ?? item.friendsSince ?? item.createdAt;
          return {
            id,
            name: displayName,
            username: item.username ?? displayName.toLowerCase().replace(/\s+/g, '_'),
            avatarGlyph: '😊',
            avatarUrl,
            streak: item.streak ?? item.currentStreak ?? 0,
            challengeScore: item.challengeScore ?? item.points ?? 0,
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
    setChallenges(createInitialChallenges());
    setFriends(IS_DEMO_MODE ? INITIAL_FRIENDS : []);
    setGameSettings(createInitialGameSettings());
    setGameSettingsError(null);
    setIncomingRequests(IS_DEMO_MODE ? INITIAL_INCOMING_REQUESTS : []);
    setOutgoingRequests(IS_DEMO_MODE ? INITIAL_OUTGOING_REQUESTS : []);
    setActiveToast(null);
    lastStreakFetchRef.current = 0;
    inFlightStreakRef.current = null;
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
            if (Array.isArray(parsed.challenges)) setChallenges(parsed.challenges);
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

  // Fetch streak, game settings, friend requests & friends list once cache is ready and user is signed in
  useEffect(() => {
    if (isReady && (!auth || auth.status === 'signedIn')) {
      void refreshStreak();
      void refreshGameSettings();
      void refreshFriendRequests();
      void refreshFriends();
    }
  }, [
    isReady,
    auth?.status,
    activeUserId,
    refreshStreak,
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
          challenges,
          friends,
          gameSettings,
          incomingRequests,
          outgoingRequests,
        })
      ).catch(() => undefined);
    }
  }, [isReady, storageKey, streak, badges, challenges, friends, gameSettings, incomingRequests, outgoingRequests]);

  const dismissToast = useCallback(() => {
    setActiveToast(null);
  }, []);

  const triggerGameEvent = useCallback((event: GameEvent) => {
    setActiveToast(event);
  }, []);

  const freezeStreak = useCallback((): boolean => {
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
            const unlockedBadge = { ...b, isUnlocked: true, unlockedAt: new Date().toISOString() };
            triggerGameEvent({
              type: 'BADGE_EARNED',
              version: 1,
              ts: new Date().toISOString(),
              payload: { badgeTitle: b.title, iconGlyph: b.iconGlyph, points: b.points ?? 50 },
            });
            return unlockedBadge;
          }
          return b;
        })
      );
    },
    [triggerGameEvent]
  );

  const joinChallenge = useCallback((challengeId: string) => {
    setChallenges((prev) =>
      prev.map((c) => (c.id === challengeId ? { ...c, isJoined: true } : c))
    );
  }, []);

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
        challengeScore: 50,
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
                avatarUrl: addressee.avatarUrl,
              },
              status: created.status,
              createdAt: created.createdAt,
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
    [activeUserId, friends, gameSettings.friendCode, sendFriendRequest]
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
          challengeScore: 0,
          weeklySteps: 0,
          isSharing: true,
          status: 'friend',
          since: 'Hôm nay',
        };
        setFriends((prev) =>
          prev.some((f) => f.id === newFriend.id) ? prev : [...prev, newFriend]
        );
        return {
          success: true,
          message: `Bạn và ${req.user.displayName} đã trở thành bạn bè!`,
        };
      }

      return { success: true, message: 'Đã từ chối lời mời kết bạn' };
    },
    [incomingRequests, triggerGameEvent]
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
      return { success: true, message: 'Đã hủy kết bạn' };
    },
    []
  );

  const toggleSharingPrivacy = useCallback(() => {
    setGameSettings((prev) => ({
      ...prev,
      sharePoints: !prev.sharePoints,
      shareStreak: !prev.shareStreak,
    }));
  }, []);

  const updateGameSettings = useCallback((newSettings: Partial<GameSettings>) => {
    setGameSettings((prev) => ({ ...prev, ...newSettings }));
  }, []);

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

      let found = await searchUsersApi(trimmed);
      // Fallback to uppercase if user typed a lowercase 8-char friendCode and backend search is case-sensitive
      if (
        found.length === 0 &&
        /^[a-zA-Z0-9]{8}$/.test(trimmed) &&
        trimmed !== trimmed.toUpperCase()
      ) {
        found = await searchUsersApi(trimmed.toUpperCase());
      }

      return activeUserId ? found.filter((u) => u.id !== activeUserId) : found;
    },
    [activeUserId, gameSettings.friendCode]
  );

  const getChallengeById = useCallback(
    (id: string): Challenge | undefined => {
      return challenges.find((c) => c.id === id);
    },
    [challenges]
  );

  const getFriendById = useCallback(
    (id: string): Friend | undefined => {
      return friends.find((f) => f.id === id);
    },
    [friends]
  );

  const userPoints = IS_DEMO_MODE ? 720 : 0;

  const getLeaderboard = useCallback(
    (metric: LeaderboardMetric): LeaderboardEntry[] => {
      return buildLeaderboard(metric, friends, {
        name: auth?.user?.displayName || 'Tôi',
        avatarUrl: auth?.user?.avatarUrl ?? undefined,
        streak: streak.currentStreak,
        challengeScore: userPoints,
        weeklySteps: IS_DEMO_MODE ? 48500 : 0,
        isSharing: gameSettings.sharePoints,
      });
    },
    [auth?.user?.avatarUrl, auth?.user?.displayName, friends, streak.currentStreak, userPoints, gameSettings.sharePoints]
  );

  const value: GamificationContextValue = {
    streak,
    isStreakLoading,
    streakError,
    refreshStreak,
    badges,
    challenges,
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
    activeToast,
    userPoints,
    freezeStreak,
    unlockBadge,
    joinChallenge,
    sendFriendRequest,
    sendFriendRequestToUser,
    acceptFriendRequest,
    respondFriendRequest,
    cancelFriendRequest,
    unfriend,
    toggleSharingPrivacy,
    updateGameSettings,
    getLeaderboard,
    searchUsers,
    getChallengeById,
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
