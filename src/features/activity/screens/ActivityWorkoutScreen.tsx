import React, { useMemo, useRef, useState } from 'react';
import {
  Keyboard,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '@/navigation/types';
import { KeyboardAwareScrollView, KeyboardSafeView, useAlert } from '@/components/common';
import { ChevronLeftIcon, ChevronRightIcon } from '@/components/icons';
import { useTheme, type ThemeContextValue } from '@/theme';
import { useActivity } from '../ActivityProvider';
import {
  findBackendActivityType,
  mapBackendCodeToActivityType,
  normalizeToBackendCode,
} from '../catalog';
import { ActivityImage, IntensityPickerModal } from '../components';
import { calculateCaloriesBurned } from '../utils';
import { useNutrition } from '@/features/nutrition/NutritionProvider';
import { todayKey } from '@/features/nutrition/utils';

type Props = NativeStackScreenProps<RootStackParamList, 'ActivityWorkout'>;

export type IntensityOption = {
  key: string;
  label: string;
  met: number;
};

export function ActivityWorkoutScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const { colors: c } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);

  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const { showAlert } = useAlert();
  const { state: activityState, addActivityLog } = useActivity();
  const { state: nutritionState } = useNutrition();


  const {
    activityId,
    activityCode,
    activityName,
    met: initialMet,
    metLight: paramMetLight,
    metVigorous: paramMetVigorous,
    imageUrl: paramImageUrl,
    date,
  } = route.params;
  const selectedDate = date || nutritionState.selectedDate || todayKey();
  const matchedBackendType = useMemo(
    () => findBackendActivityType(activityState.activityTypes, activityCode ?? activityId),
    [activityState.activityTypes, activityCode, activityId]
  );
  const resolvedBackendCode =
    matchedBackendType?.code ?? normalizeToBackendCode(activityCode ?? activityId);
  const resolvedImageUrl = paramImageUrl ?? matchedBackendType?.imageUrl ?? null;
  const activityTitle = activityName || matchedBackendType?.nameVi || 'Hoạt động';
  const baseMet = initialMet || matchedBackendType?.metModerate || 6.0;
  const lightMet =
    (paramMetLight ?? matchedBackendType?.metLight) || Math.round(baseMet * 0.85 * 10) / 10;
  const vigorousMet =
    (paramMetVigorous ?? matchedBackendType?.metVigorous) || Math.round(baseMet * 1.25 * 10) / 10;

  // User weight fallback
  const userWeight =
    activityState.weightLogs.length > 0
      ? activityState.weightLogs[0].weightKg
      : nutritionState.weightLogs.length > 0
      ? nutritionState.weightLogs[nutritionState.weightLogs.length - 1].weightKg
      : 65;

  // Short label for default display (e.g. "Bóng bầu dục Úc" from "Bóng bầu dục Úc (Australian Football)")
  const shortName = useMemo(() => {
    const parenIndex = activityTitle.indexOf('(');
    if (parenIndex > 0) {
      return activityTitle.substring(0, parenIndex).trim();
    }
    return activityTitle;
  }, [activityTitle]);

  // Dynamic intensity options
  const intensityOptions = useMemo<IntensityOption[]>(() => {
    return [
      {
        key: 'standard',
        label: shortName,
        met: baseMet,
      },
      {
        key: 'moderate',
        label: `${shortName} (Vừa phải)`,
        met: lightMet,
      },
      {
        key: 'intense',
        label: `${shortName} (Cường độ cao)`,
        met: vigorousMet,
      },
    ];
  }, [shortName, baseMet, lightMet, vigorousMet]);

  const [selectedIntensity, setSelectedIntensity] = useState<IntensityOption>(intensityOptions[0]);
  const [levelModalVisible, setLevelModalVisible] = useState(false);
  const [duration, setDuration] = useState('0');
  const [calories, setCalories] = useState('');
  const [isManualCalories, setIsManualCalories] = useState(false);

  const durationInputRef = useRef<TextInput>(null);
  const caloriesInputRef = useRef<TextInput>(null);

  // Compute calories automatically based on duration and intensity MET
  const updateCaloriesAuto = (newDurStr: string, currentMet: number) => {
    if (isManualCalories) return;

    const durNum = parseInt(newDurStr, 10) || 0;
    if (durNum > 0) {
      const burned = calculateCaloriesBurned(currentMet, userWeight, durNum);
      setCalories(burned > 0 ? String(burned) : '');
    } else {
      setCalories('');
    }
  };

  const handleSelectIntensity = (option: IntensityOption) => {
    setSelectedIntensity(option);
    setLevelModalVisible(false);
    updateCaloriesAuto(duration, option.met);
  };

  const handleDurationChange = (text: string) => {
    const sanitized = text.replace(/[^0-9]/g, '');
    setDuration(sanitized);
    updateCaloriesAuto(sanitized, selectedIntensity.met);
  };

  const handleCaloriesChange = (text: string) => {
    const sanitized = text.replace(/[^0-9]/g, '');
    setCalories(sanitized);
    setIsManualCalories(sanitized.length > 0);
  };

  const handleDurationFocus = () => {
    if (duration === '0') {
      setDuration('');
    }
  };

  const handleDurationBlur = () => {
    if (!duration.trim()) {
      setDuration('0');
    }
  };

  const durNum = parseInt(duration, 10) || 0;
  const calNum = parseInt(calories, 10) || 0;
  const canSave = durNum > 0 || calNum > 0;

  const handleSave = () => {
    if (!canSave) return;

    const hasWeight =
      (activityState?.weightLogs?.length ?? 0) > 0 || (nutritionState?.weightLogs?.length ?? 0) > 0;
    if (!hasWeight) {
      showAlert({
        title: 'Cần cập nhật cân nặng',
        message: 'Kallo cần cân nặng của bạn để đồng bộ bài tập với hệ thống.',
        buttons: [
          { text: 'Để sau', variant: 'outline' },
          {
            text: 'Ghi cân nặng ngay',
            variant: 'primary',
            onPress: () => navigation.navigate('RecordWeight', { initialWeight: 65, date: selectedDate }),
          },
        ],
      });
      return;
    }

    const finalDur = durNum > 0 ? durNum : 30;
    const finalCal =
      calNum > 0
        ? calNum
        : calculateCaloriesBurned(selectedIntensity.met, userWeight, finalDur);

    const workoutIntensity: 'low' | 'moderate' | 'high' =
      selectedIntensity.key === 'intense'
        ? 'high'
        : selectedIntensity.key === 'moderate'
        ? 'low'
        : 'moderate';

    addActivityLog({
      date: selectedDate,
      type: mapBackendCodeToActivityType(resolvedBackendCode),
      backendCode: resolvedBackendCode || undefined,
      name: activityTitle,
      durationMinutes: finalDur,
      caloriesBurned: finalCal,
      intensity: workoutIntensity,
      source: 'MANUAL',
    });

    navigation.goBack();
  };

  // Image dimensions matching screenshots
  const heroWidth = Math.min(screenWidth * 0.74, 280);
  const heroHeight = Math.round(heroWidth * (9 / 16));

  return (
    <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
      <View style={[styles.container, { paddingTop: Math.max(8, insets.top) }]}>
        <StatusBar
          barStyle={theme.scheme === 'dark' ? 'light-content' : 'dark-content'}
          backgroundColor={c.canvasBase}
        />

        {/* ── Header ────────────────────────────────────────── */}
        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            style={styles.backButton}
            accessibilityRole="button"
            accessibilityLabel="Quay lại"
          >
            <ChevronLeftIcon size={22} color={c.textPrimary} />
          </TouchableOpacity>

          <View style={styles.titleContainer}>
            <Text style={styles.headerTitle} numberOfLines={1} ellipsizeMode="tail">
              {activityTitle}
            </Text>
          </View>

          <TouchableOpacity
            onPress={handleSave}
            disabled={!canSave}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            style={styles.saveButton}
            accessibilityRole="button"
            accessibilityLabel="Lưu"
          >
            <Text style={[styles.saveText, canSave ? styles.saveTextActive : styles.saveTextDisabled]}>
              Lưu
            </Text>
          </TouchableOpacity>
        </View>

        {/* Subtle border under header */}
        <View style={styles.headerDivider} />

        <KeyboardSafeView style={{ flex: 1 }}>
          <KeyboardAwareScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: 32 }}
          >

        {/* ── Hero Sport Image ─────────────────────────────── */}
        <View style={styles.heroWrapper}>
          <ActivityImage
            imageUrl={resolvedImageUrl}
            fallbackId={activityId}
            fallbackName={activityTitle}
            fallbackCategory={matchedBackendType?.category}
            style={[styles.heroImage, { width: heroWidth, height: heroHeight }]}
            resizeMode="cover"
            priority="high"
            accessibilityLabel={activityTitle}
          />
        </View>

        {/* ── Input Rows ───────────────────────────────────── */}
        <View style={styles.formContainer}>
          {/* Row 1: Mức độ */}
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => setLevelModalVisible(true)}
            style={styles.fieldRow}
            accessibilityRole="button"
            accessibilityLabel={`Mức độ: ${selectedIntensity.label}`}
          >
            <Text style={styles.fieldLabel}>Mức độ</Text>
            <View style={styles.fieldRight}>
              <Text style={styles.fieldValueText} numberOfLines={1}>
                {selectedIntensity.label}
              </Text>
              <ChevronRightIcon size={18} color={c.textSecondary} />
            </View>
          </TouchableOpacity>
          <View style={styles.rowDivider} />

          {/* Row 2: Thời gian */}
          <TouchableOpacity
            activeOpacity={1}
            onPress={() => durationInputRef.current?.focus()}
            style={styles.fieldRow}
          >
            <Text style={styles.fieldLabel}>Thời gian</Text>
            <View style={styles.fieldRight}>
              <TextInput
                ref={durationInputRef}
                value={duration}
                onChangeText={handleDurationChange}
                onFocus={handleDurationFocus}
                onBlur={handleDurationBlur}
                keyboardType="numeric"
                placeholder="0"
                placeholderTextColor={c.textDisabled}
                style={styles.fieldInput}
                selectionColor={c.brandSecondary}
              />
              <Text style={styles.fieldUnit}>Phút</Text>
            </View>
          </TouchableOpacity>
          <View style={styles.rowDivider} />

          {/* Row 3: Calo tiêu thụ */}
          <TouchableOpacity
            activeOpacity={1}
            onPress={() => caloriesInputRef.current?.focus()}
            style={styles.fieldRow}
          >
            <Text style={styles.fieldLabel}>Calo tiêu thụ</Text>
            <View style={styles.fieldRight}>
              <TextInput
                ref={caloriesInputRef}
                value={calories}
                onChangeText={handleCaloriesChange}
                keyboardType="numeric"
                placeholder=""
                placeholderTextColor={c.textDisabled}
                style={styles.fieldInput}
                selectionColor={c.brandSecondary}
              />
              <Text style={styles.fieldUnit}>Cal</Text>
            </View>
          </TouchableOpacity>
          <View style={styles.rowDivider} />
        </View>
          </KeyboardAwareScrollView>
        </KeyboardSafeView>

        {/* ── Modal chọn Mức độ (Bottom Sheet) ─────────────── */}
        <IntensityPickerModal
          visible={levelModalVisible}
          options={intensityOptions}
          onSelect={handleSelectIntensity}
          onClose={() => setLevelModalVisible(false)}
        />
      </View>
    </TouchableWithoutFeedback>
  );
}

