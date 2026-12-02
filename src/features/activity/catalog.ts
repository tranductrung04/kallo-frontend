import type { ActivityTypeResponse } from './api';
import type { ActivityCatalogItem, ActivityType } from './types';

export const ACTIVITY_CATALOG: ActivityCatalogItem[] = [
  { type: 'walking', name: 'Đi bộ', met: 3.5, icon: '🚶', category: 'Cardio', defaultDuration: 30 },
  { type: 'running', name: 'Chạy bộ', met: 8.3, icon: '🏃', category: 'Cardio', defaultDuration: 30 },
  { type: 'cycling', name: 'Đạp xe', met: 7.0, icon: '🚴', category: 'Cardio', defaultDuration: 45 },
  { type: 'swimming', name: 'Bơi lội', met: 7.0, icon: '🏊', category: 'Toàn thân', defaultDuration: 45 },
  { type: 'gym', name: 'Tập tạ / Gym', met: 5.0, icon: '🏋️', category: 'Kháng lực', defaultDuration: 60 },
  { type: 'yoga', name: 'Yoga', met: 2.8, icon: '🧘', category: 'Thư giãn', defaultDuration: 45 },
  { type: 'badminton', name: 'Cầu lông', met: 5.5, icon: '🏸', category: 'Thể thao', defaultDuration: 60 },
  { type: 'pickleball', name: 'Pickleball', met: 5.5, icon: '🏓', category: 'Thể thao', defaultDuration: 45 },
  { type: 'football', name: 'Bóng đá', met: 7.5, icon: '⚽', category: 'Thể thao', defaultDuration: 60 },
  { type: 'jump_rope', name: 'Nhảy dây', met: 10.0, icon: '⚡', category: 'HIIT', defaultDuration: 20 },
  { type: 'other', name: 'Hoạt động khác', met: 4.0, icon: '⏱️', category: 'Tổng hợp', defaultDuration: 30 },
];

const DEFAULT_BACKEND_CODE_MAP: Record<ActivityType, string> = {
  walking: 'WALK_BRISK',
  running: 'RUN_8KMH',
  cycling: 'CYCLING_MODERATE',
  swimming: 'SWIM_GENERAL',
  gym: 'WEIGHT_TRAINING',
  yoga: 'YOGA_HATHA',
  badminton: 'BADMINTON',
  pickleball: 'PICKLEBALL',
  football: 'SOCCER',
  jump_rope: 'JUMP_ROPE',
  other: 'OTHER',
};

export function findActivityMeta(type: ActivityType): ActivityCatalogItem {
  return ACTIVITY_CATALOG.find((item) => item.type === type) || ACTIVITY_CATALOG[ACTIVITY_CATALOG.length - 1];
}

export function mapBackendCodeToActivityType(code?: string): ActivityType {
  if (!code) return 'other';
  const upper = code.toUpperCase();
  if (upper === 'WALK_BRISK' || upper === 'WALKING' || upper === 'HIKING') return 'walking';
  if (upper === 'RUN_8KMH' || upper === 'RUNNING' || upper === 'RUNNING_FAST' || upper === 'JOGGING') return 'running';
  if (upper === 'CYCLING_MODERATE' || upper === 'CYCLING') return 'cycling';
  if (upper === 'SWIM_GENERAL' || upper === 'SWIMMING') return 'swimming';
  if (upper === 'WEIGHT_TRAINING' || upper === 'GYM' || upper === 'CALISTHENICS' || upper === 'WEIGHT_LIFTING') return 'gym';
  if (upper === 'YOGA_HATHA' || upper === 'YOGA' || upper === 'STRETCHING' || upper === 'BARRE') return 'yoga';
  if (upper === 'BADMINTON') return 'badminton';
  if (upper === 'PICKLEBALL') return 'pickleball';
  if (upper === 'SOCCER' || upper === 'FOOTBALL' || upper === 'FUTSAL' || upper === 'BASKETBALL') return 'football';
  if (upper === 'JUMP_ROPE') return 'jump_rope';
  return 'other';
}

export function mapActivityTypeToBackendCode(
  type: ActivityType,
  backendTypes?: ActivityTypeResponse[],
  explicitCode?: string
): string {
  const validCodes =
    backendTypes && backendTypes.length > 0
      ? new Set(backendTypes.map((t) => t.code.toUpperCase()))
      : null;

  if (explicitCode) {
    const upper = explicitCode.toUpperCase();
    if (!validCodes || validCodes.has(upper)) return upper;
  }

  const preferred = DEFAULT_BACKEND_CODE_MAP[type] || 'OTHER';
  if (!validCodes || validCodes.has(preferred)) {
    return preferred;
  }

  // Fallback: match any backend type that maps to the same frontend ActivityType
  const matched = backendTypes?.find((t) => mapBackendCodeToActivityType(t.code) === type);
  if (matched) return matched.code;

  // Fallback to OTHER or WALK_BRISK if present in backend catalog
  if (validCodes.has('OTHER')) return 'OTHER';
  if (validCodes.has('WALK_BRISK')) return 'WALK_BRISK';
  return backendTypes![0].code;
}
