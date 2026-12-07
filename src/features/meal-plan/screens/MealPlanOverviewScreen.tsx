import React, { useCallback, useState } from 'react';
import {
  Image,
  ScrollView,
  StatusBar,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { images } from '@/assets/images';
import { AppButton, AppCard, AppText, useAlert } from '@/components/common';
import {
  ChevronLeftIcon,
  CircleCheckIcon,
  DropletIcon,
  FlameIcon,
  LightningIcon,
  MealPlanTabIcon,
  PenLineIcon,
  SparklesIcon,
  TriangleAlertIcon,
  WheatIcon,
} from '@/components/icons';
import type { RootStackParamList } from '@/navigation/types';
import { getApiErrorMessage } from '@/services/api/apiUtils';
import { SavedPlanListCard } from '../components';
import { useMealPlan } from '../MealPlanProvider';
import { formatVnd } from '../utils';
import {
  CURATED_MEAL_PLANS,
  CALORIE_FILTER_TABS,
  buildMealPlanFromCurated,
  type CuratedPlan,
  type CalorieRange,
} from '../curatedPlans';
import { useMealPlanStyles } from './mealPlanStyles';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
type TabKey = 'my_plans' | 'explore' | 'custom';

// Text colors tied to the cream premium banner artwork (asset-driven)
const BANNER_TEXT = '#1D1712';
const BANNER_SUBTEXT = '#43391F';

const TABS: { key: TabKey; label: string }[] = [
  { key: 'my_plans', label: 'Thực đơn của bạn' },
  { key: 'explore', label: 'Khám phá thực đơn' },
  { key: 'custom', label: 'Thực đơn tự tạo' },
];

export function MealPlanOverviewScreen() {
  const insets = useSafeAreaInsets();
  const { theme, styles } = useMealPlanStyles();
  const navigation = useNavigation<NavigationProp>();
  const {
    currentPlan,
    savedPlans,
    savedPlanSummaries,
    refreshPlans,
    loadPlanDetail,
    clearCurrentPlan,
    setActivePlan,
    applyPlanToDiary,
    applyPlanToDiaryAsync,
    deletePlan,
  } = useMealPlan();
  const { showAlert, showConfirm } = useAlert();

  useFocusEffect(
    useCallback(() => {
      void refreshPlans?.();
    }, [refreshPlans])
  );

  const [activeTab, setActiveTab] = useState<TabKey>('explore');
  const [selectedCalorieRange, setSelectedCalorieRange] = useState<CalorieRange>('2400-2600 Cal');

  const filteredCuratedPlans = CURATED_MEAL_PLANS.filter(
    (p) => p.calorieRange === selectedCalorieRange
  );

  const handleAdoptCuratedPlan = (curated: CuratedPlan) => {
    const newPlan = buildMealPlanFromCurated(curated);
    if (setActivePlan) {
      setActivePlan(newPlan);
    }
    showAlert({
      title: 'Áp dụng thực đơn thành công!',
      message: `Đã chọn "${curated.title}" làm thực đơn hiện tại của bạn. Bạn có thể theo dõi và áp dụng các bữa ăn vào Nhật ký dinh dưỡng.`,
      variant: 'success',
      buttons: [
        {
          text: 'Xem thực đơn của tôi',
          variant: 'primary',
          onPress: () => setActiveTab('my_plans'),
        },
        {
          text: 'Ở lại đây',
          variant: 'secondary',
        },
      ],
    });
  };

  const handleViewCuratedDetail = (curated: CuratedPlan) => {
    const newPlan = buildMealPlanFromCurated(curated);
    if (setActivePlan) {
      setActivePlan(newPlan);
    }
    navigation.navigate('MealPlanDetail');
  };

  const handleApplyTodayToDiary = async () => {
    if (!currentPlan) return;
    try {
      const count = applyPlanToDiaryAsync
        ? await applyPlanToDiaryAsync(0)
        : applyPlanToDiary(0);
      showAlert({
        title: 'Áp dụng thành công!',
        message: `Đã thêm ${count} món ăn của hôm nay vào Nhật ký dinh dưỡng.`,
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
    }
  };

  const handleOpenSummaryPlan = async (planId: string) => {
    try {
      if (loadPlanDetail) {
        await loadPlanDetail(planId);
      }
      navigation.navigate('MealPlanDetail');
    } catch (err) {
      showAlert({
        title: 'Không thể tải thực đơn',
        message: getApiErrorMessage(err),
        variant: 'error',
      });
    }
  };

  const handleDeletePlanConfirm = (planId: string, title: string) => {
    showConfirm({
      title: 'Xóa thực đơn?',
      message: `Bạn có chắc muốn xóa thực đơn "${title}"?`,
      confirmText: 'Xóa',
      cancelText: 'Hủy',
      destructive: true,
      onConfirm: () => deletePlan(planId),
    });
  };

  const handleResetCurrentPlan = () => {
    showConfirm({
      title: 'Hủy theo dõi thực đơn?',
      message:
        'Bạn có muốn dừng theo dõi thực đơn hiện tại? Dữ liệu các món đã ghi vào nhật ký sẽ không bị ảnh hưởng.',
      confirmText: 'Dừng theo dõi',
      cancelText: 'Giữ lại',
      destructive: true,
      onConfirm: () => {
        if (clearCurrentPlan) {
          clearCurrentPlan();
        } else if (currentPlan) {
          deletePlan(currentPlan.id);
        }
      },
    });
  };

  const getScreenTitle = () => {
    switch (activeTab) {
      case 'explore':
        return 'Khám phá thực đơn';
      case 'custom':
        return 'Thực đơn tự tạo';
      default:
        return 'Thực đơn của bạn';
    }
  };

  const hasSavedSummaries = Boolean(savedPlanSummaries && savedPlanSummaries.length > 0);
  const savedPlansCount = hasSavedSummaries ? savedPlanSummaries!.length : savedPlans.length;

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.safe}>
      <StatusBar
        barStyle={theme.scheme === 'dark' ? 'light-content' : 'dark-content'}
        backgroundColor={theme.colors.canvasBase}
      />

      {/* ── Top Header ─────────────────────────────────────────────────── */}
      <View style={[styles.overviewHeader, { paddingTop: Math.max(8, insets.top) }]}>
        <View style={styles.stackHeaderRow}>
          {navigation.canGoBack() ? (
            <TouchableOpacity
              onPress={() => navigation.goBack()}
              style={styles.headerBackBtn}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              accessibilityRole="button"
              accessibilityLabel="Quay lại"
            >
              <ChevronLeftIcon size={22} color={theme.colors.textPrimary} />
            </TouchableOpacity>
          ) : (
            <View style={styles.headerSpacer} />
          )}

          <AppText
            variant="headlineSm"
            numberOfLines={1}
            style={[styles.headerTitle, styles.headerTitleCentered]}
          >
            {getScreenTitle()}
          </AppText>

          <View style={styles.headerSpacer} />
        </View>

        {/* ── Segmented Pill Tabs ── */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabBarRow}
        >
          {TABS.map((tab) => {
            const isSelected = activeTab === tab.key;
            const iconColor = isSelected
              ? theme.colors.onBrand
              : tab.key === 'my_plans'
                ? theme.colors.brandPrimary
                : tab.key === 'explore'
                  ? theme.colors.macroCarbs
                  : theme.colors.macroFats;

            return (
              <TouchableOpacity
                key={tab.key}
                activeOpacity={0.85}
                onPress={() => setActiveTab(tab.key)}
                style={[
                  styles.pillTab,
                  isSelected ? styles.pillTabActive : styles.pillTabInactive,
                ]}
                accessibilityRole="tab"
                accessibilityState={{ selected: isSelected }}
              >
                <AppText
                  variant="labelMd"
                  color={isSelected ? theme.colors.onBrand : theme.colors.textSecondary}
                  style={[styles.pillTabText, isSelected && styles.pillTabTextActive]}
                >
                  {tab.label}
                </AppText>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* ── TAB 1: THỰC ĐƠN CỦA BẠN ──────────────────────────────────── */}
      {activeTab === 'my_plans' && (
        <>
          {!currentPlan ? (
            <View style={styles.emptyContainer}>
              <Image
                source={images.mealPlanEmpty}
                style={styles.emptyIllustration}
                resizeMode="contain"
                accessibilityLabel="Chưa có thực đơn"
              />

              <AppText variant="headlineMd" align="center">
                Bạn chưa ăn theo thực đơn nào
              </AppText>

              <AppText
                variant="bodyMd"
                align="center"
                color={theme.colors.textSecondary}
                style={styles.emptySubtitle}
              >
                Gợi ý một số thực đơn từ các chuyên gia dinh dưỡng, phù hợp với các mức calo và sở thích ăn kiêng khác nhau.
              </AppText>

              <AppButton
                label="Tham khảo thực đơn"
                variant="primary"
                style={styles.emptyCtaButton}
                onPress={() => setActiveTab('explore')}
                accessibilityLabel="Tham khảo thực đơn ngay"
              />
            </View>
          ) : (
            <ScrollView
              contentContainerStyle={styles.scrollContent}
              showsVerticalScrollIndicator={false}
            >
              {/* Active Plan Card */}
              <AppCard padding={20} style={styles.cardStack}>
                <View style={styles.activePlanHeader}>
                  <View style={[styles.statusBadge]}>
                    <CircleCheckIcon size={13} color={theme.colors.brandPrimary} />
                    <AppText variant="labelSm" color={theme.colors.brandPrimary}>
                      ĐANG THEO DÕI
                    </AppText>
                  </View>
                  <AppText
                    variant="labelMd"
                    color={theme.colors.textSecondary}
                    style={styles.tabularNum}
                  >
                    {currentPlan.days.length} ngày
                  </AppText>
                </View>

                <AppText variant="headlineMd">
                  {currentPlan.title}
                </AppText>

                {/* Macro & Target Row */}
                <View style={styles.metricsGrid}>
                  <View style={styles.metricBox}>
                    <View style={styles.metricLabelRow}>
                      <FlameIcon size={13} color={theme.colors.brandPrimary} />
                      <AppText variant="bodySm" color={theme.colors.textSecondary}>
                        Mục tiêu
                      </AppText>
                    </View>
                    <AppText
                      variant="labelLg"
                      color={theme.colors.brandPrimary}
                      style={styles.tabularNum}
                    >
                      {currentPlan.goal.targetCalories} kcal
                    </AppText>
                  </View>

                  <View style={styles.metricBox}>
                    <View style={styles.metricLabelRow}>
                      <LightningIcon size={13} color={theme.colors.macroProtein} />
                      <AppText variant="bodySm" color={theme.colors.textSecondary}>
                        Chất đạm
                      </AppText>
                    </View>
                    <AppText
                      variant="labelLg"
                      color={theme.colors.macroProtein}
                      style={styles.tabularNum}
                    >
                      {currentPlan.goal.proteinTarget}g
                    </AppText>
                  </View>

                  <View style={styles.metricBox}>
                    <View style={styles.metricLabelRow}>
                      <WheatIcon size={13} color={theme.colors.macroCarbs} />
                      <AppText variant="bodySm" color={theme.colors.textSecondary}>
                        Đường bột
                      </AppText>
                    </View>
                    <AppText
                      variant="labelLg"
                      color={theme.colors.macroCarbs}
                      style={styles.tabularNum}
                    >
                      {currentPlan.goal.carbsTarget}g
                    </AppText>
                  </View>

                  <View style={styles.metricBox}>
                    <View style={styles.metricLabelRow}>
                      <DropletIcon size={13} color={theme.colors.macroFats} />
                      <AppText variant="bodySm" color={theme.colors.textSecondary}>
                        Chất béo
                      </AppText>
                    </View>
                    <AppText
                      variant="labelLg"
                      color={theme.colors.macroFats}
                      style={styles.tabularNum}
                    >
                      {currentPlan.goal.fatTarget}g
                    </AppText>
                  </View>
                </View>

                {/* Daily Cost & Allergens */}
                <View style={styles.infoRow}>
                  <AppText variant="bodySm" color={theme.colors.textSecondary}>
                    Ngân sách:{' '}
                    <AppText
                      variant="labelMd"
                      color={theme.colors.textPrimary}
                      style={styles.tabularNum}
                    >
                      {formatVnd(currentPlan.goal.dailyBudgetVnd)}/ngày
                    </AppText>
                  </AppText>
                  {currentPlan.goal.excludedAllergens.length > 0 && (
                    <View style={styles.allergenInlineRow}>
                      <TriangleAlertIcon size={14} color={theme.colors.statusDanger} />
                      <AppText variant="labelMd" color={theme.colors.statusDanger}>
                        Tránh: {currentPlan.goal.excludedAllergens.join(', ')}
                      </AppText>
                    </View>
                  )}
                </View>

                {/* Today's Meals Quick Peek */}
                {currentPlan.days[0] && (
                  <View style={styles.nestedWell}>
                    <AppText variant="labelMd" color={theme.colors.textSecondary}>
                      Hôm nay ({currentPlan.days[0].dayLabel})
                    </AppText>
                    <View style={styles.peekDishesList}>
                      {currentPlan.days[0].items.slice(0, 4).map((item) => (
                        <View key={item.id} style={styles.peekItem}>
                          <AppText variant="bodySm" numberOfLines={1} style={styles.flex}>
                            • {item.name}
                          </AppText>
                          <AppText
                            variant="labelMd"
                            color={theme.colors.textSecondary}
                            style={styles.tabularNum}
                          >
                            {item.calories} kcal
                          </AppText>
                        </View>
                      ))}
                    </View>
                  </View>
                )}

                {/* Actions */}
                <View style={styles.cardActionsStack}>
                  <AppButton
                    label="Xem chi tiết & Đổi món"
                    variant="primary"
                    onPress={() => navigation.navigate('MealPlanDetail')}
                  />
                  <AppButton
                    label={
                      currentPlan.apiStatus === 'APPLIED'
                        ? 'Đã áp dụng vào Nhật ký'
                        : 'Áp dụng vào Nhật ký hôm nay'
                    }
                    variant="secondary"
                    disabled={currentPlan.apiStatus === 'APPLIED'}
                    onPress={() => void handleApplyTodayToDiary()}
                  />
                  <TouchableOpacity
                    onPress={handleResetCurrentPlan}
                    style={styles.stopPlanButton}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <AppText variant="bodySm" color={theme.colors.textSecondary}>
                      Dừng theo dõi thực đơn này
                    </AppText>
                  </TouchableOpacity>
                </View>
              </AppCard>

              {/* ── Server & Saved Plans Section ────────────────────── */}
              {savedPlansCount > 0 && (
                <>
                  <View style={styles.sectionHeader}>
                    <AppText variant="headlineSm">Thực đơn đã lưu</AppText>
                    <AppText
                      variant="bodySm"
                      color={theme.colors.textSecondary}
                      style={styles.tabularNum}
                    >
                      {savedPlansCount} thực đơn
                    </AppText>
                  </View>

                  {hasSavedSummaries
                    ? savedPlanSummaries!.map((plan) => (
                      <SavedPlanListCard
                        key={plan.id}
                        title={plan.name}
                        subtitle={`${plan.targetCalories} kcal • ${plan.daysCount} ngày`}
                        status={plan.status}
                        onView={() => void handleOpenSummaryPlan(plan.id)}
                        onDelete={() => handleDeletePlanConfirm(plan.id, plan.name)}
                      />
                    ))
                    : savedPlans.map((plan) => (
                      <SavedPlanListCard
                        key={plan.id}
                        title={plan.title}
                        subtitle={`${plan.goal.targetCalories} kcal • ${formatVnd(plan.goal.dailyBudgetVnd)}/ngày`}
                        status={plan.apiStatus}
                        onView={() => {
                          setActivePlan?.(plan);
                          navigation.navigate('MealPlanDetail');
                        }}
                      />
                    ))}
                </>
              )}

              {/* Bottom Generator Link */}
              <AppButton
                label="Lập thực đơn AI mới (3 bước)"
                variant="outline"
                onPress={() => navigation.navigate('MealPlanWizard')}
              />
            </ScrollView>
          )}
        </>
      )}

      {/* ── TAB 2: KHÁM PHÁ THỰC ĐƠN ─────────────────────────────────── */}
      {activeTab === 'explore' && (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* ── BETA AI Banner ───────────────────────────────────────── */}
          <TouchableOpacity
            activeOpacity={0.9}
            style={styles.betaBanner}
            onPress={() => navigation.navigate('MealPlanWizard')}
            accessibilityRole="button"
            accessibilityLabel="Khám phá ngay - AI gợi ý thực đơn"
          >
            <Image
              source={images.mealPlanAiPremiumBanner}
              style={styles.betaBannerImage}
              resizeMode="cover"
            />
            <View style={styles.betaBannerContent}>
              <View style={styles.betaBadge}>
                <SparklesIcon size={13} color={BANNER_TEXT} />
                <AppText variant="labelMd" color={BANNER_TEXT}>
                  BETA
                </AppText>
              </View>
              <AppText variant="headlineMd" color={BANNER_TEXT}>
                AI gợi ý thực đơn
              </AppText>
              <AppText variant="bodySm" color={BANNER_SUBTEXT}>
                Cá nhân hóa thực đơn theo mục tiêu của bạn.
              </AppText>
              <View style={styles.betaCta}>
                <AppText variant="labelMd" color={theme.colors.onUpgradeAccent}>
                  Khám phá ngay
                </AppText>
              </View>
            </View>
          </TouchableOpacity>

          {/* ── Section Title ── */}
          <View style={styles.sectionHeader}>
            <AppText variant="headlineMd">Đề xuất kế hoạch cho bạn</AppText>
          </View>

          {/* ── Calorie Range Filter Pills ── */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.calorieChipsContainer}
          >
            {CALORIE_FILTER_TABS.map((range) => {
              const isSelected = selectedCalorieRange === range;
              return (
                <TouchableOpacity
                  key={range}
                  onPress={() => setSelectedCalorieRange(range)}
                  style={[
                    styles.pillTab,
                    isSelected ? styles.pillTabActive : styles.pillTabInactive,
                  ]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  accessibilityLabel={`Lọc thực đơn ${range}`}
                >
                  <AppText
                    variant="labelMd"
                    color={isSelected ? theme.colors.onBrand : theme.colors.textSecondary}
                    style={[styles.pillTabText, isSelected && styles.pillTabTextActive]}
                  >
                    {range}
                  </AppText>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* ── Curated Plan Cards Feed ───────────────────────────────── */}
          {filteredCuratedPlans.length === 0 ? (
            <AppCard level={2} style={styles.rangeEmptyCard}>
              <AppText variant="bodyMd" color={theme.colors.textSecondary} align="center">
                Chưa có thực đơn trong khoảng calo này.
              </AppText>
              <AppButton
                label="Xem khoảng 2400 - 2600 Cal"
                variant="secondary"
                onPress={() => setSelectedCalorieRange('2400-2600 Cal')}
              />
            </AppCard>
          ) : (
            filteredCuratedPlans.map((curated) => (
              <AppCard key={curated.id} padding={0} style={styles.explorePlanCard}>
                <Image
                  source={curated.coverImage || images.mealPlanCardSample}
                  style={styles.explorePlanImage}
                  resizeMode="cover"
                  accessibilityLabel={`Ảnh minh họa ${curated.title}`}
                />

                <View style={styles.explorePlanBody}>
                  <View style={styles.exploreTagRow}>
                    <View style={styles.statusBadge}>
                      <AppText variant="labelSm" color={theme.colors.brandPrimary}>
                        {curated.tag.toUpperCase()}
                      </AppText>
                    </View>
                    <AppText
                      variant="labelMd"
                      color={theme.colors.textSecondary}
                      style={styles.tabularNum}
                    >
                      {curated.durationDays} ngày • {formatVnd(curated.dailyBudgetVnd)}/ngày
                    </AppText>
                  </View>

                  <AppText variant="headlineSm" numberOfLines={2}>
                    {curated.title}
                  </AppText>

                  <AppText variant="bodyMd" color={theme.colors.textSecondary}>
                    {curated.subtitle}
                  </AppText>

                  <View style={styles.macroPillsRow}>
                    <View style={styles.macroPill}>
                      <LightningIcon size={12} color={theme.colors.macroProtein} />
                      <AppText
                        variant="labelMd"
                        color={theme.colors.macroProtein}
                        style={styles.tabularNum}
                      >
                        Đạm {curated.macros.protein}g
                      </AppText>
                    </View>
                    <View style={styles.macroPill}>
                      <WheatIcon size={12} color={theme.colors.macroCarbs} />
                      <AppText
                        variant="labelMd"
                        color={theme.colors.macroCarbs}
                        style={styles.tabularNum}
                      >
                        Carb {curated.macros.carbs}g
                      </AppText>
                    </View>
                    <View style={styles.macroPill}>
                      <DropletIcon size={12} color={theme.colors.macroFats} />
                      <AppText
                        variant="labelMd"
                        color={theme.colors.macroFats}
                        style={styles.tabularNum}
                      >
                        Béo {curated.macros.fat}g
                      </AppText>
                    </View>
                  </View>

                  <View style={styles.planActionButtonsRow}>
                    <AppButton
                      label="Áp dụng thực đơn"
                      variant="primary"
                      style={styles.compactActionBtn}
                      onPress={() => handleAdoptCuratedPlan(curated)}
                      accessibilityLabel="Áp dụng thực đơn này"
                    />
                    <AppButton
                      label="Xem chi tiết"
                      variant="secondary"
                      style={styles.compactActionBtn}
                      onPress={() => handleViewCuratedDetail(curated)}
                      accessibilityLabel="Xem chi tiết thực đơn"
                    />
                  </View>
                </View>
              </AppCard>
            ))
          )}
        </ScrollView>
      )}

      {/* ── TAB 3: THỰC ĐƠN TỰ TẠO ───────────────────────────────────── */}
      {activeTab === 'custom' && (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <AppCard style={styles.customHeroCard}>
            <View style={styles.statusBadge}>
              <SparklesIcon size={13} color={theme.colors.brandPrimary} />
              <AppText variant="labelSm" color={theme.colors.brandPrimary}>
                CÁ NHÂN HÓA
              </AppText>
            </View>
            <AppText variant="headlineMd">
              Tự tạo thực đơn theo nhu cầu
            </AppText>
            <AppText variant="bodyMd" color={theme.colors.textSecondary}>
              Thiết lập mục tiêu calo, tỷ lệ Macro (Đạm, Đường bột, Chất béo), ngân sách đi chợ món Việt và loại trừ dị ứng thức ăn cá nhân.
            </AppText>
            <AppButton
              label="Bắt đầu tạo thực đơn (3 bước)"
              variant="primary"
              onPress={() => navigation.navigate('MealPlanWizard')}
            />
          </AppCard>

          {savedPlansCount > 0 ? (
            <>
              <View style={styles.sectionHeader}>
                <AppText variant="headlineSm">Thực đơn tự tạo đã lưu</AppText>
                <AppText
                  variant="bodySm"
                  color={theme.colors.textSecondary}
                  style={styles.tabularNum}
                >
                  {savedPlansCount} thực đơn
                </AppText>
              </View>

              {hasSavedSummaries
                ? savedPlanSummaries!.map((plan) => (
                  <SavedPlanListCard
                    key={plan.id}
                    title={plan.name}
                    subtitle={`${plan.targetCalories} kcal • ${plan.daysCount} ngày • ${formatVnd(plan.maxBudgetVnd ?? plan.estimatedCostVnd)}`}
                    status={plan.status}
                    onView={() => void handleOpenSummaryPlan(plan.id)}
                    onDelete={() => handleDeletePlanConfirm(plan.id, plan.name)}
                  />
                ))
                : savedPlans.map((plan) => (
                  <SavedPlanListCard
                    key={plan.id}
                    title={plan.title}
                    subtitle={`${plan.goal.targetCalories} kcal • ${formatVnd(plan.goal.dailyBudgetVnd)}/ngày`}
                    status={plan.apiStatus}
                    onView={() => {
                      setActivePlan?.(plan);
                      navigation.navigate('MealPlanDetail');
                    }}
                  />
                ))}
            </>
          ) : (
            <AppCard level={2} style={styles.customEmptyCard}>
              <AppText variant="labelLg" align="center">
                Chưa có thực đơn tự tạo nào
              </AppText>
              <AppText variant="bodyMd" color={theme.colors.textSecondary} align="center">
                Hãy nhấn nút trên để tạo thực đơn đầu tiên phù hợp với mục tiêu của bạn!
              </AppText>
            </AppCard>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
