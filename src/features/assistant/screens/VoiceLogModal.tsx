import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { images } from '@/assets/images';
import { AppButton, AppCard, AppText, useAlert } from '@/components/common';
import {
  ChevronLeftIcon,
  CloseXIcon,
  InfoIcon,
  QuickVoiceIcon,
  RefreshCwIcon,
  SquareIcon,
  TriangleAlertIcon,
} from '@/components/icons';
import type { RootStackParamList } from '@/navigation/types';
import { useTheme } from '@/theme';
import { IS_DEMO_MODE } from '@/features/auth/localAccount';
import { useNutrition } from '@/features/nutrition/NutritionProvider';
import {
  MEAL_SLOTS,
  fromApiMealType,
  toApiMealType,
  type MealSlot,
} from '@/features/nutrition/types';
import { todayKey } from '@/features/nutrition/utils';
import { getVoiceParseErrorMessage, parseVoiceFoodApi } from '../api';
import type {
  EditableVoiceFoodItem,
  ParsedVoiceFoodItem,
  VoiceFoodCandidate,
  VoiceFoodParseResponse,
} from '../types';
import {
  VIETNAMESE_FOOD_CONTEXT_STRINGS,
  useVoiceRecognition,
} from '../hooks/useVoiceRecognition';
import { parseVoiceFoodLocally } from '../voice/localVoiceParser';
import { VoiceWaveform } from '../components/VoiceWaveform';
import {
  VoiceFoodItemCard,
  computeItemNutrition,
} from '../components/VoiceFoodItemCard';

type Props = NativeStackScreenProps<RootStackParamList, 'VoiceLogModal'>;
const VOICE_GUIDE_KEY = '@kallo/voice-log-intro-seen';

