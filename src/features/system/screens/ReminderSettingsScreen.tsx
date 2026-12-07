import React, { useCallback, useState } from 'react';
import {
  Linking,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AppButton, AppCard, AppSwitch, AppText, useToast } from '@/components/common';
import {
  BellIcon,
  ClockIcon,
  CutleryIcon,
  DropletIcon,
  GlobeIcon,
  MessageCircleIcon,
  MoonIcon,
  TriangleAlertIcon,
  UsersIcon,
} from '@/components/icons';
import { IS_DEMO_MODE } from '@/features/auth/localAccount';
import type { RootStackParamList } from '@/navigation/types';
import { useTheme } from '@/theme';
import { TimePickerModal } from '../components/TimePickerModal';
import { useSystem } from '../SystemProvider';
import type { NotificationLanguage, NotificationSettings } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'ReminderSettings'>;

const WATER_INTERVAL_OPTIONS = [60, 90, 120, 180, 240] as const;
const CALORIE_THRESHOLD_OPTIONS = [100, 110, 120, 150] as const;

type PickerField =
  | 'waterStartTime'
  | 'waterEndTime'
  | 'mealBreakfastTime'
  | 'mealLunchTime'
  | 'mealDinnerTime'
  | 'dndStartTime'
  | 'dndEndTime';

const PICKER_TITLES: Record<PickerField, string> = {
  waterStartTime: 'Giờ bắt đầu nhắc uống nước',
  waterEndTime: 'Giờ kết thúc nhắc uống nước',
  mealBreakfastTime: 'Giờ nhắc bữa sáng',
  mealLunchTime: 'Giờ nhắc bữa trưa',
  mealDinnerTime: 'Giờ nhắc bữa tối',
  dndStartTime: 'Bắt đầu Không làm phiền',
  dndEndTime: 'Kết thúc Không làm phiền',
};

