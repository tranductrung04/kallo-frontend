import React from 'react';
import { View } from 'react-native';
import { AppButton, AppCard, AppText } from '@/components/common';
import type { MealPlanStatus } from '../types';
import { getPlanStatusMeta, useMealPlanStyles } from '../screens/mealPlanStyles';

export type SavedPlanListCardProps = {
  title: string;
  subtitle: string;
  status?: MealPlanStatus;
  onView: () => void;
  onDelete?: () => void;
};

export function SavedPlanListCard({
  title,
  subtitle,
  status,
  onView,
  onDelete,
}: SavedPlanListCardProps) {
  const { theme, styles } = useMealPlanStyles();
  const statusMeta = status ? getPlanStatusMeta(status, theme) : null;

  return (
    <AppCard style={styles.savedCard}>
      <View style={styles.savedCardContent}>
        {statusMeta ? (
          <View style={styles.statusBadge}>
            <AppText variant="labelSm" color={statusMeta.color}>
              {statusMeta.label}
            </AppText>
          </View>
        ) : null}
        <AppText variant="labelLg" numberOfLines={2}>
          {title}
        </AppText>
        <AppText
          variant="bodySm"
          color={theme.colors.textSecondary}
          style={styles.tabularNum}
        >
          {subtitle}
        </AppText>
      </View>

      <View style={styles.savedCardActions}>
        <AppButton
          label="Xem"
          variant="secondary"
          style={styles.compactPillButton}
          onPress={onView}
        />
        {onDelete ? (
          <AppButton
            label="Xóa"
            variant="ghost"
            style={styles.compactPillButton}
            onPress={onDelete}
          />
        ) : null}
      </View>
    </AppCard>
  );
}