function createStyles(theme: ThemeContextValue) {
  const { colors: c } = theme;
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: c.canvasBase,
    },
    header: {
      height: 52,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
    },
    backButton: {
      width: 44,
      height: 44,
      justifyContent: 'center',
      alignItems: 'flex-start',
    },
    titleContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 8,
    },
    headerTitle: {
      color: c.textPrimary,
      fontSize: 18,
      fontFamily: 'PlusJakartaSans_700Bold',
      fontWeight: '700',
      textAlign: 'center',
    },
    saveButton: {
      width: 44,
      height: 44,
      justifyContent: 'center',
      alignItems: 'flex-end',
    },
    saveText: {
      fontSize: 16,
      fontFamily: 'PlusJakartaSans_600SemiBold',
      fontWeight: '600',
    },
    saveTextActive: {
      color: c.textPrimary,
    },
    saveTextDisabled: {
      color: c.textDisabled,
    },
    headerDivider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: c.surfaceBorder,
    },
    heroWrapper: {
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 26,
      marginBottom: 34,
    },
    heroImage: {
      borderRadius: 16,
      backgroundColor: c.surfaceHigh,
    },
    formContainer: {
      paddingHorizontal: 20,
    },
    fieldRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 18,
    },
    fieldLabel: {
      color: c.textPrimary,
      fontSize: 16,
      fontFamily: 'PlusJakartaSans_400Regular',
    },
    fieldRight: {
      flexDirection: 'row',
      alignItems: 'center',
      maxWidth: '65%',
      justifyContent: 'flex-end',
    },
    fieldValueText: {
      color: c.textPrimary,
      fontSize: 16,
      fontFamily: 'PlusJakartaSans_600SemiBold',
      marginRight: 8,
    },
    fieldInput: {
      color: c.textPrimary,
      fontSize: 16,
      fontFamily: 'PlusJakartaSans_400Regular',
      textAlign: 'right',
      minWidth: 44,
      paddingVertical: 0,
      paddingHorizontal: 0,
      marginRight: 10,
    },
    fieldUnit: {
      color: c.textPrimary,
      fontSize: 16,
      fontFamily: 'PlusJakartaSans_700Bold',
      fontWeight: '700',
      minWidth: 36,
      textAlign: 'right',
    },
    rowDivider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: c.surfaceBorder,
    },
  });
}

