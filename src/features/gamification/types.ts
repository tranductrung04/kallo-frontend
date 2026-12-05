export type StreakStatus = 'active' | 'inactive' | 'achieved' | 'frozen';

export type StreakInfo = {
  currentStreak: number;
  longestStreak: number;
  freezeDaysRemaining: number;
  isMaintainedToday: boolean;
  isFrozenToday: boolean;
  lastCompletedDate?: string;
  todayCompleted?: boolean;
  atRisk?: boolean;
};

export type BadgeCategory = 'streak' | 'nutrition' | 'activity' | 'milestone';

export type BadgeRuleType =
  | 'FIRST_LOG'
  | 'STREAK_DAYS'
  | 'FRIENDS_COUNT'
  | 'MEALS_LOGGED'
  | 'WATER_GOAL_DAYS'
  | 'CALORIE_GOAL_DAYS'
  | 'WORKOUTS_LOGGED'
  | 'ACTIVE_MINUTES_TOTAL'
  | 'WEIGHT_LOGS_COUNT'
  | 'TOTAL_POINTS'
  | 'MEAL_PLANS_CREATED';

export type BadgeIconName =
  | 'book-open'
  | 'flame'
  | 'users'
  | 'utensils'
  | 'droplets'
  | 'target'
  | 'dumbbell'
  | 'clock'
  | 'scale'
  | 'trophy'
  | 'clipboard-list';

export type Badge = {
  id: string;
  title: string;
  description: string;
  category?: BadgeCategory;
  ruleType?: BadgeRuleType;
  threshold?: number | null;
  isUnlocked: boolean;
  unlockedAt?: string;
  iconGlyph: string;
  points: number;
  condition?: string;
  iconName?: BadgeIconName | string;
  accentColor?: string;
  secondaryColor?: string;
  darkCanvasColor?: string;
  glowColor?: string;
};

export type FriendStatus = 'friend' | 'pending_sent' | 'pending_received';

export type Friend = {
  id: string;
  name: string;
  username: string;
  avatarGlyph: string;
  avatarUrl?: string;
  streak: number;
  points: number;
  weeklySteps: number;
  isSharing: boolean;
  status: FriendStatus;
  since?: string;
  tag?: string;
  rankJump?: string;
  activityStatus?: string;
  verified?: boolean;
  online?: boolean;
  mutualFriendsCount?: number;
};

export type LeaderboardMetric = 'points' | 'streak' | 'steps';

export type LeaderboardPeriod = {
  from: string;
  to: string;
};

export type LeaderboardMetricCache = {
  entries: LeaderboardEntry[];
  me: LeaderboardEntry | null;
  period: LeaderboardPeriod | null;
  disabled?: boolean;
};

export type LeaderboardEntry = {
  rank: number;
  id: string;
  name: string;
  avatarGlyph: string;
  avatarUrl?: string;
  score: number;
  unit: string;
  isCurrentUser?: boolean;
  streakDays?: number;
  tag?: string;
  rankChange?: string;
  subtitle?: string;
};

// ── New types for additional screens ──────────────────────────────────────────

export type SearchRelationship = 'NONE' | 'PENDING_OUT' | 'PENDING_IN' | 'FRIENDS';

export type UserSearchResult = {
  id: string;
  displayName: string;
  avatarUrl?: string;
  relationship: SearchRelationship;
};

export type FriendRequest = {
  id: string;
  user: {
    id: string;
    displayName: string;
    avatarUrl?: string;
    mutualFriendsCount?: number;
    verified?: boolean;
    online?: boolean;
  };
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED';
  createdAt: string;
};

export type GameSettings = {
  friendCode: string;
  discoverable: boolean;
  shareStreak: boolean;
  sharePoints: boolean;
  shareSteps: boolean;
};

export type GameEventType =
  | 'BADGE_EARNED'
  | 'STREAK_UPDATED'
  | 'FRIEND_REQUEST_RECEIVED'
  | 'FRIEND_REQUEST_ACCEPTED'
  | 'FRIEND_REQUEST_DECLINED'
  | 'FRIEND_REQUEST_CANCELLED'
  | 'FRIEND_REMOVED'
  | 'FRIEND_OVERTAKE'
  | 'LEADERBOARD_UPDATE'
  | 'LEADERBOARD_VISIBILITY_CHANGED';

export type GameEvent = {
  type: GameEventType;
  version: number;
  ts: string;
  payload: Record<string, unknown>;
};
