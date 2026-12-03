import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  SectionList,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '@/navigation/types';
import { useAlert } from '@/components/common';
import { ChevronLeftIcon, PlusIcon, SearchIcon } from '@/components/icons';
import { useTheme, type ThemeContextValue } from '@/theme';
import { useActivity } from '../ActivityProvider';
import {
  buildActivitySelectionList,
  type ResolvedActivityCatalogItem,
} from '../catalog';
import { useNutrition } from '@/features/nutrition/NutritionProvider';
import { todayKey } from '@/features/nutrition/utils';
import {
  ActivityItemMeta,
  ActivitySection,
  ALPHABET,
  EXTENDED_ACTIVITIES,
} from '../extendedActivities';
import {
  ActivityRowItem,
  AlphabetIndexSidebar,
  AutoTrackBanner,
  CreateCustomActivityModal,
} from '../components';

// Re-export for external backwards compatibility
export { EXTENDED_ACTIVITIES, ActivityItemMeta, ActivitySection };

type ResolvedActivitySection = {
  letter: string;
  data: ResolvedActivityCatalogItem[];
};

type Props = NativeStackScreenProps<RootStackParamList, 'AddActivity'>;

export function AddActivityScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const { colors: c } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);

  const insets = useSafeAreaInsets();
  const { showAlert } = useAlert();
  const { state: activityState, addActivityLog, refreshActivityTypes } = useActivity();
  const { state: nutritionState } = useNutrition();

  useFocusEffect(
    useCallback(() => {
      if (activityState.activityTypes.length === 0) {
        void refreshActivityTypes();
      }
    }, [activityState.activityTypes.length, refreshActivityTypes])
  );

  const selectedDate = route.params?.date || nutritionState.selectedDate || todayKey();


  const userWeight =
    activityState.weightLogs.length > 0
      ? activityState.weightLogs[0].weightKg
      : nutritionState.weightLogs.length > 0
      ? nutritionState.weightLogs[nutritionState.weightLogs.length - 1].weightKg
      : 65;

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLetter, setSelectedLetter] = useState('B');
  const [customModalVisible, setCustomModalVisible] = useState(false);

  const sectionListRef = useRef<SectionList<ResolvedActivityCatalogItem, ResolvedActivitySection>>(null);

  const catalogActivities = useMemo(
    () => buildActivitySelectionList(activityState.activityTypes),
    [activityState.activityTypes]
  );

  // Filter activities
  const filteredActivities = useMemo(() => {
    if (!searchQuery.trim()) return catalogActivities;
    const q = searchQuery.toLowerCase().trim();
    return catalogActivities.filter((item) => item.searchText.includes(q));
  }, [catalogActivities, searchQuery]);

  // Group by letter
  const groupedActivities = useMemo(() => {
    const groups: Record<string, ResolvedActivityCatalogItem[]> = {};
    filteredActivities.forEach((item) => {
      if (!groups[item.letter]) {
        groups[item.letter] = [];
      }
      groups[item.letter].push(item);
    });
    return groups;
  }, [filteredActivities]);

  const availableLetters = useMemo(() => Object.keys(groupedActivities).sort(), [groupedActivities]);

  const hasItemsMap = useMemo(() => {
    const map: Record<string, boolean> = {};
    ALPHABET.forEach((letter) => {
      map[letter] = !!groupedActivities[letter] && groupedActivities[letter].length > 0;
    });
    return map;
  }, [groupedActivities]);

  const sections = useMemo<ResolvedActivitySection[]>(() => {
    return availableLetters.map((letter) => ({
      letter,
      data: groupedActivities[letter] || [],
    }));
  }, [availableLetters, groupedActivities]);

  useEffect(() => {
    if (availableLetters.length > 0 && !availableLetters.includes(selectedLetter)) {
      setSelectedLetter(availableLetters[0]);
    }
  }, [availableLetters, selectedLetter]);

  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: any[] }) => {
    if (viewableItems && viewableItems.length > 0) {
      const first = viewableItems[0];
      const letter = first.section?.letter || first.item?.letter;
      if (letter) {
        setSelectedLetter(letter);
      }
    }
  }).current;

  const viewabilityConfig = useRef({
    itemVisiblePercentThreshold: 10,
  }).current;

  const handleLetterPress = (letter: string) => {
    setSelectedLetter(letter);
    const sectionIndex = sections.findIndex((s) => s.letter === letter);
    if (sectionIndex !== -1 && sectionListRef.current) {
      try {
        sectionListRef.current.scrollToLocation({
          sectionIndex,
          itemIndex: 0,
          viewOffset: 0,
          animated: true,
        });
      } catch (err) {
        // Fallback safe catch
      }
    }
  };

  const hasRecordedWeight =
    (activityState?.weightLogs?.length ?? 0) > 0 || (nutritionState?.weightLogs?.length ?? 0) > 0;

  const handleItemPress = (item: ResolvedActivityCatalogItem) => {
    const proceed = () => {
      if (item.code === 'BADMINTON' || item.legacyId === 'c_badminton') {
        navigation.navigate('BadmintonWorkout', {
          date: selectedDate,
          activityName: item.name,
          activityCode: item.code,
          imageUrl: item.imageUrl,
        });
        return;
      }
      if (item.code === 'YOGA_HATHA' || item.legacyId === 'y_yoga') {
        navigation.navigate('YogaWorkout', {
          date: selectedDate,
          activityName: item.name,
          activityCode: item.code,
          imageUrl: item.imageUrl,
        });
        return;
      }
      if (item.code === 'PICKLEBALL' || item.legacyId === 'p_pickleball') {
        navigation.navigate('PickleballWorkout', {
          date: selectedDate,
          activityName: item.name,
          activityCode: item.code,
          imageUrl: item.imageUrl,
        });
        return;
      }
      if (item.code === 'RUN_8KMH' || item.code === 'RUNNING_FAST' || item.legacyId === 'c_running') {
        navigation.navigate('RunningWorkout', {
          date: selectedDate,
          activityName: item.name,
          activityCode: item.code,
          imageUrl: item.imageUrl,
        });
        return;
      }
      if (item.code === 'CYCLING_MODERATE' || item.legacyId === 'd_cycling') {
        navigation.navigate('CyclingWorkout', {
          date: selectedDate,
          activityName: item.name,
          activityCode: item.code,
          imageUrl: item.imageUrl,
        });
        return;
      }

      navigation.navigate('ActivityWorkout', {
        activityId: item.fallbackId,
        activityCode: item.code,
        activityName: item.name,
        met: item.met,
        metLight: item.metLight,
        metVigorous: item.metVigorous,
        imageUrl: item.imageUrl,
        date: selectedDate,
      });
    };

    if (!hasRecordedWeight) {
      showAlert({
        title: 'Cần cập nhật cân nặng',
        message: 'Kallo cần cân nặng của bạn để tính chính xác calo tiêu hao cho các bài tập.',
        buttons: [
          { text: 'Tiếp tục', variant: 'outline', onPress: proceed },
          {
            text: 'Ghi cân nặng ngay',
            variant: 'primary',
            onPress: () => navigation.navigate('RecordWeight', { initialWeight: 65, date: selectedDate }),
          },
        ],
      });
      return;
    }

    proceed();
  };

  const handleSaveCustomActivity = (
    name: string,
    durationMinutes: number,
    caloriesBurned: number
  ) => {
    if (!hasRecordedWeight) {
      showAlert({
        title: 'Cần cập nhật cân nặng',
        message: 'Kallo cần cân nặng của bạn để tính chính xác calo tiêu hao cho bài tập này.',
        buttons: [
          { text: 'Để sau', variant: 'outline' },
          {
            text: 'Ghi cân nặng ngay',
            variant: 'primary',
            onPress: () => {
              setCustomModalVisible(false);
              navigation.navigate('RecordWeight', { initialWeight: 65, date: selectedDate });
            },
          },
        ],
      });
      return;
    }

    addActivityLog({
      date: selectedDate,
      type: 'other',
      name,
      durationMinutes,
      caloriesBurned,
      source: 'MANUAL',
    });

    setCustomModalVisible(false);
    navigation.goBack();
  };

  return (
    <View style={[styles.container, { paddingTop: Math.max(8, insets.top) }]}>
      <StatusBar
        barStyle={theme.scheme === 'dark' ? 'light-content' : 'dark-content'}
        backgroundColor={c.canvasBase}
      />

      {/* ── Header ────────────────────────────────────────── */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
        >
          <ChevronLeftIcon size={22} color={c.textPrimary} />
        </TouchableOpacity>

        <Text style={styles.headerTitle}>Thêm hoạt động</Text>

        <TouchableOpacity
          onPress={() => setCustomModalVisible(true)}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          style={styles.plusButton}
          accessibilityRole="button"
          accessibilityLabel="Tạo mới hoạt động"
        >
          <PlusIcon size={18} color={c.textPrimary} strokeWidth={2.5} />
        </TouchableOpacity>
      </View>

      <View style={styles.headerDivider} />

      {/* ── Fixed Top Section: Search Bar & Auto Track ─────── */}
      <View style={styles.fixedTopSection}>
        {/* Search Bar */}
        <View style={styles.searchBar}>
          <SearchIcon size={18} color={c.textSecondary} strokeWidth={2.4} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Tìm kiếm hoạt động"
            placeholderTextColor={c.textDisabled}
            style={styles.searchInput}
            selectionColor={c.brandSecondary}
          />
        </View>

        {/* THEO DÕI TỰ ĐỘNG Section */}
        {!searchQuery && (
          <AutoTrackBanner
            onPress={() => navigation.navigate('HealthSync')}
          />
        )}
      </View>

      {/* ── Scrollable Activities List & Alphabet Index ────── */}
      <View style={styles.contentRow}>
        <SectionList<ResolvedActivityCatalogItem, ResolvedActivitySection>
          ref={sectionListRef}
          sections={sections}
          keyExtractor={(item) => item.id}
          stickySectionHeadersEnabled={true}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={12}
          maxToRenderPerBatch={10}
          windowSize={5}
          style={styles.sectionList}
          contentContainerStyle={[
            styles.sectionListContent,
            { paddingBottom: insets.bottom + 40 },
          ]}
          onViewableItemsChanged={onViewableItemsChanged}
          viewabilityConfig={viewabilityConfig}
          onScrollToIndexFailed={(info) => {
            setTimeout(() => {
              sectionListRef.current?.scrollToLocation({
                sectionIndex: info.index,
                itemIndex: 0,
                animated: true,
              });
            }, 60);
          }}
          renderSectionHeader={({ section: { letter } }) => (
            <View style={styles.letterHeaderWrapper}>
              <Text style={styles.letterHeader}>{letter}</Text>
            </View>
          )}
          renderItem={({ item }) => (
            <ActivityRowItem item={item} onPress={handleItemPress} />
          )}
        />

        {/* ── Alphabet Sidebar Index on the Right ───────────── */}
        <AlphabetIndexSidebar
          alphabet={ALPHABET}
          selectedLetter={selectedLetter}
          hasItemsMap={hasItemsMap}
          onSelectLetter={handleLetterPress}
        />
      </View>

      {/* ── Fullscreen Modal: Tạo mới hoạt động ─────────────── */}
      <CreateCustomActivityModal
        visible={customModalVisible}
        onClose={() => setCustomModalVisible(false)}
        onSave={handleSaveCustomActivity}
        userWeight={userWeight}
      />
    </View>
  );
}

