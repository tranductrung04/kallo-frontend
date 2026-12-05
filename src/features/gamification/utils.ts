import type {
  Badge,
  BadgeIconName,
  BadgeRuleType,
  Friend,
  FriendRequest,
  GameSettings,
  LeaderboardEntry,
  LeaderboardMetric,
  LeaderboardPeriod,
  StreakInfo,
  UserSearchResult,
} from './types';

// Daily calorie goal achieved if >= 1 meal logged AND calories within +-10% of goal (DailyGoalPolicy.isMet)
export function checkDailyGoalAchieved(
  mealsLoggedCount: number,
  caloriesIn: number,
  caloriesGoal: number
): boolean {
  if (mealsLoggedCount < 1 || caloriesGoal <= 0) return false;
  const tolerance = caloriesGoal * 0.1;
  return Math.abs(caloriesIn - caloriesGoal) <= tolerance;
}

// Streak achieved if >= 1 meal logged on that day (DailyGoalPolicy.isStreakMet)
export function checkStreakDayAchieved(mealsLoggedCount: number): boolean {
  return mealsLoggedCount >= 1;
}

export interface BadgeVisualConfig {
  iconName: BadgeIconName;
  primaryColor: string;
  secondaryColor: string;
  darkCanvasColor: string;
  glowColor: string;
  glyph: string;
  condition: string;
  pointsText: string;
}

type BadgePalette = Omit<BadgeVisualConfig, 'condition' | 'pointsText'>;

export const BADGE_ICON_BY_RULE_TYPE: Record<BadgeRuleType, BadgeIconName> = {
  FIRST_LOG: 'book-open',
  STREAK_DAYS: 'flame',
  FRIENDS_COUNT: 'users',
  MEALS_LOGGED: 'utensils',
  WATER_GOAL_DAYS: 'droplets',
  CALORIE_GOAL_DAYS: 'target',
  WORKOUTS_LOGGED: 'dumbbell',
  ACTIVE_MINUTES_TOTAL: 'clock',
  WEIGHT_LOGS_COUNT: 'scale',
  TOTAL_POINTS: 'trophy',
  MEAL_PLANS_CREATED: 'clipboard-list',
};

export const BADGE_VISUAL_BY_ICON_KEY: Record<BadgeIconName, BadgePalette> = {
  'book-open': {
    iconName: 'book-open',
    primaryColor: '#06B6D4',
    secondaryColor: '#0284C7',
    darkCanvasColor: '#0E7490',
    glowColor: 'rgba(6, 182, 212, 0.35)',
    glyph: '📝',
  },
  flame: {
    iconName: 'flame',
    primaryColor: '#F97316',
    secondaryColor: '#EA580C',
    darkCanvasColor: '#9A3412',
    glowColor: 'rgba(249, 115, 22, 0.35)',
    glyph: '🔥',
  },
  users: {
    iconName: 'users',
    primaryColor: '#8B5CF6',
    secondaryColor: '#6D28D9',
    darkCanvasColor: '#4C1D95',
    glowColor: 'rgba(139, 92, 246, 0.35)',
    glyph: '👥',
  },
  utensils: {
    iconName: 'utensils',
    primaryColor: '#22C55E',
    secondaryColor: '#16A34A',
    darkCanvasColor: '#166534',
    glowColor: 'rgba(34, 197, 94, 0.35)',
    glyph: '🍽️',
  },
  droplets: {
    iconName: 'droplets',
    primaryColor: '#0EA5E9',
    secondaryColor: '#0284C7',
    darkCanvasColor: '#075985',
    glowColor: 'rgba(14, 165, 233, 0.35)',
    glyph: '💧',
  },
  target: {
    iconName: 'target',
    primaryColor: '#14B8A6',
    secondaryColor: '#0D9488',
    darkCanvasColor: '#115E59',
    glowColor: 'rgba(20, 184, 166, 0.35)',
    glyph: '🎯',
  },
  dumbbell: {
    iconName: 'dumbbell',
    primaryColor: '#EC4899',
    secondaryColor: '#DB2777',
    darkCanvasColor: '#831843',
    glowColor: 'rgba(236, 72, 153, 0.35)',
    glyph: '🏋️',
  },
  clock: {
    iconName: 'clock',
    primaryColor: '#6366F1',
    secondaryColor: '#4338CA',
    darkCanvasColor: '#312E81',
    glowColor: 'rgba(99, 102, 241, 0.35)',
    glyph: '⏱️',
  },
  scale: {
    iconName: 'scale',
    primaryColor: '#E11D48',
    secondaryColor: '#BE123C',
    darkCanvasColor: '#881337',
    glowColor: 'rgba(225, 29, 72, 0.35)',
    glyph: '⚖️',
  },
  trophy: {
    iconName: 'trophy',
    primaryColor: '#F59E0B',
    secondaryColor: '#D97706',
    darkCanvasColor: '#78350F',
    glowColor: 'rgba(245, 158, 11, 0.35)',
    glyph: '🏆',
  },
  'clipboard-list': {
    iconName: 'clipboard-list',
    primaryColor: '#10B981',
    secondaryColor: '#059669',
    darkCanvasColor: '#065F46',
    glowColor: 'rgba(16, 185, 129, 0.35)',
    glyph: '📋',
  },
};

