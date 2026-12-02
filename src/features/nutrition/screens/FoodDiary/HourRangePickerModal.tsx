import React, { useMemo } from 'react';
import {
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CheckIcon, ChevronRightIcon } from '@/components/icons';
import { useTheme, type ThemeContextValue } from '@/theme';

export type HourRangeOption = {
  key: string;
  label: string;
  start: number;
  end: number;
};

export const HOUR_RANGE_OPTIONS: HourRangeOption[] = [
  { key: '7-23', label: '07:00 - 23:00 (Mặc định)', start: 7, end: 23 },
  { key: '6-24', label: '06:00 - 24:00 (Cả ngày)', start: 6, end: 24 },
  { key: '8-22', label: '08:00 - 22:00 (Gọn gàng)', start: 8, end: 22 },
  { key: '6-18', label: '06:00 - 18:00 (Nhịn ăn 16:8)', start: 6, end: 18 },
];

type Props = {
  visible: boolean;
  selectedRange: { start: number; end: number };
  options?: HourRangeOption[];
  onSelect: (option: HourRangeOption) => void;
  onClose: () => void;
};

export function HourRangePickerModal({
  visible,
  selectedRange,
  options = HOUR_RANGE_OPTIONS,
  onSelect,
  onClose,
}: Props) {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const { colors: c } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.modalOverlay}>
          <TouchableWithoutFeedback>
            <View style={[styles.modalSheet, { paddingBottom: Math.max(32, insets.bottom + 16) }]}>
              <View style={styles.modalHandle} />

              <View style={styles.headerBlock}>
                <Text style={styles.sheetTitle}>Tuỳ chỉnh khung giờ hiển thị</Text>
                <Text style={styles.sheetSubtitle}>
                  Chọn khoảng thời gian theo dõi nhật ký trong ngày
                </Text>
              </View>

              {options.map((opt, index) => {
                const isLast = index === options.length - 1;
                const isSelected =
                  selectedRange.start === opt.start && selectedRange.end === opt.end;
                return (
                  <React.Fragment key={opt.key}>
                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={() => onSelect(opt)}
                      style={styles.sheetOptionRow}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isSelected }}
                      accessibilityLabel={opt.label}
                    >
                      <Text
                        style={[
                          styles.sheetOptionLabel,
                          isSelected && styles.sheetOptionLabelSelected,
                        ]}
                        numberOfLines={1}
                      >
                        {opt.label}
                      </Text>
                      {isSelected ? (
                        <CheckIcon size={18} color={c.brandPrimary} />
                      ) : (
                        <ChevronRightIcon size={18} color={c.textSecondary} />
                      )}
                    </TouchableOpacity>
                    {!isLast && <View style={styles.sheetDivider} />}
                  </React.Fragment>
                );
              })}
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}

function createStyles(theme: ThemeContextValue) {
  const { colors: c } = theme;
  return StyleSheet.create({
    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0, 0, 0, 0.72)',
      justifyContent: 'flex-end',
    },
    modalSheet: {
      backgroundColor: c.surfaceMid,
      borderTopLeftRadius: 22,
      borderTopRightRadius: 22,
      paddingTop: 12,
      paddingHorizontal: 20,
    },
    modalHandle: {
      width: 64,
      height: 5,
      backgroundColor: c.surfaceHigh,
      borderRadius: 2.5,
      alignSelf: 'center',
      marginBottom: 14,
    },
    headerBlock: {
      marginBottom: 6,
      gap: 4,
    },
    sheetTitle: {
      color: c.textPrimary,
      fontSize: 17,
      fontFamily: 'PlusJakartaSans_600SemiBold',
    },
    sheetSubtitle: {
      color: c.textSecondary,
      fontSize: 13,
      fontFamily: 'PlusJakartaSans_400Regular',
    },
    sheetOptionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 18,
    },
    sheetOptionLabel: {
      flex: 1,
      marginRight: 12,
      color: c.textPrimary,
      fontSize: 16,
      fontFamily: 'PlusJakartaSans_500Medium',
    },
    sheetOptionLabelSelected: {
      color: c.brandPrimary,
      fontFamily: 'PlusJakartaSans_600SemiBold',
    },
    sheetDivider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: c.surfaceBorder,
    },
  });
}
