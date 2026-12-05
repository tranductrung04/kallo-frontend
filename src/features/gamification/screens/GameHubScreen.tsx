import React, { useCallback, useMemo, useState } from 'react';
import {
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AppText } from '@/components/common';
import {
  ChevronLeftIcon,
  FlameIcon,
  GamepadIcon,
  GearSettingsIcon,
  InfoIcon,
  LightningBoltIcon,
  MailInboxIcon,
  TrophyIcon,
  TrendingUpIcon,
  UserPlusIcon,
  UsersIcon,
} from '@/components/icons';
import type { RootStackParamList } from '@/navigation/types';
import { useTheme, type ThemeContextValue } from '@/theme';
import { useGamification } from '../GamificationProvider';
import {
  formatHigherTargetLabel,
  getBadgeVisualConfig,
  getLeaderboardRankCounts,
  getNextHigherTarget,
  getTiedPeers,
} from '../utils';
import { BadgeIcon } from '../components/BadgeIcon';
import { BadgeStatusPin } from '../components/BadgeStatusPin';
import { LeaderboardAvatar } from '../components/LeaderboardAvatar';

type Props = NativeStackScreenProps<RootStackParamList, 'GameHub'>;

export function GameHubScreen({ navigation }: Props) {
  const theme = useTheme();
  const { colors: c } = theme;
  const isDark = theme.scheme === 'dark';
  const styles = useMemo(() => createStyles(theme), [theme]);
  const {
    streak,
    friends,
    refreshStreak,
    refreshBadges,
    refreshLeaderboard,
    refreshFriends,
    incomingRequests,
    refreshFriendRequests,
    userPoints,
    badges,
    getLeaderboard,
    getLeaderboardMe,
    realtimeStatus,
  } = useGamification();
  const [refreshing, setRefreshing] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void refreshStreak();
      void refreshBadges();
      void refreshLeaderboard('points');
      void refreshFriends();
      void refreshFriendRequests();
    }, [refreshStreak, refreshBadges, refreshLeaderboard, refreshFriends, refreshFriendRequests])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        refreshStreak(true),
        refreshBadges(true),
        refreshLeaderboard('points', true),
        refreshFriends(true),
        refreshFriendRequests(true),
      ]);
    } finally {
      setRefreshing(false);
    }
  }, [refreshStreak, refreshBadges, refreshLeaderboard, refreshFriends, refreshFriendRequests]);

  const pointsLeaderboard = getLeaderboard('points');
  const pointsMe = getLeaderboardMe('points');
  const userRankEntry = pointsLeaderboard.find((e) => e.isCurrentUser) ?? pointsMe ?? undefined;
  const userRank = userRankEntry ? userRankEntry.rank : null;
  const currentPoints = userPoints ?? 0;

  const rankCounts = useMemo(
    () => getLeaderboardRankCounts(pointsLeaderboard),
    [pointsLeaderboard]
  );
  const userTiedPeers = useMemo(
    () => getTiedPeers(pointsLeaderboard, userRankEntry),
    [pointsLeaderboard, userRankEntry]
  );
  const isUserTied = userTiedPeers.length > 0;

  // Dynamic overtake message calculation (handles competition ranking skips like 1, 1, 3)
  const higherTarget = useMemo(
    () => getNextHigherTarget(pointsLeaderboard, userRankEntry),
    [pointsLeaderboard, userRankEntry]
  );

  // Top leaderboard entries from real data (backend tie-breaker order preserved)
  const topEntries = useMemo(() => pointsLeaderboard.slice(0, 3), [pointsLeaderboard]);
  const hasTieInTop = useMemo(
    () => topEntries.some((e) => (rankCounts.get(e.rank) ?? 0) > 1),
    [topEntries, rankCounts]
  );
  const isCurrentUserInTop = useMemo(
    () => topEntries.some((e) => e.isCurrentUser),
    [topEntries]
  );

  // Badges: prioritize unlocked first, then locked
  const unlockedBadges = useMemo(() => badges.filter((b) => b.isUnlocked), [badges]);
  const totalBadges = badges.length;
  const recentBadges = useMemo(() => {
    const unlocked = badges.filter((b) => b.isUnlocked);
    const locked = badges.filter((b) => !b.isUnlocked);
    return [...unlocked, ...locked].slice(0, 4);
  }, [badges]);

  // Active friends avatars (first 4)
  const activeFriends = useMemo(() => friends.slice(0, 4), [friends]);
  const remainingFriendsCount = Math.max(0, friends.length - 4);

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      {/* ── Fixed Top Header ────────────────────────────────────────── */}
      <View style={styles.headerBar}>
        <View style={styles.headerLeft}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => navigation.goBack()}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityRole="button"
            accessibilityLabel="Quay lại"
          >
            <ChevronLeftIcon size={22} color={c.textPrimary} />
          </TouchableOpacity>
          <View style={styles.gameIconBox}>
            <GamepadIcon size={18} color={c.brandPrimary} />
          </View>
          <AppText variant="headlineSm" color={c.textPrimary} style={styles.headerTitle}>
            Game Hub
          </AppText>
        </View>

        <View style={styles.headerRight}>
          <TouchableOpacity
            style={styles.streakPill}
            onPress={() => navigation.navigate('StreakDetail')}
            accessibilityRole="button"
            accessibilityLabel={`Chuỗi ${streak.currentStreak || 0} ngày`}
          >
            <FlameIcon
              size={20}
              color={streak.currentStreak > 0 ? c.trackerBurn : c.textSecondary}
            />
            <AppText variant="headlineSm" style={styles.streakText}>
              {streak.currentStreak || 0}
            </AppText>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              void onRefresh();
            }}
            tintColor={c.brandPrimary}
            colors={[c.brandPrimary]}
          />
        }
      >
        {/* ── Canvas Title & Sub-actions ─────────────────────────────── */}
        <View style={styles.canvasHeader}>
          <AppText variant="headlineLg" color={c.textPrimary} style={styles.canvasTitle}>
            Game
          </AppText>
          <View style={styles.canvasActions}>
            <TouchableOpacity
              style={styles.iconButton}
              onPress={() => navigation.navigate('FriendsList')}
              accessibilityLabel="Danh sách bạn bè"
            >
              <UsersIcon size={18} color={c.textSecondary} />
              {incomingRequests.length > 0 && (
                <View style={styles.badgeDot}>
                  <AppText variant="labelSm" color={c.onBrand} style={styles.badgeText}>
                    {incomingRequests.length}
                  </AppText>
                </View>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.iconButton}
              onPress={() => navigation.navigate('GameSettings')}
              accessibilityLabel="Quyền riêng tư & Game"
            >
              <GearSettingsIcon size={20} color={c.textSecondary} />
            </TouchableOpacity>
          </View>
        </View>

        {/* ── Hero Card: Weekly Standing ─────────────────────────────── */}
        <View style={styles.heroCard}>
          <View style={styles.heroGlow} />
          <View style={styles.heroTopRow}>
            <View>
              <AppText variant="labelSm" color={c.textDisabled} style={styles.heroRankLabel}>
                XẾP HẠNG HIỆN TẠI
              </AppText>
              <View style={styles.heroRankValueRow}>
                <AppText variant="headlineLg" color={c.brandPrimary} style={styles.heroRankNumber}>
                  {userRank ? `#${userRank}` : '—'}
                </AppText>
                <AppText variant="bodySm" color={c.textSecondary} style={styles.heroRankSubtitle}>
                  {userRank
                    ? isUserTied
                      ? 'đồng hạng trong nhóm bạn bè'
                      : 'trong nhóm bạn bè'
                    : 'Chưa có thứ hạng'}
                </AppText>
              </View>
            </View>

            <View style={styles.pointsPill}>
              <AppText variant="labelSm" color={c.vipStreak} style={{ fontWeight: '700' }}>
                {currentPoints} đ
              </AppText>
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.heroGapRow}>
            <View style={styles.heroGapLeft}>
              <LightningBoltIcon size={18} color={c.vipStreak} />
              {!userRank ? (
                <AppText variant="bodySm" color={c.textSecondary} numberOfLines={1}>
                  Hoàn thành mục tiêu và nhận huy hiệu để lên hạng
                </AppText>
              ) : userRank === 1 && isUserTied ? (
                <AppText variant="bodySm" color={c.textSecondary} numberOfLines={1}>
                  Đồng hạng #1 · Cần +1 đ để bứt phá!
                </AppText>
              ) : userRank === 1 ? (
                <AppText variant="bodySm" color={c.textSecondary} numberOfLines={1}>
                  Bạn đang dẫn đầu Bảng xếp hạng! 👑
                </AppText>
              ) : higherTarget ? (
                <AppText variant="bodySm" color={c.textSecondary} numberOfLines={1}>
                  Còn <AppText variant="bodySm" color={c.textPrimary} style={styles.bold}>{higherTarget.diffToOvertake.toLocaleString('vi-VN')} đ</AppText> để vượt {formatHigherTargetLabel(higherTarget)}
                </AppText>
              ) : (
                <AppText variant="bodySm" color={c.textSecondary} numberOfLines={1}>
                  Duy trì chuỗi ngày và mở khóa huy hiệu để bứt phá thứ hạng
                </AppText>
              )}
            </View>
            <TouchableOpacity
              onPress={() => navigation.navigate('FriendsLeaderboard')}
              accessibilityLabel="Xem bảng xếp hạng"
            >
              <AppText variant="labelMd" color={c.brandPrimary} style={styles.bold}>
                Xem BXH
              </AppText>
            </TouchableOpacity>
          </View>

          <View style={styles.heroPeriodRow}>
            <AppText variant="labelSm" color={c.textDisabled}>
              Bảng xếp hạng tổng điểm tích lũy
            </AppText>
            <View
              style={[
                styles.pulseDot,
                {
                  backgroundColor:
                    realtimeStatus === 'connected'
                      ? c.quickScanner
                      : realtimeStatus === 'connecting'
                        ? c.vipStreak
                        : c.textDisabled,
                },
              ]}
            />
          </View>
        </View>

        {/* ── Section: Leaderboard Preview ──────────────────────────── */}
        <View style={styles.sectionWrap}>
          <View style={styles.sectionHeaderRow}>
            <AppText variant="headlineSm" color={c.textPrimary} style={styles.sectionTitle}>
              Bảng xếp hạng bạn bè
            </AppText>
            <TouchableOpacity
              onPress={() => navigation.navigate('FriendsLeaderboard')}
              accessibilityLabel="Xem tất cả bảng xếp hạng"
            >
              <AppText variant="labelLg" color={c.brandPrimary} style={styles.bold}>
                Xem tất cả
              </AppText>
            </TouchableOpacity>
          </View>

          <View style={styles.leaderboardCard}>
            {topEntries.length === 0 ? (
              <View style={{ paddingVertical: 20, alignItems: 'center' }}>
                <AppText variant="bodySm" color={c.textSecondary}>
                  Chưa có dữ liệu bảng xếp hạng
                </AppText>
              </View>
            ) : (
              topEntries.map((entry, index) => {
                const isRank1 = entry.rank === 1;
                const isRank2 = entry.rank === 2;
                const isUser = entry.isCurrentUser;
                const isTied = (rankCounts.get(entry.rank) ?? 0) > 1;

                const podiumBg = isRank1
                  ? (isDark ? 'rgba(245, 158, 11, 0.22)' : '#FEF3C7')
                  : isRank2
                    ? c.surfaceHigh
                    : (isDark ? 'rgba(217, 119, 6, 0.18)' : '#FFEDE1');

                const trophyColor = isRank1
                  ? c.vipStreak
                  : isRank2
                    ? c.textDisabled
                    : c.vipStreak;

                const miniPillBg = isRank1
                  ? c.vipStreak
                  : isRank2
                    ? c.textDisabled
                    : (isDark ? '#D97706' : '#CA8A04');

                return (
                  <React.Fragment key={entry.id || `rank-${entry.rank}-${index}`}>
                    {index > 0 && <View style={styles.divider} />}
                    <View style={[styles.leaderboardRow, isRank1 && styles.leaderboardRowRank1]}>
                      <View style={styles.leaderboardRowLeft}>
                        <View style={[styles.podiumBadgeBox, { backgroundColor: podiumBg }]}>
                          <TrophyIcon size={16} color={trophyColor} />
                        </View>
                        <View style={styles.avatarWrap}>
                          <LeaderboardAvatar
                            uri={entry.avatarUrl}
                            name={entry.name}
                            size={40}
                            isCurrentUser={isUser}
                          />
                          <View style={[styles.rankMiniPill, { backgroundColor: miniPillBg }]}>
                            <AppText variant="labelSm" color={c.onBrand} style={styles.rankMiniText}>
                              {entry.rank}
                            </AppText>
                          </View>
                        </View>
                        <View style={styles.playerInfo}>
                          <View style={styles.playerNameRow}>
                            <AppText
                              variant="bodyMd"
                              color={isUser ? c.brandPrimary : c.textPrimary}
                              style={[isRank1 || isUser ? styles.bold : styles.semiBold, { flexShrink: 1 }]}
                              numberOfLines={1}
                            >
                              {entry.name}
                            </AppText>
                            {isRank1 ? (
                              <View style={styles.winnerTag}>
                                <AppText variant="labelSm" color={c.vipStreak} style={styles.winnerTagText}>
                                  {isTied ? 'Đồng hạng 1' : (entry.tag || 'Quán quân')}
                                </AppText>
                              </View>
                            ) : isTied ? (
                              <View style={styles.tiedTag}>
                                <AppText variant="labelSm" color={c.textSecondary} style={styles.tiedTagText}>
                                  Đồng hạng
                                </AppText>
                              </View>
                            ) : null}
                          </View>
                          <AppText variant="labelSm" color={c.textDisabled}>
                            {entry.subtitle ?? (entry.streakDays ? `Chuỗi ${entry.streakDays} ngày` : 'Thành viên')}
                          </AppText>
                        </View>
                      </View>
                      <AppText
                        variant="labelLg"
                        color={isRank1 ? c.vipStreak : isUser ? c.brandPrimary : c.textPrimary}
                        style={[isRank1 || isUser ? styles.bold : styles.semiBold, { flexShrink: 0, marginLeft: 8 }]}
                      >
                        {entry.score.toLocaleString('vi-VN')} đ
                      </AppText>
                    </View>
                  </React.Fragment>
                );
              })
            )}

            {/* User Highlight Row (displayed when user is outside top 3 preview entries) */}
            {userRankEntry && !isCurrentUserInTop && (
              <View style={styles.userHighlightRow}>
                <View style={styles.leaderboardRowLeft}>
                  <View style={styles.userRankCircle}>
                    <AppText variant="labelSm" color={c.onBrand} style={styles.bold}>
                      {userRankEntry.rank}
                    </AppText>
                  </View>
                  <LeaderboardAvatar
                    uri={userRankEntry.avatarUrl}
                    name={userRankEntry.name}
                    size={32}
                    isCurrentUser
                  />
                  <View style={styles.playerInfo}>
                    <AppText variant="bodyMd" color={c.brandPrimary} style={styles.bold} numberOfLines={1}>
                      {userRankEntry.name}
                    </AppText>
                    <View style={styles.userDeltaRow}>
                      <TrendingUpIcon size={13} color={c.brandPrimary} />
                      <AppText variant="labelSm" color={c.brandPrimary} style={[styles.semiBold, { marginLeft: 3 }]}>
                        {userRankEntry.rankChange ||
                          (isUserTied ? `Đồng hạng #${userRankEntry.rank}` : 'Thứ hạng hiện tại')}
                      </AppText>
                    </View>
                  </View>
                </View>
                <AppText variant="labelLg" color={c.brandPrimary} style={styles.bold}>
                  {(userRankEntry.score ?? currentPoints).toLocaleString('vi-VN')} đ
                </AppText>
              </View>
            )}

            {hasTieInTop && (
              <View style={styles.tieNoteRow}>
                <InfoIcon size={13} color={c.textDisabled} />
                <AppText variant="labelSm" color={c.textDisabled} style={styles.tieNoteText}>
                  Khi bằng điểm, cùng thứ hạng và xếp theo tên A–Z
                </AppText>
              </View>
            )}
          </View>
        </View>

        {/* ── Section: Recent Badges ─────────────────────────────────── */}
        <View style={styles.sectionWrap}>
          <View style={styles.sectionHeaderRow}>
            <AppText variant="headlineSm" color={c.textPrimary} style={styles.sectionTitle}>
              Huy hiệu gần đây
            </AppText>
            <View style={styles.badgesHeaderRight}>
              <AppText variant="labelSm" color={c.textSecondary}>
                Đã đạt {unlockedBadges.length}/{totalBadges}
              </AppText>
              <TouchableOpacity
                onPress={() => navigation.navigate('Badges')}
                accessibilityLabel="Xem tất cả huy hiệu"
                style={{ marginLeft: 6 }}
              >
                <AppText variant="labelLg" color={c.brandPrimary} style={styles.bold}>
                  Xem tất cả
                </AppText>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.badgesCard}>
            {recentBadges.length === 0 ? (
              <View style={{ paddingVertical: 16, alignItems: 'center' }}>
                <AppText variant="bodySm" color={c.textSecondary}>
                  Chưa có dữ liệu huy hiệu
                </AppText>
              </View>
            ) : (
              <View style={styles.badgesGrid}>
                {recentBadges.map((badge) => {
                  const visuals = getBadgeVisualConfig(badge);
                  const isUnlocked = badge.isUnlocked;

                  return (
                    <TouchableOpacity
                      key={badge.id}
                      style={[styles.badgeCol, !isUnlocked && { opacity: 0.75 }]}
                      onPress={() => navigation.navigate('Badges')}
                    >
                      <View
                        style={[
                          styles.badgeIconContainer,
                          {
                            backgroundColor: isUnlocked
                              ? visuals.primaryColor
                              : c.surfaceHigh,
                          },
                        ]}
                      >
                        <BadgeIcon
                          name={visuals.iconName}
                          size={24}
                          color={isUnlocked ? '#FFFFFF' : c.textDisabled}
                        />
                        <BadgeStatusPin isUnlocked={isUnlocked} size="sm" style={styles.badgeStatusPin} />
                      </View>
                      <AppText variant="labelSm" color={c.textPrimary} style={styles.badgeName} numberOfLines={1}>
                        {badge.title}
                      </AppText>
                      <AppText variant="labelSm" color={isUnlocked ? c.vipStreak : c.textDisabled} style={styles.bold}>
                        {isUnlocked ? `+${badge.points ?? 0} đ` : 'Chưa mở'}
                      </AppText>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>
        </View>

        {/* ── Section: Friends ───────────────────────────────────────── */}
        <View style={styles.sectionWrap}>
          <View style={styles.friendsCard}>
            <TouchableOpacity
              style={styles.friendsTopRow}
              activeOpacity={0.85}
              onPress={() => navigation.navigate('FriendsList')}
            >
              <View style={styles.avatarsOverlapRow}>
                {activeFriends.map((f, idx) => (
                  <View key={f.id} style={[styles.friendAvatarWrap, idx === 0 && { marginLeft: 0 }]}>
                    {f.avatarUrl ? (
                      <Image source={{ uri: f.avatarUrl }} style={styles.friendAvatarImg} />
                    ) : (
                      <View
                        style={[
                          styles.friendAvatarImg,
                          {
                            backgroundColor: c.brandSoftTint,
                            alignItems: 'center',
                            justifyContent: 'center',
                          },
                        ]}
                      >
                        <AppText style={{ fontSize: 13 }}>{f.avatarGlyph || '👤'}</AppText>
                      </View>
                    )}
                  </View>
                ))}
                {remainingFriendsCount > 0 && (
                  <View style={styles.friendOverflowBadge}>
                    <AppText variant="labelSm" color={c.textSecondary} style={styles.bold}>
                      +{remainingFriendsCount}
                    </AppText>
                  </View>
                )}
              </View>

              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <AppText variant="bodySm" color={c.textSecondary} style={styles.semiBold}>
                  {friends.length} bạn bè đang hoạt động
                </AppText>
                <AppText variant="labelSm" color={c.brandPrimary} style={styles.bold}>
                  →
                </AppText>
              </View>
            </TouchableOpacity>

            <View style={styles.friendsButtonsRow}>
              <TouchableOpacity
                style={styles.primaryCtaBtn}
                onPress={() => navigation.navigate('FriendSearch')}
                activeOpacity={0.88}
              >
                <UserPlusIcon size={18} color={c.onBrand} />
                <AppText variant="labelLg" color={c.onBrand} style={styles.bold}>
                  Thêm bạn
                </AppText>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.secondaryCtaBtn}
                onPress={() => navigation.navigate('FriendRequests')}
                activeOpacity={0.88}
              >
                <MailInboxIcon size={18} color={c.brandPrimary} />
                <AppText variant="labelLg" color={c.brandPrimary} style={styles.bold}>
                  Lời mời
                </AppText>
                {incomingRequests.length > 0 && (
                  <View style={styles.dotIndicator} />
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function createStyles(theme: ThemeContextValue) {
  const { colors: c, spacing: s, radii: r, shadows: sh } = theme;
  const isDark = theme.scheme === 'dark';

  return StyleSheet.create({
    safe: {
      flex: 1,
      backgroundColor: c.canvasBase,
    },
    headerBar: {
      height: 56,
      paddingHorizontal: s.md,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderBottomWidth: 1,
      borderBottomColor: c.surfaceBorder,
      backgroundColor: c.canvasBase,
    },
    headerLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: s.sm,
    },
    backButton: {
      padding: s.xs,
      marginRight: 2,
    },
    gameIconBox: {
      width: 34,
      height: 34,
      borderRadius: 17,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.brandSoftTint,
    },
    headerTitle: {
      fontWeight: '700',
    },
    headerRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: s.sm,
    },
    streakPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: s.xs,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: r.full,
    },
    streakText: {
      fontSize: 16,
      lineHeight: 20,
      fontFamily: 'PlusJakartaSans_700Bold',
      fontWeight: '700',
    },
    profileAvatar: {
      width: 32,
      height: 32,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.brandPrimary,
    },
    scrollContent: {
      paddingHorizontal: s.md,
      paddingBottom: 40,
      paddingTop: s.sm + s.xs,
    },
    canvasHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: s.md,
    },
    canvasTitle: {
      fontWeight: '700',
      letterSpacing: -0.5,
    },
    canvasActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    iconButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: c.surfaceBorder,
      backgroundColor: c.surfaceMid,
      position: 'relative',
      shadowColor: c.overlay,
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.08,
      shadowRadius: 3,
      elevation: 2,
    },
    badgeDot: {
      position: 'absolute',
      top: -3,
      right: -3,
      minWidth: 18,
      height: 18,
      borderRadius: 9,
      paddingHorizontal: 4,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.brandPrimary,
    },
    badgeText: {
      fontSize: 10,
      fontWeight: '700',
    },
    heroCard: {
      borderRadius: 20,
      padding: 18,
      borderWidth: 1,
      borderColor: c.surfaceBorder,
      backgroundColor: c.surfaceMid,
      shadowColor: c.brandPrimary,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: isDark ? 0.25 : 0.08,
      shadowRadius: 16,
      elevation: 4,
      position: 'relative',
      overflow: 'hidden',
      marginBottom: 20,
    },
    heroGlow: {
      position: 'absolute',
      top: -24,
      right: -24,
      width: 100,
      height: 100,
      borderRadius: 50,
      backgroundColor: c.brandSoftTint,
      opacity: isDark ? 0.6 : 0.45,
    },
    heroTopRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
    },
    heroRankLabel: {
      fontWeight: '700',
      letterSpacing: 0.6,
    },
    heroRankValueRow: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: 6,
      marginTop: 2,
    },
    heroRankNumber: {
      fontSize: 32,
      fontWeight: '800',
      lineHeight: 38,
    },
    heroRankSubtitle: {
      fontWeight: '500',
    },
    pointsPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: r.full,
      backgroundColor: c.vipStreakBg,
    },
    pointsText: {
      fontWeight: '700',
    },
    divider: {
      height: 1,
      width: '100%',
      marginVertical: 12,
      backgroundColor: c.surfaceHigh,
    },
    heroGapRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    heroGapLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      flex: 1,
      marginRight: 8,
    },
    heroPeriodRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 8,
      paddingTop: 4,
    },
    pulseDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: c.brandSecondary,
    },
    sectionWrap: {
      marginBottom: 22,
    },
    sectionHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 10,
    },
    sectionTitle: {
      fontWeight: '700',
    },
    sectionTitleWithCount: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    countBadge: {
      minWidth: 20,
      height: 20,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 6,
      backgroundColor: c.brandSoftTint,
    },
    leaderboardCard: {
      borderRadius: 20,
      padding: 14,
      borderWidth: 1,
      borderColor: c.surfaceBorder,
      backgroundColor: c.surfaceMid,
      shadowColor: c.brandPrimary,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: isDark ? 0.2 : 0.05,
      shadowRadius: 10,
      elevation: 2,
    },
    leaderboardRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 8,
      paddingHorizontal: 8,
      borderRadius: 12,
    },
    leaderboardRowRank1: {
      backgroundColor: isDark ? 'rgba(158, 100, 247, 0.12)' : '#F9F6FF',
    },
    leaderboardRowLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      flex: 1,
    },
    podiumBadgeBox: {
      width: 28,
      height: 28,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarWrap: {
      position: 'relative',
      width: 40,
      height: 40,
    },
    leaderboardAvatar: {
      width: 40,
      height: 40,
      borderRadius: 20,
    },
    rankMiniPill: {
      position: 'absolute',
      bottom: -2,
      right: -2,
      width: 16,
      height: 16,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rankMiniText: {
      fontSize: 10,
      fontWeight: '700',
      lineHeight: 12,
    },
    playerInfo: {
      flex: 1,
      minWidth: 0,
    },
    playerNameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    winnerTag: {
      paddingHorizontal: 6,
      paddingVertical: 1,
      borderRadius: 8,
      backgroundColor: isDark ? 'rgba(245, 158, 11, 0.22)' : '#FEF3C7',
    },
    winnerTagText: {
      fontSize: 10,
      fontWeight: '700',
    },
    tiedTag: {
      paddingHorizontal: 6,
      paddingVertical: 1,
      borderRadius: 8,
      backgroundColor: c.surfaceHigh,
    },
    tiedTagText: {
      fontSize: 10,
      fontWeight: '600',
    },
    tieNoteRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: 10,
      paddingTop: 10,
      borderTopWidth: 1,
      borderTopColor: c.surfaceHigh,
    },
    tieNoteText: {
      flex: 1,
      fontSize: 11,
    },
    userHighlightRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: 10,
      borderRadius: 14,
      marginTop: 6,
      backgroundColor: c.surfaceHigh,
    },
    userRankCircle: {
      width: 24,
      height: 24,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.brandPrimary,
    },
    userIconCircle: {
      width: 32,
      height: 32,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.brandPrimary,
    },
    userDeltaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: 1,
    },
    badgesHeaderRight: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    badgesCard: {
      borderRadius: 20,
      padding: 16,
      borderWidth: 1,
      borderColor: c.surfaceBorder,
      backgroundColor: c.surfaceMid,
      shadowColor: c.brandPrimary,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: isDark ? 0.2 : 0.05,
      shadowRadius: 10,
      elevation: 2,
    },
    badgesGrid: {
      flexDirection: 'row',
      justifyContent: 'space-between',
    },
    badgeCol: {
      flex: 1,
      alignItems: 'center',
      gap: 4,
    },
    badgeIconContainer: {
      width: 48,
      height: 48,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      position: 'relative',
    },
    badgeStatusPin: {
      position: 'absolute',
      top: -4,
      right: -4,
    },
    badgeName: {
      fontWeight: '600',
      textAlign: 'center',
    },
    friendsCard: {
      borderRadius: 20,
      padding: 16,
      borderWidth: 1,
      borderColor: c.surfaceBorder,
      backgroundColor: c.surfaceMid,
      shadowColor: c.brandPrimary,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: isDark ? 0.2 : 0.05,
      shadowRadius: 10,
      elevation: 2,
      gap: 14,
    },
    friendsTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    avatarsOverlapRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    friendAvatarWrap: {
      width: 32,
      height: 32,
      borderRadius: 16,
      borderWidth: 2,
      borderColor: c.surfaceMid,
      overflow: 'hidden',
      marginLeft: -8,
    },
    friendAvatarImg: {
      width: '100%',
      height: '100%',
    },
    friendOverflowBadge: {
      width: 32,
      height: 32,
      borderRadius: 16,
      borderWidth: 2,
      borderColor: c.surfaceMid,
      backgroundColor: c.surfaceHigh,
      alignItems: 'center',
      justifyContent: 'center',
      marginLeft: -8,
    },
    friendsButtonsRow: {
      flexDirection: 'row',
      gap: 12,
    },
    primaryCtaBtn: {
      flex: 1,
      height: 44,
      borderRadius: 14,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: c.brandAction,
      shadowColor: c.brandPrimary,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.2,
      shadowRadius: 6,
      elevation: 3,
    },
    secondaryCtaBtn: {
      flex: 1,
      height: 44,
      borderRadius: 14,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      position: 'relative',
      backgroundColor: c.surfaceHigh,
    },
    dotIndicator: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: c.brandPrimary,
    },
    bold: {
      fontWeight: '700',
    },
    semiBold: {
      fontWeight: '600',
    },
  });
}
