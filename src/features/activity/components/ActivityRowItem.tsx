import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { ChevronRightIcon } from '@/components/icons';
import { useTheme } from '@/theme';
import type { ResolvedActivityCatalogItem } from '../catalog';
import type { ActivityItemMeta } from '../extendedActivities';
import { ActivityImage } from './ActivityImage';

export type ActivityRowItemData = ActivityItemMeta &
  Partial<Pick<ResolvedActivityCatalogItem, 'code' | 'fallbackId' | 'category' | 'imageUrl'>>;

export type ActivityRowItemProps<T extends ActivityRowItemData = ActivityRowItemData> = {
  item: T;
  onPress: (item: T) => void;
};

export const ActivityRowItem = React.memo(function ActivityRowItem<
  T extends ActivityRowItemData = ActivityRowItemData,
>({ item, onPress }: ActivityRowItemProps<T>) {
  const { colors: c } = useTheme();

  return (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={() => onPress(item)}
      style={[styles.activityRowItem, { borderBottomColor: c.surfaceBorder }]}
      accessibilityRole="button"
      accessibilityLabel={item.name}
    >
      <View style={styles.leftRow}>
        <ActivityImage
          imageUrl={item.imageUrl}
          fallbackId={item.fallbackId ?? item.id}
          fallbackName={item.name}
          fallbackCategory={item.category}
          style={[styles.activityThumb, { backgroundColor: c.surfaceMid }]}
          resizeMode="cover"
          accessibilityLabel={item.name}
        />
        <Text style={[styles.activityNameText, { color: c.textPrimary }]} numberOfLines={1}>
          {item.name}
        </Text>
      </View>
      <ChevronRightIcon size={18} color={c.textSecondary} />
    </TouchableOpacity>
  );
}) as <T extends ActivityRowItemData = ActivityRowItemData>(
  props: ActivityRowItemProps<T>
) => React.ReactElement;

const styles = StyleSheet.create({
  activityRowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  leftRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 10,
  },
  activityThumb: {
    width: 44,
    height: 44,
    borderRadius: 10,
    marginRight: 14,
  },
  activityNameText: {
    flex: 1,
    fontSize: 16,
    fontFamily: 'PlusJakartaSans_500Medium',
  },
});
