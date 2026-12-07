import React, { useEffect, useMemo, useState } from 'react';
import {
  Image,
  SafeAreaView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { images } from '@/assets/images';
import { AppText, KeyboardAwareScrollView, KeyboardSafeView } from '@/components/common';
import { CheckIcon, ChevronLeftIcon, PlusIcon } from '@/components/icons';
import { useTheme } from '@/theme';
import { AnimatedCard } from '../components';
import { useHealthProfileDraft } from '../hooks/useHealthProfileDraft';
import { STANDARD_ALLERGENS } from '../types';
import { getIngredientsApi } from '@/features/nutrition/foodApi';
import type { IngredientResponse } from '@/features/nutrition/foodTypes';

interface DietAndAllergiesSelectionScreenProps {
  navigation?: any;
  onNext?: () => void;
  onBack?: () => void;
  hideHeader?: boolean;
}

export function DietAndAllergiesSelectionScreen({
  navigation,
  onNext,
  onBack,
  hideHeader = false,
}: DietAndAllergiesSelectionScreenProps) {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const isDark = theme.scheme === 'dark';
  const { draft, updateDraft } = useHealthProfileDraft();

  const [backendAllergens, setBackendAllergens] = useState<IngredientResponse[]>([]);

  useEffect(() => {
    let active = true;
    getIngredientsApi({ allergenOnly: true })
      .then((data) => {
        if (active && Array.isArray(data) && data.length > 0) {
          setBackendAllergens(data);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const allergenList = useMemo(
    () =>
      backendAllergens.length > 0
        ? backendAllergens.map((item) => ({
            id: item.id,
            name: item.name,
          }))
        : STANDARD_ALLERGENS.map((item) => ({
            id: item.id,
            name: item.nameVi,
          })),
    [backendAllergens]
  );

  const [selectedAllergyIds, setSelectedAllergyIds] = useState<string[]>(() => {
    if (draft.allergyIngredientIds && draft.allergyIngredientIds.length > 0) {
      return draft.allergyIngredientIds;
    }
    const matched: string[] = [];
    (draft.allergies || []).forEach((name) => {
      const found = STANDARD_ALLERGENS.find(
        (a) =>
          a.nameVi.toLowerCase() === name.toLowerCase() ||
          a.name.toLowerCase() === name.toLowerCase()
      );
      if (found && !matched.includes(found.id)) {
        matched.push(found.id);
      }
    });
    return matched;
  });

  const syncAllergiesToDraft = (nextIds: string[]) => {
    const names = nextIds
      .map((id) => allergenList.find((item) => item.id === id)?.name)
      .filter((name): name is string => Boolean(name));
    updateDraft('allergyIngredientIds', nextIds);
    updateDraft('allergies', names);
  };

  const handleToggleAllergyId = (id: string) => {
    setSelectedAllergyIds((prev) => {
      const next = prev.includes(id)
        ? prev.filter((item) => item !== id)
        : [...prev, id];
      syncAllergiesToDraft(next);
      return next;
    });
  };

  const handleNext = () => {
    syncAllergiesToDraft(selectedAllergyIds);

    if (onNext) {
      onNext();
    } else if (navigation?.navigate) {
      navigation.navigate('HealthConditionsSelection');
    }
  };

  const handleBack = () => {
    if (onBack) {
      onBack();
    } else if (navigation?.canGoBack?.() && navigation.canGoBack()) {
      navigation.goBack();
    }
  };

  const content = (
    <KeyboardSafeView style={{ flex: 1 }}>
      <KeyboardAwareScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* ── Avatar & Speech Bubble Row ─────────────────────────── */}
        <View style={styles.bubbleRow}>
          <View
            style={[
              styles.avatarWrap,
              {
                backgroundColor: isDark ? '#302657' : '#EDE5FF',
                borderColor: isDark ? '#9D6CFA' : '#D4C7F8',
              },
            ]}
          >
            <Image
              source={images.mascotAvatar}
              style={styles.avatarImage}
              resizeMode="cover"
              accessibilityLabel="Mascot Kallo"
            />
          </View>
          <View
            style={[
              styles.bubble,
              {
                backgroundColor: '#FFFFFF',
                borderColor: isDark ? '#382D61' : theme.colors.surfaceBorder,
                borderWidth: 1,
              },
            ]}
          >
            <View
              style={[
                styles.bubbleTail,
                {
                  borderRightColor: '#FFFFFF',
                },
              ]}
            />
            <AppText
              style={[
                styles.bubbleText,
                { color: '#111827' },
              ]}
            >
              Bạn có dị ứng thực phẩm nào không?
            </AppText>
          </View>
        </View>

        {/* ── Dị ứng thực phẩm (từ danh mục hệ thống DB) ──────────── */}
        <View style={styles.section}>
          <AppText
            style={[
              styles.sectionTitle,
              { color: isDark ? '#FFFFFF' : theme.colors.textPrimary },
            ]}
          >
            Dị ứng thực phẩm
          </AppText>
          <AppText
            style={[
              styles.sectionSubtitle,
              { color: isDark ? '#CBD5E1' : theme.colors.textSecondary },
            ]}
          >
            Kallo sẽ tự động gắn cờ cảnh báo trong thực đơn nếu có món chứa các thành phần này
          </AppText>

          <View style={styles.pillsContainer}>
            {allergenList.map((allergen) => {
              const isSelected = selectedAllergyIds.includes(allergen.id);
              return (
                <AnimatedCard
                  key={allergen.id}
                  selected={isSelected}
                  onPress={() => handleToggleAllergyId(allergen.id)}
                  style={styles.allergyPill}
                  selectedBorderColor={theme.colors.brandPrimary}
                  selectedBgColor={theme.colors.brandPrimary}
                  unselectedBorderColor={isDark ? '#382C63' : theme.colors.surfaceBorder}
                  unselectedBgColor={isDark ? '#1F173B' : theme.colors.surfaceMid}
                  activeScale={0.93}
                  accessibilityRole="checkbox"
                  accessibilityLabel={allergen.name}
                >
                  <View style={styles.allergyPillInner}>
                    {isSelected ? (
                      <CheckIcon size={13} color="#FFFFFF" strokeWidth={2.4} />
                    ) : (
                      <PlusIcon
                        size={12}
                        color={isDark ? '#CBD5E1' : theme.colors.textSecondary}
                        strokeWidth={2.4}
                      />
                    )}
                    <AppText
                      style={[
                        styles.allergyPillText,
                        {
                          color: isSelected
                            ? '#FFFFFF'
                            : isDark
                              ? '#CBD5E1'
                              : theme.colors.textSecondary,
                        },
                      ]}
                    >
                      {allergen.name}
                    </AppText>
                  </View>
                </AnimatedCard>
              );
            })}
          </View>
        </View>

        {/* ── Bottom Action Button ───────────────────────────────── */}
        <View style={[styles.bottomArea, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <TouchableOpacity
            style={[
              styles.actionButton,
              {
                backgroundColor: theme.colors.brandAction,
                shadowColor: theme.colors.brandPrimary,
              },
            ]}
            onPress={handleNext}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Tiếp tục"
          >
            <AppText style={styles.buttonText}>Tiếp tục</AppText>
          </TouchableOpacity>
        </View>
      </KeyboardAwareScrollView>
    </KeyboardSafeView>
  );

  if (hideHeader) {
    return <View style={styles.innerContainer}>{content}</View>;
  }

  return (
    <SafeAreaView
      style={[
        styles.container,
        {
          paddingTop: insets.top,
          backgroundColor: isDark ? '#120E29' : theme.colors.canvasBase,
        },
      ]}
    >
      {/* ── Top Bar ────────────────────────────────────────────── */}
      <View style={styles.topBar}>
        <TouchableOpacity
          onPress={handleBack}
          style={styles.backButton}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
        >
          <ChevronLeftIcon
            size={26}
            color={isDark ? '#FFFFFF' : theme.colors.textPrimary}
          />
        </TouchableOpacity>
      </View>

      {/* ── Progress Bar: 92% ────────────────────────────────── */}
      <View
        style={[
          styles.progressTrack,
          {
            backgroundColor: isDark ? '#261F45' : theme.colors.surfaceBorder,
          },
        ]}
      >
        <View
          style={[
            styles.progressFill,
            {
              backgroundColor: theme.colors.brandPrimary,
              width: '92%',
            },
          ]}
        />
      </View>

      {content}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#120E29',
  },
  innerContainer: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    height: 48,
  },
  backButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressTrack: {
    height: 6,
    backgroundColor: '#261F45',
    marginHorizontal: 20,
    borderRadius: 3,
    overflow: 'hidden',
    marginTop: 4,
    marginBottom: 20,
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#9D6CFA',
    borderRadius: 3,
  },
  scrollContent: {
    paddingBottom: 24,
  },
  bubbleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginBottom: 20,
  },
  avatarWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#302657',
    borderWidth: 2,
    borderColor: '#9D6CFA',
    overflow: 'hidden',
    marginRight: 12,
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  bubble: {
    flex: 1,
    backgroundColor: '#241B42',
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 18,
    position: 'relative',
    borderWidth: 1,
    borderColor: '#382D61',
  },
  bubbleTail: {
    position: 'absolute',
    left: -8,
    top: 18,
    width: 0,
    height: 0,
    borderTopWidth: 6,
    borderBottomWidth: 6,
    borderRightWidth: 8,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    borderRightColor: '#241B42',
  },
  bubbleText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
    lineHeight: 22,
  },
  section: {
    paddingHorizontal: 20,
    marginBottom: 26,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  sectionSubtitle: {
    fontSize: 13,
    color: '#CBD5E1',
    lineHeight: 18,
    marginBottom: 14,
  },
  dietList: {
    gap: 12,
  },
  dietCard: {
    padding: 16,
  },
  dietInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dietTextWrap: {
    flex: 1,
    marginRight: 12,
  },
  dietLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: '#E2E8F0',
    marginBottom: 3,
  },
  dietLabelSelected: {
    color: '#E9D5FF',
  },
  dietDesc: {
    fontSize: 12.5,
    color: '#A098BD',
    lineHeight: 17,
  },
  pillsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 14,
  },
  allergyPill: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
  },
  allergyPillInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  allergyPillText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#CBD5E1',
  },
  allergyPillTextSelected: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  customInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E173C',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#34285D',
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  customTextInput: {
    flex: 1,
    height: 42,
    color: '#FFFFFF',
    fontSize: 14,
  },
  addCustomBtn: {
    backgroundColor: '#9D6CFA',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 10,
  },
  addCustomBtnDisabled: {
    backgroundColor: '#3D3163',
  },
  addCustomBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  customPillsList: {
    marginTop: 12,
  },
  customPillsLabel: {
    fontSize: 12,
    color: '#94A3B8',
    marginBottom: 6,
  },
  customAddedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#7C3AED',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#A78BFA',
  },
  customAddedPillText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  bottomArea: {
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  actionButton: {
    backgroundColor: '#9D6CFA',
    borderRadius: 30,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#9D6CFA',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 4,
  },
  buttonText: {
    fontSize: 17,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
