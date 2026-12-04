import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { randomUUID } from 'expo-crypto';
import { api } from '@/services/api/client';
import { getUserScopedStorageKey } from '@/services/storage/userStorage';
import { useOfflineSync } from '@/services/offline';
import { todayKey } from '@/features/nutrition/utils';
import { toast } from '@/components/common';
import { useAuth } from '@/features/auth/AuthProvider';
import { findActivityMeta, mapActivityTypeToBackendCode, mapBackendCodeToActivityType } from './catalog';
import { readNativeHealthData, requestNativeHealthPermission } from './healthNative';
import { prefetchActivityTypesImages } from './sportImages';
import {
  aggregateDailyActivity,
  calculateCaloriesBurned,
  calculateWhr,
  classifyWhrRisk,
  deduplicateSyncLogs,
  estimateStepCalories,
  toLocalDateKey,
} from './utils';
import {
  createActivity,
  createWeightLog,
  deleteActivity,
  deleteWeightLog as apiDeleteWeightLog,
  getActivities,
  getActivityApiErrorMessage,
  getActivitySummary,
  getActivityTypes,
  getHealthSyncStatus,
  getWeightLogs,
  normalizeIntensity,
  syncHealth,
  updateActivity,
  updateWeightLog as apiUpdateWeightLog,
  type ActivityResponse,
  type ActivityTypeResponse,
  type CreateActivityInput,
  type DailyActivityStats,
  type HealthProvider,
  type HealthSyncInput,
  type HealthSyncResponse,
  type HealthSyncStatusResponse,
  type WeightLogResponse,
} from './api';
import type {
  ActivityContextValue,
  ActivityLog,
  ActivityLogInput,
  ActivityState,
  BodyMetricLog,
  HealthSyncLog,
  HealthSyncStatus,
  WeightLogItem,
} from './types';

const STORAGE_KEY_PREFIX = '@kallo/activity-v1';

const initialState: ActivityState = {
  activityLogs: [],
  syncLogs: [],
  bodyMetricLogs: [],
  weightLogs: [],
  dailySummary: {},
  activityTypes: [],
  syncStatus: {
    healthConnect: 'NOT_GRANTED',
    appleHealth: 'NOT_GRANTED',
    deviceSensor: 'NOT_GRANTED',
  },
  lastSyncedAt: {
    healthConnect: null,
    appleHealth: null,
    deviceSensor: null,
  },
  disconnectedProviders: {
    healthConnect: false,
    appleHealth: false,
    deviceSensor: false,
  },
  stepGoal: 3000,
  isLoading: false,
  error: null,
};

function isNetworkError(error: unknown): boolean {
  return axios.isAxiosError(error) && !error.response;
}

function isNotFoundOrDeletedError(error: unknown): boolean {
  if (!axios.isAxiosError(error) || !error.response) return false;
  const status = error.response.status;
  const code = (error.response.data as { error?: { code?: string } } | undefined)?.error?.code;
  return status === 404 || code === 'RECORD_DELETED' || code === 'NOT_FOUND';
}

function generateLocalId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function toActivityLog(res: ActivityResponse, activityTypes?: ActivityTypeResponse[]): ActivityLog {
  const date = toLocalDateKey(res.startedAt);
  const type = mapBackendCodeToActivityType(res.activityType);
  const intensityMap: Record<string, 'low' | 'moderate' | 'high'> = {
    LIGHT: 'low',
    MODERATE: 'moderate',
    VIGOROUS: 'high',
  };
  const backendLabel = activityTypes?.find(
    (item) => item.code.toUpperCase() === (res.activityType || '').toUpperCase()
  )?.nameVi;
  const fallbackName = backendLabel || findActivityMeta(type).name || res.activityType;
  return {
    id: res.id,
    remoteId: res.id,
    clientUuid: res.clientUuid,
    date,
    type,
    name: res.note?.trim() || fallbackName,
    durationMinutes: res.durationMin,
    caloriesBurned: Math.round(Number(res.caloriesBurned) || 0),
    distanceKm: res.distanceKm != null ? Number(res.distanceKm) : undefined,
    intensity: intensityMap[res.intensity] || 'moderate',
    source: (res.source as any) || 'MANUAL',
    timestamp: res.startedAt,
    backendCode: res.activityType,
    note: res.note ?? undefined,
    routePolyline: res.routePolyline ?? undefined,
  };
}

function toWeightLogItem(res: WeightLogResponse): WeightLogItem {
  const date = toLocalDateKey(res.loggedAt);
  return {
    id: res.id,
    clientUuid: res.clientUuid,
    weightKg: Number(res.weightKg),
    loggedAt: res.loggedAt,
    date,
    note: res.note ?? undefined,
  };
}

function sortWeightLogsDesc(logs: WeightLogItem[]): WeightLogItem[] {
  return [...logs].sort((a, b) => {
    const ta = a.loggedAt || a.date || '';
    const tb = b.loggedAt || b.date || '';
    return tb.localeCompare(ta);
  });
}

const ActivityContext = createContext<ActivityContextValue | null>(null);