export function formatBadgeCondition(
  ruleType?: BadgeRuleType,
  threshold?: number | null
): string {
  if (!ruleType) return '';
  const n = typeof threshold === 'number' && threshold > 0 ? threshold : null;
  switch (ruleType) {
    case 'FIRST_LOG':
      return '1 lần ghi nhật ký';
    case 'STREAK_DAYS':
      return n ? `Chuỗi ${n} ngày liên tiếp` : 'Duy trì chuỗi ngày liên tiếp';
    case 'FRIENDS_COUNT':
      return n ? `Kết bạn với ${n} người` : 'Kết bạn với bạn bè';
    case 'MEALS_LOGGED':
      return n ? `Ghi nhận ${n.toLocaleString('vi-VN')} bữa ăn` : 'Ghi nhận bữa ăn';
    case 'WATER_GOAL_DAYS':
      return n ? `Đạt mục tiêu nước ${n} ngày` : 'Đạt mục tiêu uống nước';
    case 'CALORIE_GOAL_DAYS':
      return n ? `Đạt mục tiêu calo ${n} ngày` : 'Đạt mục tiêu calo';
    case 'WORKOUTS_LOGGED':
      return n ? `Ghi nhận ${n.toLocaleString('vi-VN')} buổi tập` : 'Ghi nhận buổi tập luyện';
    case 'ACTIVE_MINUTES_TOTAL':
      return n ? `Tích lũy ${n.toLocaleString('vi-VN')} phút vận động` : 'Tích lũy phút vận động';
    case 'WEIGHT_LOGS_COUNT':
      return n ? `Ghi nhận cân nặng ${n.toLocaleString('vi-VN')} lần` : 'Ghi nhận cân nặng';
    case 'TOTAL_POINTS':
      return n ? `Đạt ${n.toLocaleString('vi-VN')} điểm tích lũy` : 'Tích lũy điểm thưởng';
    case 'MEAL_PLANS_CREATED':
      return n ? `Tạo ${n.toLocaleString('vi-VN')} thực đơn` : 'Tạo thực đơn';
  }
}

export function resolveCanonicalBadgeIconKey(badge: Badge): BadgeIconName {
  if (badge.ruleType && badge.ruleType in BADGE_ICON_BY_RULE_TYPE) {
    return BADGE_ICON_BY_RULE_TYPE[badge.ruleType];
  }
  if (badge.iconName && badge.iconName in BADGE_VISUAL_BY_ICON_KEY) {
    return badge.iconName as BadgeIconName;
  }
  return 'trophy';
}

export function getBadgeVisualConfig(badge: Badge): BadgeVisualConfig {
  const canonicalKey = resolveCanonicalBadgeIconKey(badge);
  const palette = BADGE_VISUAL_BY_ICON_KEY[canonicalKey];
  return {
    ...palette,
    condition: badge.condition || formatBadgeCondition(badge.ruleType, badge.threshold),
    pointsText: `+${badge.points ?? 0} đ`,
  };
}

export function formatBadgeEarnedDate(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(trimmed)) return trimmed;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return undefined;
  const day = String(parsed.getDate()).padStart(2, '0');
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  const year = parsed.getFullYear();
  return `${day}/${month}/${year}`;
}

