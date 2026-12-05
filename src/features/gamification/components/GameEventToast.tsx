import React, { useEffect } from 'react';
import { useNavigation } from '@react-navigation/native';
import { useToast, type ToastOptions } from '@/components/common';
import {
  FlameIcon,
  SparklesIcon,
  TrendingUpIcon,
  TrophyIcon,
  UsersIcon,
} from '@/components/icons';
import { useTheme } from '@/theme';
import { useGamification } from '../GamificationProvider';

/**
 * Cầu nối headless chuyển sự kiện gamification real-time (`activeToast`)
 * sang hệ thống `AppToast` dùng chung qua `useToast()`.
 */
export function GameEventToast() {
  const { colors: c } = useTheme();
  const navigation = useNavigation<any>();
  const systemToast = useToast();
  const { activeToast, dismissToast } = useGamification();

  useEffect(() => {
    if (!activeToast) return;

    const payload = activeToast.payload ?? {};
    let options: ToastOptions;

    switch (activeToast.type) {
      case 'BADGE_EARNED': {
        const badgeName =
          (payload.badge as { name?: string } | undefined)?.name ??
          (payload.badgeTitle as string | undefined) ??
          'Huy hiệu vinh danh';
        options = {
          type: 'success',
          title: 'Huy hiệu mới!',
          message: `Bạn vừa mở khóa: ${badgeName}`,
          duration: 4000,
          icon: <TrophyIcon size={20} color={c.quickScanner} />,
          onPress: () => navigation.navigate('Badges'),
        };
        break;
      }
      case 'STREAK_UPDATED': {
        options = {
          type: 'success',
          title: 'Chuỗi Streak cập nhật!',
          message: `Chúc mừng bạn đạt ${payload.currentStreak ?? 1} ngày liên tiếp!`,
          duration: 4000,
          icon: <FlameIcon size={20} color={c.vipStreak} />,
          onPress: () => navigation.navigate('StreakDetail'),
        };
        break;
      }
      case 'FRIEND_REQUEST_RECEIVED': {
        options = {
          type: 'info',
          title: 'Lời mời kết bạn',
          message: `${(payload.user as { displayName?: string } | undefined)?.displayName ?? 'Một người dùng'} vừa gửi lời mời kết bạn!`,
          duration: 4000,
          icon: <UsersIcon size={20} color={c.brandPrimary} />,
          onPress: () => navigation.navigate('FriendRequests'),
        };
        break;
      }
      case 'FRIEND_REQUEST_ACCEPTED': {
        options = {
          type: 'success',
          title: 'Đã chấp nhận kết bạn!',
          message: `${(payload.user as { displayName?: string } | undefined)?.displayName ?? 'Bạn bè'} đã chấp nhận lời mời của bạn.`,
          duration: 4000,
          icon: <UsersIcon size={20} color={c.quickScanner} />,
          onPress: () => navigation.navigate('FriendsLeaderboard'),
        };
        break;
      }
      case 'FRIEND_OVERTAKE': {
        const overtaker = payload.overtaker as { id?: string; displayName?: string } | undefined;
        const overtakerName = overtaker?.displayName || 'Một người bạn';
        const overtakerValue =
          typeof payload.overtakerValue === 'number' ? payload.overtakerValue : null;
        const unit =
          payload.metric === 'STREAK' ? 'ngày' : payload.metric === 'STEPS' ? 'bước' : 'đ';
        options = {
          type: 'warning',
          title: 'Bạn vừa bị vượt hạng!',
          message:
            overtakerValue !== null
              ? `${overtakerName} đã vượt lên với ${overtakerValue.toLocaleString('vi-VN')} ${unit}`
              : `${overtakerName} vừa vượt bạn trên bảng xếp hạng!`,
          duration: 4000,
          icon: <TrendingUpIcon size={20} color={c.statusWarning} />,
          onPress: () => navigation.navigate('FriendsLeaderboard'),
        };
        break;
      }
      case 'LEADERBOARD_UPDATE':
      case 'LEADERBOARD_VISIBILITY_CHANGED': {
        options = {
          type: 'info',
          title: 'Bảng xếp hạng cập nhật',
          message: 'Thứ hạng trong nhóm bạn bè vừa có thay đổi!',
          duration: 4000,
          icon: <TrophyIcon size={20} color={c.brandPrimary} />,
          onPress: () => navigation.navigate('FriendsLeaderboard'),
        };
        break;
      }
      default: {
        options = {
          type: 'info',
          title: 'Thông báo trò chơi',
          message: 'Bạn có hoạt động mới trong Kallo!',
          duration: 4000,
          icon: <SparklesIcon size={20} color={c.brandPrimary} />,
        };
        break;
      }
    }

    systemToast.show(options);
    dismissToast();
  }, [
    activeToast,
    c.brandPrimary,
    c.quickScanner,
    c.statusWarning,
    c.vipStreak,
    dismissToast,
    navigation,
    systemToast,
  ]);

  return null;
}
