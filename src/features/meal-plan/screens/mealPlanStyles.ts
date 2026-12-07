import { useMemo } from 'react';
import { StyleSheet } from 'react-native';
import { useTheme, type ColorScheme, type ThemeContextValue } from '@/theme';
import type { MealPlanStatus } from '../types';

export function getMacroSoftBg(
  macro: 'protein' | 'carbs' | 'fat',
  scheme: ColorScheme
): string {
  switch (macro) {
    case 'protein':
      return scheme === 'dark' ? 'rgba(255, 107, 107, 0.16)' : 'rgba(239, 68, 68, 0.12)';
    case 'carbs':
      return scheme === 'dark' ? 'rgba(59, 130, 246, 0.16)' : 'rgba(37, 99, 235, 0.12)';
    case 'fat':
      return scheme === 'dark' ? 'rgba(251, 191, 36, 0.18)' : 'rgba(217, 119, 6, 0.14)';
  }
}

export function getStatusSoftBg(
  kind: 'success' | 'warning' | 'danger',
  scheme: ColorScheme
): string {
  switch (kind) {
    case 'success':
      return scheme === 'dark' ? 'rgba(34, 197, 94, 0.16)' : 'rgba(22, 163, 74, 0.12)';
    case 'warning':
      return scheme === 'dark' ? 'rgba(251, 146, 60, 0.16)' : 'rgba(194, 65, 12, 0.12)';
    case 'danger':
      return scheme === 'dark' ? 'rgba(255, 90, 95, 0.16)' : 'rgba(217, 45, 32, 0.12)';
  }
}

export function getPlanStatusMeta(
  status: MealPlanStatus | undefined,
  theme: ThemeContextValue
): { label: string; color: string; bgColor: string } {
  const { colors: c, scheme } = theme;
  switch (status) {
    case 'APPLIED':
      return {
        label: 'Đã áp dụng',
        color: c.quickScanner,
        bgColor: getStatusSoftBg('success', scheme),
      };
    case 'SAVED':
      return {
        label: 'Đã lưu',
        color: c.brandPrimary,
        bgColor: c.brandSoftTint,
      };
    case 'DRAFT':
    default:
      return {
        label: 'Bản nháp',
        color: c.textSecondary,
        bgColor: c.surfaceHigh,
      };
  }
}

