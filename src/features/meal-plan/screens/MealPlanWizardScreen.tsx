import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StatusBar,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useNavigation } from '@react-navigation/native';
import { images } from '@/assets/images';
import {
  AppAlert,
  AppButton,
  AppCard,
  AppSwitch,
  AppText,
  useAlert,
} from '@/components/common';
import {
  CalendarIcon,
  CheckIcon,
  ClockIcon,
  CloseXIcon,
  DropletIcon,
  LightningIcon,
  MinusIcon,
  PlusIcon,
  WheatIcon,
} from '@/components/icons';
import type { RootStackParamList } from '@/navigation/types';
import { getApiErrorCode, getApiErrorMessage } from '@/services/api/apiUtils';
import { getUserAllergies } from '@/features/profile/api';
import { useNutrition } from '@/features/nutrition/NutritionProvider';
import { todayKey } from '@/features/nutrition/utils';
import { MealPlanHeader } from '../components';
import { useMealPlan } from '../MealPlanProvider';
import { formatVnd } from '../utils';
import { useMealPlanStyles } from './mealPlanStyles';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const COMMON_ALLERGENS = [
  'Hải sản',
  'Tôm',
  'Trứng',
  'Sữa',
  'Gluten',
  'Đậu nành',
  'Đậu phộng / Hạt',
];

const BUDGET_OPTIONS = [50000, 80000, 100000, 150000, 200000];

const STEP_ITEMS: { step: 1 | 2 | 3; label: string }[] = [
  { step: 1, label: 'Mục tiêu' },
  { step: 2, label: 'Ngân sách' },
  { step: 3, label: 'Dị ứng & AI' },
];