export function formatLeaderboardPeriod(
  period?: LeaderboardPeriod | null
): { weekRangeStr: string; daysLeftInWeek: number } {
  const fmt = (d: Date) =>
    `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;

  if (period?.from && period?.to) {
    const fromDate = new Date(period.from);
    const toMs = new Date(period.to).getTime();
    if (!Number.isNaN(fromDate.getTime()) && !Number.isNaN(toMs)) {
      const endInclusive = new Date(toMs - 1);
      const remainingDays = Math.max(0, Math.floor((toMs - Date.now()) / (24 * 60 * 60 * 1000)));
      return {
        weekRangeStr: `${fmt(fromDate)} – ${fmt(endInclusive)}`,
        daysLeftInWeek: remainingDays,
      };
    }
  }

  const now = new Date();
  const day = now.getDay();
  const diffToMon = (day === 0 ? -6 : 1) - day;
  const monday = new Date(now);
  monday.setDate(now.getDate() + diffToMon);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  const remaining = day === 0 ? 0 : 7 - day;
  return {
    weekRangeStr: `${fmt(monday)} – ${fmt(sunday)}`,
    daysLeftInWeek: remaining,
  };
}

export const INITIAL_BADGES: Badge[] = [
  {
    id: 'badge-first-log',
    title: 'Lần ghi đầu tiên',
    description: 'Ghi nhận bữa ăn hoặc vận động đầu tiên vào nhật ký Kallo để bắt đầu hành trình sức khỏe.',
    category: 'nutrition',
    ruleType: 'FIRST_LOG',
    threshold: 1,
    isUnlocked: true,
    unlockedAt: '10/11/2026',
    iconGlyph: '📝',
    iconName: 'book-open',
    accentColor: '#06B6D4',
    secondaryColor: '#0284C7',
    darkCanvasColor: '#0E7490',
    glowColor: 'rgba(6, 182, 212, 0.35)',
    points: 10,
    condition: '1 lần ghi nhật ký',
  },
  {
    id: 'badge-streak-7',
    title: 'Chuỗi 7 ngày',
    description: 'Hoàn thành mục tiêu hằng ngày 7 ngày liên tiếp để xây dựng thói quen chăm sóc sức khỏe vững vàng.',
    category: 'streak',
    ruleType: 'STREAK_DAYS',
    threshold: 7,
    isUnlocked: true,
    unlockedAt: '12/11/2026',
    iconGlyph: '🔥',
    iconName: 'flame',
    accentColor: '#F97316',
    secondaryColor: '#EA580C',
    darkCanvasColor: '#9A3412',
    glowColor: 'rgba(249, 115, 22, 0.35)',
    points: 20,
    condition: '7 ngày liên tiếp',
  },
  {
    id: 'badge-first-friend',
    title: 'Người bạn đầu tiên',
    description: 'Kết nối người bạn đầu tiên để cùng nhau thi đua và rèn luyện thói quen dinh dưỡng lành mạnh.',
    category: 'milestone',
    ruleType: 'FRIENDS_COUNT',
    threshold: 1,
    isUnlocked: true,
    unlockedAt: '14/11/2026',
    iconGlyph: '👥',
    iconName: 'users',
    accentColor: '#8B5CF6',
    secondaryColor: '#6D28D9',
    darkCanvasColor: '#4C1D95',
    glowColor: 'rgba(139, 92, 246, 0.35)',
    points: 10,
    condition: 'Kết bạn với 1 người',
  },
  {
    id: 'badge-streak-30',
    title: 'Chuỗi 30 ngày',
    description: 'Duy trì chuỗi hoàn thành mục tiêu 30 ngày liên tục không gián đoạn để biến kỷ luật thành lối sống.',
    category: 'streak',
    ruleType: 'STREAK_DAYS',
    threshold: 30,
    isUnlocked: false,
    iconGlyph: '🔥',
    iconName: 'flame',
    accentColor: '#F97316',
    secondaryColor: '#EA580C',
    darkCanvasColor: '#9A3412',
    glowColor: 'rgba(249, 115, 22, 0.35)',
    points: 50,
    condition: '30 ngày liên tiếp',
  },
  {
    id: 'badge-water-7',
    title: 'Chiến binh Thủy hợp',
    description: 'Uống đủ lượng nước mục tiêu mỗi ngày trong 7 ngày để duy trì năng lượng và sự tập trung.',
    category: 'nutrition',
    ruleType: 'WATER_GOAL_DAYS',
    threshold: 7,
    isUnlocked: false,
    iconGlyph: '💧',
    iconName: 'droplets',
    accentColor: '#0EA5E9',
    secondaryColor: '#0284C7',
    darkCanvasColor: '#075985',
    glowColor: 'rgba(14, 165, 233, 0.35)',
    points: 30,
    condition: 'Đạt mục tiêu nước 7 ngày',
  },
  {
    id: 'badge-streak-100',
    title: 'Chuỗi 100 ngày',
    description: 'Kỷ lục bền bỉ với 100 ngày kiên trì rèn luyện sức khỏe, ghi danh vào bảng vàng kiên định.',
    category: 'streak',
    ruleType: 'STREAK_DAYS',
    threshold: 100,
    isUnlocked: false,
    iconGlyph: '🔥',
    iconName: 'flame',
    accentColor: '#F97316',
    secondaryColor: '#EA580C',
    darkCanvasColor: '#9A3412',
    glowColor: 'rgba(249, 115, 22, 0.35)',
    points: 150,
    condition: '100 ngày liên tiếp',
  },
  {
    id: 'badge-workout-10',
    title: 'Người tập bền bỉ',
    description: 'Ghi nhận 10 buổi tập luyện trong nhật ký vận động để nâng cao thể lực mỗi tuần.',
    category: 'activity',
    ruleType: 'WORKOUTS_LOGGED',
    threshold: 10,
    isUnlocked: false,
    iconGlyph: '🏋️',
    iconName: 'dumbbell',
    accentColor: '#EC4899',
    secondaryColor: '#DB2777',
    darkCanvasColor: '#831843',
    glowColor: 'rgba(236, 72, 153, 0.35)',
    points: 40,
    condition: 'Ghi nhận 10 buổi tập',
  },
];

export const INITIAL_FRIENDS: Friend[] = [
  {
    id: 'friend-linh-chi',
    name: 'Linh Chi',
    username: 'linh_chi',
    avatarGlyph: '🏃‍♀️',
    avatarUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuCsnS3icm-H4kgZ7UG_ZiI-E1NKmP9ib_AWBW--b2iAcAgNIyBb-OQD00poxIMyQUlyqwjcpOtq_MgZH4Xd5PP3Hgxx_dT-AcTMiYwX_ZW3l__PdvIV9LT2RSt0Mol6STQJfRGx379nX52EuQqsu-h9lG00bhRThglNSu2Bh9JrBMEUF8K8UIUnCIQ8UGsmeCvMbbOGbavm5URWtu71dC8-ENQ67rU-Z2Q1iKp-zR8',
    streak: 18,
    points: 1240,
    weeklySteps: 68500,
    isSharing: true,
    status: 'friend',
    tag: 'Quán quân',
    activityStatus: 'Chuỗi 18 ngày',
  },
  {
    id: 'friend-hoang-nam',
    name: 'Hoàng Nam',
    username: 'hoang_nam',
    avatarGlyph: '🏃‍♂️',
    avatarUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuAc-t6xwG5W9BspgP0Zd1zuvVIOQGiuvipANMEvohdi6OOHQ1BUv0xeyMIv5oPQSjaiZJ_LZJqEk1g2XlK9yc1M-W5rnNsUoHekXM6RvYaJV4qmp7Os-qF_hfIsf0Y_lTVp2drvuxHJdRrOBu47W7tMU9ouiqnIEp7YqC34jsykrW8Wb1sHjiRqrEdVpYDVhD9bL6dODyLLiRkIz7w_Rk23MOxxsaDp69_svT-z8vU',
    streak: 12,
    points: 1080,
    weeklySteps: 59200,
    isSharing: true,
    status: 'friend',
    activityStatus: 'Chuỗi 12 ngày',
  },
  {
    id: 'friend-tuan-kiet',
    name: 'Tuấn Kiệt',
    username: 'tuan_kiet',
    avatarGlyph: '👓',
    avatarUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuDF3uitS9DITnLiw5Crjmm5uTJyklDgDBEILrmXncDSnx7I7faOB6Mb4X1y3jXjRXkBD8r4SSiNPjPMJnSQSR6ZL5X6TWE9oF5xDa8XzG4D0cKcBPMNGX0VxwgEdAPGrHc8CvVCkzjRQ6vntXuY8trt9GrfrVYaVV7-NidmvX1gFwnZxxpVy1upcCmRvbNLUOLDMUgxaVjKQ19aq_eMuKDW_QkDVw3s4ipPFbKzn40',
    streak: 9,
    points: 940,
    weeklySteps: 54100,
    isSharing: true,
    status: 'friend',
    activityStatus: 'Chuỗi 9 ngày',
    rankJump: '▲+2',
  },
  {
    id: 'friend-minh-anh',
    name: 'Minh Anh',
    username: 'minh_anh',
    avatarGlyph: '🏃‍♀️',
    avatarUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuAL1aTdkJDNGKx_5OhRn6LJi4hQ1VHkZdF-VDNFKPcn_WKc_TBJG305tX_31MpkplDDvxqcSSe_rWcT7_RddZ5HCgtTspKxEpR8psw5Nld5D5EU94SA38UVtyG-awkm24egqGMJuDQnF964IHUnNmA3xkGOlnNBy07bjAnIYVrObXgJ3MQ_VO0STouY1h2XuGQj-WpijBzPdVSUuqIgHyg-8VvPx7WB-rjr6s7CWAY',
    streak: 7,
    points: 860,
    weeklySteps: 51200,
    isSharing: true,
    status: 'friend',
    activityStatus: 'Hoàn thành sáng nay',
    since: '12/10/2026',
    online: true,
  },
  {
    id: 'friend-quoc-bao',
    name: 'Quốc Bảo',
    username: 'quoc_bao',
    avatarGlyph: '👕',
    avatarUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuC5gkNVQRjoPw8FldJHb0CcEhtB4ZOUU5kx-IygiJBeiplldwupYgVf6O2yGT68jTvmjSKwAyby6_9Z9Il7__lgtlG3hSFVGKkJ-WZcd_GvHTvQWzba-ZWq17wZ6JH8DUziimXMmkzTdSLdqcyIV4JL4GB9NcBv6-0jeE8ZyzK3lfmMc_USTKTjJwkEXfJv7ZQxV4MflzF3g76i9PdBf5nPDfL55PzsybXvon-ln70',
    streak: 6,
    points: 860,
    weeklySteps: 49800,
    isSharing: true,
    status: 'friend',
    activityStatus: 'Đồng hạng 4',
    since: '15/10/2026',
    online: true,
  },
  {
    id: 'friend-thu-ha',
    name: 'Thu Hà',
    username: 'thu_ha',
    avatarGlyph: '🧘‍♀️',
    avatarUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuD8v6XmrMrt0YvMCs-48eQswp7xpbEjABNm8tMyeuDePBoVRnFfH1A5iaSP-tbChGYac2gA77_Xzg4V6BV-3VNaF44KoxiOSvNw-AbKqcWrzL4Piv6MXY1xKCUFV2JqTeYUmEy2yP3wZPTZRKffGC8Ws7cGu5Ozlh_CgKJM-6xotyeEnnKYBpkONRsYl0ZuynUO-A5StJHhDsmat-Br-oO-S4RbzPNzetaK_WBpsE0',
    streak: 8,
    points: 810,
    weeklySteps: 48500,
    isSharing: true,
    status: 'friend',
    since: '22/10/2026',
    online: false,
  },
  {
    id: 'friend-gia-huy',
    name: 'Gia Huy',
    username: 'gia_huy',
    avatarGlyph: '🎧',
    avatarUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuBZD-M3taDjS5kFUo5KV2uNtY3UkEvBREJ4N9Jp5k6NakObKEKBl_8e-hXR38h3BMoqn5wYPnQfygOY3Z68HORyCNYHNCAxKHgVcoWcTlnd8xnWVip9FVKMbtZJlhMEUH7IU9AQsAkHOmZQf5EA-mToElY57CmUkM2DfS_2cguRsH2uvJNUhumu85OecapxviNOHmtNxqVdWZ_LUQmGgG02RxdNCXmJpBDWMBY_So8',
    streak: 5,
    points: 780,
    weeklySteps: 46200,
    isSharing: true,
    status: 'friend',
    since: '28/10/2026',
    online: true,
  },
  {
    id: 'friend-ngoc-lan',
    name: 'Ngọc Lan',
    username: 'ngoc_lan',
    avatarGlyph: '🌸',
    avatarUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuAiC1H0HUEiPDOx04W9E2d96yjZDQArE7YztL3tIE7DYSUsmLSUAkMGzj5mNdhULifTQXXcJe73ygbKF-6EImbnLeh3_vQlfwq0llcaSJiN2dp8goLrwCzHvQrwE0d8qXWNDzTNlXi8vYEOXbmnniU_z3hjnSdVCr902dZLCEKaQkQZS_v6ZW5HFl5KJ2pqSgVp7iTuDSwimQuxjj6CwMKUXcu0lM6Yd6z_mG_SmnM',
    streak: 4,
    points: 710,
    weeklySteps: 43500,
    isSharing: true,
    status: 'friend',
    since: '02/11/2026',
    online: false,
  },
  {
    id: 'friend-duc-anh',
    name: 'Đức Anh',
    username: 'duc_anh',
    avatarGlyph: '🏃‍♂️',
    avatarUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuDIZdKaXvlNBPaw6ilgnei1O_x_rQonF2tvKSbzRha5Gous9WZTC5fcEegar4QM_nBbLiXF3xHuJF7-TnVJJJgxZHGV1FNKFVCACLsEQIdCnWnspuks1RnKMihCediHyBgcGjq_Fq96S7zeOSDgWix5eq9cU8A42KGbp7B-WxWDuCfHKaAQ3i5lztD8_78JA3UMYezPYTptKVmAcRYA7C9k7eGhlYGC_X-uwo-2Ppg',
    streak: 6,
    points: 680,
    weeklySteps: 41800,
    isSharing: true,
    status: 'friend',
    since: '09/11/2026',
    online: false,
  },
  {
    id: 'friend-phuong-linh',
    name: 'Phương Linh',
    username: 'phuong_linh',
    avatarGlyph: '🌿',
    avatarUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuDo_IIvCBH27t7ygBTLTFT8v_BGEcTme3amvBDWIqgPidJMivOB2uQKM47gQ62yOOw-X9Ykxc54t-A7i1j0QWjVLC_e1U0m0ZyQDNoMcO_6sEDSwPPpxjCACNOqvyB6fQjRFpTlE6ZerfJf9XE6yGMH9wT_DrSkZaFgxdoB7kcnASRDvsYhKsxXi56YNDHsS3k3Ly8VzdBhXLgMUpWA2zx0NcXs5O0_pa1apkylGJs',
    streak: 7,
    points: 650,
    weeklySteps: 39500,
    isSharing: true,
    status: 'friend',
    since: '18/11/2026',
    online: true,
  },
  {
    id: 'friend-thao-vy',
    name: 'Thảo Vy',
    username: 'thao_vy',
    avatarGlyph: '✨',
    avatarUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuDEw3NXbRQ2PoAtKcjuCkaoOs5WrUyofnof1fXLeKoQuM6mMu2T_Ivk7FXMzQHY72xA9OwuUez9Y2j0PrC8ZNDddgHYqfT5IDlAbaNx5wmxzptjNeQDvzIjb3DVrki-Bp-m6_RY_uV0d6OR_5l-imiMezW2G2cwunBZ92APG6e905dLoffiBMs_NaNVHXnVdTU74yQcz_ARjlBrv17V9hcVJxIOLtiCDxmiCXkXTX0',
    streak: 8,
    points: 790,
    weeklySteps: 47600,
    isSharing: true,
    status: 'friend',
    rankJump: '+2',
    activityStatus: 'Vừa tăng 2 hạng',
  },
  {
    id: 'friend-duc-huy',
    name: 'Đức Huy',
    username: 'duc_huy',
    avatarGlyph: '🎧',
    avatarUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuBx84lWGZPeaP018UIPBjtoG6CK9YGbD-TAf3wxTeU6KCMQYZYwOxFotpZob5Evj56CyCHb-uUtX5aeHa1RjHDqBFMR49ub2Df53AHrIm2iSVs4A0-EgrDP4u0tLFga8rVgBFu3zhbVyJGKpBlbGq0btZrbzIuvNWU6NoADj5AlO28e98vjmFifUxdrAeLn1SmVdr4osNiG7oF5JEvlEFp9VmUQUzyn1thqJBnj27A',
    streak: 5,
    points: 680,
    weeklySteps: 42100,
    isSharing: true,
    status: 'friend',
    activityStatus: 'Giữ hạng',
  },
  {
    id: 'friend-ngoc-han',
    name: 'Ngọc Hân',
    username: 'ngoc_han',
    avatarGlyph: '🏃‍♀️',
    avatarUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuB2qb-uc8fdhreEmSWDxAP_uGuJ559gZOtwfKoTy2C5u1LXH-OakzdNo7zqw_2xjLtMXsQxjqyJI-OKSp8aT9Q5orYJTeQBlwYUnfLD6c3oC2WHrz_IDOTeUe4E2WBK9m_1V1UewSImij-rdLza2Kqcn0eHyd7kcOWAxdnhC3IRstbqjTbA8tBitnqTZSwaB5ppzC-jzbGZ13s3OUxIjbd2EY4MihEz3wfNQKP0ZKc',
    streak: 4,
    points: 615,
    weeklySteps: 38400,
    isSharing: true,
    status: 'friend',
    activityStatus: 'Giữ hạng',
  },
  {
    id: 'friend-gia-bao',
    name: 'Gia Bảo',
    username: 'gia_bao',
    avatarGlyph: '⚽',
    avatarUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuBpkB3HpP8BlV3RFyPp4UGe1wlImE569cMQGStCeUMpJLimQrmw2opv7TJ9dUA7cvbVfhdJ4c8hLCPpe0vuLnCGVK6oV90md7HnnsQXE1aJSB3mlXzBp_Nuxmw09mTXCmrK_vJ6GWx9uupHiOhOSenEgUOOLaMBlMoP2mp63vXw1vCPbWUnnUh6H0VaFFx9RoahshoctkCeHP0jNre6WHau-YgTMKVg5Klw4NYJJ14',
    streak: 7,
    points: 540,
    weeklySteps: 35100,
    isSharing: true,
    status: 'friend',
    activityStatus: 'Giữ hạng',
  },
  {
    id: 'friend-thao-nhi',
    name: 'Thảo Nhi',
    username: 'thao_nhi',
    avatarGlyph: '👑',
    avatarUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuARHzABot6wN-MBzMjTleRhxV7MyLAbjAdvv4TVXaugtS1fSqegYKwYltSJ8kRU7V7ApkhK5H6TUEE6V_NKFPCk7P6nSGS3uDDeYZJireSNn4JXS4fLFs-eJC9vNXcqm8ZjWBf8rNnyL4oELB33BmM9X7RQGO8LNdBMiRdQfPbONgA2eScOaca1E8Gf26fX9xYLW1HA7fvw8ulyrtzJuLe3ATWQUjOA-RcTDIxT6iI',
    streak: 12,
    points: 920,
    weeklySteps: 53000,
    isSharing: true,
    status: 'friend',
  },
  {
    id: 'friend-minh-khoi',
    name: 'Minh Khôi',
    username: 'minh_khoi',
    avatarGlyph: '💪',
    avatarUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuCN7YGrQRumGdA-gwdN2Q4lWHbFKzU-hwmUUy-AHaOOK_9lQfHJ4bQeHcMIAR6_lAOvSe5bRVJDCeW7Z34k8RYcoqqy5ISLLhPmUZ8X-KYIvQyCxgEl3v_9eEDDq-5SdPpV9Qvw0vjQv5lo4BtjzgpfT8_mqE6JNMh5WvzhIpICjDO54bBbstpJbLzdjcExPSwZQvDbSo6ZhZMeRgCCP-i5W39DwoGtvGuyYeFqEL4',
    streak: 9,
    points: 880,
    weeklySteps: 50400,
    isSharing: true,
    status: 'friend',
  },
  {
    id: 'friend-lan-phuong',
    name: 'Lan Phương',
    username: 'lan_phuong',
    avatarGlyph: '🥤',
    avatarUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuCbEDIqs-BxQK8eMKC0ZuzdqdyBmirdF3Y8Xk2j2dlEhKkW4sazJgxFLIY9-pgZafRdhBBIoxI34XoLH_0agVTV66zPnit20w5T6qWpc5XtrFCt6G77MgtwFrERx4Bh95sdYzehl6tELt43wSf0uTNwrlrc7fFeyR2gZqL4P6KGEvLcFk2fsvTwvn-39U64onCykZRCu0pqkahUijfBterzTqJyZR17S8_Wl5ukjj4',
    streak: 5,
    points: 650,
    weeklySteps: 41200,
    isSharing: true,
    status: 'friend',
    activityStatus: 'Đã ghi nhận bữa tối',
  },
  {
    id: 'friend-khanh-linh',
    name: 'Khánh Linh',
    username: 'khanh_linh',
    avatarGlyph: '🧘‍♀️',
    avatarUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuCL6Xh0VuC5EGdamIqJKT_qmGufRrGBTKQ7MK6OjL_9Tby7rtgwIA58aXAYKvKsqqMCWYMh5r9BkbzLUnvwco991CgH_uGzo4G11i1O5ulin94L347kjXFJ9k9Eyl4pZ8QcFF93Zl7qD4zfyLgu7aogoM58WyqN5awOxi-2Om2S9xxExH3x9ThWurYFjtapxcP_3YUfJSZncej4cmJtBEMGi3k9GU1hUkmh0sppfzI',
    streak: 3,
    points: 580,
    weeklySteps: 33400,
    isSharing: true,
    status: 'friend',
    activityStatus: 'Hoàn thành yoga 30p',
  },
];

export type HigherLeaderboardTarget = {
  rank: number;
  score: number;
  players: LeaderboardEntry[];
  diffToTie: number;
  diffToOvertake: number;
};

/**
 * Tie-breaker khớp với backend LeaderboardServiceImpl.java:
 * 1. value (score) giảm dần
 * 2. displayName tăng dần không phân biệt hoa/thường (String.CASE_INSENSITIVE_ORDER)
 * 3. userId (id) tăng dần
 */
export function compareLeaderboardTieBreaker(
  a: { score: number; displayName: string; id: string },
  b: { score: number; displayName: string; id: string }
): number {
  if (b.score !== a.score) {
    return b.score - a.score;
  }
  const nameA = a.displayName.toLowerCase();
  const nameB = b.displayName.toLowerCase();
  if (nameA !== nameB) {
    return nameA < nameB ? -1 : 1;
  }
  if (a.id !== b.id) {
    return a.id < b.id ? -1 : 1;
  }
  return 0;
}

export function getLeaderboardRankCounts(entries: LeaderboardEntry[]): Map<number, number> {
  const counts = new Map<number, number>();
  for (const entry of entries) {
    counts.set(entry.rank, (counts.get(entry.rank) ?? 0) + 1);
  }
  return counts;
}

export function getTiedPeers(
  entries: LeaderboardEntry[],
  entry?: LeaderboardEntry | null
): LeaderboardEntry[] {
  if (!entry) return [];
  return entries.filter((e) => e.rank === entry.rank && e.id !== entry.id);
}

/**
 * Tìm nhóm/người đứng ngay phía trên hạng của user hiện tại.
 * Xử lý chính xác trường hợp nhảy hạng (ví dụ 1, 1, 3 khi đồng hạng #1 nên không có hạng #2).
 */
export function getNextHigherTarget(
  entries: LeaderboardEntry[],
  userEntry?: LeaderboardEntry | null
): HigherLeaderboardTarget | null {
  if (!userEntry) return null;
  const strictlyBetter = entries.filter(
    (e) => e.rank < userEntry.rank && e.score > userEntry.score
  );
  if (strictlyBetter.length === 0) return null;

  let nearestBetterRank = strictlyBetter[0].rank;
  for (const item of strictlyBetter) {
    if (item.rank > nearestBetterRank) {
      nearestBetterRank = item.rank;
    }
  }

  const players = strictlyBetter.filter((e) => e.rank === nearestBetterRank);
  if (players.length === 0) return null;

  const targetScore = players[0].score;
  return {
    rank: nearestBetterRank,
    score: targetScore,
    players,
    diffToTie: Math.max(0, targetScore - userEntry.score),
    diffToOvertake: Math.max(1, targetScore - userEntry.score + 1),
  };
}

export function formatHigherTargetLabel(target: HigherLeaderboardTarget): string {
  if (target.players.length === 1) {
    return target.players[0].name;
  }
  return `nhóm hạng #${target.rank}`;
}

