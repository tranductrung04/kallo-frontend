import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { AppButton, AppText } from '@/components/common';
import { CloseXIcon } from '@/components/icons';
import { useTheme } from '@/theme';

const HOURS = Array.from({ length: 24 }, (_, idx) => String(idx).padStart(2, '0'));
const MINUTES = Array.from({ length: 12 }, (_, idx) => String(idx * 5).padStart(2, '0'));

type TimePickerModalProps = {
  visible: boolean;
  title: string;
  initialTime?: string | null;
  onConfirm: (hhmm: string) => void;
  onClose: () => void;
};

function parseInitialTime(raw?: string | null): { hour: string; minute: string } {
  if (raw && /^([01]\d|2[0-3]):[0-5]\d$/.test(raw)) {
    const [h, m] = raw.split(':');
    const roundedMin = String(Math.floor(Number(m) / 5) * 5).padStart(2, '0');
    return { hour: h, minute: MINUTES.includes(roundedMin) ? roundedMin : '00' };
  }
  return { hour: '08', minute: '00' };
}

export function TimePickerModal({
  visible,
  title,
  initialTime,
  onConfirm,
  onClose,
}: TimePickerModalProps) {
  const theme = useTheme();
  const { colors: c } = theme;
  const [selectedHour, setSelectedHour] = useState('08');
  const [selectedMinute, setSelectedMinute] = useState('00');

  useEffect(() => {
    if (!visible) return;
    const parsed = parseInitialTime(initialTime);
    setSelectedHour(parsed.hour);
    setSelectedMinute(parsed.minute);
  }, [visible, initialTime]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          style={[styles.sheet, { backgroundColor: c.surface, borderColor: c.surfaceBorder }]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.header}>
            <AppText variant="headlineSm">{title}</AppText>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <CloseXIcon size={20} color={c.textSecondary} />
            </TouchableOpacity>
          </View>

          <View style={[styles.previewBox, { backgroundColor: c.surfaceMid }]}>
            <AppText variant="headlineXl" color={c.brandPrimary}>
              {selectedHour}:{selectedMinute}
            </AppText>
          </View>

          <View style={styles.columnsRow}>
            <View style={styles.column}>
              <AppText variant="caption" color={c.textSecondary} style={styles.columnLabel}>
                Giờ
              </AppText>
              <ScrollView style={styles.scrollCol} showsVerticalScrollIndicator={false}>
                {HOURS.map((h) => {
                  const active = h === selectedHour;
                  return (
                    <TouchableOpacity
                      key={h}
                      style={[
                        styles.timeCell,
                        active && { backgroundColor: c.brandPrimary },
                      ]}
                      onPress={() => setSelectedHour(h)}
                    >
                      <AppText
                        variant="bodyMd"
                        color={active ? '#FFFFFF' : c.textPrimary}
                        style={active ? styles.bold : undefined}
                      >
                        {h}
                      </AppText>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>

            <View style={styles.column}>
              <AppText variant="caption" color={c.textSecondary} style={styles.columnLabel}>
                Phút
              </AppText>
              <ScrollView style={styles.scrollCol} showsVerticalScrollIndicator={false}>
                {MINUTES.map((m) => {
                  const active = m === selectedMinute;
                  return (
                    <TouchableOpacity
                      key={m}
                      style={[
                        styles.timeCell,
                        active && { backgroundColor: c.brandPrimary },
                      ]}
                      onPress={() => setSelectedMinute(m)}
                    >
                      <AppText
                        variant="bodyMd"
                        color={active ? '#FFFFFF' : c.textPrimary}
                        style={active ? styles.bold : undefined}
                      >
                        {m}
                      </AppText>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>
          </View>

          <View style={styles.actionsRow}>
            <View style={styles.actionBtn}>
              <AppButton label="Hủy" variant="ghost" onPress={onClose} />
            </View>
            <View style={styles.actionBtn}>
              <AppButton
                label="Xác nhận"
                onPress={() => {
                  onConfirm(`${selectedHour}:${selectedMinute}`);
                  onClose();
                }}
              />
            </View>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.48)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  sheet: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 20,
    borderWidth: 1,
    padding: 18,
    gap: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  previewBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 12,
  },
  columnsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  column: {
    flex: 1,
    gap: 6,
  },
  columnLabel: {
    textAlign: 'center',
  },
  scrollCol: {
    maxHeight: 200,
  },
  timeCell: {
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
    marginBottom: 4,
  },
  bold: {
    fontWeight: '700',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  actionBtn: {
    flex: 1,
  },
});
