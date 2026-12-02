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
import { ChevronRightIcon } from '@/components/icons';
import { useTheme, type ThemeContextValue } from '@/theme';

export type IntensityPickerOption = {
  key: string;
  label: string;
};

type Props<T extends IntensityPickerOption> = {
  visible: boolean;
  options: T[];
  onSelect: (option: T) => void;
  onClose: () => void;
};

export function IntensityPickerModal<T extends IntensityPickerOption>({
  visible,
  options,
  onSelect,
  onClose,
}: Props<T>) {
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

              {options.map((opt, index) => {
                const isLast = index === options.length - 1;
                return (
                  <React.Fragment key={opt.key}>
                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={() => onSelect(opt)}
                      style={styles.sheetOptionRow}
                      accessibilityRole="button"
                      accessibilityLabel={opt.label}
                    >
                      <Text style={styles.sheetOptionLabel} numberOfLines={1}>
                        {opt.label}
                      </Text>
                      <ChevronRightIcon size={18} color={c.textSecondary} />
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
      marginBottom: 8,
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
    sheetDivider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: c.surfaceBorder,
    },
  });
}
