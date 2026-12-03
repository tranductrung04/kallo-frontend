import React, { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { AppCard, AppText } from '@/components/common';
import { CloseXIcon } from '@/components/icons';
import { useTheme } from '@/theme';
import { useActivity } from '../ActivityProvider';
import { findBackendActivityType } from '../catalog';
import { resolveActivityImageUri } from '../sportImages';
import { ActivityTypeIcon } from './ActivityTypeIcon';
import type { ActivityLog } from '../types';

export function ActivityItem({
  log,
  onDelete,
}: {
  log: ActivityLog;
  onDelete?: (id: string) => void;
}) {
  const theme = useTheme();
  const { state: activityState } = useActivity();
  const matchedType = findBackendActivityType(
    activityState.activityTypes,
    log.backendCode ?? log.type
  );
  const remoteImageUri = resolveActivityImageUri(matchedType?.imageUrl);
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [remoteImageUri]);

  const showRemoteImage = Boolean(remoteImageUri) && !imageFailed;

  return (
    <AppCard style={styles.card}>
      <View style={styles.row}>
        <View style={[styles.iconBox, { backgroundColor: theme.colors.primarySurface }]}>
          {showRemoteImage ? (
            <Image
              source={{ uri: remoteImageUri! }}
              style={styles.iconImage}
              resizeMode="cover"
              onError={() => setImageFailed(true)}
              accessibilityLabel={log.name}
            />
          ) : (
            <ActivityTypeIcon type={log.type} size={22} color={theme.colors.brandPrimary} />
          )}
        </View>

        <View style={styles.details}>
          <AppText variant="heading">{log.name}</AppText>
          <View style={styles.subRow}>
            <AppText variant="caption" color={theme.colors.textMuted}>
              {log.durationMinutes} phút
            </AppText>
            {log.distanceKm ? (
              <>
                <AppText variant="caption" color={theme.colors.textMuted}>
                  •
                </AppText>
                <AppText variant="caption" color={theme.colors.textMuted}>
                  {log.distanceKm} km
                </AppText>
              </>
            ) : null}
            <AppText variant="caption" color={theme.colors.textMuted}>
              •
            </AppText>
            <AppText variant="caption" color={theme.colors.calorieBurned}>
              {log.caloriesBurned} kcal
            </AppText>
          </View>
        </View>

        {onDelete ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Xoá ${log.name}`}
            onPress={() => onDelete(log.id)}
            style={styles.deleteButton}
          >
            <CloseXIcon size={14} color={theme.colors.danger} />
          </Pressable>
        ) : null}
      </View>
    </AppCard>
  );
}

const styles = StyleSheet.create({
  card: {
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 22,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconImage: {
    width: '100%',
    height: '100%',
  },
  details: {
    flex: 1,
    gap: 3,
  },
  subRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  deleteButton: {
    padding: 8,
  },
});
