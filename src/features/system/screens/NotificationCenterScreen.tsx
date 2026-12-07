import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AppButton, AppCard, AppText, EmptyStateView, useToast } from '@/components/common';
import {
  BellIcon,
  CloseXIcon,
  CutleryIcon,
  DropletIcon,
  MessageCircleIcon,
  SparklesIcon,
  TrendingUpIcon,
  TriangleAlertIcon,
  TrophyIcon,
  UserPlusIcon,
} from '@/components/icons';
import { IS_DEMO_MODE } from '@/features/auth/localAccount';
import type { RootStackParamList } from '@/navigation/types';
import { useTheme } from '@/theme';
import { resolveNotificationTarget } from '../notificationMapper';
import { useSystem } from '../SystemProvider';
import type { AppNotification, BackendNotificationType, NotificationCategory } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'NotificationCenter'>;

const CATEGORIES: Array<{ key: NotificationCategory; label: string }> = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'UNREAD', label: 'Chưa đọc' },
  { key: 'NUTRITION', label: 'Dinh dưỡng' },
  { key: 'SOCIAL', label: 'Cộng đồng' },
  { key: 'SYSTEM', label: 'Hệ thống' },
];

export function NotificationCenterScreen({ navigation }: Props) {
  const theme = useTheme();
  const { colors: c } = theme;
  const toast = useToast();
  const {
    notifications,
    unreadCount,
    unreadOnly,
    setUnreadOnly,
    hasMore,
    isLoading,
    isRefreshing,
    isLoadingMore,
    notificationsError,
    refreshNotifications,
    loadMoreNotifications,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    clearAllNotifications,
  } = useSystem();

  const [selectedCategory, setSelectedCategory] = useState<NotificationCategory>(
    unreadOnly ? 'UNREAD' : 'ALL'
  );

  useFocusEffect(
    useCallback(() => {
      void refreshNotifications({ silent: notifications.length > 0 });
    }, [refreshNotifications, notifications.length])
  );

  const handleSelectCategory = (key: NotificationCategory) => {
    setSelectedCategory(key);
    const shouldFilterUnread = key === 'UNREAD';
    if (shouldFilterUnread !== unreadOnly) {
      setUnreadOnly(shouldFilterUnread);
    }
  };

  const filteredNotifications = useMemo(() => {
    if (selectedCategory === 'ALL') return notifications;
    if (selectedCategory === 'UNREAD') {
      return notifications.filter((n) => !n.read);
    }
    return notifications.filter((n) => n.category === selectedCategory);
  }, [notifications, selectedCategory]);

  const handleMarkAllRead = async () => {
    const res = await markAllAsRead();
    if (!res.success && res.message) {
      toast.error(res.message, { title: 'Thao tác thất bại' });
    }
  };

  const handleDelete = async (id: string) => {
    const res = await deleteNotification(id);
    if (!res.success && res.message) {
      toast.error(res.message, { title: 'Không thể xóa' });
    }
  };

  const handlePressNotification = (notif: AppNotification) => {
    void markAsRead(notif.id);
    const target = resolveNotificationTarget(notif.type, notif.data);
    if (target) {
      (navigation.navigate as (screen: string, params?: unknown) => void)(
        target.screen,
        target.params
      );
    }
  };

  const renderTypeIcon = (type: BackendNotificationType) => {
    switch (type) {
      case 'WATER_REMINDER':
        return <DropletIcon size={18} color={c.brandPrimary} />;
      case 'MEAL_REMINDER':
        return <CutleryIcon size={18} color={c.brandPrimary} />;
      case 'CALORIE_OVER':
        return <TriangleAlertIcon size={18} color={c.calorieIn} />;
      case 'BADGE_EARNED':
        return <TrophyIcon size={18} color={c.quickScanner} />;
      case 'FRIEND_REQUEST':
        return <UserPlusIcon size={18} color={c.brandPrimary} />;
      case 'FRIEND_OVERTAKE':
        return <TrendingUpIcon size={18} color={c.statusWarning} />;
      case 'CHAT_REPLY':
        return <MessageCircleIcon size={18} color={c.brandPrimary} />;
      case 'FOOD_SUBMISSION_APPROVED':
      case 'FOOD_SUBMISSION_REJECTED':
        return <SparklesIcon size={18} color={c.brandPrimary} />;
      case 'SYSTEM':
      default:
        return <BellIcon size={18} color={c.textSecondary} />;
    }
  };

  const renderItem = ({ item: notif }: { item: AppNotification }) => {
    const target = resolveNotificationTarget(notif.type, notif.data);
    return (
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => handlePressNotification(notif)}
      >
        <AppCard
          style={[
            styles.notifCard,
            !notif.read && {
              backgroundColor: c.surfaceMid,
              borderLeftWidth: 4,
              borderLeftColor: c.brandPrimary,
            },
          ]}
        >
          <View style={styles.notifHeader}>
            <View style={styles.titleRow}>
              {renderTypeIcon(notif.type)}
              {!notif.read && (
                <View style={[styles.redDot, { backgroundColor: c.calorieIn }]} />
              )}
              <AppText variant="headlineSm" style={styles.titleText} numberOfLines={2}>
                {notif.title}
              </AppText>
            </View>
            <TouchableOpacity
              onPress={() => void handleDelete(notif.id)}
              style={styles.deleteBtn}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityLabel="Xóa thông báo"
            >
              <CloseXIcon size={14} color={c.textSecondary} />
            </TouchableOpacity>
          </View>

          <AppText variant="bodySm" color={c.textSecondary} style={styles.messageText}>
            {notif.body}
          </AppText>

          <View style={styles.notifFooter}>
            <AppText variant="caption" color={c.textSecondary}>
              {notif.timestamp}
            </AppText>
            {target && (
              <AppText variant="caption" color={c.brandPrimary}>
                Xem ngay →
              </AppText>
            )}
          </View>
        </AppCard>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView edges={['bottom']} style={[styles.safe, { backgroundColor: c.canvasBase }]}>
      {/* ── Top Bar Action Row ──────────────────────────────────────── */}
      <View style={styles.topActionsRow}>
        <View>
          <AppText variant="headlineSm">Thông báo</AppText>
          <AppText variant="caption" color={c.textSecondary}>
            {unreadCount > 0 ? `${unreadCount} thông báo chưa đọc` : 'Tất cả đã đọc'}
          </AppText>
        </View>

        <View style={styles.btnRow}>
          {unreadCount > 0 && (
            <TouchableOpacity
              style={[styles.smallBtn, { borderColor: c.brandPrimary }]}
              onPress={() => void handleMarkAllRead()}
            >
              <AppText variant="caption" color={c.brandPrimary}>
                Đọc tất cả
              </AppText>
            </TouchableOpacity>
          )}

          {IS_DEMO_MODE && notifications.length > 0 && (
            <TouchableOpacity
              style={[styles.smallBtn, { borderColor: c.border }]}
              onPress={clearAllNotifications}
            >
              <AppText variant="caption" color={c.textSecondary}>
                Xóa hết
              </AppText>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* ── Category Filter Pills ───────────────────────────────────── */}
      <View style={styles.categoriesWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoriesList}
        >
          {CATEGORIES.map((cat) => (
            <TouchableOpacity
              key={cat.key}
              style={[
                styles.categoryChip,
                {
                  backgroundColor:
                    selectedCategory === cat.key ? c.brandPrimary : c.surface,
                  borderColor:
                    selectedCategory === cat.key ? c.brandPrimary : c.border,
                },
              ]}
              onPress={() => handleSelectCategory(cat.key)}
            >
              <AppText
                variant="caption"
                color={selectedCategory === cat.key ? '#FFFFFF' : c.textPrimary}
              >
                {cat.label}
              </AppText>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {notificationsError && (
        <View style={[styles.errorBanner, { backgroundColor: c.surfaceMid, borderColor: c.border }]}>
          <AppText variant="caption" color={c.danger} style={styles.errorText}>
            {notificationsError}
          </AppText>
          <AppButton
            label="Thử lại"
            variant="ghost"
            onPress={() => void refreshNotifications()}
          />
        </View>
      )}

      {/* ── Notifications List ──────────────────────────────────────── */}
      {isLoading && notifications.length === 0 ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={c.brandPrimary} />
          <AppText variant="bodySm" color={c.textSecondary}>
            Đang tải thông báo...
          </AppText>
        </View>
      ) : (
        <FlatList
          data={filteredNotifications}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.content}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={() => void refreshNotifications()}
              tintColor={c.brandPrimary}
              colors={[c.brandPrimary]}
            />
          }
          onEndReached={() => {
            if (hasMore && !isLoadingMore) {
              void loadMoreNotifications();
            }
          }}
          onEndReachedThreshold={0.3}
          ListFooterComponent={
            isLoadingMore ? (
              <View style={styles.footerLoader}>
                <ActivityIndicator size="small" color={c.brandPrimary} />
              </View>
            ) : null
          }
          ListEmptyComponent={
            <EmptyStateView
              title="Hộp thư trống"
              message={
                selectedCategory === 'UNREAD'
                  ? 'Bạn đã đọc hết tất cả thông báo.'
                  : 'Bạn chưa có thông báo mới nào. Hãy yên tâm tiếp tục duy trì thói quen sống khỏe!'
              }
            />
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topActionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 8,
  },
  smallBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  categoriesWrap: {
    paddingBottom: 8,
  },
  categoriesList: {
    paddingHorizontal: 16,
    gap: 8,
  },
  categoryChip: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  errorBanner: {
    marginHorizontal: 16,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  errorText: {
    flex: 1,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  content: {
    padding: 16,
    paddingBottom: 36,
    flexGrow: 1,
  },
  separator: {
    height: 12,
  },
  notifCard: {
    gap: 8,
  },
  notifHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  titleText: {
    flex: 1,
  },
  redDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  deleteBtn: {
    padding: 4,
  },
  messageText: {
    lineHeight: 20,
  },
  notifFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
  },
  footerLoader: {
    paddingVertical: 16,
    alignItems: 'center',
  },
});