export function buildLeaderboard(
  metric: LeaderboardMetric,
  friends: Friend[],
  currentUser: {
    name: string;
    avatarUrl?: string;
    streak: number;
    points: number;
    weeklySteps: number;
    isSharing: boolean;
  }
): LeaderboardEntry[] {
  const visibleFriends = friends.filter((f) => f.status === 'friend' && f.isSharing);

  const rawList: Array<{
    id: string;
    name: string;
    rawDisplayName: string;
    avatarGlyph: string;
    avatarUrl?: string;
    score: number;
    isCurrentUser?: boolean;
    streakDays?: number;
    tag?: string;
    rankChange?: string;
    subtitle?: string;
  }> = [];

  // Add current user if sharing enabled
  if (currentUser.isSharing) {
    const userScore =
      metric === 'streak'
        ? currentUser.streak
        : metric === 'points'
        ? currentUser.points
        : currentUser.weeklySteps;

    rawList.push({
      id: 'current-user',
      name: `${currentUser.name} (Bạn)`,
      rawDisplayName: currentUser.name,
      avatarGlyph: '⭐',
      avatarUrl: currentUser.avatarUrl,
      score: userScore,
      isCurrentUser: true,
      streakDays: currentUser.streak,
      subtitle:
        currentUser.streak > 0
          ? `Chuỗi ${currentUser.streak} ngày`
          : 'Bắt đầu chuỗi ngày mới',
    });
  }

  // Add friends
  for (const f of visibleFriends) {
    const score =
      metric === 'streak'
        ? f.streak
        : metric === 'points'
        ? f.points
        : f.weeklySteps;

    rawList.push({
      id: f.id,
      name: f.name,
      rawDisplayName: f.name,
      avatarGlyph: f.avatarGlyph,
      avatarUrl: f.avatarUrl,
      score,
      isCurrentUser: false,
      streakDays: f.streak,
      tag: f.tag,
      rankChange: f.rankJump,
      subtitle: f.activityStatus ?? `Chuỗi ${f.streak} ngày`,
    });
  }

  // Sort using backend tie-breaker rules
  rawList.sort((a, b) =>
    compareLeaderboardTieBreaker(
      { score: a.score, displayName: a.rawDisplayName, id: a.id },
      { score: b.score, displayName: b.rawDisplayName, id: b.id }
    )
  );

  const unit =
    metric === 'streak' ? 'ngày' : metric === 'points' ? 'đ' : 'bước';

  // Standard competition ranking (1, 1, 3, ...)
  let currentRank = 1;
  return rawList.map((item, index) => {
    if (index > 0 && item.score < rawList[index - 1].score) {
      currentRank = index + 1;
    }
    return {
      rank: currentRank,
      id: item.id,
      name: item.name,
      avatarGlyph: item.avatarGlyph,
      avatarUrl: item.avatarUrl,
      score: item.score,
      unit,
      isCurrentUser: item.isCurrentUser,
      streakDays: item.streakDays,
      tag: item.tag,
      rankChange: item.rankChange,
      subtitle: item.subtitle,
    };
  });
}