function getDefaultMealSlot(): MealSlot {
  const hour = new Date().getHours();
  if (hour < 10) return 'breakfast';
  if (hour < 14) return 'lunch';
  if (hour < 17) return 'snack';
  return 'dinner';
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function toEditableItems(items: ParsedVoiceFoodItem[]): EditableVoiceFoodItem[] {
  return items.map((item, idx) => ({
    localId: `${item.foodId ?? 'unmatched'}-${idx}-${Date.now()}`,
    rawPhrase: item.rawPhrase,
    query: item.query,
    selected: Boolean(item.foodId),
    matched: item.matched,
    foodId: item.foodId ?? null,
    foodName: item.foodName || item.query,
    defaultServingName: item.defaultServingName ?? null,
    defaultServingGrams: item.defaultServingGrams ?? null,
    grams: Math.max(1, Math.round(item.estimatedServingGrams || 100)),
    caloriesPer100g: item.caloriesPer100g ?? null,
    proteinPer100g: item.proteinPer100g ?? null,
    carbsPer100g: item.carbsPer100g ?? null,
    fatPer100g: item.fatPer100g ?? null,
    hasAllergyWarning: Boolean(item.hasAllergyWarning),
    allergicIngredients: item.allergicIngredients ?? [],
    candidates: item.candidates ?? [],
  }));
}

export function VoiceLogModal({ navigation, route }: Props) {
  const theme = useTheme();
  const isDark = theme.scheme === 'dark';
  const { colors } = theme;
  const insets = useSafeAreaInsets();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const { foods, recentServerFoods, addFoodLog, addFoodLogAsync } = useNutrition();
  const { showAlert } = useAlert();

  const heroBgHeight = Math.max(
    Math.round(screenHeight * 0.36),
    Math.round(screenWidth * (310 / 375) + insets.top)
  );
  const primaryBrand = colors.brandPrimary || '#9E64F7';

  const [introVisible, setIntroVisible] = useState(false);
  const [introSeen, setIntroSeen] = useState(false);

  const [meal, setMeal] = useState<MealSlot>(route.params?.meal ?? getDefaultMealSlot());
  const [editableTranscript, setEditableTranscript] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parsedItems, setParsedItems] = useState<EditableVoiceFoodItem[]>([]);
  const [hasParsed, setHasParsed] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const parseRequestIdRef = useRef(0);
  const routeMealRef = useRef(route.params?.meal);
  routeMealRef.current = route.params?.meal;

  const runParseTranscript = useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim();
      if (!trimmed) {
        setParseError('Bạn hãy nói hoặc nhập tên món ăn trước khi phân tích nhé.');
        return;
      }

      const requestId = ++parseRequestIdRef.current;
      setIsParsing(true);
      setParseError(null);

      try {
        let response: VoiceFoodParseResponse;
        if (IS_DEMO_MODE) {
          response = parseVoiceFoodLocally(trimmed, foods, toApiMealType(meal));
        } else {
          response = await parseVoiceFoodApi({
            transcript: trimmed,
            defaultMealType: routeMealRef.current ? toApiMealType(routeMealRef.current) : null,
          });
        }

        if (requestId !== parseRequestIdRef.current) return;

        if (!routeMealRef.current && response.inferredMealType) {
          setMeal(fromApiMealType(response.inferredMealType));
        }

        const nextItems = toEditableItems(response.items ?? []);
        setParsedItems(nextItems);
        setHasParsed(true);

        if (nextItems.length === 0) {
          setParseError(
            'Không nhận diện được tên món ăn trong câu vừa nói. Hãy thử nói rõ hơn (VD: "200g thịt bò xào rau").'
          );
        }
      } catch (err) {
        if (requestId !== parseRequestIdRef.current) return;
        setParseError(getVoiceParseErrorMessage(err));
      } finally {
        if (requestId === parseRequestIdRef.current) {
          setIsParsing(false);
        }
      }
    },
    [foods, meal]
  );

  const contextualFoodStrings = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    const add = (label?: string) => {
      const clean = label?.trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      list.push(clean);
    };
    (recentServerFoods ?? []).forEach((f) => add(f.name));
    VIETNAMESE_FOOD_CONTEXT_STRINGS.forEach(add);
    foods.forEach((f) => {
      if (list.length < 60) add(f.name);
    });
    return list;
  }, [foods, recentServerFoods]);

  const voice = useVoiceRecognition({
    lang: 'vi-VN',
    maxDurationMs: 30_000,
    contextualStrings: contextualFoodStrings,
    onInterimTranscript: (text) => {
      setEditableTranscript(text);
    },
    onFinalTranscript: (text) => {
      setEditableTranscript(text);
      void runParseTranscript(text);
    },
  });

  useEffect(() => {
    void AsyncStorage.getItem(VOICE_GUIDE_KEY)
      .then((val) => {
        if (val === 'true') {
          setIntroSeen(true);
        } else {
          setIntroVisible(true);
        }
      })
      .catch(() => undefined);
  }, []);

  const closeIntro = () => {
    setIntroSeen(true);
    setIntroVisible(false);
    void AsyncStorage.setItem(VOICE_GUIDE_KEY, 'true').catch(() => undefined);
  };

  const handleIntroBack = () => {
    if (introSeen) {
      setIntroVisible(false);
    } else {
      navigation.goBack();
    }
  };

  const handleToggleMic = () => {
    if (voice.isListening) {
      voice.stop();
      return;
    }
    setParseError(null);
    setHasParsed(false);
    setParsedItems([]);
    void voice.start();
  };

  const handleCancelRecording = () => {
    voice.abort();
    setEditableTranscript('');
  };

  const handleToggleItemSelect = useCallback((localId: string) => {
    setParsedItems((prev) =>
      prev.map((item) =>
        item.localId === localId ? { ...item, selected: !item.selected } : item
      )
    );
  }, []);

  const handleChangeItemGrams = useCallback((localId: string, nextGrams: number) => {
    setParsedItems((prev) =>
      prev.map((item) =>
        item.localId === localId ? { ...item, grams: Math.max(1, nextGrams) } : item
      )
    );
  }, []);

  const handleSelectCandidate = useCallback(
    (localId: string, candidate: VoiceFoodCandidate) => {
      setParsedItems((prev) =>
        prev.map((item) => {
          if (item.localId !== localId) return item;
          return {
            ...item,
            matched: true,
            selected: true,
            foodId: candidate.foodId,
            foodName: candidate.foodName,
            defaultServingName: candidate.defaultServingName ?? null,
            defaultServingGrams: candidate.defaultServingGrams ?? null,
            caloriesPer100g: candidate.caloriesPer100g ?? null,
            proteinPer100g: candidate.proteinPer100g ?? null,
            carbsPer100g: candidate.carbsPer100g ?? null,
            fatPer100g: candidate.fatPer100g ?? null,
            hasAllergyWarning: Boolean(candidate.hasAllergyWarning),
            allergicIngredients: candidate.allergicIngredients ?? [],
          };
        })
      );
    },
    []
  );

  const selectedLoggableItems = useMemo(
    () => parsedItems.filter((item) => item.selected && Boolean(item.foodId)),
    [parsedItems]
  );

  const totalSummary = useMemo(() => {
    return selectedLoggableItems.reduce(
      (acc, item) => {
        const n = computeItemNutrition(item);
        return {
          calories: acc.calories + n.calories,
          protein: Math.round((acc.protein + n.protein) * 10) / 10,
          carbs: Math.round((acc.carbs + n.carbs) * 10) / 10,
          fat: Math.round((acc.fat + n.fat) * 10) / 10,
        };
      },
      { calories: 0, protein: 0, carbs: 0, fat: 0 }
    );
  }, [selectedLoggableItems]);

  const handleSaveToDiary = async () => {
    if (selectedLoggableItems.length === 0 || isSaving) return;

    const targetDate = route.params?.date || todayKey();
    setIsSaving(true);
    try {
      await Promise.all(
        selectedLoggableItems.map((item) => {
          const nutrition = computeItemNutrition(item);
          const baseServing =
            item.defaultServingGrams && item.defaultServingGrams > 0
              ? item.defaultServingGrams
              : 100;
          const servingQuantity = Math.max(
            0.01,
            Math.round((item.grams / baseServing) * 100) / 100
          );
          const input = {
            date: targetDate,
            meal,
            foodId: item.foodId!,
            foodName: item.foodName,
            grams: Math.max(1, Math.round(item.grams)),
            servingName: item.defaultServingName ?? undefined,
            servingQuantity,
            source: 'VOICE' as const,
            nutritionSnapshot: {
              calories: nutrition.calories,
              protein: nutrition.protein,
              carbs: nutrition.carbs,
              fat: nutrition.fat,
            },
          };
          if (addFoodLogAsync) {
            return addFoodLogAsync(input);
          }
          addFoodLog(input);
          return Promise.resolve(undefined);
        })
      );

      const summaryNames =
        selectedLoggableItems.length === 1
          ? `${selectedLoggableItems[0].foodName} (${Math.round(selectedLoggableItems[0].grams)}g)`
          : `${selectedLoggableItems.length} món ăn`;

      showAlert({
        title: 'Ghi nhận thành công!',
        message: `Đã thêm ${summaryNames} (~${totalSummary.calories} kcal) vào nhật ký.`,
        variant: 'success',
        buttons: [{ text: 'Đóng', onPress: () => navigation.goBack() }],
      });
    } catch {
      setParseError('Không lưu được bữa ăn lúc này. Bạn thử bấm lưu lại nhé.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleManualSearch = useCallback(
    (_query: string) => {
      const targetDate = route.params?.date || todayKey();
      navigation.navigate('FoodSearch', { date: targetDate, meal });
    },
    [meal, navigation, route.params?.date]
  );

  const activeError = voice.errorMessage || parseError;
  const showResults = hasParsed && !voice.isListening && !isParsing;

  return (
    <View style={[styles.root, { backgroundColor: colors.canvasBase }]}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor="transparent"
        translucent
      />

      {/* Background Art */}
      <Image
        source={images.voiceLogBg}
        style={[
          styles.bgImage,
          {
            width: screenWidth,
            height: heroBgHeight,
            opacity: isDark ? 0.85 : 0.45,
          },
        ]}
        resizeMode="cover"
        accessible={false}
        importantForAccessibility="no"
      />

      <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity
              style={styles.headerIconButton}
              onPress={() => {
                voice.abort();
                navigation.goBack();
              }}
              accessibilityRole="button"
              accessibilityLabel="Quay lại"
            >
              <ChevronLeftIcon
                size={24}
                color={isDark ? '#FFFFFF' : colors.textPrimary}
              />
            </TouchableOpacity>

            <Text
              style={[
                styles.headerTitle,
                { color: isDark ? '#FFFFFF' : colors.textPrimary },
              ]}
            >
              Ghi món ăn bằng giọng nói
            </Text>

            <TouchableOpacity
              style={styles.headerIconButton}
              onPress={() => setIntroVisible(true)}
              accessibilityRole="button"
              accessibilityLabel="Hướng dẫn"
            >
              <InfoIcon
                size={22}
                color={isDark ? '#FFFFFF' : colors.textPrimary}
              />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.flex}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Compact Mascot when results are displayed */}
            <View style={showResults ? styles.mascotWrapCompact : styles.mascotWrap}>
              <Image
                source={images.voiceLogMascot}
                style={showResults ? styles.mascotImageCompact : styles.mascotImage}
                resizeMode="contain"
              />
            </View>

            {/* Speech Recognition & Editable Transcript Card */}
            <AppCard style={styles.displayCard}>
              {voice.isListening ? (
                <View style={styles.recordingState}>
                  <VoiceWaveform
                    active
                    volumeLevel={voice.volumeLevel}
                    color={primaryBrand}
                  />
                  <AppText variant="headlineSm" color={primaryBrand}>
                    Đang nghe bạn nói... ({formatDuration(voice.elapsedSec)})
                  </AppText>
                  <AppText
                    variant="bodyMd"
                    align="center"
                    color={editableTranscript ? colors.textPrimary : colors.textSecondary}
                  >
                    {editableTranscript
                      ? `“${editableTranscript}”`
                      : 'Ví dụ: "1 chén cơm và 100g cá hồi"'}
                  </AppText>
                  <Pressable
                    onPress={handleCancelRecording}
                    style={[
                      styles.cancelListeningBtn,
                      { borderColor: colors.surfaceBorder, backgroundColor: colors.surfaceHigh },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel="Huỷ ghi âm"
                  >
                    <CloseXIcon size={14} color={colors.textSecondary} />
                    <AppText variant="caption" color={colors.textSecondary}>
                      Huỷ
                    </AppText>
                  </Pressable>
                </View>
              ) : isParsing ? (
                <View style={styles.recordingState}>
                  <ActivityIndicator size="large" color={primaryBrand} />
                  <AppText variant="headlineSm" color={primaryBrand}>
                    Đang phân tích món ăn...
                  </AppText>
                  {editableTranscript ? (
                    <AppText variant="bodySm" color={colors.textSecondary} align="center">
                      “{editableTranscript}”
                    </AppText>
                  ) : null}
                </View>
              ) : (
                <View style={styles.transcriptEditorBlock}>
                  <AppText variant="caption" color={primaryBrand}>
                    {showResults ? 'NỘI DUNG NHẬN DIỆN (CÓ THỂ CHỈNH SỬA)' : 'NÓI HOẶC NHẬP MÓN ĂN'}
                  </AppText>
                  <TextInput
                    style={[
                      styles.transcriptInput,
                      {
                        color: colors.textPrimary,
                        backgroundColor: colors.surfaceHigh,
                        borderColor: colors.surfaceBorder,
                      },
                    ]}
                    value={editableTranscript}
                    onChangeText={setEditableTranscript}
                    placeholder='Ví dụ: "Trưa nay ăn 1 chén cơm và 200g thịt bò xào rau"'
                    placeholderTextColor={colors.textSecondary}
                    multiline
                    maxLength={500}
                    returnKeyType="done"
                    onSubmitEditing={() => void runParseTranscript(editableTranscript)}
                    accessibilityLabel="Nội dung món ăn bằng giọng nói"
                  />
                  {editableTranscript.trim().length > 0 ? (
                    <View style={styles.reparseRow}>
                      <Pressable
                        onPress={() => void runParseTranscript(editableTranscript)}
                        style={[
                          styles.reparseBtn,
                          { backgroundColor: colors.surfaceHigh, borderColor: primaryBrand },
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel="Phân tích món ăn"
                      >
                        <RefreshCwIcon size={14} color={primaryBrand} />
                        <AppText variant="labelMd" color={primaryBrand}>
                          {showResults ? 'Phân tích lại' : 'Phân tích ngay'}
                        </AppText>
                      </Pressable>
                    </View>
                  ) : (
                    <AppText variant="caption" color={colors.textSecondary}>
                      Nhấn nút micro bên dưới để nói, hoặc nhập nhanh khi ở nơi ồn.
                    </AppText>
                  )}
                </View>
              )}

              {/* Error / Permission Banner */}
              {activeError ? (
                <View
                  style={[
                    styles.errorBanner,
                    {
                      backgroundColor: `${colors.statusWarning}22`,
                      borderColor: colors.statusWarning,
                    },
                  ]}
                  accessibilityRole="alert"
                >
                  <TriangleAlertIcon size={16} color={colors.statusWarning} />
                  <View style={styles.errorCopy}>
                    <AppText variant="caption" color={colors.textPrimary}>
                      {activeError}
                    </AppText>
                    {voice.canOpenSettings ? (
                      <Pressable onPress={voice.openAppSettings} accessibilityRole="button">
                        <AppText variant="labelMd" color={primaryBrand}>
                          Mở Cài đặt cấp quyền Micro
                        </AppText>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              ) : null}
            </AppCard>

            {/* Meal Selector & Parsed Food List */}
            {showResults && parsedItems.length > 0 ? (
              <View style={styles.resultsSection}>
                {/* Meal Slot Selector */}
                <View style={styles.mealSlotSection}>
                  <AppText variant="labelMd" color={colors.textSecondary}>
                    Lưu vào bữa ăn
                  </AppText>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.mealSlotRow}
                  >
                    {MEAL_SLOTS.map((slot) => {
                      const active = slot.key === meal;
                      return (
                        <Pressable
                          key={slot.key}
                          onPress={() => setMeal(slot.key)}
                          style={[
                            styles.mealChip,
                            {
                              backgroundColor: active ? primaryBrand : colors.surfaceMid,
                              borderColor: active ? primaryBrand : colors.surfaceBorder,
                            },
                          ]}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                        >
                          <AppText
                            variant="labelMd"
                            color={active ? colors.onBrand : colors.textPrimary}
                          >
                            {slot.label}
                          </AppText>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </View>

                {/* Food Cards */}
                <View style={styles.itemsList}>
                  {parsedItems.map((item) => (
                    <VoiceFoodItemCard
                      key={item.localId}
                      item={item}
                      onToggleSelect={handleToggleItemSelect}
                      onChangeGrams={handleChangeItemGrams}
                      onSelectCandidate={handleSelectCandidate}
                      onManualSearch={handleManualSearch}
                    />
                  ))}
                </View>

                {/* Total Summary & Save CTA */}
                {selectedLoggableItems.length > 0 ? (
                  <View style={styles.saveBlock}>
                    <View
                      style={[
                        styles.totalBar,
                        {
                          backgroundColor: colors.surfaceMid,
                          borderColor: colors.surfaceBorder,
                        },
                      ]}
                    >
                      <AppText variant="bodySm" color={colors.textSecondary}>
                        Tổng ({selectedLoggableItems.length} món)
                      </AppText>
                      <AppText variant="headlineSm" color={primaryBrand}>
                        ~{totalSummary.calories} kcal
                      </AppText>
                    </View>
                    <AppButton
                      label={
                        isSaving
                          ? 'Đang lưu...'
                          : `Lưu ${selectedLoggableItems.length} món vào nhật ký`
                      }
                      variant="primary"
                      disabled={isSaving}
                      onPress={() => void handleSaveToDiary()}
                    />
                  </View>
                ) : null}
              </View>
            ) : null}
          </ScrollView>

          {/* Bottom Microphone Action Dock */}
          <View style={styles.micActionWrap}>
            <TouchableOpacity
              style={[
                styles.micButton,
                {
                  backgroundColor: voice.isListening
                    ? colors.calorieIn
                    : primaryBrand,
                },
              ]}
              onPress={handleToggleMic}
              disabled={voice.isRequestingPermission || isParsing || isSaving}
              accessibilityRole="button"
              accessibilityLabel={voice.isListening ? 'Dừng ghi âm' : 'Bắt đầu ghi âm'}
            >
              {voice.isRequestingPermission ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : voice.isListening ? (
                <SquareIcon size={26} color="#FFFFFF" strokeWidth={2.4} />
              ) : (
                <QuickVoiceIcon size={32} color="#FFFFFF" />
              )}
            </TouchableOpacity>
            <AppText variant="caption" color={colors.textSecondary}>
              {voice.isListening
                ? 'Nhấn để dừng và phân tích'
                : showResults
                ? 'Nhấn micro để nói lại'
                : 'Nhấn micro để nói'}
            </AppText>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>

      {/* ── First-time Intro Screen Modal (Theme Adaptive) ─────────────── */}
      <Modal
        visible={introVisible}
        transparent={false}
        animationType="slide"
        onRequestClose={handleIntroBack}
      >
        <View
          style={[
            styles.introContainer,
            {
              backgroundColor: isDark ? '#110D1D' : colors.canvasBase,
            },
          ]}
        >
          <StatusBar
            barStyle={isDark ? 'light-content' : 'dark-content'}
            backgroundColor={isDark ? '#110D1D' : colors.canvasBase}
          />

          <SafeAreaView style={styles.introSafe} edges={['top']}>
            {/* Header: < Back */}
            <View style={styles.introHeader}>
              <TouchableOpacity
                style={styles.headerIconButton}
                onPress={handleIntroBack}
                accessibilityLabel="Quay lại"
              >
                <ChevronLeftIcon
                  size={24}
                  color={isDark ? '#FFFFFF' : colors.textPrimary}
                />
              </TouchableOpacity>
            </View>

            {/* Mascot Artwork */}
            <View
              style={[
                styles.introMascotGraphicWrap,
                {
                  backgroundColor: isDark ? '#1C162E' : '#EDE8F8',
                  borderColor: isDark ? '#2D2348' : '#DDD5F3',
                  borderWidth: 1,
                },
              ]}
            >
              <Image
                source={images.voiceLogMascot}
                style={styles.introMascotImage}
                resizeMode="contain"
              />
            </View>

            {/* Title & Description */}
            <View style={styles.introTextSection}>
              <Text
                style={[
                  styles.introTitle,
                  {
                    color: isDark ? '#FFFFFF' : colors.textPrimary,
                  },
                ]}
              >
                Ghi món ăn bằng giọng nói
              </Text>
              <Text
                style={[
                  styles.introSubtitle,
                  {
                    color: isDark ? '#C4BED7' : colors.textSecondary,
                  },
                ]}
              >
                {'Nhấn nút mic và đọc rõ ràng tên món và\nkhối lượng nếu cần để Kallo tìm cho bạn\nnhé'}
              </Text>
            </View>

            {/* Example Quotes with Purple Badges */}
            <View style={styles.quotesSection}>
              <View style={styles.quoteRow}>
                <Text
                  style={[
                    styles.quoteText,
                    { color: isDark ? '#FFFFFF' : colors.textPrimary },
                  ]}
                >
                  “
                </Text>
                <View
                  style={[
                    styles.gramBadge,
                    { backgroundColor: isDark ? '#8B5CF6' : primaryBrand },
                  ]}
                >
                  <Text style={styles.gramBadgeText}>200g</Text>
                </View>
                <Text
                  style={[
                    styles.quoteText,
                    { color: isDark ? '#FFFFFF' : colors.textPrimary },
                  ]}
                >
                  thịt bò xào rau”,
                </Text>
              </View>

              <View style={styles.quoteRow}>
                <Text
                  style={[
                    styles.quoteText,
                    { color: isDark ? '#FFFFFF' : colors.textPrimary },
                  ]}
                >
                  “1 chén cơm và
                </Text>
                <View
                  style={[
                    styles.gramBadge,
                    { backgroundColor: isDark ? '#8B5CF6' : primaryBrand },
                  ]}
                >
                  <Text style={styles.gramBadgeText}>100g</Text>
                </View>
                <Text
                  style={[
                    styles.quoteText,
                    { color: isDark ? '#FFFFFF' : colors.textPrimary },
                  ]}
                >
                  cá hồi”
                </Text>
              </View>
            </View>

            {/* Bottom CTA Button: Sử dụng ngay */}
            <View
              style={[
                styles.introCtaWrapper,
                { paddingBottom: Math.max(insets.bottom, 16) + 12 },
              ]}
            >
              <TouchableOpacity
                style={[
                  styles.introCtaBtn,
                  {
                    backgroundColor: primaryBrand,
                    shadowColor: primaryBrand,
                  },
                ]}
                activeOpacity={0.85}
                onPress={closeIntro}
                accessibilityLabel="Sử dụng ngay"
              >
                <Text style={styles.introCtaBtnText}>Sử dụng ngay</Text>
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  safe: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  bgImage: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 48,
    paddingHorizontal: 16,
  },
  headerIconButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 20,
    gap: 14,
  },
  mascotWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  mascotWrapCompact: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 0,
  },
  mascotImage: {
    width: 140,
    height: 140,
  },
  mascotImageCompact: {
    width: 72,
    height: 72,
  },
  displayCard: {
    padding: 16,
    borderRadius: 20,
    gap: 12,
  },
  recordingState: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
  },
  cancelListeningBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    marginTop: 2,
  },
  transcriptEditorBlock: {
    gap: 8,
  },
  transcriptInput: {
    minHeight: 68,
    maxHeight: 120,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    textAlignVertical: 'top',
  },
  reparseRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  reparseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  errorCopy: {
    flex: 1,
    gap: 4,
  },
  resultsSection: {
    gap: 14,
  },
  mealSlotSection: {
    gap: 8,
  },
  mealSlotRow: {
    gap: 8,
  },
  mealChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  itemsList: {
    gap: 10,
  },
  saveBlock: {
    gap: 10,
  },
  totalBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  micActionWrap: {
    alignItems: 'center',
    paddingTop: 8,
    paddingBottom: 14,
    gap: 6,
  },
  micButton: {
    width: 74,
    height: 74,
    borderRadius: 37,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
  },

  // ── First-time Intro Screen Styles ────────────────────────────────────────
  introContainer: {
    flex: 1,
  },
  introSafe: {
    flex: 1,
    justifyContent: 'space-between',
  },
  introHeader: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  introMascotGraphicWrap: {
    width: 280,
    height: 240,
    alignSelf: 'center',
    overflow: 'hidden',
    borderRadius: 20,
    marginTop: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  introMascotImage: {
    width: 190,
    height: 190,
  },
  introTextSection: {
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  introTitle: {
    fontSize: 24,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 14,
    letterSpacing: -0.2,
  },
  introSubtitle: {
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 23,
    marginTop: 12,
    paddingHorizontal: 16,
  },
  quotesSection: {
    alignItems: 'center',
    gap: 12,
    marginTop: 20,
    marginBottom: 10,
  },
  quoteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  quoteText: {
    fontSize: 16.5,
    fontWeight: '700',
    letterSpacing: 0.1,
  },
  gramBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  gramBadgeText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '700',
  },
  introCtaWrapper: {
    paddingHorizontal: 24,
    marginTop: 10,
  },
  introCtaBtn: {
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 4,
  },
  introCtaBtnText: {
    color: '#FFFFFF',
    fontSize: 16.5,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
});
