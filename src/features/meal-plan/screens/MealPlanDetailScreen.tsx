import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  ScrollView,
  StatusBar,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useNavigation } from '@react-navigation/native';
import { images } from '@/assets/images';
import {
  AppAlert,
  AppButton,
  AppCard,
  AppText,
  ProgressBar,
  useAlert,
} from '@/components/common';
import {
  CheckIcon,
  ChevronRightIcon,
  CloseXIcon,
  DropletIcon,
  LightningIcon,
  RefreshCwIcon,
  SparklesIcon,
  TriangleAlertIcon,
  WheatIcon,
} from '@/components/icons';
import type { RootStackParamList } from '@/navigation/types';
import { getApiErrorMessage, isUuid } from '@/services/api/apiUtils';
import { MealPlanHeader } from '../components';
import type { MealPlanItem } from '../types';
import { useMealPlan } from '../MealPlanProvider';
import { findSwapCandidates, formatVnd } from '../utils';
import {
  getPlanStatusMeta,
  useMealPlanStyles,
} from './mealPlanStyles';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const MEAL_LABELS: Record<string, string> = {
  breakfast: 'Bữa sáng (25%)',
  lunch: 'Bữa trưa (35%)',
  dinner: 'Bữa tối (30%)',
  snack: 'Bữa phụ (10%)',
};