export const INITIAL_GAME_SETTINGS: GameSettings = {
  friendCode: 'KALLO888',
  discoverable: true,
  shareStreak: true,
  sharePoints: true,
  shareSteps: false,
};

export const INITIAL_INCOMING_REQUESTS: FriendRequest[] = [
  {
    id: 'req-in-1',
    user: {
      id: 'user-in-1',
      displayName: 'Hoàng Bách',
      avatarUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuCVV0zTn30QRI2L0sNHbXWCocKhld18HJZcJ5bvEalvh8Mt5n3In_eWNOecgHxAYr7GDsEfrbNuvFPbxLOLpHoMudGL-X_ovZF5Wj9zkmWFON-8Pobtl4cEvCJY7sIn3TiEgH7i_7Ab0PsKwdUwCqvTIr7fEd00UB5sp_gsEN3j8HxX-hUFkX0Gt31euxKfGsNw0mu4CaTtHnYrXhfO3hr81TPFw8K3gO55lc1uNNw',
      verified: true,
      online: true,
      mutualFriendsCount: 4,
    },
    status: 'PENDING',
    createdAt: 'Gửi 2 giờ trước · Có 4 bạn chung',
  },
  {
    id: 'req-in-2',
    user: {
      id: 'user-in-2',
      displayName: 'Mai Chi',
      avatarUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuA9r17IwXh9fVg5ZH5ndIvuq9nw19oTyMQFkJJ1PzkUMt0ptDG0B3zg4xMoE8pf-EnIGHNcKjndHOvVtvc0hXNSAaOilvMVtKj3CnQTSTAnHyCAtWGSqdnH-6adXm-l0Fzr_2tpbLJIQja3kyGumRjzna2YgB6v2MsbUBd9E3dMTS2FvbFpGUcZP-nOZtwnW4AlJH9TPq_37f60gYH6nMXEOEhebdVjUZtJLOWQ_Qc',
      verified: false,
      online: false,
      mutualFriendsCount: 1,
    },
    status: 'PENDING',
    createdAt: 'Gửi hôm qua · Có 1 bạn chung',
  },
];