export function createMealPlanStyles(theme: ThemeContextValue) {
  const { colors: c, spacing: s, radii: r, shadows: sh } = theme;

  return StyleSheet.create({
    // ── Screen Shell & Scroll Containers ──────────────────────────────────────
    safe: {
      flex: 1,
      backgroundColor: c.canvasBase,
    },
    flex: {
      flex: 1,
    },
    scrollContent: {
      paddingHorizontal: s.margin,
      paddingTop: s.md,
      paddingBottom: 40,
      gap: s.md,
    },

    // ── Shared Stack Header (MealPlanHeader) ──────────────────────────────────
    stackHeader: {
      backgroundColor: c.canvasBase,
      borderBottomWidth: 1,
      borderBottomColor: c.surfaceBorder,
    },
    stackHeaderRow: {
      minHeight: 48,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: s.md,
      paddingVertical: 10,
      gap: s.sm,
    },
    headerBackBtn: {
      width: 36,
      height: 36,
      borderRadius: r.full,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerTitle: {
      fontFamily: 'PlusJakartaSans_700Bold',
      fontSize: 18,
      lineHeight: 24,
      fontWeight: '700',
      letterSpacing: -0.2,
    },
    headerTitleCentered: {
      flex: 1,
      textAlign: 'center',
    },
    headerTitleWrap: {
      flex: 1,
      gap: 2,
    },
    headerSpacer: {
      width: 36,
    },

    // ── Overview Top Header & Segmented Tabs ──────────────────────────────────
    overviewHeader: {
      backgroundColor: c.canvasBase,
      borderBottomWidth: 1,
      borderBottomColor: c.surfaceBorder,
    },
    tabBarRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: s.margin,
      paddingTop: 2,
      paddingBottom: 12,
    },
    pillTab: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: r.full,
      borderWidth: 1,
    },
    pillTabActive: {
      backgroundColor: c.brandAction,
      borderColor: c.brandAction,
    },
    pillTabInactive: {
      backgroundColor: c.surfaceHigh,
      borderColor: c.surfaceBorder,
    },
    pillTabText: {
      fontSize: 13,
      lineHeight: 18,
      fontFamily: 'PlusJakartaSans_600SemiBold',
      fontWeight: '600',
    },
    pillTabTextActive: {
      fontFamily: 'PlusJakartaSans_700Bold',
      fontWeight: '700',
    },

    // ── Cards, Nested Wells & Sections ────────────────────────────────────────
    cardStack: {
      gap: 14,
    },
    nestedWell: {
      backgroundColor: c.surfaceHigh,
      borderWidth: 1,
      borderColor: c.surfaceBorder,
      borderRadius: r.md,
      padding: 12,
      gap: 8,
    },
    sectionHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginTop: s.xs,
    },
    dividerRow: {
      borderTopWidth: 1,
      borderBottomWidth: 1,
      borderColor: c.surfaceBorder,
    },
    tabularNum: {
      fontVariant: ['tabular-nums'],
    },

    // ── Badges, Macro Pills & Chips ───────────────────────────────────────────
    statusBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      alignSelf: 'flex-start',
    },
    macroPillsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 14,
    },
    macroPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingVertical: 2,
    },
    chipsWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderRadius: r.full,
      borderWidth: 1.5,
      borderColor: c.surfaceBorder,
      backgroundColor: 'transparent',
    },
    chipSelected: {
      borderColor: c.brandPrimary,
    },
    chipDangerSelected: {
      borderColor: c.statusDanger,
    },

    // ── Saved Plan List Card ──────────────────────────────────────────────────
    savedCard: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
    },
    savedCardContent: {
      flex: 1,
      gap: 4,
    },
    savedCardActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    compactPillButton: {
      minHeight: 36,
      paddingVertical: 8,
      paddingHorizontal: 14,
    },

    // ── Overview: Empty State & Active Plan ───────────────────────────────────
    emptyContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 24,
      paddingBottom: 60,
      gap: 12,
    },
    emptyIllustration: {
      width: 170,
      height: 140,
      marginBottom: s.xs,
    },
    emptySubtitle: {
      maxWidth: 320,
      paddingHorizontal: s.sm,
    },
    emptyCtaButton: {
      minWidth: 260,
      marginTop: s.md,
    },
    activePlanHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: 8,
    },
    metricsGrid: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      paddingVertical: 12,
      borderTopWidth: 1,
      borderBottomWidth: 1,
      borderColor: c.surfaceBorder,
    },
    metricBox: {
      alignItems: 'center',
      flex: 1,
      gap: 4,
    },
    metricLabelRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    infoRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 8,
    },
    allergenInlineRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    peekDishesList: {
      gap: 6,
    },
    peekItem: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: 8,
    },
    cardActionsStack: {
      gap: 10,
      marginTop: s.xs,
    },
    stopPlanButton: {
      alignSelf: 'center',
      paddingVertical: 6,
      paddingHorizontal: 12,
    },

    // ── Overview: Explore Tab & Banner ────────────────────────────────────────
    betaBanner: {
      borderRadius: r.lg,
      overflow: 'hidden',
      position: 'relative',
      borderWidth: 1,
      borderColor: c.surfaceBorder,
      aspectRatio: 657 / 390,
      minHeight: 180,
      ...sh.level1,
    },
    betaBannerImage: {
      ...StyleSheet.absoluteFill,
      width: '100%',
      height: '100%',
    },
    betaBannerContent: {
      flex: 1,
      maxWidth: '60%',
      padding: s.md,
      justifyContent: 'space-between',
    },
    betaBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      alignSelf: 'flex-start',
      backgroundColor: '#FFFFFF',
      paddingHorizontal: 12,
      paddingVertical: 5,
      borderRadius: r.full,
    },
    betaCta: {
      alignSelf: 'flex-start',
      backgroundColor: c.upgradeAccent,
      paddingHorizontal: 16,
      paddingVertical: 9,
      borderRadius: r.full,
    },
    calorieChipsContainer: {
      gap: 10,
      paddingVertical: 2,
      paddingRight: 8,
    },
    rangeEmptyCard: {
      alignItems: 'center',
      gap: 12,
      paddingVertical: 24,
      borderStyle: 'dashed',
    },
    explorePlanCard: {
      padding: 0,
      overflow: 'hidden',
    },
    explorePlanImage: {
      width: '100%',
      height: 184,
    },
    explorePlanBody: {
      padding: s.md,
      gap: 10,
    },
    exploreTagRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    planActionButtonsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginTop: 4,
    },
    compactActionBtn: {
      flex: 1,
      minHeight: 42,
      paddingVertical: 10,
      paddingHorizontal: 12,
    },

    // ── Overview: Custom Tab ──────────────────────────────────────────────────
    customHeroCard: {
      gap: 12,
      padding: s.lg,
    },
    customEmptyCard: {
      alignItems: 'center',
      paddingVertical: 28,
      paddingHorizontal: s.md,
      borderStyle: 'dashed',
      gap: 8,
    },

    // ── Detail Screen ─────────────────────────────────────────────────────────
    daySelectorStrip: {
      flexDirection: 'row',
      gap: 8,
      paddingBottom: 2,
    },
    dayTab: {
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderRadius: r.lg,
      borderWidth: 1,
      borderColor: c.surfaceBorder,
      backgroundColor: c.surfaceMid,
      alignItems: 'center',
      gap: 2,
    },
    dayTabActive: {
      backgroundColor: c.brandAction,
      borderColor: c.brandAction,
      ...sh.accentShadow,
    },
    preferenceMatchCard: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    preferenceMatchLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      flex: 1,
    },
    summaryHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      gap: 10,
    },
    calorieRow: {
      flexDirection: 'row',
      justifyContent: 'space-around',
      paddingVertical: 12,
      borderTopWidth: 1,
      borderBottomWidth: 1,
      borderColor: c.surfaceBorder,
    },
    calorieItem: {
      alignItems: 'center',
      flex: 1,
      gap: 2,
    },
    calorieDivider: {
      width: 1,
      backgroundColor: c.surfaceBorder,
      marginVertical: 4,
    },
    progressBlock: {
      gap: 6,
    },
    progressLabelRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    mealHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: 8,
    },
    mealSlotBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    swapBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: r.full,
      borderWidth: 1,
    },
    foodInfo: {
      gap: 4,
    },
    foodMacrosRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 8,
    },
    foodMacroMeta: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    allergenBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    actionSection: {
      gap: 10,
      marginTop: s.xs,
    },

    // ── Detail Swap Bottom Sheet ──────────────────────────────────────────────
    modalBackdrop: {
      flex: 1,
      backgroundColor: c.overlay,
      justifyContent: 'flex-end',
    },
    modalSheet: {
      backgroundColor: c.surfaceMid,
      borderTopLeftRadius: r.xl,
      borderTopRightRadius: r.xl,
      borderWidth: 1,
      borderColor: c.surfaceBorder,
      paddingHorizontal: s.margin,
      paddingTop: 12,
      maxHeight: '70%',
      gap: 14,
    },
    modalHandle: {
      width: 44,
      height: 5,
      borderRadius: r.full,
      backgroundColor: c.surfaceBorder,
      alignSelf: 'center',
      marginBottom: 4,
    },
    modalHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      gap: 12,
    },
    modalCloseBtn: {
      width: 34,
      height: 34,
      borderRadius: r.full,
      backgroundColor: c.surfaceHigh,
      borderWidth: 1,
      borderColor: c.surfaceBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    candidateList: {
      maxHeight: 360,
    },
    candidateListContent: {
      gap: 10,
      paddingBottom: 8,
    },
    candidateCard: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      padding: 14,
      borderRadius: r.md,
      backgroundColor: c.surfaceHigh,
      borderWidth: 1,
      borderColor: c.surfaceBorder,
    },

    // ── Wizard Screen ─────────────────────────────────────────────────────────
    stepIndicatorRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 6,
      paddingHorizontal: s.xs,
    },
    stepItem: {
      alignItems: 'center',
      gap: 6,
      minWidth: 74,
    },
    stepConnector: {
      flex: 1,
      height: 2,
      backgroundColor: c.surfaceBorder,
      marginBottom: 20,
      borderRadius: 1,
    },
    stepConnectorActive: {
      backgroundColor: c.brandAction,
    },
    stepDot: {
      width: 28,
      height: 28,
      borderRadius: r.full,
      borderWidth: 1.5,
      borderColor: c.surfaceBorder,
      backgroundColor: c.surfaceHigh,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepDotActive: {
      backgroundColor: c.brandAction,
      borderColor: c.brandAction,
      ...sh.accentShadow,
    },
    stepContainer: {
      gap: s.md,
    },
    stepImage: {
      width: '100%',
      height: 140,
      alignSelf: 'center',
    },
    durationRow: {
      flexDirection: 'row',
      gap: 12,
    },
    durationOption: {
      flex: 1,
      padding: s.md,
      borderRadius: r.lg,
      borderWidth: 1.5,
      borderColor: c.surfaceBorder,
      backgroundColor: 'transparent',
      alignItems: 'center',
      gap: 6,
    },
    durationOptionSelected: {
      borderColor: c.brandPrimary,
    },
    calorieAdjuster: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: s.sm,
    },
    adjustBtn: {
      width: 44,
      height: 44,
      borderRadius: r.full,
      borderWidth: 1,
      borderColor: c.surfaceBorder,
      backgroundColor: c.surfaceHigh,
      alignItems: 'center',
      justifyContent: 'center',
    },
    calorieDisplay: {
      alignItems: 'center',
      gap: 2,
    },
    switchRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
    },
    summaryList: {
      gap: 0,
    },
    summaryRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: 12,
      paddingVertical: 10,
      borderBottomWidth: 1,
      borderBottomColor: c.surfaceBorder,
    },
    summaryRowLast: {
      borderBottomWidth: 0,
      paddingBottom: 2,
    },
    btnRow: {
      flexDirection: 'row',
      gap: 12,
    },
    btnFlex: {
      flex: 1,
      minHeight: 52,
    },
    loadingCard: {
      alignItems: 'center',
      gap: 10,
      paddingVertical: 20,
    },
  });
}

export function useMealPlanStyles() {
  const theme = useTheme();
  const styles = useMemo(() => createMealPlanStyles(theme), [theme]);
  return { theme, styles };
}
