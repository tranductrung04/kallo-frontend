import React, { useCallback, useMemo } from 'react';
import {
  Image,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AppButton, AppCard, AppText, useAlert } from '@/components/common';
import {
  CheckIcon,
  ChevronLeftIcon,
  FlameIcon,
  FootprintsIcon,
  TrophyIcon,
  UserSingleIcon,
} from '@/components/icons';
import { IS_DEMO_MODE } from '@/features/auth/localAccount';
import type { RootStackParamList } from '@/navigation/types';
import { useTheme } from '@/theme';
import { useGamification } from '../GamificationProvider';

type Props = NativeStackScreenProps<RootStackParamList, 'FriendProfile'>;

export function FriendProfileScreen({ route, navigation }: Props) {
  const theme = useTheme();
  const { colors: c } = theme;
  const { friendUserId } = route.params;
  const {
    getFriendById,
    unfriend,
    getLeaderboard,
    refreshLeaderboard,
    isLeaderboardMetricDisabled,
  } = useGamification();
  const { showAlert, showConfirm } = useAlert();

  useFocusEffect(
    useCallback(() => {
      void refreshLeaderboard('points');
      void refreshLeaderboard('streak');
    }, [refreshLeaderboard])
  );

  const friend = useMemo(() => {
    return getFriendById(friendUserId);
  }, [getFriendById, friendUserId]);

  const pointsBoard = getLeaderboard('points');
  const streakBoard = getLeaderboard('streak');
  const stepsBoard = getLeaderboard('steps');
  const pointsEntry = useMemo(
    () => pointsBoard.find((e) => e.id === friendUserId),
    [pointsBoard, friendUserId]
  );
  const streakEntry = useMemo(
    () => streakBoard.find((e) => e.id === friendUserId),
    [streakBoard, friendUserId]
  );
  const stepsEntry = useMemo(
    () => stepsBoard.find((e) => e.id === friendUserId),
    [stepsBoard, friendUserId]
  );
  const stepsDisabled = isLeaderboardMetricDisabled('steps');

  if (!friend) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: c.canvasBase }]}>
        <View style={styles.notFoundContainer}>
          <AppText variant="headlineSm" color={c.textPrimary}>
            Không tìm thấy thông tin bạn bè
          </AppText>
          <AppButton label="Quay lại" onPress={() => navigation.goBack()} />
        </View>
      </SafeAreaView>
    );
  }

  const handleUnfriend = () => {
    showConfirm({
      title: 'Hủy kết bạn',
      message: `Bạn có chắc chắn muốn hủy kết bạn với ${friend.name}? Người này sẽ không còn hiển thị trên bảng xếp hạng của bạn.`,
      confirmText: 'Đồng ý hủy',
      cancelText: 'Hủy',
      destructive: true,
      onConfirm: async () => {
        const res = await unfriend(friend.id);
        if (res.success) {
          showAlert({
            title: 'Đã hủy kết bạn',
            message: `Đã hủy kết bạn với ${friend.name}`,
            variant: 'info',
          });
          navigation.goBack();
        } else {
          showAlert({
            title: 'Không thể hủy kết bạn',
            message: res.message,
            variant: 'warning',
          });
        }
      },
    });
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: c.canvasBase }]}>
      {/* ── Top Bar ─────────────────────────────────────────────────── */}
      <View style={[styles.topBar, { borderBottomColor: c.surfaceBorder }]}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <ChevronLeftIcon size={24} color={c.textPrimary} />
        </TouchableOpacity>
        <AppText variant="headlineSm" color={c.textPrimary} style={styles.topBarTitle}>
          Hồ sơ bạn bè
        </AppText>
        <View style={styles.backButtonPlaceholder} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* ── Hero Profile Card ─────────────────────────────────────── */}
        <AppCard style={styles.heroCard}>
          <View style={[styles.avatarBig, { backgroundColor: c.brandSoftTint }]}>
            {friend.avatarUrl ? (
              <Image source={{ uri: friend.avatarUrl }} style={styles.avatarBigImg} />
            ) : (
              <UserSingleIcon size={44} color={c.brandPrimary} />
            )}
          </View>
          <AppText variant="headlineLg" color={c.textPrimary} align="center">
            {friend.name}
          </AppText>
          <AppText variant="bodyMd" color={c.textSecondary} align="center">
            Bạn bè từ {friend.since || 'gần đây'}
          </AppText>

          <View style={[styles.friendTag, { backgroundColor: c.brandSoftTint, flexDirection: 'row', alignItems: 'center', gap: 4 }]}>
            <CheckIcon size={12} color={c.brandPrimary} />
            <AppText variant="caption" color={c.brandPrimary} style={styles.bold}>
              Bạn bè chính thức
            </AppText>
          </View>
        </AppCard>

        {/* ── Stats Grid ────────────────────────────────────────────── */}
        <AppText variant="headlineSm" color={c.textPrimary}>
          Thành tích được chia sẻ
        </AppText>

        <View style={styles.statsGrid}>
          <AppCard style={styles.statCard}>
            <TrophyIcon size={26} color={c.brandPrimary} />
            <View style={styles.statLabelWrap}>
              <AppText variant="caption" color={c.textSecondary} align="center">
                Điểm tuần
              </AppText>
            </View>
            <AppText
              variant="headlineMd"
              color={c.brandPrimary}
              align="center"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.68}
              style={[styles.bold, styles.statValueText]}
            >
              {IS_DEMO_MODE
                ? `${friend.points.toLocaleString('vi-VN')} đ`
                : pointsEntry
                  ? `${pointsEntry.score.toLocaleString('vi-VN')} đ`
                  : 'Đã ẩn'}
            </AppText>
          </AppCard>

          <AppCard style={styles.statCard}>
            <FlameIcon size={26} color={c.vipStreak} />
            <View style={styles.statLabelWrap}>
              <AppText variant="caption" color={c.textSecondary} align="center">
                Chuỗi Streak
              </AppText>
            </View>
            <AppText
              variant="headlineMd"
              color={c.vipStreak}
              align="center"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.68}
              style={[styles.bold, styles.statValueText]}
            >
              {IS_DEMO_MODE
                ? `${friend.streak.toLocaleString('vi-VN')} ngày`
                : streakEntry
                  ? `${streakEntry.score.toLocaleString('vi-VN')} ngày`
                  : 'Đã ẩn'}
            </AppText>
          </AppCard>

          <AppCard style={styles.statCard}>
            <FootprintsIcon size={26} color={c.brandPrimary} />
            <View style={styles.statLabelWrap}>
              <AppText variant="caption" color={c.textSecondary} align="center">
                Bước chân tuần
              </AppText>
            </View>
            <AppText
              variant="headlineMd"
              color={c.brandPrimary}
              align="center"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.68}
              style={[styles.bold, styles.statValueText]}
            >
              {IS_DEMO_MODE
                ? friend.weeklySteps.toLocaleString('vi-VN')
                : stepsDisabled || !stepsEntry
                  ? 'Chưa mở'
                  : stepsEntry.score.toLocaleString('vi-VN')}
            </AppText>
          </AppCard>
        </View>

        {/* ── Unfriend Action ───────────────────────────────────────── */}
        <View style={styles.actionWrap}>
          <TouchableOpacity
            style={[styles.unfriendButton, { borderColor: c.statusDanger, backgroundColor: 'rgba(255, 90, 95, 0.12)' }]}
            onPress={handleUnfriend}
          >
            <AppText variant="bodyMd" color={c.statusDanger} style={styles.bold}>
              Hủy kết bạn
            </AppText>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
  },
  backButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBarTitle: {
    flex: 1,
    textAlign: 'center',
  },
  backButtonPlaceholder: {
    width: 36,
  },
  content: {
    padding: 16,
    gap: 16,
    paddingBottom: 40,
  },
  notFoundContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 16,
  },
  heroCard: {
    alignItems: 'center',
    padding: 24,
    borderRadius: 24,
    gap: 8,
  },
  avatarBig: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
    overflow: 'hidden',
  },
  avatarBigImg: {
    width: 80,
    height: 80,
    borderRadius: 40,
  },
  avatarGlyphText: {
    fontSize: 40,
  },
  friendTag: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 12,
    marginTop: 6,
  },
  bold: { fontWeight: '700' },
  statsGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  statCard: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 8,
    borderRadius: 18,
    gap: 6,
  },
  statLabelWrap: {
    minHeight: 34,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statValueText: {
    width: '100%',
  },
  statEmoji: {
    fontSize: 26,
    marginBottom: 2,
  },
  privacyCard: {
    padding: 16,
    borderRadius: 18,
    gap: 8,
  },
  privacyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  privacyDesc: {
    lineHeight: 20,
  },
  actionWrap: {
    marginTop: 12,
  },
  unfriendButton: {
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