export const INITIAL_OUTGOING_REQUESTS: FriendRequest[] = [
  {
    id: 'req-out-1',
    user: {
      id: 'user-out-1',
      displayName: 'Thanh Tùng',
      avatarUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuCGD2JFb6JTcniEIg2eekvUg2EarN8Lb3phs2fxPSZpqYBJc4yZqi3Fw03qxHtRysWJHFWTa13UknyCOWwwA0LBwqjyp7u97-x_LRTwO7-3dgCTZG7_-fsEDQ4hUa5JsfU_i072xw80-9QXsJ8AviUgqUtn7HWNE3poUCPRHPrXF0gswXoT0BT06zCGhItSaoQF2yCoKWjHl5QuMdSGYTSxbUSoK6IhCmqYI_xD_10',
      online: false,
    },
    status: 'PENDING',
    createdAt: 'Đang chờ phản hồi',
  },
];

export const MOCK_SEARCH_USERS: UserSearchResult[] = [
  {
    id: 'search-1',
    displayName: 'Ngọc Mai',
    relationship: 'NONE',
  },
  {
    id: 'search-2',
    displayName: 'Quốc Bảo',
    relationship: 'PENDING_OUT',
  },
  {
    id: 'search-3',
    displayName: 'Thanh Hằng',
    relationship: 'PENDING_IN',
  },
  {
    id: 'search-4',
    displayName: 'Hải Đăng',
    relationship: 'NONE',
  },
  {
    id: 'search-5',
    displayName: 'Minh Hoàng',
    relationship: 'FRIENDS',
  },
];