export function ReminderSettingsScreen({}: Props) {
  const theme = useTheme();
  const { colors: c } = theme;
  const toast = useToast();
  const {
    notificationSettings,
    isSettingsLoading,
    isSettingsSaving,
    pushPermissionStatus,
    refreshNotificationSettings,
    updateNotificationSettings,
    requestPushPermissionAndRegister,
    sendTestPush,
  } = useSystem();

  const [activePicker, setActivePicker] = useState<PickerField | null>(null);
  const [testingPush, setTestingPush] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void refreshNotificationSettings();
    }, [refreshNotificationSettings])
  );

  const applyChange = async (patch: Partial<NotificationSettings>) => {
    const res = await updateNotificationSettings(patch);
    if (!res.success && res.message) {
      toast.error(res.message, { title: 'Không thể lưu cài đặt' });
    }
  };

  const handleRequestPermission = async () => {
    const res = await requestPushPermissionAndRegister();
    if (res.status === 'granted') {
      toast.success('Đã bật quyền nhận thông báo đẩy trên thiết bị.');
    } else if (res.status === 'denied') {
      toast.warning(
        'Quyền thông báo đang bị từ chối. Vui lòng bật trong Cài đặt hệ thống.',
        { title: 'Chưa cấp quyền' }
      );
    }
  };

  const handleTestPush = async () => {
    setTestingPush(true);
    try {
      const res = await sendTestPush();
      if (res.success) {
        toast.success('Đã gửi yêu cầu thông báo thử nghiệm.');
      } else if (res.message) {
        toast.error(res.message, { title: 'Gửi thử thất bại' });
      }
    } finally {
      setTestingPush(false);
    }
  };

  const getPickerInitialValue = (field: PickerField | null): string => {
    if (!field) return '08:00';
    switch (field) {
      case 'mealBreakfastTime':
        return notificationSettings.mealBreakfastTime || '08:30';
      case 'mealLunchTime':
        return notificationSettings.mealLunchTime || '12:30';
      case 'mealDinnerTime':
        return notificationSettings.mealDinnerTime || '19:30';
      default:
        return notificationSettings[field];
    }
  };

  return (
    <SafeAreaView edges={['bottom']} style={[styles.safe, { backgroundColor: c.canvasBase }]}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={isSettingsLoading}
            onRefresh={() => void refreshNotificationSettings()}
            tintColor={c.brandPrimary}
            colors={[c.brandPrimary]}
          />
        }
      >
        {/* ── Header Intro ───────────────────────────────────────────── */}
        <View style={styles.header}>
          <AppText variant="headlineMd">Cài đặt Nhắc nhở & Thông báo</AppText>
          <AppText variant="bodySm" color={c.textSecondary}>
            Thiết lập lịch nhắc thông minh, cảnh báo dinh dưỡng và quyền riêng tư thông báo
          </AppText>
        </View>

        {/* ── Push Master Switch & Permission Status ─────────────────── */}
        <AppCard style={styles.card}>
          <View style={styles.settingRow}>
            <View style={styles.flex}>
              <View style={styles.titleIconRow}>
                <BellIcon size={18} color={c.brandPrimary} />
                <AppText variant="headlineSm">Thông báo đẩy (Push)</AppText>
              </View>
              <AppText variant="caption" color={c.textSecondary}>
                Nhận thông báo ngay cả khi không mở ứng dụng
              </AppText>
            </View>
            <AppSwitch
              value={notificationSettings.pushEnabled}
              onValueChange={(val) => void applyChange({ pushEnabled: val })}
              disabled={isSettingsSaving}
              accessibilityLabel="Thông báo đẩy"
            />
          </View>

          {Platform.OS === 'android' && pushPermissionStatus !== 'granted' && (
            <View style={[styles.permissionBox, { backgroundColor: c.surfaceMid, borderColor: c.border }]}>
              <AppText variant="caption" color={c.textSecondary} style={styles.flex}>
                {pushPermissionStatus === 'denied'
                  ? 'Quyền thông báo Android đang bị tắt trong hệ thống.'
                  : 'Cần cấp quyền thông báo trên Android để nhận thông báo đẩy.'}
              </AppText>
              <AppButton
                label={pushPermissionStatus === 'denied' ? 'Mở Cài đặt' : 'Cấp quyền'}
                variant="ghost"
                onPress={() => {
                  if (pushPermissionStatus === 'denied') {
                    void Linking.openSettings();
                  } else {
                    void handleRequestPermission();
                  }
                }}
              />
            </View>
          )}
        </AppCard>

        {/* ── Water Reminders Card ────────────────────────────────────── */}
        <AppCard style={styles.card}>
          <View style={styles.settingRow}>
            <View style={styles.flex}>
              <View style={styles.titleIconRow}>
                <DropletIcon size={18} color={c.brandPrimary} />
                <AppText variant="headlineSm">Nhắc nhở uống nước</AppText>
              </View>
              <AppText variant="caption" color={c.textSecondary}>
                Mỗi {notificationSettings.waterIntervalMinutes} phút trong khung giờ{' '}
                {notificationSettings.waterStartTime} – {notificationSettings.waterEndTime}
              </AppText>
            </View>
            <AppSwitch
              value={notificationSettings.waterReminderEnabled}
              onValueChange={(val) => void applyChange({ waterReminderEnabled: val })}
              disabled={isSettingsSaving}
              accessibilityLabel="Nhắc nhở uống nước"
            />
          </View>

          {notificationSettings.waterReminderEnabled && (
            <>
              <View style={styles.timeChipsRow}>
                <TouchableOpacity
                  style={[styles.timeChip, { borderColor: c.border, backgroundColor: c.surfaceMid }]}
                  onPress={() => setActivePicker('waterStartTime')}
                >
                  <ClockIcon size={14} color={c.brandPrimary} />
                  <AppText variant="caption" color={c.textSecondary}>
                    Bắt đầu:
                  </AppText>
                  <AppText variant="labelMd" color={c.brandPrimary}>
                    {notificationSettings.waterStartTime}
                  </AppText>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.timeChip, { borderColor: c.border, backgroundColor: c.surfaceMid }]}
                  onPress={() => setActivePicker('waterEndTime')}
                >
                  <ClockIcon size={14} color={c.brandPrimary} />
                  <AppText variant="caption" color={c.textSecondary}>
                    Kết thúc:
                  </AppText>
                  <AppText variant="labelMd" color={c.brandPrimary}>
                    {notificationSettings.waterEndTime}
                  </AppText>
                </TouchableOpacity>
              </View>

              <View style={styles.subSection}>
                <AppText variant="caption" color={c.textSecondary}>
                  Chu kỳ nhắc lại
                </AppText>
                <View style={styles.pillGroup}>
                  {WATER_INTERVAL_OPTIONS.map((mins) => {
                    const active = notificationSettings.waterIntervalMinutes === mins;
                    return (
                      <TouchableOpacity
                        key={mins}
                        style={[
                          styles.optionPill,
                          {
                            backgroundColor: active ? c.brandPrimary : c.surfaceMid,
                            borderColor: active ? c.brandPrimary : c.border,
                          },
                        ]}
                        onPress={() => void applyChange({ waterIntervalMinutes: mins })}
                      >
                        <AppText
                          variant="caption"
                          color={active ? '#FFFFFF' : c.textPrimary}
                        >
                          {mins % 60 === 0 ? `${mins / 60} giờ` : `${mins} phút`}
                        </AppText>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            </>
          )}
        </AppCard>

        {/* ── Meals Reminders Card ────────────────────────────────────── */}
        <AppCard style={styles.card}>
          <View style={styles.settingRow}>
            <View style={styles.flex}>
              <View style={styles.titleIconRow}>
                <CutleryIcon size={18} color={c.brandPrimary} />
                <AppText variant="headlineSm">Nhắc nhở ghi bữa ăn</AppText>
              </View>
              <AppText variant="caption" color={c.textSecondary}>
                Tự động nhắc nếu bạn chưa ghi nhật ký cho bữa ăn hôm nay
              </AppText>
            </View>
            <AppSwitch
              value={notificationSettings.mealReminderEnabled}
              onValueChange={(val) => void applyChange({ mealReminderEnabled: val })}
              disabled={isSettingsSaving}
              accessibilityLabel="Nhắc nhở ghi bữa ăn"
            />
          </View>

          {notificationSettings.mealReminderEnabled && (
            <View style={styles.mealRows}>
              {(
                [
                  ['mealBreakfastTime', 'Bữa sáng', '08:30'],
                  ['mealLunchTime', 'Bữa trưa', '12:30'],
                  ['mealDinnerTime', 'Bữa tối', '19:30'],
                ] as const
              ).map(([field, label, fallback]) => (
                <TouchableOpacity
                  key={field}
                  style={[styles.mealTimeRow, { borderTopColor: c.border }]}
                  onPress={() => setActivePicker(field)}
                >
                  <AppText variant="bodyMd">{label}</AppText>
                  <View style={styles.mealTimeRight}>
                    <AppText variant="labelMd" color={c.brandPrimary}>
                      {notificationSettings[field] || fallback}
                    </AppText>
                    <AppText variant="caption" color={c.textSecondary}>
                      Chỉnh ›
                    </AppText>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </AppCard>

        {/* ── Safety Over-Calorie Warning Card (FR-SYS-02) ────────────── */}
        <AppCard style={styles.card}>
          <View style={styles.settingRow}>
            <View style={styles.flex}>
              <View style={styles.titleIconRow}>
                <TriangleAlertIcon size={18} color={c.calorieIn} />
                <AppText variant="headlineSm">Cảnh báo vượt Calo</AppText>
              </View>
              <AppText variant="caption" color={c.textSecondary}>
                Gửi cảnh báo khi tổng năng lượng nạp vượt {notificationSettings.calorieAlertThresholdPct}% mục tiêu ngày
              </AppText>
            </View>
            <AppSwitch
              value={notificationSettings.calorieAlertEnabled}
              onValueChange={(val) => void applyChange({ calorieAlertEnabled: val })}
              activeTrackColor={c.calorieIn}
              disabled={isSettingsSaving}
              accessibilityLabel="Cảnh báo vượt Calo"
            />
          </View>

          {notificationSettings.calorieAlertEnabled && (
            <View style={styles.subSection}>
              <AppText variant="caption" color={c.textSecondary}>
                Ngưỡng kích hoạt cảnh báo
              </AppText>
              <View style={styles.pillGroup}>
                {CALORIE_THRESHOLD_OPTIONS.map((pct) => {
                  const active = notificationSettings.calorieAlertThresholdPct === pct;
                  return (
                    <TouchableOpacity
                      key={pct}
                      style={[
                        styles.optionPill,
                        {
                          backgroundColor: active ? c.calorieIn : c.surfaceMid,
                          borderColor: active ? c.calorieIn : c.border,
                        },
                      ]}
                      onPress={() => void applyChange({ calorieAlertThresholdPct: pct })}
                    >
                      <AppText
                        variant="caption"
                        color={active ? '#FFFFFF' : c.textPrimary}
                      >
                        {pct}%
                      </AppText>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          )}
        </AppCard>

        {/* ── Social & AI Assistant Notifications ─────────────────────── */}
        <AppCard style={styles.card}>
          <View style={styles.settingRow}>
            <View style={styles.flex}>
              <View style={styles.titleIconRow}>
                <UsersIcon size={18} color={c.brandPrimary} />
                <AppText variant="headlineSm">Cộng đồng & Huy hiệu</AppText>
              </View>
              <AppText variant="caption" color={c.textSecondary}>
                Thông báo huy hiệu mới, lời mời kết bạn và thay đổi xếp hạng
              </AppText>
            </View>
            <AppSwitch
              value={notificationSettings.socialEnabled}
              onValueChange={(val) => void applyChange({ socialEnabled: val })}
              disabled={isSettingsSaving}
              accessibilityLabel="Cộng đồng và Huy hiệu"
            />
          </View>

          <View style={[styles.settingRow, styles.dividerTop, { borderTopColor: c.border }]}>
            <View style={styles.flex}>
              <View style={styles.titleIconRow}>
                <MessageCircleIcon size={18} color={c.brandPrimary} />
                <AppText variant="headlineSm">Phản hồi từ Trợ lý AI</AppText>
              </View>
              <AppText variant="caption" color={c.textSecondary}>
                Thông báo khi Kallo AI hoàn tất câu trả lời dinh dưỡng
              </AppText>
            </View>
            <AppSwitch
              value={notificationSettings.chatReplyEnabled}
              onValueChange={(val) => void applyChange({ chatReplyEnabled: val })}
              disabled={isSettingsSaving}
              accessibilityLabel="Phản hồi từ Trợ lý AI"
            />
          </View>
        </AppCard>

        {/* ── Do Not Disturb (DND) Card ───────────────────────────────── */}
        <AppCard style={styles.card}>
          <View style={styles.settingRow}>
            <View style={styles.flex}>
              <View style={styles.titleIconRow}>
                <MoonIcon size={18} color={c.brandPrimary} />
                <AppText variant="headlineSm">Chế độ Không làm phiền</AppText>
              </View>
              <AppText variant="caption" color={c.textSecondary}>
                Tắt nhắc nhở và đẩy thông báo trong khung giờ {notificationSettings.dndStartTime} –{' '}
                {notificationSettings.dndEndTime}
              </AppText>
            </View>
            <AppSwitch
              value={notificationSettings.dndEnabled}
              onValueChange={(val) => void applyChange({ dndEnabled: val })}
              disabled={isSettingsSaving}
              accessibilityLabel="Chế độ Không làm phiền"
            />
          </View>

          {notificationSettings.dndEnabled && (
            <View style={styles.timeChipsRow}>
              <TouchableOpacity
                style={[styles.timeChip, { borderColor: c.border, backgroundColor: c.surfaceMid }]}
                onPress={() => setActivePicker('dndStartTime')}
              >
                <ClockIcon size={14} color={c.brandPrimary} />
                <AppText variant="caption" color={c.textSecondary}>
                  Từ:
                </AppText>
                <AppText variant="labelMd" color={c.brandPrimary}>
                  {notificationSettings.dndStartTime}
                </AppText>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.timeChip, { borderColor: c.border, backgroundColor: c.surfaceMid }]}
                onPress={() => setActivePicker('dndEndTime')}
              >
                <ClockIcon size={14} color={c.brandPrimary} />
                <AppText variant="caption" color={c.textSecondary}>
                  Đến:
                </AppText>
                <AppText variant="labelMd" color={c.brandPrimary}>
                  {notificationSettings.dndEndTime}
                </AppText>
              </TouchableOpacity>
            </View>
          )}
        </AppCard>

        {/* ── Language Preference Card ────────────────────────────────── */}
        <AppCard style={styles.card}>
          <View style={styles.titleIconRow}>
            <GlobeIcon size={18} color={c.brandPrimary} />
            <AppText variant="headlineSm">Ngôn ngữ nội dung thông báo</AppText>
          </View>
          <View style={styles.pillGroup}>
            {(
              [
                ['vi', 'Tiếng Việt'],
                ['en', 'English'],
              ] as Array<[NotificationLanguage, string]>
            ).map(([lang, label]) => {
              const active = notificationSettings.language === lang;
              return (
                <TouchableOpacity
                  key={lang}
                  style={[
                    styles.optionPill,
                    {
                      backgroundColor: active ? c.brandPrimary : c.surfaceMid,
                      borderColor: active ? c.brandPrimary : c.border,
                    },
                  ]}
                  onPress={() => void applyChange({ language: lang })}
                >
                  <AppText variant="caption" color={active ? '#FFFFFF' : c.textPrimary}>
                    {label}
                  </AppText>
                </TouchableOpacity>
              );
            })}
          </View>
        </AppCard>

        {/* ── Dev Push Test Action ────────────────────────────────────── */}
        {__DEV__ && !IS_DEMO_MODE && (
          <AppCard style={styles.card}>
            <AppText variant="headlineSm">Kiểm thử Push (Dev)</AppText>
            <AppText variant="caption" color={c.textSecondary}>
              Gửi thử 1 thông báo đẩy FCM tới thiết bị đã đăng ký của tài khoản hiện tại.
            </AppText>
            <AppButton
              label="Gửi thông báo thử nghiệm"
              variant="secondary"
              loading={testingPush}
              onPress={() => void handleTestPush()}
            />
          </AppCard>
        )}
      </ScrollView>

      <TimePickerModal
        visible={activePicker !== null}
        title={activePicker ? PICKER_TITLES[activePicker] : ''}
        initialTime={getPickerInitialValue(activePicker)}
        onConfirm={(hhmm) => {
          if (!activePicker) return;
          void applyChange({ [activePicker]: hhmm } as Partial<NotificationSettings>);
        }}
        onClose={() => setActivePicker(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: {
    padding: 16,
    gap: 16,
    paddingBottom: 40,
  },
  header: {
    gap: 4,
  },
  card: {
    gap: 12,
  },
  titleIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  dividerTop: {
    borderTopWidth: 1,
    paddingTop: 12,
  },
  flex: {
    flex: 1,
    paddingRight: 12,
    gap: 2,
  },
  permissionBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  timeChipsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  timeChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  subSection: {
    gap: 8,
  },
  pillGroup: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  optionPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
  },
  mealRows: {
    gap: 2,
  },
  mealTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderTopWidth: 1,
  },
  mealTimeRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
});
