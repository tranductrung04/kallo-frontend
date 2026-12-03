import type { ActivityTypeResponse } from './api';
import { EXTENDED_ACTIVITIES, type ActivityItemMeta } from './extendedActivities';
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
  other: 'GENERAL_WORKOUT',
};

const ALIAS_TO_BACKEND_CODE: Record<string, string> = {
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
  other: 'GENERAL_WORKOUT',
  d_walking: 'WALK_BRISK',
  d_cycling: 'CYCLING_MODERATE',
  d_hiking: 'HIKING',
  b_soccer: 'SOCCER',
  b_basketball: 'BASKETBALL',
  b_table_tennis: 'TABLE_TENNIS',
  b_swimming: 'SWIM_GENERAL',
  c_badminton: 'BADMINTON',
  c_running: 'RUNNING_FAST',
  c_jogging: 'JOGGING',
  n_jump_rope: 'JUMP_ROPE',
  p_pickleball: 'PICKLEBALL',
  t_weight_training: 'WEIGHT_TRAINING',
  y_yoga: 'YOGA_HATHA',
  h_hiits: 'HIIT',
  w_workout: 'WORKOUT',
};

const BACKEND_CODE_TO_LEGACY_ID: Record<string, string> = {
  WALK_BRISK: 'd_walking',
  RUN_8KMH: 'c_running',
  RUNNING_FAST: 'c_running',
  JOGGING: 'c_jogging',
  CYCLING_MODERATE: 'd_cycling',
  SWIM_GENERAL: 'b_swimming',
  WEIGHT_TRAINING: 't_weight_training',
  YOGA_HATHA: 'y_yoga',
  BADMINTON: 'c_badminton',
  PICKLEBALL: 'p_pickleball',
  SOCCER: 'b_soccer',
  HIKING: 'd_hiking',
  JUMP_ROPE: 'n_jump_rope',
  TABLE_TENNIS: 'b_table_tennis',
  BASKETBALL: 'b_basketball',
  WORKOUT: 'w_workout',
  GENERAL_WORKOUT: 'w_workout',
  HIIT: 'h_hiits',
};

export type ResolvedActivityCatalogItem = ActivityItemMeta & {
  code: string;
  legacyId?: string;
  fallbackId: string;
  category?: string;
  metLight: number | null;
  metVigorous: number | null;
  hasDistance: boolean;
  imageUrl: string | null;
  searchText: string;
};

export function normalizeToBackendCode(codeOrId?: string): string {
  if (!codeOrId) return '';
  const trimmed = codeOrId.trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  if (ALIAS_TO_BACKEND_CODE[lower]) {
    return ALIAS_TO_BACKEND_CODE[lower];
  }
  return trimmed.replace(/^[a-zA-Z]_/, '').toUpperCase();
}

function normalizeAlphabetLetter(label: string): string {
  const trimmed = label.trim();
  if (!trimmed) return 'O';
  const ascii = trimmed[0]
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/Đ/g, 'D')
    .replace(/đ/g, 'd')
    .toUpperCase();
  return /^[A-Z]$/.test(ascii) ? ascii : 'O';
}

const LOCAL_META_BY_BACKEND_CODE = (() => {
  const map = new Map<string, ActivityItemMeta>();
  for (const item of EXTENDED_ACTIVITIES) {
    const code = normalizeToBackendCode(item.id);
    if (!map.has(code)) {
      map.set(code, item);
    }
  }
  return map;
})();

export function findBackendActivityType(
  activityTypes?: ActivityTypeResponse[],
  codeOrId?: string
): ActivityTypeResponse | undefined {
  if (!activityTypes || activityTypes.length === 0 || !codeOrId) return undefined;
  const rawUpper = codeOrId.trim().toUpperCase();
  const exact = activityTypes.find((t) => t.code.toUpperCase() === rawUpper);
  if (exact) return exact;

  const normalized = normalizeToBackendCode(codeOrId);
  return activityTypes.find((t) => t.code.toUpperCase() === normalized);
}

export function buildActivitySelectionList(
  backendTypes?: ActivityTypeResponse[]
): ResolvedActivityCatalogItem[] {
  if (backendTypes && backendTypes.length > 0) {
    return backendTypes
      .map((t) => {
        const code = t.code.toUpperCase();
        const legacyId = BACKEND_CODE_TO_LEGACY_ID[code];
        const localMatch =
          (legacyId ? EXTENDED_ACTIVITIES.find((item) => item.id === legacyId) : undefined) ??
          LOCAL_META_BY_BACKEND_CODE.get(code);
        const name = t.nameVi?.trim() || localMatch?.name || t.code;
        const letter = normalizeAlphabetLetter(name);
        const fallbackId = localMatch?.id ?? code;
        const searchText = [name, t.code, localMatch?.name].filter(Boolean).join(' ').toLowerCase();

        return {
          id: code,
          code,
          legacyId,
          fallbackId,
          name,
          met: Number(t.metModerate) || localMatch?.met || 5.0,
          metLight: t.metLight != null ? Number(t.metLight) : null,
          metVigorous: t.metVigorous != null ? Number(t.metVigorous) : null,
          hasDistance: Boolean(t.hasDistance),
          category: t.category,
          imageUrl: t.imageUrl ?? null,
          letter,
          searchText,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  }

  return EXTENDED_ACTIVITIES.map((item) => {
    const code = normalizeToBackendCode(item.id);
    return {
      ...item,
      code,
      legacyId: item.id,
      fallbackId: item.id,
      metLight: null,
      metVigorous: null,
      hasDistance: false,
      imageUrl: null,
      searchText: `${item.name} ${code}`.toLowerCase(),
    };
  });
}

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
    const normalizedExplicit = normalizeToBackendCode(explicitCode);
    if (!validCodes || validCodes.has(normalizedExplicit)) return normalizedExplicit;
    const upper = explicitCode.trim().toUpperCase();
    if (!validCodes || validCodes.has(upper)) return upper;
  }

  const preferred = DEFAULT_BACKEND_CODE_MAP[type] || 'GENERAL_WORKOUT';
  if (!validCodes || validCodes.has(preferred)) {
    return preferred;
  }

  // Fallback: match any backend type that maps to the same frontend ActivityType
  const matched = backendTypes?.find((t) => mapBackendCodeToActivityType(t.code) === type);
  if (matched) return matched.code;

  // Fallback to GENERAL_WORKOUT, OTHER, or WALK_BRISK if present in backend catalog
  if (validCodes.has('GENERAL_WORKOUT')) return 'GENERAL_WORKOUT';
  if (validCodes.has('OTHER')) return 'OTHER';
  if (validCodes.has('WALK_BRISK')) return 'WALK_BRISK';
  return backendTypes![0].code;
}