function createStyles(theme: ThemeContextValue) {
  const { colors: c } = theme;
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: c.canvasBase,
    },
    header: {
      height: 52,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
    },
    backButton: {
      width: 44,
      height: 44,
      justifyContent: 'center',
      alignItems: 'flex-start',
    },
    headerTitle: {
      color: c.textPrimary,
      fontSize: 18,
      fontFamily: 'PlusJakartaSans_700Bold',
      fontWeight: '700',
      textAlign: 'center',
    },
    plusButton: {
      width: 44,
      height: 44,
      justifyContent: 'center',
      alignItems: 'flex-end',
    },
    headerDivider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: c.surfaceBorder,
    },
    fixedTopSection: {
      paddingHorizontal: 18,
      paddingTop: 14,
    },
    searchBar: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: c.surfaceMid,
      borderRadius: 24,
      height: 48,
      paddingHorizontal: 16,
      marginBottom: 16,
    },
    searchInput: {
      flex: 1,
      color: c.textPrimary,
      fontSize: 15,
      fontFamily: 'PlusJakartaSans_400Regular',
      marginLeft: 10,
      paddingVertical: 0,
    },
    contentRow: {
      flex: 1,
      flexDirection: 'row',
    },
    sectionList: {
      flex: 1,
    },
    sectionListContent: {
      paddingLeft: 18,
      paddingRight: 6,
    },
    letterHeaderWrapper: {
      backgroundColor: c.canvasBase,
      paddingTop: 10,
      paddingBottom: 6,
    },
    letterHeader: {
      color: c.textSecondary,
      fontSize: 18,
      fontFamily: 'PlusJakartaSans_700Bold',
      fontWeight: '700',
    },
  });
}