export function ActivityProvider({ children }: React.PropsWithChildren) {
  const { status, user } = useAuth();
  const { enqueueItem } = useOfflineSync();
  const activeUserId = status === 'signedIn' ? (user?.id ?? null) : null;
  const storageKey = getUserScopedStorageKey(STORAGE_KEY_PREFIX, activeUserId);
  const [state, setState] = useState<ActivityState>(initialState);
  const [ready, setReady] = useState(false);
  const loadedKeyRef = useRef<string | null>(null);
  const stateRef = useRef<ActivityState>(state);
  stateRef.current = state;

  // ── Load cached local state ───────────────────────────────────
  useEffect(() => {
    let active = true;
    loadedKeyRef.current = null;
    setReady(false);
    setState(initialState);

    if (!storageKey) {
      return () => {
        active = false;
      };
    }

    void AsyncStorage.getItem(storageKey)
      .then((val) => {
        if (!active) return;
        if (val) {
          try {
            const parsed = JSON.parse(val);
            setState({
              ...initialState,
              ...parsed,
              syncStatus: { ...initialState.syncStatus, ...parsed?.syncStatus },
              lastSyncedAt: { ...initialState.lastSyncedAt, ...parsed?.lastSyncedAt },
              disconnectedProviders: {
                ...initialState.disconnectedProviders,
                ...parsed?.disconnectedProviders,
              },
            });
          } catch {
            // ignore corrupted local state
          }
        }
        loadedKeyRef.current = storageKey;
        setReady(true);
      })
      .catch(() => {
        if (!active) return;
        loadedKeyRef.current = storageKey;
        setReady(true);
      });

    return () => {
      active = false;
    };
  }, [storageKey]);

  // ── Persist local state whenever it changes ──────────────────
  useEffect(() => {
    if (ready && storageKey && loadedKeyRef.current === storageKey) {
      void AsyncStorage.setItem(storageKey, JSON.stringify(state)).catch(() => undefined);
    }
  }, [ready, storageKey, state]);

  // ── Sync with backend on initial load ─────────────────────────
  const syncWithServer = useCallback(async () => {
    try {
      setState((prev) => ({ ...prev, isLoading: true, error: null }));

      const [activitiesRes, typesRes, statusRes, weightsRes, summaryRes] = await Promise.allSettled([
        getActivities({ size: 100 }),
        getActivityTypes(),
        getHealthSyncStatus(),
        getWeightLogs(),
        getActivitySummary({ date: todayKey() }),
      ]);

      if (typesRes.status === 'fulfilled' && Array.isArray(typesRes.value)) {
        prefetchActivityTypesImages(typesRes.value);
      }

      setState((prev) => {
        const resolvedTypes = typesRes.status === 'fulfilled' ? typesRes.value : prev.activityTypes;

        let updatedLogs = [...prev.activityLogs];
        if (activitiesRes.status === 'fulfilled' && activitiesRes.value.items) {
          const serverLogs = activitiesRes.value.items.map((item) => toActivityLog(item, resolvedTypes));
          const serverMap = new Map(serverLogs.map((item) => [item.clientUuid || item.id, item]));
          // Only retain unsynced local-only records (no remoteId) so deleted server records don't linger
          const localOnly = updatedLogs.filter(
            (l) => !l.remoteId && !(l.clientUuid && serverMap.has(l.clientUuid))
          );
          const mergedServer = serverLogs.map((s) => {
            const localMatch = updatedLogs.find((l) => l.clientUuid === s.clientUuid || l.id === s.id);
            return localMatch ? { ...localMatch, ...s } : s;
          });
          updatedLogs = [...mergedServer, ...localOnly];
        }

        let updatedWeightLogs = [...prev.weightLogs];
        if (weightsRes.status === 'fulfilled' && Array.isArray(weightsRes.value)) {
          updatedWeightLogs = sortWeightLogsDesc(
            weightsRes.value.map((resItem) => {
              const mapped = toWeightLogItem(resItem);
              const localMatch = prev.weightLogs.find(
                (w) =>
                  w.id === mapped.id ||
                  (mapped.clientUuid && w.clientUuid === mapped.clientUuid) ||
                  w.date === mapped.date
              );
              return localMatch?.photoUri ? { ...mapped, photoUri: localMatch.photoUri } : mapped;
            })
          );
        }

        const newSyncStatus = { ...prev.syncStatus };
        const newLastSyncedAt = { ...prev.lastSyncedAt };
        const disconnected = prev.disconnectedProviders ?? {};
        if (statusRes.status === 'fulfilled' && Array.isArray(statusRes.value)) {
          for (const item of statusRes.value) {
            if (item.provider === 'HEALTH_CONNECT') {
              if (!disconnected.healthConnect) newSyncStatus.healthConnect = 'CONNECTED';
              if (item.lastSyncedAt) newLastSyncedAt.healthConnect = item.lastSyncedAt;
            }
            if (item.provider === 'HEALTHKIT') {
              if (!disconnected.appleHealth) newSyncStatus.appleHealth = 'CONNECTED';
              if (item.lastSyncedAt) newLastSyncedAt.appleHealth = item.lastSyncedAt;
            }
            if (item.provider === 'DEVICE_SENSOR') {
              if (!disconnected.deviceSensor) newSyncStatus.deviceSensor = 'CONNECTED';
              if (item.lastSyncedAt) newLastSyncedAt.deviceSensor = item.lastSyncedAt;
            }
          }
        }

        const updatedDailySummary = { ...prev.dailySummary };
        if (summaryRes.status === 'fulfilled' && Array.isArray(summaryRes.value) && summaryRes.value[0]) {
          updatedDailySummary[todayKey()] = summaryRes.value[0];
        }

        return {
          ...prev,
          activityLogs: updatedLogs,
          weightLogs: updatedWeightLogs,
          activityTypes: resolvedTypes,
          syncStatus: newSyncStatus,
          lastSyncedAt: newLastSyncedAt,
          dailySummary: updatedDailySummary,
          isLoading: false,
        };
      });
    } catch (err) {
      console.warn('[ActivityProvider] Server sync failed (offline fallback active):', err);
      setState((prev) => ({ ...prev, isLoading: false }));
    }
  }, []);

  useEffect(() => {
    if (ready && status === 'signedIn') {
      void syncWithServer();
    }
  }, [ready, status, syncWithServer]);

  // ── Refresh Activities ─────────────────────────────────────────
  const refreshActivities = useCallback(async () => {
    try {
      const res = await getActivities({ size: 100 });
      setState((prev) => {
        const serverLogs = res.items.map((item) => toActivityLog(item, prev.activityTypes));
        const serverMap = new Map(serverLogs.map((item) => [item.clientUuid || item.id, item]));
        const localOnly = prev.activityLogs.filter(
          (l) => !l.remoteId && !(l.clientUuid && serverMap.has(l.clientUuid))
        );
        return {
          ...prev,
          activityLogs: [...serverLogs, ...localOnly],
        };
      });
    } catch (err) {
      const msg = getActivityApiErrorMessage(err);
      setState((prev) => ({ ...prev, error: msg }));
    }
  }, []);

  // ── Refresh Activity Types Catalog ────────────────────────────
  const refreshActivityTypes = useCallback(
    async (options?: { bypassCache?: boolean }): Promise<ActivityTypeResponse[]> => {
      try {
        const types = await getActivityTypes(options);
        if (Array.isArray(types)) {
          prefetchActivityTypesImages(types);
          setState((prev) => ({
            ...prev,
            activityTypes: types,
          }));
          return types;
        }
      } catch (err) {
        console.warn('[ActivityProvider] refreshActivityTypes error:', err);
      }
      return stateRef.current.activityTypes;
    },
    []
  );

  // ── Refresh Weight Logs ───────────────────────────────────────
  const refreshWeightLogs = useCallback(async () => {
    try {
      const res = await getWeightLogs();
      setState((prev) => {
        const items = sortWeightLogsDesc(
          res.map((resItem) => {
            const mapped = toWeightLogItem(resItem);
            const localMatch = prev.weightLogs.find(
              (w) =>
                w.id === mapped.id ||
                (mapped.clientUuid && w.clientUuid === mapped.clientUuid) ||
                w.date === mapped.date
            );
            return localMatch?.photoUri ? { ...mapped, photoUri: localMatch.photoUri } : mapped;
          })
        );
        return { ...prev, weightLogs: items };
      });
    } catch (err) {
      const msg = getActivityApiErrorMessage(err);
      setState((prev) => ({ ...prev, error: msg }));
    }
  }, []);

  // ── Refresh Health Sync Status ────────────────────────────────
  const refreshHealthSyncStatus = useCallback(async (): Promise<HealthSyncStatusResponse[]> => {
    try {
      const statuses = await getHealthSyncStatus();
      setState((prev) => {
        const newSyncStatus = { ...prev.syncStatus };
        const newLastSyncedAt = { ...prev.lastSyncedAt };
        const disconnected = prev.disconnectedProviders ?? {};
        for (const item of statuses) {
          if (item.provider === 'HEALTH_CONNECT') {
            if (!disconnected.healthConnect) newSyncStatus.healthConnect = 'CONNECTED';
            if (item.lastSyncedAt) newLastSyncedAt.healthConnect = item.lastSyncedAt;
          } else if (item.provider === 'HEALTHKIT') {
            if (!disconnected.appleHealth) newSyncStatus.appleHealth = 'CONNECTED';
            if (item.lastSyncedAt) newLastSyncedAt.appleHealth = item.lastSyncedAt;
          } else if (item.provider === 'DEVICE_SENSOR') {
            if (!disconnected.deviceSensor) newSyncStatus.deviceSensor = 'CONNECTED';
            if (item.lastSyncedAt) newLastSyncedAt.deviceSensor = item.lastSyncedAt;
          }
        }
        return {
          ...prev,
          syncStatus: newSyncStatus,
          lastSyncedAt: newLastSyncedAt,
        };
      });
      return statuses;
    } catch (err) {
      console.warn('[ActivityProvider] refreshHealthSyncStatus error:', err);
      return [];
    }
  }, []);

  // ── Fetch Summary ─────────────────────────────────────────────
  const fetchSummary = useCallback(async (params?: { date?: string; from?: string; to?: string }) => {
    try {
      const stats = await getActivitySummary(params);
      if (stats.length > 0) {
        setState((prev) => {
          const copy = { ...prev.dailySummary };
          for (const item of stats) {
            copy[item.date] = item;
          }
          return { ...prev, dailySummary: copy };
        });
      }
      return stats;
    } catch (err) {
      const msg = getActivityApiErrorMessage(err);
      setState((prev) => ({ ...prev, error: msg }));
      return [];
    }
  }, []);

  // ── Add Activity Log ──────────────────────────────────────────
  const addActivityLog = useCallback(
    (input: ActivityLogInput): ActivityLog => {
      const meta = findActivityMeta(input.type);
      const currentState = stateRef.current;
      const latestWeight =
        currentState.weightLogs.length > 0 ? currentState.weightLogs[0].weightKg : 65;
      const calories =
        input.caloriesBurned ??
        calculateCaloriesBurned(meta.met, latestWeight, input.durationMinutes);

      const clientUuid = input.clientUuid || randomUUID();
      const date = input.date || todayKey();

      let startedAt = input.timestamp;
      if (!startedAt) {
        if (date === todayKey()) {
          startedAt = new Date().toISOString();
        } else {
          startedAt = `${date}T12:00:00.000Z`;
        }
      }

      const backendActivityType = mapActivityTypeToBackendCode(
        input.type,
        currentState.activityTypes,
        input.backendCode
      );

      const log: ActivityLog = {
        ...input,
        id: clientUuid,
        clientUuid,
        date,
        name: input.name || meta.name,
        caloriesBurned: calories,
        source: input.source || 'MANUAL',
        timestamp: startedAt,
        backendCode: backendActivityType,
      };

      const prevSummarySnapshot = currentState.dailySummary[date];

      // Optimistic update
      setState((prev) => {
        const nextLogs = [
          log,
          ...prev.activityLogs.filter(
            (item) => item.clientUuid !== clientUuid && item.id !== clientUuid
          ),
        ];
        const prevSummary = prev.dailySummary[date];
        const updatedDailySummary = { ...prev.dailySummary };
        if (prevSummary) {
          updatedDailySummary[date] = {
            ...prevSummary,
            activityCalories: (prevSummary.activityCalories || 0) + calories,
            totalCaloriesBurned: (prevSummary.totalCaloriesBurned || 0) + calories,
            activeMinutes: (prevSummary.activeMinutes || 0) + input.durationMinutes,
          };
        } else {
          updatedDailySummary[date] = {
            date,
            totalSteps: 0,
            activityCalories: calories,
            stepCalories: 0,
            totalCaloriesBurned: calories,
            activeMinutes: input.durationMinutes,
            averageHeartRate: null,
            maxHeartRate: null,
            weightKg: latestWeight,
            stepsSource: null,
          };
        }
        return {
          ...prev,
          activityLogs: nextLogs,
          dailySummary: updatedDailySummary,
          error: null,
        };
      });

      const createPayload: CreateActivityInput = {
        clientUuid,
        activityType: backendActivityType,
        intensity: normalizeIntensity(input.intensity),
        startedAt,
        durationMin: input.durationMinutes,
        distanceKm: input.distanceKm,
        note: input.name || meta.name,
        source: input.source === 'GPS' || input.source === 'SENSOR' ? input.source : 'MANUAL',
      };

      // Async backend call
      void createActivity(createPayload)
        .then((res) => {
          const syncedCalories = Math.round(Number(res.caloriesBurned) || log.caloriesBurned);
          setState((prev) => ({
            ...prev,
            activityLogs: prev.activityLogs.map((item) =>
              item.clientUuid === clientUuid || item.id === clientUuid
                ? {
                    ...item,
                    id: res.id,
                    remoteId: res.id,
                    caloriesBurned: syncedCalories,
                  }
                : item
            ),
          }));

          if (!input.silentToast) {
            const details = [
              `${log.durationMinutes} phút`,
              log.distanceKm ? `${log.distanceKm} km` : null,
              `-${syncedCalories} kcal`,
            ]
              .filter(Boolean)
              .join(' • ');

            toast.success(`Đã ghi nhận ${log.name} (${details})`, {
              title: 'Thêm hoạt động thành công',
            });
          }

          void getActivitySummary({ date })
            .then((stats) => {
              if (stats && stats[0]) {
                setState((prev) => ({
                  ...prev,
                  dailySummary: { ...prev.dailySummary, [date]: stats[0] },
                }));
              }
            })
            .catch(() => undefined);
        })
        .catch((err) => {
          const msg = getActivityApiErrorMessage(err);
          console.warn('[ActivityProvider] createActivity backend error:', msg);

          if (isNetworkError(err)) {
            enqueueItem('ACTIVITY_LOG', createPayload, clientUuid);
            if (!input.silentToast) {
              toast.info(`Đã lưu tạm ${log.name}, sẽ tự đồng bộ khi có mạng.`, {
                title: 'Đang ngoại tuyến',
              });
            }
            return;
          }

          // Server rejected (4xx/5xx): rollback optimistic update & notify user
          setState((prev) => {
            const updatedDailySummary = { ...prev.dailySummary };
            if (prevSummarySnapshot) {
              updatedDailySummary[date] = prevSummarySnapshot;
            } else {
              delete updatedDailySummary[date];
            }
            return {
              ...prev,
              activityLogs: prev.activityLogs.filter(
                (item) => item.clientUuid !== clientUuid && item.id !== clientUuid
              ),
              dailySummary: updatedDailySummary,
              error: msg,
            };
          });

          if (!input.silentToast) {
            toast.error(msg, { title: 'Không thể lưu hoạt động' });
          }
        });

      return log;
    },
    [enqueueItem]
  );

  // ── Update Activity Log ───────────────────────────────────────
  const updateActivityLog = useCallback(
    async (
      id: string,
      updates: Partial<
        Pick<ActivityLog, 'type' | 'name' | 'durationMinutes' | 'distanceKm' | 'intensity' | 'date' | 'timestamp' | 'note'>
      > & { backendCode?: string }
    ): Promise<ActivityLog | null> => {
      const currentState = stateRef.current;
      const target = currentState.activityLogs.find(
        (item) => item.id === id || item.clientUuid === id || item.remoteId === id
      );
      if (!target) return null;

      const nextType = updates.type ?? target.type;
      const nextDate = updates.date ?? target.date;
      const nextDuration = updates.durationMinutes ?? target.durationMinutes;
      const nextDistance = updates.distanceKm !== undefined ? updates.distanceKm : target.distanceKm;
      const nextIntensity = updates.intensity ?? target.intensity;
      const nextName = updates.name ?? target.name;
      const nextStartedAt =
        updates.timestamp ??
        target.timestamp ??
        (nextDate === todayKey() ? new Date().toISOString() : `${nextDate}T12:00:00.000Z`);

      const optimisticLog: ActivityLog = {
        ...target,
        type: nextType,
        date: nextDate,
        durationMinutes: nextDuration,
        distanceKm: nextDistance,
        intensity: nextIntensity,
        name: nextName,
        note: updates.note ?? nextName,
        timestamp: nextStartedAt,
      };

      setState((prev) => ({
        ...prev,
        activityLogs: prev.activityLogs.map((item) =>
          item.id === target.id ? optimisticLog : item
        ),
        error: null,
      }));

      if (!target.remoteId) {
        return optimisticLog;
      }

      try {
        const res = await updateActivity(target.remoteId, {
          activityType: mapActivityTypeToBackendCode(nextType, currentState.activityTypes, updates.backendCode),
          intensity: normalizeIntensity(nextIntensity),
          startedAt: nextStartedAt,
          durationMin: nextDuration,
          distanceKm: nextDistance,
          note: updates.note ?? nextName,
          clientUpdatedAt: new Date().toISOString(),
        });
        const synced = toActivityLog(res, currentState.activityTypes);
        setState((prev) => ({
          ...prev,
          activityLogs: prev.activityLogs.map((item) =>
            item.id === target.id || item.remoteId === res.id ? synced : item
          ),
        }));
        void getActivitySummary({ date: synced.date })
          .then((stats) => {
            if (stats[0]) {
              setState((prev) => ({
                ...prev,
                dailySummary: { ...prev.dailySummary, [synced.date]: stats[0] },
              }));
            }
          })
          .catch(() => undefined);
        return synced;
      } catch (err) {
        const msg = getActivityApiErrorMessage(err);
        console.warn('[ActivityProvider] updateActivity error:', msg);
        setState((prev) => ({
          ...prev,
          activityLogs: prev.activityLogs.map((item) => (item.id === target.id ? target : item)),
          error: msg,
        }));
        toast.error(msg, { title: 'Không thể cập nhật hoạt động' });
        return null;
      }
    },
    []
  );

  // ── Delete Activity Log ───────────────────────────────────────
  const deleteActivityLog = useCallback((id: string) => {
    const currentState = stateRef.current;
    const target = currentState.activityLogs.find(
      (item) => item.id === id || item.clientUuid === id || item.remoteId === id
    );
    const date = target?.date;
    const targetCalories = target?.caloriesBurned || 0;
    const targetDuration = target?.durationMinutes || 0;
    const prevSummarySnapshot = date ? currentState.dailySummary[date] : undefined;

    setState((prev) => {
      const nextLogs = prev.activityLogs.filter(
        (item) => item.id !== id && item.clientUuid !== id && item.remoteId !== id
      );
      const updatedDailySummary = { ...prev.dailySummary };
      if (date && updatedDailySummary[date]) {
        const curr = updatedDailySummary[date];
        updatedDailySummary[date] = {
          ...curr,
          activityCalories: Math.max(0, (curr.activityCalories || 0) - targetCalories),
          totalCaloriesBurned: Math.max(0, (curr.totalCaloriesBurned || 0) - targetCalories),
          activeMinutes: Math.max(0, (curr.activeMinutes || 0) - targetDuration),
        };
      }
      return {
        ...prev,
        activityLogs: nextLogs,
        dailySummary: updatedDailySummary,
      };
    });

    // If this record was never synced to the server, no remote DELETE is needed
    if (target && !target.remoteId) {
      return;
    }

    const apiId = target?.remoteId || id;
    void deleteActivity(apiId)
      .then(() => {
        if (date) {
          void getActivitySummary({ date })
            .then((stats) => {
              if (stats && stats[0]) {
                setState((prev) => ({
                  ...prev,
                  dailySummary: { ...prev.dailySummary, [date]: stats[0] },
                }));
              }
            })
            .catch(() => undefined);
        }
      })
      .catch((err) => {
        if (isNotFoundOrDeletedError(err)) return;
        const msg = getActivityApiErrorMessage(err);
        console.warn('[ActivityProvider] deleteActivity error:', msg);
        // Rollback optimistic deletion
        if (target) {
          setState((prev) => {
            const updatedDailySummary = { ...prev.dailySummary };
            if (date && prevSummarySnapshot) {
              updatedDailySummary[date] = prevSummarySnapshot;
            }
            return {
              ...prev,
              activityLogs: [target, ...prev.activityLogs],
              dailySummary: updatedDailySummary,
              error: msg,
            };
          });
        }
        toast.error(msg, { title: 'Không thể xoá hoạt động' });
      });
  }, []);

  // ── Weight Logs ───────────────────────────────────────────────
  const addWeightLog = useCallback(
    async (
      weightKg: number,
      date = todayKey(),
      note?: string,
      photoUri?: string
    ): Promise<WeightLogItem | null> => {
      if (!Number.isFinite(weightKg) || weightKg < 20 || weightKg > 300) return null;
      const clientUuid = randomUUID();
      const loggedAt = date === todayKey() ? new Date().toISOString() : `${date}T12:00:00.000Z`;
      const prevWeightLogs = stateRef.current.weightLogs;

      const localItem: WeightLogItem = {
        id: clientUuid,
        clientUuid,
        weightKg,
        loggedAt,
        date,
        note,
        photoUri,
      };

      setState((prev) => ({
        ...prev,
        weightLogs: sortWeightLogsDesc([localItem, ...prev.weightLogs.filter((w) => w.date !== date)]),
        error: null,
      }));

      const payload = { clientUuid, weightKg, loggedAt, note };
      try {
        const res = await createWeightLog(payload);
        const savedItem: WeightLogItem = {
          ...toWeightLogItem(res),
          ...(photoUri ? { photoUri } : {}),
        };
        setState((prev) => ({
          ...prev,
          weightLogs: sortWeightLogsDesc(
            prev.weightLogs.map((w) => (w.clientUuid === clientUuid ? savedItem : w))
          ),
        }));
        return savedItem;
      } catch (err) {
        const msg = getActivityApiErrorMessage(err);
        console.warn('[ActivityProvider] createWeightLog error:', msg);
        if (isNetworkError(err)) {
          enqueueItem('WEIGHT_LOG', payload, clientUuid);
          toast.info('Đã lưu cân nặng ngoại tuyến, sẽ tự đồng bộ khi có mạng.', {
            title: 'Đang ngoại tuyến',
          });
          return localItem;
        }
        // Rollback on server rejection
        setState((prev) => ({
          ...prev,
          weightLogs: prevWeightLogs,
          error: msg,
        }));
        toast.error(msg, { title: 'Không thể lưu cân nặng' });
        return null;
      }
    },
    [enqueueItem]
  );

  const updateWeightLog = useCallback(
    async (id: string, weightKg: number, date?: string, note?: string): Promise<WeightLogItem | null> => {
      if (!Number.isFinite(weightKg) || weightKg < 20 || weightKg > 300) return null;
      const prevWeightLogs = stateRef.current.weightLogs;
      const target = prevWeightLogs.find((w) => w.id === id || w.clientUuid === id);
      if (!target) return null;

      const nextDate = date ?? target.date;
      const nextLoggedAt =
        date && date !== target.date
          ? date === todayKey()
            ? new Date().toISOString()
            : `${date}T12:00:00.000Z`
          : target.loggedAt;

      const optimistic: WeightLogItem = {
        ...target,
        weightKg,
        date: nextDate,
        loggedAt: nextLoggedAt,
        note: note !== undefined ? note : target.note,
      };

      setState((prev) => ({
        ...prev,
        weightLogs: prev.weightLogs.map((w) => (w.id === target.id ? optimistic : w)),
        error: null,
      }));

      try {
        const res = await apiUpdateWeightLog(target.id, {
          weightKg,
          loggedAt: nextLoggedAt,
          note: note !== undefined ? note : target.note,
          clientUpdatedAt: new Date().toISOString(),
        });
        const synced = toWeightLogItem(res);
        setState((prev) => ({
          ...prev,
          weightLogs: prev.weightLogs.map((w) => (w.id === target.id ? synced : w)),
        }));
        return synced;
      } catch (err) {
        const msg = getActivityApiErrorMessage(err);
        console.warn('[ActivityProvider] updateWeightLog error:', msg);
        setState((prev) => ({
          ...prev,
          weightLogs: prevWeightLogs,
          error: msg,
        }));
        toast.error(msg, { title: 'Không thể cập nhật cân nặng' });
        return null;
      }
    },
    []
  );

  const deleteWeightLog = useCallback(async (id: string): Promise<boolean> => {
    const prevWeightLogs = stateRef.current.weightLogs;
    const target = prevWeightLogs.find((w) => w.id === id || w.clientUuid === id);

    setState((prev) => ({
      ...prev,
      weightLogs: prev.weightLogs.filter((w) => w.id !== id && w.clientUuid !== id),
    }));

    // If local-only unsynced weight log (id === clientUuid), no remote delete needed
    if (target && target.clientUuid && target.id === target.clientUuid) {
      return true;
    }

    try {
      await apiDeleteWeightLog(target?.id || id);
      return true;
    } catch (err) {
      if (isNotFoundOrDeletedError(err)) return true;
      const msg = getActivityApiErrorMessage(err);
      console.warn('[ActivityProvider] deleteWeightLog error:', msg);
      setState((prev) => ({
        ...prev,
        weightLogs: prevWeightLogs,
        error: msg,
      }));
      toast.error(msg, { title: 'Không thể xoá bản ghi cân nặng' });
      return false;
    }
  }, []);

  const getActivitiesForDate = useCallback(
    (date: string) => {
      const dayKey = toLocalDateKey(date);
      return state.activityLogs.filter((item) => toLocalDateKey(item.date) === dayKey);
    },
    [state.activityLogs]
  );

  const getTotalCaloriesBurnedForDate = useCallback(
    (date: string) => {
      const dayKey = toLocalDateKey(date);
      const serverSummary = state.dailySummary[dayKey];
      // Prefer server-aggregated summary when available so backend deduplication (FR-ACT-08) is respected
      if (serverSummary && serverSummary.totalCaloriesBurned != null) {
        return Math.round(Number(serverSummary.totalCaloriesBurned));
      }
      const summary = aggregateDailyActivity(state.activityLogs, state.syncLogs, dayKey);
      return summary.totalCaloriesBurned;
    },
    [state.activityLogs, state.syncLogs, state.dailySummary]
  );

  const getTotalStepsForDate = useCallback(
    (date: string) => {
      const dayKey = toLocalDateKey(date);
      const serverSummary = state.dailySummary[dayKey];
      if (serverSummary && serverSummary.totalSteps != null) {
        return Number(serverSummary.totalSteps);
      }
      const summary = aggregateDailyActivity(state.activityLogs, state.syncLogs, dayKey);
      return summary.totalSteps;
    },
    [state.activityLogs, state.syncLogs, state.dailySummary]
  );

  // ── Health Permission & Connection ────────────────────────────
  const requestHealthPermission = useCallback(
    async (source: 'HEALTH_CONNECT' | 'APPLE_HEALTH' | 'DEVICE_SENSOR'): Promise<HealthSyncStatus> => {
      const key =
        source === 'HEALTH_CONNECT'
          ? 'healthConnect'
          : source === 'APPLE_HEALTH'
          ? 'appleHealth'
          : 'deviceSensor';
      const permStatus = await requestNativeHealthPermission(source);
      setState((prev) => ({
        ...prev,
        syncStatus: {
          ...prev.syncStatus,
          [key]: permStatus,
        },
        disconnectedProviders: {
          ...prev.disconnectedProviders,
          [key]: permStatus !== 'CONNECTED',
        },
      }));
      return permStatus;
    },
    []
  );

  const disconnectHealth = useCallback(
    async (source: 'HEALTH_CONNECT' | 'APPLE_HEALTH' | 'DEVICE_SENSOR'): Promise<void> => {
      const key =
        source === 'HEALTH_CONNECT'
          ? 'healthConnect'
          : source === 'APPLE_HEALTH'
          ? 'appleHealth'
          : 'deviceSensor';
      setState((prev) => ({
        ...prev,
        syncStatus: {
          ...prev.syncStatus,
          [key]: 'NOT_GRANTED',
        },
        disconnectedProviders: {
          ...prev.disconnectedProviders,
          [key]: true,
        },
      }));
    },
    []
  );

  const isHealthSyncConnected = useCallback(
    (preferredSource?: 'HEALTH_CONNECT' | 'APPLE_HEALTH'): boolean => {
      const source = preferredSource || (Platform.OS === 'ios' ? 'APPLE_HEALTH' : 'HEALTH_CONNECT');
      const key = source === 'APPLE_HEALTH' ? 'appleHealth' : 'healthConnect';
      return state.syncStatus[key] === 'CONNECTED';
    },
    [state.syncStatus]
  );

  // ── Health Data Sync ──────────────────────────────────────────
  const syncHealthData = useCallback(
    async (
      preferredSource?: 'HEALTH_CONNECT' | 'APPLE_HEALTH' | 'DEVICE_SENSOR',
      options?: {
        steps?: number;
        heartRate?: number;
        heartRateMin?: number;
        heartRateMax?: number;
        date?: string;
      }
    ): Promise<{
      success: boolean;
      newSteps: number;
      newCalories: number;
      duplicate: boolean;
      response?: HealthSyncResponse;
      error?: string;
    }> => {
      const source: 'HEALTH_CONNECT' | 'APPLE_HEALTH' | 'DEVICE_SENSOR' =
        preferredSource || (Platform.OS === 'ios' ? 'APPLE_HEALTH' : 'HEALTH_CONNECT');
      const date = options?.date || todayKey();

      const now = new Date();
      const [yStr, mStr, dStr] = date.split('-');
      const targetYear = Number(yStr) || now.getFullYear();
      const targetMonth = (Number(mStr) || now.getMonth() + 1) - 1;
      const targetDay = Number(dStr) || now.getDate();
      const startDate = new Date(targetYear, targetMonth, targetDay, 0, 0, 0, 0);
      const endDate =
        date === todayKey()
          ? now
          : new Date(targetYear, targetMonth, targetDay, 23, 59, 59, 999);

      const hasExplicitInput =
        options?.steps !== undefined || options?.heartRate !== undefined;

      let realSteps: number | null = options?.steps ?? null;
      let realHeartRate: number | null = options?.heartRate ?? null;
      let realHeartRateMin: number | null = options?.heartRateMin ?? null;
      let realHeartRateMax: number | null = options?.heartRateMax ?? null;
      let dataOrigin: string | undefined;

      if (!hasExplicitInput) {
        const nativeData = await readNativeHealthData(source, startDate, endDate);
        if (!nativeData.available) {
          const errMsg =
            nativeData.error ||
            'Không thể đọc dữ liệu thực từ thiết bị. Vui lòng kiểm tra quyền truy cập sức khoẻ.';
          setState((prev) => ({ ...prev, error: errMsg }));
          return {
            success: false,
            newSteps: 0,
            newCalories: 0,
            duplicate: false,
            error: errMsg,
          };
        }
        realSteps = nativeData.steps;
        realHeartRate = nativeData.heartRateAvg;
        realHeartRateMin = nativeData.heartRateMin;
        realHeartRateMax = nativeData.heartRateMax;
        dataOrigin = nativeData.dataOrigin;
      }

      const startOfDay = startDate.toISOString();
      const endOfDay = endDate.toISOString();

      const provider: HealthProvider =
        source === 'APPLE_HEALTH'
          ? 'HEALTHKIT'
          : source === 'DEVICE_SENSOR'
          ? 'DEVICE_SENSOR'
          : 'HEALTH_CONNECT';

      const records: HealthSyncInput['records'] = [];
      if (realSteps !== null && Number.isFinite(realSteps) && realSteps >= 0) {
        records.push({
          dataType: 'STEPS',
          externalId: `steps-${source.toLowerCase()}-${date}`,
          startTime: startOfDay,
          endTime: endOfDay,
          value: Math.round(realSteps),
          ...(dataOrigin ? { dataOrigin } : {}),
        });
      }
      if (realHeartRate !== null && Number.isFinite(realHeartRate) && realHeartRate > 0) {
        records.push({
          dataType: 'HEART_RATE',
          externalId: `hr-${source.toLowerCase()}-${date}`,
          startTime: startOfDay,
          endTime: endOfDay,
          value: Math.round(realHeartRate),
          ...(realHeartRateMin !== null ? { valueMin: Math.round(realHeartRateMin) } : {}),
          ...(realHeartRateMax !== null ? { valueMax: Math.round(realHeartRateMax) } : {}),
          ...(dataOrigin ? { dataOrigin } : {}),
        });
      }

      if (records.length === 0) {
        // Device returned no step or heart rate samples for this range; sync server summary only
        try {
          const stats = await getActivitySummary({ date });
          if (stats[0]) {
            setState((prev) => ({
              ...prev,
              dailySummary: { ...prev.dailySummary, [date]: stats[0] },
            }));
          }
        } catch {
          // ignore
        }
        return {
          success: true,
          newSteps: 0,
          newCalories: 0,
          duplicate: true,
        };
      }

      const syncPayload: HealthSyncInput = { provider, records };

      try {
        const syncRes = await syncHealth(syncPayload);

        if (syncRes.rejected && syncRes.rejected.length > 0) {
          console.warn('[ActivityProvider] syncHealth rejected records:', syncRes.rejected);
        }

        const currentState = stateRef.current;
        const externalId = `sync-${source.toLowerCase()}-${date}`;
        const existingToday = currentState.syncLogs.find(
          (l) => l.date === date && l.source === source && l.externalId === externalId
        );

        let serverSummary: DailyActivityStats | undefined;
        try {
          const stats = await getActivitySummary({ date });
          serverSummary = stats[0];
        } catch {
          // ignore summary refresh failure
        }

        const syncedSteps =
          serverSummary?.totalSteps != null
            ? Number(serverSummary.totalSteps)
            : realSteps ?? 0;
        const latestWeight =
          currentState.weightLogs.length > 0 ? currentState.weightLogs[0].weightKg : 65;
        const syncedCalories =
          serverSummary?.stepCalories != null
            ? Math.round(Number(serverSummary.stepCalories))
            : estimateStepCalories(syncedSteps, latestWeight);
        const syncedHeartRate =
          serverSummary?.averageHeartRate != null
            ? Math.round(Number(serverSummary.averageHeartRate))
            : realHeartRate ?? undefined;

        const incoming: HealthSyncLog = {
          id: existingToday ? existingToday.id : generateLocalId('sync'),
          date,
          source,
          externalId,
          steps: syncedSteps,
          caloriesBurned: syncedCalories,
          heartRateAvg: syncedHeartRate,
          heartRateMin: realHeartRateMin ?? undefined,
          heartRateMax: realHeartRateMax ?? undefined,
          syncedAt: new Date().toISOString(),
          status: 'SUCCESS',
        };

        const result = deduplicateSyncLogs(currentState.syncLogs, incoming);
        const key =
          source === 'HEALTH_CONNECT'
            ? 'healthConnect'
            : source === 'APPLE_HEALTH'
            ? 'appleHealth'
            : 'deviceSensor';

        setState((prev) => ({
          ...prev,
          syncLogs: result.updated,
          syncStatus: {
            ...prev.syncStatus,
            [key]: 'CONNECTED',
          },
          disconnectedProviders: {
            ...prev.disconnectedProviders,
            [key]: false,
          },
          lastSyncedAt: {
            ...prev.lastSyncedAt,
            [key]: incoming.syncedAt,
          },
          dailySummary: serverSummary
            ? { ...prev.dailySummary, [date]: serverSummary }
            : prev.dailySummary,
          error: null,
        }));

        return {
          success: syncRes.rejected.length < syncPayload.records.length,
          newSteps: result.deltaSteps,
          newCalories: result.deltaCalories,
          duplicate: result.isDuplicate && syncRes.unchanged === syncPayload.records.length,
          response: syncRes,
        };
      } catch (err) {
        const msg = getActivityApiErrorMessage(err);
        console.warn('[ActivityProvider] syncHealth error:', msg);
        setState((prev) => ({ ...prev, error: msg }));
        return {
          success: false,
          newSteps: 0,
          newCalories: 0,
          duplicate: false,
          error: msg,
        };
      }
    },
    []
  );

  const addBodyMetricLog = useCallback(
    (
      waistCm: number,
      hipCm: number,
      gender: 'male' | 'female' | 'other' = 'male',
      date: string = todayKey()
    ): BodyMetricLog | null => {
      if (waistCm <= 0 || hipCm <= 0) return null;
      const whr = calculateWhr(waistCm, hipCm);
      const risk = classifyWhrRisk(whr, gender);

      const log: BodyMetricLog = {
        id: generateLocalId('whr'),
        date,
        waistCm,
        hipCm,
        whr,
        riskLevel: risk.riskLevel,
        riskLabel: risk.riskLabel,
      };

      setState((prev) => ({
        ...prev,
        bodyMetricLogs: [log, ...prev.bodyMetricLogs.filter((item) => item.date !== date)],
      }));

      void api.post('/body-metrics', log).catch(() => undefined);
      return log;
    },
    []
  );

  const getLatestBodyMetric = useCallback(() => {
    if (state.bodyMetricLogs.length === 0) return undefined;
    return [...state.bodyMetricLogs].sort((a, b) => b.date.localeCompare(a.date))[0];
  }, [state.bodyMetricLogs]);

  const updateStepGoal = useCallback((goal: number) => {
    setState((prev) => ({
      ...prev,
      stepGoal: goal,
    }));
  }, []);

  const clearError = useCallback(() => {
    setState((prev) => ({ ...prev, error: null }));
  }, []);

  const value = useMemo<ActivityContextValue>(
    () => ({
      state,
      ready,
      addActivityLog,
      updateActivityLog,
      deleteActivityLog,
      getActivitiesForDate,
      getTotalCaloriesBurnedForDate,
      getTotalStepsForDate,
      syncHealthData,
      addBodyMetricLog,
      getLatestBodyMetric,
      requestHealthPermission,
      disconnectHealth,
      refreshHealthSyncStatus,
      isHealthSyncConnected,
      updateStepGoal,
      refreshActivities,
      refreshActivityTypes,
      refreshWeightLogs,
      addWeightLog,
      updateWeightLog,
      deleteWeightLog,
      fetchSummary,
      clearError,
    }),
    [
      state,
      ready,
      addActivityLog,
      updateActivityLog,
      deleteActivityLog,
      getActivitiesForDate,
      getTotalCaloriesBurnedForDate,
      getTotalStepsForDate,
      syncHealthData,
      addBodyMetricLog,
      getLatestBodyMetric,
      requestHealthPermission,
      disconnectHealth,
      refreshHealthSyncStatus,
      isHealthSyncConnected,
      updateStepGoal,
      refreshActivities,
      refreshActivityTypes,
      refreshWeightLogs,
      addWeightLog,
      updateWeightLog,
      deleteWeightLog,
      fetchSummary,
      clearError,
    ]
  );

  return <ActivityContext.Provider value={value}>{children}</ActivityContext.Provider>;
}

export function useActivity() {
  const ctx = useContext(ActivityContext);
  if (!ctx) throw new Error('useActivity must be used within ActivityProvider');
  return ctx;
}
