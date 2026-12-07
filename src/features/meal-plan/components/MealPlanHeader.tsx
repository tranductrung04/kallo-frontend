import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/common';
import { ChevronLeftIcon } from '@/components/icons';
import { useMealPlanStyles } from '../screens/mealPlanStyles';

export type MealPlanHeaderProps = {
  title: string;
  subtitle?: string;
  onBack: () => void;
  rightSlot?: React.ReactNode;
};

export function MealPlanHeader({
  title,
  subtitle,
  onBack,
  rightSlot,
}: MealPlanHeaderProps) {
  const insets = useSafeAreaInsets();
  const { theme, styles } = useMealPlanStyles();

  const isCenteredTitle = !subtitle && !rightSlot;

  return (
    <View style={[styles.stackHeader, { paddingTop: Math.max(8, insets.top) }]}>
      <View style={styles.stackHeaderRow}>
        <TouchableOpacity
          onPress={onBack}
          style={styles.headerBackBtn}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
        >
          <ChevronLeftIcon size={22} color={theme.colors.textPrimary} />
        </TouchableOpacity>

        {isCenteredTitle ? (
          <AppText
            variant="headlineSm"
            numberOfLines={1}
            style={[styles.headerTitle, styles.headerTitleCentered]}
          >
            {title}
          </AppText>
        ) : (
          <View style={styles.headerTitleWrap}>
            <AppText
              variant="headlineSm"
              numberOfLines={1}
              style={styles.headerTitle}
            >
              {title}
            </AppText>
            {subtitle ? (
              <AppText
                variant="bodySm"
                color={theme.colors.textSecondary}
                numberOfLines={1}
              >
                {subtitle}
              </AppText>
            ) : null}
          </View>
        )}

        {rightSlot ? rightSlot : <View style={styles.headerSpacer} />}
      </View>
    </View>
  );
}
