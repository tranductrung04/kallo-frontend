import React from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { AppText } from '@/components/common';
import {
  MinusIcon,
  PlusIcon,
  SearchIcon,
  SquareCheckIcon,
  SquareIcon,
  TriangleAlertIcon,
} from '@/components/icons';
import { useTheme } from '@/theme';
import type { EditableVoiceFoodItem, VoiceFoodCandidate } from '../types';

type VoiceFoodItemCardProps = {
  item: EditableVoiceFoodItem;
  onToggleSelect: (localId: string) => void;
  onChangeGrams: (localId: string, nextGrams: number) => void;
  onSelectCandidate: (localId: string, candidate: VoiceFoodCandidate) => void;
  onManualSearch: (query: string) => void;
};

export function computeItemNutrition(item: EditableVoiceFoodItem) {
  const ratio = Math.max(0, item.grams) / 100;
  return {
    calories: Math.round((item.caloriesPer100g ?? 0) * ratio),
    protein: Math.round((item.proteinPer100g ?? 0) * ratio * 10) / 10,
    carbs: Math.round((item.carbsPer100g ?? 0) * ratio * 10) / 10,
    fat: Math.round((item.fatPer100g ?? 0) * ratio * 10) / 10,
  };
}

export function VoiceFoodItemCard({
  item,
  onToggleSelect,
  onChangeGrams,
  onSelectCandidate,
  onManualSearch,
}: VoiceFoodItemCardProps) {
  const { colors } = useTheme();
  const macros = computeItemNutrition(item);
  const canLog = Boolean(item.foodId);

  const handleGramsText = (raw: string) => {
    const cleaned = raw.replace(/[^0-9]/g, '');
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed) && parsed > 0) {
      onChangeGrams(item.localId, Math.min(5000, parsed));
    }
  };

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.surfaceMid,
          borderColor:
            item.hasAllergyWarning && item.selected
              ? colors.statusDanger
              : item.selected && canLog
              ? colors.brandPrimary
              : colors.surfaceBorder,
          opacity: item.selected || !canLog ? 1 : 0.65,
        },
      ]}
    >
      {/* Top row: checkbox + name + calories */}
      <View style={styles.headerRow}>
        <Pressable
          onPress={() => canLog && onToggleSelect(item.localId)}
          disabled={!canLog}
          style={styles.checkboxHit}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: item.selected && canLog, disabled: !canLog }}
          accessibilityLabel={`Chọn món ${item.foodName}`}
        >
          {item.selected && canLog ? (
            <SquareCheckIcon size={22} color={colors.brandPrimary} />
          ) : (
            <SquareIcon size={22} color={canLog ? colors.textSecondary : colors.textDisabled} />
          )}
        </Pressable>

        <View style={styles.titleBlock}>
          <AppText variant="headlineSm" numberOfLines={2}>
            {item.foodName}
          </AppText>
          <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
            Nghe được: “{item.rawPhrase}”
          </AppText>
        </View>

        {canLog ? (
          <View style={styles.kcalBadge}>
            <AppText variant="labelLg" color={colors.brandPrimary}>
              {macros.calories}
            </AppText>
            <AppText variant="caption" color={colors.textSecondary}>
              kcal
            </AppText>
          </View>
        ) : null}
      </View>

      {/* Allergy Warning Banner */}
      {item.hasAllergyWarning && item.allergicIngredients.length > 0 ? (
        <View
          style={[
            styles.allergyBanner,
            {
              backgroundColor: `${colors.statusDanger}22`,
              borderColor: colors.statusDanger,
            },
          ]}
        >
          <TriangleAlertIcon size={16} color={colors.statusDanger} />
          <AppText variant="caption" color={colors.textPrimary} style={styles.allergyText}>
            Cảnh báo dị ứng: chứa{' '}
            {item.allergicIngredients.map((a) => a.name).join(', ')}
          </AppText>
        </View>
      ) : null}

      {canLog ? (
        <>
          {/* Portion stepper + macros */}
          <View style={[styles.portionRow, { borderColor: colors.surfaceBorder }]}>
            <View style={styles.stepper}>
              <Pressable
                onPress={() => onChangeGrams(item.localId, Math.max(10, Math.round(item.grams - 50)))}
                style={[styles.stepBtn, { backgroundColor: colors.surfaceHigh, borderColor: colors.surfaceBorder }]}
                accessibilityRole="button"
                accessibilityLabel="Giảm 50 gam"
              >
                <MinusIcon size={16} color={colors.textPrimary} />
              </Pressable>

              <View style={[styles.gramInputWrap, { backgroundColor: colors.surfaceHigh, borderColor: colors.surfaceBorder }]}>
                <TextInput
                  style={[styles.gramInput, { color: colors.textPrimary }]}
                  value={String(Math.round(item.grams))}
                  onChangeText={handleGramsText}
                  keyboardType="numeric"
                  maxLength={4}
                  selectTextOnFocus
                  accessibilityLabel={`Khối lượng ${item.foodName} tính bằng gam`}
                />
                <AppText variant="caption" color={colors.textSecondary}>
                  g
                </AppText>
              </View>

              <Pressable
                onPress={() => onChangeGrams(item.localId, Math.min(5000, Math.round(item.grams + 50)))}
                style={[styles.stepBtn, { backgroundColor: colors.surfaceHigh, borderColor: colors.surfaceBorder }]}
                accessibilityRole="button"
                accessibilityLabel="Tăng 50 gam"
              >
                <PlusIcon size={16} color={colors.textPrimary} />
              </Pressable>
            </View>

            <View style={styles.macroRow}>
              <AppText variant="caption" color={colors.macroProtein}>
                P {macros.protein}g
              </AppText>
              <AppText variant="caption" color={colors.macroCarbs}>
                C {macros.carbs}g
              </AppText>
              <AppText variant="caption" color={colors.macroFats}>
                F {macros.fat}g
              </AppText>
            </View>
          </View>

          {/* Alternative candidates selector */}
          {item.candidates.length > 1 ? (
            <View style={styles.candidatesBlock}>
              <AppText variant="caption" color={colors.textSecondary}>
                Đổi món gần đúng:
              </AppText>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.candidatesList}
              >
                {item.candidates.map((cand) => {
                  const active = cand.foodId === item.foodId;
                  return (
                    <Pressable
                      key={cand.foodId}
                      onPress={() => onSelectCandidate(item.localId, cand)}
                      style={[
                        styles.candidateChip,
                        {
                          backgroundColor: active ? colors.brandPrimary : colors.surfaceHigh,
                          borderColor: active ? colors.brandPrimary : colors.surfaceBorder,
                        },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`Chọn ${cand.foodName}`}
                    >
                      <AppText
                        variant="caption"
                        color={active ? colors.onBrand : colors.textPrimary}
                      >
                        {cand.foodName}
                      </AppText>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}
        </>
      ) : (
        /* Unmatched item fallback */
        <View style={[styles.unmatchedRow, { borderColor: colors.surfaceBorder }]}>
          <AppText variant="caption" color={colors.textSecondary} style={styles.unmatchedCopy}>
            Chưa khớp món trong từ điển Kallo ({Math.round(item.grams)}g)
          </AppText>
          <Pressable
            onPress={() => onManualSearch(item.query)}
            style={[
              styles.searchFallbackBtn,
              { backgroundColor: colors.surfaceHigh, borderColor: colors.brandPrimary },
            ]}
            accessibilityRole="button"
            accessibilityLabel={`Tìm thủ công ${item.query}`}
          >
            <SearchIcon size={14} color={colors.brandPrimary} />
            <AppText variant="labelMd" color={colors.brandPrimary}>
              Tìm thủ công
            </AppText>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  checkboxHit: {
    paddingTop: 2,
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleBlock: {
    flex: 1,
    gap: 2,
  },
  kcalBadge: {
    alignItems: 'flex-end',
  },
  allergyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  allergyText: {
    flex: 1,
  },
  portionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    borderTopWidth: 1,
    gap: 8,
    flexWrap: 'wrap',
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stepBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gramInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    height: 34,
    minWidth: 74,
    gap: 4,
  },
  gramInput: {
    fontSize: 14,
    fontWeight: '600',
    minWidth: 36,
    textAlign: 'right',
    paddingVertical: 0,
  },
  macroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  candidatesBlock: {
    gap: 6,
  },
  candidatesList: {
    gap: 6,
    paddingRight: 8,
  },
  candidateChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
  },
  unmatchedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    borderTopWidth: 1,
    gap: 8,
  },
  unmatchedCopy: {
    flex: 1,
  },
  searchFallbackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 14,
    borderWidth: 1,
  },
});