export function MealPlanDetailScreen() {
  const insets = useSafeAreaInsets();
  const { theme, styles } = useMealPlanStyles();
  const navigation = useNavigation<NavigationProp>();
  const {
    currentPlan,
    swapItem,
    swapItemAsync,
    savePlan,
    savePlanAsync,
    applyPlanToDiary,
    applyPlanToDiaryAsync,
  } = useMealPlan();
  const { showAlert } = useAlert();

  const [selectedDayIndex, setSelectedDayIndex] = useState(0);
  const [swappingItem, setSwappingItem] = useState<MealPlanItem | null>(null);
  const [swappingItemId, setSwappingItemId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [applying, setApplying] = useState(false);

  if (!currentPlan) {
    return (
      <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.safe}>
        <StatusBar
          barStyle={theme.scheme === 'dark' ? 'light-content' : 'dark-content'}
          backgroundColor={theme.colors.canvasBase}
        />
        <MealPlanHeader
          title="Chi tiết thực đơn"
          onBack={() => navigation.goBack()}
        />
        <View style={styles.emptyContainer}>
          <Image
            source={images.mealPlanEmpty}
            style={styles.emptyIllustration}
            resizeMode="contain"
            accessibilityLabel="Chưa có thực đơn"
          />
          <AppText variant="headlineMd" align="center">
            Chưa có thực đơn nào
          </AppText>
          <AppText
            variant="bodyMd"
            color={theme.colors.textSecondary}
            align="center"
            style={styles.emptySubtitle}
          >
            Hãy tạo thực đơn cá nhân hóa hoặc chọn một kế hoạch gợi ý để xem chi tiết từng bữa ăn.
          </AppText>
          <AppButton
            label="Tạo thực đơn mới"
            variant="primary"
            style={styles.emptyCtaButton}
            onPress={() => navigation.navigate('MealPlanWizard')}
          />
        </View>
      </SafeAreaView>
    );
  }

  const activeDay = currentPlan.days[selectedDayIndex] || currentPlan.days[0];
  const targetCal = currentPlan.goal.targetCalories;
  const caloDiff = Math.abs(activeDay.totalCalories - targetCal);
  const isWithinTolerance =
    activeDay.calorieDifferencePct !== undefined
      ? Math.abs(activeDay.calorieDifferencePct) <= 5
      : caloDiff <= targetCal * 0.05;
  const isServerPlan = Boolean(currentPlan.isServerPlan && isUuid(currentPlan.id));
  const isApplied = currentPlan.apiStatus === 'APPLIED';
  const isSavedOrApplied =
    currentPlan.apiStatus === 'SAVED' || currentPlan.apiStatus === 'APPLIED';
  const statusMeta = getPlanStatusMeta(currentPlan.apiStatus, theme);
  const calorieProgress = targetCal > 0 ? activeDay.totalCalories / targetCal : 0;
  const caloriePct = Math.round(calorieProgress * 100);
  const isWithinBudget = activeDay.totalCostVnd <= currentPlan.goal.dailyBudgetVnd;

  const handleApplyToDiary = async () => {
    if (applying) return;
    setApplying(true);
    try {
      const count = applyPlanToDiaryAsync
        ? await applyPlanToDiaryAsync(selectedDayIndex)
        : applyPlanToDiary(selectedDayIndex);
      showAlert({
        title: 'Áp dụng thành công!',
        message: `Đã thêm ${count} món ăn của ${activeDay.dayLabel} vào Nhật ký dinh dưỡng.`,
        variant: 'success',
        buttons: [
          {
            text: 'Về Nhật ký xem',
            variant: 'primary',
            onPress: () => {
              (navigation.getParent() as any)?.navigate('Diary');
            },
          },
          { text: 'Ở lại đây', variant: 'secondary' },
        ],
      });
    } catch (err) {
      showAlert({
        title: 'Không thể áp dụng thực đơn',
        message: getApiErrorMessage(err),
        variant: 'warning',
      });
    } finally {
      setApplying(false);
    }
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      if (savePlanAsync) {
        await savePlanAsync(currentPlan);
      } else {
        savePlan(currentPlan);
      }
      showAlert({
        title: 'Đã lưu',
        message: 'Thực đơn đã được lưu vào danh sách của bạn.',
        variant: 'success',
      });
    } catch (err) {
      showAlert({
        title: 'Không thể lưu',
        message: getApiErrorMessage(err),
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSwapPress = async (item: MealPlanItem) => {
    if (isServerPlan && isUuid(item.id)) {
      if (isApplied) {
        showAlert({
          title: 'Thực đơn đã áp dụng',
          message: 'Không thể đổi món sau khi thực đơn đã được áp dụng vào nhật ký.',
          variant: 'warning',
        });
        return;
      }
      if (swappingItemId) return;
      setSwappingItemId(item.id);
      try {
        await swapItemAsync?.(selectedDayIndex, item.id);
      } catch (err) {
        showAlert({
          title: 'Không thể đổi món',
          message: getApiErrorMessage(err),
          variant: 'warning',
        });
      } finally {
        setSwappingItemId(null);
      }
      return;
    }

    setSwappingItem(item);
  };

  const swapCandidates = swappingItem
    ? findSwapCandidates(swappingItem, currentPlan.goal.excludedAllergens)
    : [];

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.safe}>
      <StatusBar
        barStyle={theme.scheme === 'dark' ? 'light-content' : 'dark-content'}
        backgroundColor={theme.colors.canvasBase}
      />

      <MealPlanHeader
        title={currentPlan.title}
        subtitle={
          currentPlan.days.length > 1
            ? `${currentPlan.days.length} ngày • Mục tiêu ${targetCal} kcal`
            : `Mục tiêu ${targetCal} kcal`
        }
        onBack={() => navigation.goBack()}
        rightSlot={
          <View style={styles.statusBadge}>
            <AppText variant="labelMd" color={statusMeta.color}>
              {statusMeta.label}
            </AppText>
          </View>
        }
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Day Selector (if 7 days) ────────────────────────────────── */}
        {currentPlan.days.length > 1 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.daySelectorStrip}
          >
            {currentPlan.days.map((day, idx) => {
              const isSelected = selectedDayIndex === idx;
              return (
                <TouchableOpacity
                  key={day.dayIndex}
                  activeOpacity={0.85}
                  style={[styles.dayTab, isSelected && styles.dayTabActive]}
                  onPress={() => setSelectedDayIndex(idx)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: isSelected }}
                >
                  <AppText
                    variant="labelLg"
                    color={isSelected ? theme.colors.onBrand : theme.colors.textPrimary}
                  >
                    {day.dayLabel}
                  </AppText>
                  <AppText
                    variant="bodySm"
                    color={isSelected ? theme.colors.onBrand : theme.colors.textSecondary}
                    style={[styles.tabularNum, isSelected ? { opacity: 0.9 } : undefined]}
                  >
                    {day.totalCalories} kcal
                  </AppText>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}

        {/* ── Medical Warning & Preference Match ──────────────────────── */}
        {currentPlan.medicalWarning ? (
          <AppAlert
            variant="warning"
            styleType="leftAccent"
            title="Lưu ý sức khỏe"
            message={currentPlan.medicalWarning}
          />
        ) : null}

        {currentPlan.preferenceMatchScore !== undefined && (
          <AppCard padding={12} style={styles.preferenceMatchCard}>
            <View style={styles.preferenceMatchLeft}>
              <SparklesIcon size={16} color={theme.colors.brandPrimary} />
              <AppText variant="labelMd" color={theme.colors.textPrimary}>
                Mức độ phù hợp sở thích cá nhân
              </AppText>
            </View>
            <AppText
              variant="labelLg"
              color={theme.colors.brandPrimary}
              style={styles.tabularNum}
            >
              {Math.round(currentPlan.preferenceMatchScore * 100)}%
            </AppText>
          </AppCard>
        )}

        {/* ── Daily Summary Card ─────────────────────────────────────── */}
        <AppCard style={styles.cardStack}>
          <View style={styles.summaryHeader}>
            <View style={styles.flex}>
              <AppText variant="headlineSm">{activeDay.dayLabel}</AppText>
              <AppText
                variant="bodySm"
                color={theme.colors.textSecondary}
                style={styles.tabularNum}
              >
                Mục tiêu: {targetCal} kcal • Ngân sách: {formatVnd(currentPlan.goal.dailyBudgetVnd)}
              </AppText>
            </View>
            <View style={styles.statusBadge}>
              {isWithinTolerance ? (
                <CheckIcon size={13} color={theme.colors.brandPrimary} />
              ) : (
                <TriangleAlertIcon size={13} color={theme.colors.statusDanger} />
              )}
              <AppText
                variant="labelMd"
                color={isWithinTolerance ? theme.colors.brandPrimary : theme.colors.statusDanger}
              >
                {isWithinTolerance ? 'Chuẩn ±5%' : 'Chênh lệch'}
              </AppText>
            </View>
          </View>

          <View style={styles.calorieRow}>
            <View style={styles.calorieItem}>
              <AppText variant="bodySm" color={theme.colors.textSecondary}>
                Tổng Calo
              </AppText>
              <AppText
                variant="headlineLg"
                color={theme.colors.brandPrimary}
                style={styles.tabularNum}
              >
                {activeDay.totalCalories}
              </AppText>
              <AppText variant="bodySm" color={theme.colors.textSecondary}>
                kcal
              </AppText>
            </View>

            <View style={styles.calorieDivider} />

            <View style={styles.calorieItem}>
              <AppText variant="bodySm" color={theme.colors.textSecondary}>
                Chi phí ước tính
              </AppText>
              <AppText variant="headlineMd" style={styles.tabularNum}>
                {formatVnd(activeDay.totalCostVnd)}
              </AppText>
              <AppText
                variant="labelMd"
                color={isWithinBudget ? theme.colors.quickScanner : theme.colors.statusWarning}
              >
                {isWithinBudget ? 'Trong ngân sách' : 'Vượt nhẹ'}
              </AppText>
            </View>
          </View>

          <View style={styles.progressBlock}>
            <View style={styles.progressLabelRow}>
              <AppText variant="bodySm" color={theme.colors.textSecondary}>
                Đạt mục tiêu calo ngày
              </AppText>
              <AppText
                variant="labelMd"
                color={isWithinTolerance ? theme.colors.brandPrimary : theme.colors.statusWarning}
                style={styles.tabularNum}
              >
                {caloriePct}%
              </AppText>
            </View>
            <ProgressBar
              value={calorieProgress}
              color={isWithinTolerance ? theme.colors.brandPrimary : theme.colors.statusWarning}
            />
          </View>

          <View style={styles.macroPillsRow}>
            <View
              style={[
                styles.macroPill,
                styles.flex,
                { justifyContent: 'center' },
              ]}
            >
              <LightningIcon size={12} color={theme.colors.macroProtein} />
              <AppText
                variant="labelMd"
                color={theme.colors.macroProtein}
                style={styles.tabularNum}
              >
                Đạm: {activeDay.totalProtein}g
              </AppText>
            </View>
            <View
              style={[
                styles.macroPill,
                styles.flex,
                { justifyContent: 'center' },
              ]}
            >
              <WheatIcon size={12} color={theme.colors.macroCarbs} />
              <AppText
                variant="labelMd"
                color={theme.colors.macroCarbs}
                style={styles.tabularNum}
              >
                Carb: {activeDay.totalCarbs}g
              </AppText>
            </View>
            <View
              style={[
                styles.macroPill,
                styles.flex,
                { justifyContent: 'center' },
              ]}
            >
              <DropletIcon size={12} color={theme.colors.macroFats} />
              <AppText
                variant="labelMd"
                color={theme.colors.macroFats}
                style={styles.tabularNum}
              >
                Béo: {activeDay.totalFat}g
              </AppText>
            </View>
          </View>
        </AppCard>

        {/* ── Meal Slots ─────────────────────────────────────────────── */}
        {activeDay.items.map((item) => (
          <AppCard key={item.id} style={styles.cardStack}>
            <View style={styles.mealHeader}>
              <View style={styles.mealSlotBadge}>
                <AppText variant="labelMd" color={theme.colors.brandPrimary}>
                  {MEAL_LABELS[item.meal] || item.meal}
                </AppText>
              </View>

              <TouchableOpacity
                style={[
                  styles.swapBtn,
                  {
                    borderColor: isApplied ? theme.colors.surfaceBorder : theme.colors.brandPrimary,
                    opacity: swappingItemId === item.id || isApplied ? 0.6 : 1,
                  },
                ]}
                disabled={swappingItemId === item.id}
                onPress={() => void handleSwapPress(item)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityRole="button"
                accessibilityLabel={`Đổi món cho ${item.name}`}
              >
                {swappingItemId === item.id ? (
                  <ActivityIndicator size="small" color={theme.colors.brandPrimary} />
                ) : (
                  <>
                    <RefreshCwIcon
                      size={13}
                      color={isApplied ? theme.colors.textSecondary : theme.colors.brandPrimary}
                    />
                    <AppText
                      variant="labelMd"
                      color={isApplied ? theme.colors.textSecondary : theme.colors.brandPrimary}
                    >
                      Đổi món
                    </AppText>
                  </>
                )}
              </TouchableOpacity>
            </View>

            <View style={styles.foodInfo}>
              <AppText variant="headlineSm">{item.name}</AppText>
              <AppText
                variant="bodySm"
                color={theme.colors.textSecondary}
                style={styles.tabularNum}
              >
                {item.grams}g • {item.calories} kcal • {formatVnd(item.estimatedPriceVnd)}
              </AppText>
            </View>

            <View style={styles.foodMacrosRow}>
              <View style={styles.foodMacroMeta}>
                <AppText
                  variant="bodySm"
                  color={theme.colors.macroProtein}
                  style={styles.tabularNum}
                >
                  Đạm {item.protein}g
                </AppText>
                <AppText
                  variant="bodySm"
                  color={theme.colors.macroCarbs}
                  style={styles.tabularNum}
                >
                  Carb {item.carbs}g
                </AppText>
                <AppText
                  variant="bodySm"
                  color={theme.colors.macroFats}
                  style={styles.tabularNum}
                >
                  Béo {item.fat}g
                </AppText>
              </View>

              {item.allergens.length > 0 && (
                <View style={styles.allergenBadge}>
                  <TriangleAlertIcon size={12} color={theme.colors.statusDanger} />
                  <AppText variant="labelSm" color={theme.colors.statusDanger}>
                    {item.allergens.join(', ')}
                  </AppText>
                </View>
              )}
            </View>
          </AppCard>
        ))}

        {/* ── Action Buttons ─────────────────────────────────────────── */}
        <View style={styles.actionSection}>
          <AppButton
            label={isApplied ? 'Đã áp dụng vào Nhật ký' : 'Áp dụng vào Nhật ký ngày (Ghi hàng loạt)'}
            variant="primary"
            disabled={isApplied}
            loading={applying}
            onPress={() => void handleApplyToDiary()}
            accessibilityLabel="Áp dụng các món vào nhật ký dinh dưỡng"
          />
          {!isSavedOrApplied && (
            <AppButton
              label="Lưu thực đơn này"
              variant="secondary"
              loading={saving}
              onPress={() => void handleSave()}
            />
          )}
        </View>
      </ScrollView>

      {/* ── Swap Modal Sheet ─────────────────────────────────────────── */}
      <Modal
        visible={Boolean(swappingItem)}
        animationType="slide"
        transparent
        onRequestClose={() => setSwappingItem(null)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalSheet,
              { paddingBottom: Math.max(insets.bottom, 20) },
            ]}
          >
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <View style={styles.flex}>
                <AppText variant="headlineSm">Đổi món tương đương</AppText>
                <AppText
                  variant="bodySm"
                  color={theme.colors.textSecondary}
                  style={styles.tabularNum}
                >
                  Món hiện tại: {swappingItem?.name} ({swappingItem?.calories} kcal)
                </AppText>
              </View>
              <TouchableOpacity
                onPress={() => setSwappingItem(null)}
                style={styles.modalCloseBtn}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityRole="button"
                accessibilityLabel="Đóng"
              >
                <CloseXIcon size={18} color={theme.colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.candidateList}
              contentContainerStyle={styles.candidateListContent}
              showsVerticalScrollIndicator={false}
            >
              {swapCandidates.length === 0 ? (
                <AppCard level={2} style={styles.customEmptyCard}>
                  <AppText variant="bodyMd" color={theme.colors.textSecondary} align="center">
                    Không có món thay thế phù hợp với bộ lọc dị ứng hiện tại.
                  </AppText>
                </AppCard>
              ) : (
                swapCandidates.map((candidate) => (
                  <TouchableOpacity
                    key={candidate.id}
                    activeOpacity={0.85}
                    style={styles.candidateCard}
                    onPress={() => {
                      if (swappingItem) {
                        swapItem(selectedDayIndex, swappingItem.id, candidate.id);
                        setSwappingItem(null);
                      }
                    }}
                  >
                    <View style={styles.flex}>
                      <AppText variant="labelLg">{candidate.name}</AppText>
                      <AppText
                        variant="bodySm"
                        color={theme.colors.textSecondary}
                        style={styles.tabularNum}
                      >
                        ~{Math.round(candidate.calories * (candidate.defaultGrams / 100))} kcal •{' '}
                        {formatVnd(candidate.priceVnd)}
                      </AppText>
                    </View>
                    <ChevronRightIcon size={18} color={theme.colors.brandPrimary} />
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