export function MealPlanWizardScreen() {
  const { theme, styles } = useMealPlanStyles();
  const navigation = useNavigation<NavigationProp>();
  const { showAlert } = useAlert();
  const { state: nutritionState } = useNutrition();
  const { generatePlan, isGenerating } = useMealPlan();

  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Wizard state
  const [durationDays, setDurationDays] = useState<1 | 7>(1);
  const [targetCalories, setTargetCalories] = useState<number>(
    nutritionState.goals.calories || 2000
  );
  const [dailyBudgetVnd, setDailyBudgetVnd] = useState<number>(100000);
  const [excludedAllergens, setExcludedAllergens] = useState<string[]>([]);
  const [includeCustomFoods, setIncludeCustomFoods] = useState<boolean>(true);
  const [profileAllergies, setProfileAllergies] = useState<string[]>([]);

  useEffect(() => {
    void getUserAllergies()
      .then((list) => {
        if (Array.isArray(list) && list.length > 0) {
          const names = list.filter((a) => a.active !== false).map((a) => a.name).filter(Boolean);
          setProfileAllergies(names);
        }
      })
      .catch(() => undefined);
  }, []);

  const toggleAllergen = (allergen: string) => {
    setExcludedAllergens((prev) =>
      prev.includes(allergen) ? prev.filter((a) => a !== allergen) : [...prev, allergen]
    );
  };

  const proteinTarget = Math.round((targetCalories * 0.25) / 4);
  const carbsTarget = Math.round((targetCalories * 0.5) / 4);
  const fatTarget = Math.round((targetCalories * 0.25) / 9);

  const handleCreatePlan = async () => {
    try {
      await generatePlan({
        durationDays,
        targetCalories,
        proteinTarget,
        carbsTarget,
        fatTarget,
        dailyBudgetVnd,
        excludedAllergens: [...new Set([...profileAllergies, ...excludedAllergens])],
        planDate: nutritionState.selectedDate || todayKey(),
        includeCustomFoods,
      });

      navigation.replace('MealPlanDetail');
    } catch (err) {
      const code = getApiErrorCode(err);
      if (code === 'PROFILE_NOT_FOUND') {
        showAlert({
          title: 'Chưa có hồ sơ sức khỏe',
          message: 'Vui lòng hoàn tất hồ sơ sức khỏe để AI sinh thực đơn phù hợp thể trạng và bệnh nền của bạn.',
          variant: 'warning',
          buttons: [
            {
              text: 'Thiết lập hồ sơ',
              variant: 'primary',
              onPress: () => navigation.navigate('MainTabs', { screen: 'Profile' }),
            },
            { text: 'Đóng', variant: 'secondary' },
          ],
        });
        return;
      }

      showAlert({
        title: 'Không thể tạo thực đơn',
        message: getApiErrorMessage(
          err,
          'Không đủ món ăn phù hợp với ràng buộc hiện tại. Hãy thử điều chỉnh ngân sách hoặc mức calo.'
        ),
        variant: 'error',
      });
    }
  };

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.safe}>
      <StatusBar
        barStyle={theme.scheme === 'dark' ? 'light-content' : 'dark-content'}
        backgroundColor={theme.colors.canvasBase}
      />

      <MealPlanHeader
        title="Tạo thực đơn AI"
        onBack={() => navigation.goBack()}
        rightSlot={
          <View style={styles.statusBadge}>
            <AppText
              variant="labelMd"
              color={theme.colors.brandPrimary}
              style={styles.tabularNum}
            >
              Bước {step}/3
            </AppText>
          </View>
        }
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Step Progress Indicator ─────────────────────────────────── */}
        <View style={styles.stepIndicatorRow}>
          {STEP_ITEMS.map((item, index) => {
            const isCompleted = item.step < step;
            const isCurrent = item.step === step;
            const isActive = isCompleted || isCurrent;
            return (
              <React.Fragment key={item.step}>
                <View style={styles.stepItem}>
                  <View style={[styles.stepDot, isActive && styles.stepDotActive]}>
                    {isCompleted ? (
                      <CheckIcon size={14} color={theme.colors.onBrand} strokeWidth={2.6} />
                    ) : (
                      <AppText
                        variant="labelMd"
                        color={isActive ? theme.colors.onBrand : theme.colors.textSecondary}
                        style={styles.tabularNum}
                      >
                        {item.step}
                      </AppText>
                    )}
                  </View>
                  <AppText
                    variant="labelMd"
                    color={isActive ? theme.colors.brandPrimary : theme.colors.textSecondary}
                  >
                    {item.label}
                  </AppText>
                </View>

                {index < STEP_ITEMS.length - 1 && (
                  <View
                    style={[
                      styles.stepConnector,
                      item.step < step && styles.stepConnectorActive,
                    ]}
                  />
                )}
              </React.Fragment>
            );
          })}
        </View>

        {/* ── Step 1: Duration & Calories Target ──────────────────────── */}
        {step === 1 && (
          <View style={styles.stepContainer}>
            <Image
              source={images.mealPlanStep1}
              style={styles.stepImage}
              resizeMode="contain"
              accessibilityLabel="Bước 1: Chọn thời gian và mục tiêu calo"
            />
            <AppText variant="headlineMd" align="center">
              Bước 1: Thời gian & Mục tiêu Calo
            </AppText>
            <AppText variant="bodyMd" color={theme.colors.textSecondary} align="center">
              Chọn chu kỳ thực đơn và kiểm tra mức Calo khuyến nghị cho bạn
            </AppText>

            <AppCard style={styles.cardStack}>
              <AppText variant="headlineSm">Thời gian áp dụng</AppText>
              <View style={styles.durationRow}>
                <TouchableOpacity
                  activeOpacity={0.85}
                  style={[
                    styles.durationOption,
                    durationDays === 1 && styles.durationOptionSelected,
                  ]}
                  onPress={() => setDurationDays(1)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: durationDays === 1 }}
                >
                  <ClockIcon
                    size={20}
                    color={
                      durationDays === 1 ? theme.colors.brandPrimary : theme.colors.textSecondary
                    }
                  />
                  <AppText
                    variant="headlineSm"
                    align="center"
                    color={
                      durationDays === 1 ? theme.colors.brandPrimary : theme.colors.textPrimary
                    }
                  >
                    1 Ngày
                  </AppText>
                  <AppText variant="bodySm" color={theme.colors.textSecondary} align="center">
                    Thử nghiệm linh hoạt
                  </AppText>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.85}
                  style={[
                    styles.durationOption,
                    durationDays === 7 && styles.durationOptionSelected,
                  ]}
                  onPress={() => setDurationDays(7)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: durationDays === 7 }}
                >
                  <CalendarIcon
                    size={20}
                    color={
                      durationDays === 7 ? theme.colors.brandPrimary : theme.colors.textSecondary
                    }
                  />
                  <AppText
                    variant="headlineSm"
                    align="center"
                    color={
                      durationDays === 7 ? theme.colors.brandPrimary : theme.colors.textPrimary
                    }
                  >
                    7 Ngày
                  </AppText>
                  <AppText variant="bodySm" color={theme.colors.textSecondary} align="center">
                    Kế hoạch trọn tuần
                  </AppText>
                </TouchableOpacity>
              </View>
            </AppCard>

            <AppCard style={styles.cardStack}>
              <AppText variant="headlineSm">Calo mục tiêu mỗi ngày</AppText>
              <View style={styles.calorieAdjuster}>
                <TouchableOpacity
                  activeOpacity={0.85}
                  style={styles.adjustBtn}
                  onPress={() => setTargetCalories((c) => Math.max(1200, c - 100))}
                  accessibilityRole="button"
                  accessibilityLabel="Giảm 100 kcal"
                >
                  <MinusIcon size={18} color={theme.colors.textPrimary} />
                </TouchableOpacity>

                <View style={styles.calorieDisplay}>
                  <AppText
                    variant="headlineLg"
                    color={theme.colors.brandPrimary}
                    style={styles.tabularNum}
                  >
                    {targetCalories}
                  </AppText>
                  <AppText variant="bodySm" color={theme.colors.textSecondary}>
                    kcal / ngày
                  </AppText>
                </View>

                <TouchableOpacity
                  activeOpacity={0.85}
                  style={styles.adjustBtn}
                  onPress={() => setTargetCalories((c) => Math.min(4000, c + 100))}
                  accessibilityRole="button"
                  accessibilityLabel="Tăng 100 kcal"
                >
                  <PlusIcon size={18} color={theme.colors.textPrimary} />
                </TouchableOpacity>
              </View>

              <View style={styles.nestedWell}>
                <AppText variant="labelMd" color={theme.colors.textSecondary}>
                  Phân bổ đa lượng ước tính (25% Đạm / 50% Carb / 25% Béo)
                </AppText>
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
                      Đạm {proteinTarget}g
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
                      Carb {carbsTarget}g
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
                      Béo {fatTarget}g
                    </AppText>
                  </View>
                </View>
              </View>
            </AppCard>

            <AppButton
              label="Tiếp tục: Chọn ngân sách"
              variant="primary"
              onPress={() => setStep(2)}
            />
          </View>
        )}

        {/* ── Step 2: Budget ─────────────────────────────────────────── */}
        {step === 2 && (
          <View style={styles.stepContainer}>
            <Image
              source={images.mealPlanStep2}
              style={styles.stepImage}
              resizeMode="contain"
              accessibilityLabel="Bước 2: Ngân sách ăn uống"
            />
            <AppText variant="headlineMd" align="center">
              Bước 2: Ngân sách mỗi ngày
            </AppText>
            <AppText variant="bodyMd" color={theme.colors.textSecondary} align="center">
              AI sẽ tối ưu hóa các nguyên liệu món Việt trong mức chi phí này
            </AppText>

            <AppCard style={styles.cardStack}>
              <AppText variant="headlineSm">Mức ngân sách lựa chọn</AppText>
              <AppText
                variant="headlineLg"
                color={theme.colors.brandPrimary}
                align="center"
                style={styles.tabularNum}
              >
                {formatVnd(dailyBudgetVnd)} / ngày
              </AppText>

              <View style={styles.chipsWrap}>
                {BUDGET_OPTIONS.map((val) => {
                  const isSelected = dailyBudgetVnd === val;
                  return (
                    <TouchableOpacity
                      key={val}
                      activeOpacity={0.85}
                      style={[styles.chip, isSelected && styles.chipSelected]}
                      onPress={() => setDailyBudgetVnd(val)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isSelected }}
                    >
                      <AppText
                        variant="labelMd"
                        color={isSelected ? theme.colors.brandPrimary : theme.colors.textPrimary}
                        style={styles.tabularNum}
                      >
                        {formatVnd(val)}
                      </AppText>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </AppCard>

            <View style={styles.btnRow}>
              <AppButton
                label="Quay lại"
                variant="secondary"
                onPress={() => setStep(1)}
                style={styles.btnFlex}
              />
              <AppButton
                label="Tiếp tục: Dị ứng"
                variant="primary"
                onPress={() => setStep(3)}
                style={styles.btnFlex}
              />
            </View>
          </View>
        )}

        {/* ── Step 3: Allergies & Generate ───────────────────────────── */}
        {step === 3 && (
          <View style={styles.stepContainer}>
            <Image
              source={images.mealPlanStep3}
              style={styles.stepImage}
              resizeMode="contain"
              accessibilityLabel="Bước 3: Dị ứng và tạo thực đơn"
            />
            <AppText variant="headlineMd" align="center">
              Bước 3: Dị ứng & Kiêng kỵ
            </AppText>
            <AppText variant="bodyMd" color={theme.colors.textSecondary} align="center">
              Lọc cứng tuyệt đối các thành phần bạn không ăn được
            </AppText>

            {profileAllergies.length > 0 && (
              <AppAlert
                variant="info"
                styleType="leftAccent"
                title="Từ hồ sơ sức khỏe (tự động lọc)"
                message={profileAllergies.join(', ')}
              />
            )}

            <AppCard style={styles.cardStack}>
              <AppText variant="headlineSm">Chọn thành phần kiêng kỵ</AppText>
              <View style={styles.chipsWrap}>
                {COMMON_ALLERGENS.map((allergen) => {
                  const isSelected = excludedAllergens.includes(allergen);
                  return (
                    <TouchableOpacity
                      key={allergen}
                      activeOpacity={0.85}
                      style={[styles.chip, isSelected && styles.chipDangerSelected]}
                      onPress={() => toggleAllergen(allergen)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isSelected }}
                    >
                      {isSelected ? (
                        <CloseXIcon size={12} color={theme.colors.statusDanger} strokeWidth={2.4} />
                      ) : (
                        <PlusIcon size={12} color={theme.colors.textPrimary} strokeWidth={2.4} />
                      )}
                      <AppText
                        variant="labelMd"
                        color={isSelected ? theme.colors.statusDanger : theme.colors.textPrimary}
                      >
                        {allergen}
                      </AppText>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </AppCard>

            <AppCard>
              <View style={styles.switchRow}>
                <View style={styles.flex}>
                  <AppText variant="labelLg">Bao gồm món ăn tự tạo</AppText>
                  <AppText variant="bodySm" color={theme.colors.textSecondary}>
                    Cho phép AI chọn cả các món ăn hoặc công thức của riêng bạn
                  </AppText>
                </View>
                <AppSwitch value={includeCustomFoods} onValueChange={setIncludeCustomFoods} />
              </View>
            </AppCard>

            <AppCard style={styles.cardStack}>
              <AppText variant="headlineSm">Tóm tắt yêu cầu AI</AppText>
              <View style={styles.summaryList}>
                <View style={styles.summaryRow}>
                  <AppText variant="bodyMd" color={theme.colors.textSecondary}>
                    Chu kỳ
                  </AppText>
                  <AppText variant="labelLg" style={styles.tabularNum}>
                    {durationDays} ngày
                  </AppText>
                </View>

                <View style={styles.summaryRow}>
                  <AppText variant="bodyMd" color={theme.colors.textSecondary}>
                    Mục tiêu
                  </AppText>
                  <AppText
                    variant="labelLg"
                    color={theme.colors.brandPrimary}
                    style={styles.tabularNum}
                  >
                    {targetCalories} kcal / ngày
                  </AppText>
                </View>

                <View style={styles.summaryRow}>
                  <AppText variant="bodyMd" color={theme.colors.textSecondary}>
                    Ngân sách
                  </AppText>
                  <AppText variant="labelLg" style={styles.tabularNum}>
                    {formatVnd(dailyBudgetVnd)} / ngày
                  </AppText>
                </View>

                <View style={styles.summaryRow}>
                  <AppText variant="bodyMd" color={theme.colors.textSecondary}>
                    Món ăn tự tạo
                  </AppText>
                  <AppText variant="labelLg">
                    {includeCustomFoods ? 'Bao gồm' : 'Không'}
                  </AppText>
                </View>

                <View style={[styles.summaryRow, styles.summaryRowLast]}>
                  <AppText variant="bodyMd" color={theme.colors.textSecondary}>
                    Dị ứng loại trừ
                  </AppText>
                  <AppText
                    variant="labelLg"
                    color={
                      excludedAllergens.length > 0
                        ? theme.colors.statusDanger
                        : theme.colors.textPrimary
                    }
                    align="right"
                    style={styles.flex}
                  >
                    {excludedAllergens.length > 0 ? excludedAllergens.join(', ') : 'Không có'}
                  </AppText>
                </View>
              </View>
            </AppCard>

            <View style={styles.btnRow}>
              <AppButton
                label="Quay lại"
                variant="secondary"
                onPress={() => setStep(2)}
                disabled={isGenerating}
                style={styles.btnFlex}
              />
              <AppButton
                label={isGenerating ? 'AI đang thiết kế...' : 'Tạo thực đơn AI'}
                variant="primary"
                onPress={handleCreatePlan}
                disabled={isGenerating}
                style={styles.btnFlex}
              />
            </View>

            {isGenerating && (
              <AppCard level={2} style={styles.loadingCard}>
                <ActivityIndicator size="large" color={theme.colors.brandPrimary} />
                <AppText variant="labelMd" color={theme.colors.brandPrimary} align="center">
                  Đang cân bằng Calo & Macro theo chuẩn món Việt...
                </AppText>
              </AppCard>
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
