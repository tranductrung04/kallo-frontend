import React, { useMemo, useState } from 'react';
import {
  Image,
  LayoutAnimation,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  UIManager,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Rect } from 'react-native-svg';
import { images } from '@/assets/images';
import { AppText } from '@/components/common';
import {
  ChevronLeftIcon,
  CirclePlusIcon,
  DropletIcon,
  HeartIcon,
  LightbulbIcon,
  ShieldSecurityIcon,
} from '@/components/icons';
import { useTheme } from '@/theme';
import { AnimatedCard, AnimatedCheckbox } from '../components';
import { useHealthProfileDraft } from '../hooks/useHealthProfileDraft';
import { getSystemChronicConditions } from '../api';
import {
  STANDARD_CHRONIC_CONDITIONS,
  type ChronicConditionResponse,
} from '../types';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

interface HealthConditionsSelectionScreenProps {
  navigation?: any;
  onNext?: () => void;
  onBack?: () => void;
  hideHeader?: boolean;
}

interface ConditionItem {
  key: string;
  code: string;
  title: string;
  subtitle: string;
  dietAdvice: string[];
  renderIcon: (color: string) => React.ReactNode;
}

const NONE_CONDITION_ITEM: ConditionItem = {
  key: 'none',
  code: 'NONE',
  title: 'Không có bệnh lý nền',
  subtitle: 'Sức khỏe bình thường, không mắc bệnh lý mạn tính.',
  dietAdvice: [
    'Bạn có thể linh hoạt áp dụng đa dạng chế độ ăn uống và rèn luyện thể thao.',
    'Kallo sẽ tập trung tối ưu hóa lượng calo và đa lượng theo mục tiêu vóc dáng của bạn.',
  ],
  renderIcon: (color) => <ShieldSecurityIcon size={24} color={color} />,
};

const CONDITION_META_BY_CODE: Record<
  string,
  {
    dietAdvice: string[];
    renderIcon: (color: string) => React.ReactNode;
  }
> = {
  DIABETES_T2: {
    dietAdvice: [
      'Ưu tiên tinh bột hấp thụ chậm (Low GI: yến mạch, gạo lứt, khoai lang luộc).',
      'Cắt giảm tối đa đường tinh luyện, nước ngọt có ga và bánh kẹo.',
      'Phân bổ lượng carbs đều đặn giữa các bữa ăn trong ngày.',
    ],
    renderIcon: (color) => <DropletIcon size={24} color={color} />,
  },
  DIABETES_T1: {
    dietAdvice: [
      'Theo dõi chính xác lượng đường bột (carb) trong mỗi bữa ăn để khớp liều insulin.',
      'Hạn chế đồ uống có đường và thực phẩm gây tăng đường huyết đột ngột.',
      'Duy trì giờ ăn ổn định và kiểm tra đường huyết thường xuyên.',
    ],
    renderIcon: (color) => <DropletIcon size={24} color={color} />,
  },
  HYPERTENSION: {
    dietAdvice: [
      'Hạn chế muối natri dưới 2.000 mg/ngày (giảm nước mắm đậm đà, đồ kho, đồ hộp).',
      'Tăng cường kali từ chuối, khoai lang, rau bina để điều hòa huyết áp.',
      'Hạn chế mỡ động vật và thức ăn chiên rán nhiều dầu mỡ.',
    ],
    renderIcon: (color) => <HeartIcon size={24} color={color} />,
  },
  GOUT: {
    dietAdvice: [
      'Tránh thực phẩm giàu purin: thịt đỏ (bò, dê), hải sản vỏ cứng, nước hầm xương.',
      'Kiêng tuyệt đối rượu bia (đặc biệt là bia) và nước ngọt giàu fructose.',
      'Uống đủ 2.5 – 3 lít nước lọc/ngày để thận đào thải axit uric hiệu quả.',
    ],
    renderIcon: (color) => (
      <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
        <Rect x="4" y="4" width="16" height="16" rx="4" stroke={color} strokeWidth="2" />
        <Path d="M9 9h6v6H9z" fill={color} />
      </Svg>
    ),
  },
  CHRONIC_KIDNEY_DISEASE: {
    dietAdvice: [
      'Kiểm soát lượng đạm vừa phải theo khuyến nghị y tế để giảm tải cho thận.',
      'Hạn chế thực phẩm nhiều muối, kali và phốt pho chế biến sẵn.',
      'Ưu tiên nguyên liệu tươi sạch, nấu nhạt và theo dõi lượng nước nạp mỗi ngày.',
    ],
    renderIcon: (color) => <CirclePlusIcon size={24} color={color} strokeWidth={2} />,
  },
};

const DEFAULT_CONDITION_META = {
  dietAdvice: [
    'Kallo sẽ dựa trên hồ sơ bệnh lý để cảnh báo món ăn cần lưu ý và tối ưu thực đơn.',
  ],
  renderIcon: (color: string) => <CirclePlusIcon size={24} color={color} strokeWidth={2} />,
};

export function HealthConditionsSelectionScreen({
  navigation,
  onNext,
  onBack,
  hideHeader = false,
}: HealthConditionsSelectionScreenProps) {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const isDark = theme.scheme === 'dark';
  const { draft, updateDraft } = useHealthProfileDraft();
  const [systemConditions, setSystemConditions] = useState<ChronicConditionResponse[]>([]);

  React.useEffect(() => {
    let isMounted = true;
    void (async () => {
      try {
        const items = await getSystemChronicConditions();
        if (isMounted && items && items.length > 0) {
          setSystemConditions(items);
        }
      } catch {
        // Fallback to STANDARD_CHRONIC_CONDITIONS
      }
    })();
    return () => {
      isMounted = false;
    };
  }, []);

  const dbConditions = useMemo(
    () => (systemConditions.length > 0 ? systemConditions : STANDARD_CHRONIC_CONDITIONS),
    [systemConditions]
  );

  const conditionItems: ConditionItem[] = useMemo(() => {
    const mapped = dbConditions.map((c) => {
      const meta = CONDITION_META_BY_CODE[c.code] || DEFAULT_CONDITION_META;
      return {
        key: c.id,
        code: c.code,
        title: c.name,
        subtitle: c.description || 'Kallo sẽ theo dõi và cảnh báo món ăn phù hợp.',
        dietAdvice: meta.dietAdvice,
        renderIcon: meta.renderIcon,
      };
    });
    return [NONE_CONDITION_ITEM, ...mapped];
  }, [dbConditions]);

  const [selectedConditions, setSelectedConditions] = useState<string[]>(() => {
    if (draft.chronicConditionIds && draft.chronicConditionIds.length > 0) {
      return draft.chronicConditionIds;
    }
    const resolved = (draft.healthConditions || [])
      .filter((item) => item !== 'none')
      .map((item) => {
        const match = STANDARD_CHRONIC_CONDITIONS.find(
          (c) =>
            c.id === item ||
            c.code.toLowerCase() === item.toLowerCase() ||
            c.name.toLowerCase() === item.toLowerCase()
        );
        return match?.id;
      })
      .filter((id): id is string => Boolean(id));
    return resolved.length > 0 ? resolved : ['none'];
  });

  const syncSelectionToDraft = (nextKeys: string[]) => {
    const conditionIds = nextKeys.filter((k) => k !== 'none');
    const conditionNames = conditionIds.map((id) => {
      const found = dbConditions.find((c) => c.id === id);
      return found ? found.name : id;
    });
    updateDraft('chronicConditionIds', conditionIds);
    updateDraft('healthConditions', conditionNames.length > 0 ? conditionNames : ['none']);
  };

  const handleToggle = (key: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);

    setSelectedConditions((prev) => {
      let next: string[];
      if (key === 'none') {
        next = prev.includes('none') ? [] : ['none'];
      } else {
        const withoutNone = prev.filter((k) => k !== 'none');
        next = withoutNone.includes(key)
          ? withoutNone.filter((k) => k !== key)
          : [...withoutNone, key];
      }
      syncSelectionToDraft(next);
      return next;
    });
  };

  const handleNext = () => {
    syncSelectionToDraft(selectedConditions);

    if (onNext) {
      onNext();
    } else if (navigation?.navigate) {
      navigation.navigate('ProfileSummary');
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
    <ScrollView
      contentContainerStyle={styles.scrollContent}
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
            Tiền sử bệnh lý của bạn là...
          </AppText>
        </View>
      </View>

      <AppText
        style={[
          styles.hintNotice,
          { color: isDark ? '#CBD5E1' : theme.colors.textSecondary },
        ]}
      >
        Kallo sẽ tự động tinh chỉnh khẩu phần dinh dưỡng và cảnh báo món ăn không an toàn cho bạn.
      </AppText>

      {/* ── Condition Cards with Interactive Animation ──────────── */}
      <View style={styles.cardsContainer}>
        {conditionItems.map((item) => {
          const isSelected = selectedConditions.includes(item.key);
          const iconColor = isSelected
            ? isDark
              ? '#C084FC'
              : theme.colors.brandPrimary
            : isDark
              ? '#8E87AA'
              : theme.colors.textSecondary;

          return (
            <AnimatedCard
              key={item.key}
              selected={isSelected}
              onPress={() => handleToggle(item.key)}
              style={styles.conditionCard}
              selectedBorderColor={theme.colors.brandPrimary}
              selectedBgColor={'transparent'}
              unselectedBorderColor={isDark ? '#2E2352' : theme.colors.surfaceBorder}
              unselectedBgColor={isDark ? '#1A1433' : theme.colors.surfaceMid}
              activeScale={0.97}
              accessibilityLabel={item.title}
              accessibilityRole="checkbox"
            >
              {/* Header row: Icon + Title + Animated Checkbox */}
              <View style={styles.cardHeaderRow}>
                <View
                  style={[
                    styles.iconWrap,
                    isSelected
                      ? {
                        backgroundColor: isDark
                          ? 'rgba(167, 139, 250, 0.22)'
                          : '#EDE5FF',
                      }
                      : {
                        backgroundColor: isDark
                          ? 'rgba(255, 255, 255, 0.05)'
                          : '#F1EFF9',
                      },
                  ]}
                >
                  {item.renderIcon(iconColor)}
                </View>
                <View style={styles.titleWrap}>
                  <AppText
                    style={[
                      styles.cardTitle,
                      {
                        color: isSelected
                          ? isDark
                            ? '#E9D5FF'
                            : theme.colors.brandPrimary
                          : isDark
                            ? '#FFFFFF'
                            : theme.colors.textPrimary,
                      },
                    ]}
                  >
                    {item.title}
                  </AppText>
                  <AppText
                    style={[
                      styles.cardSubtitle,
                      { color: isDark ? '#A098BD' : theme.colors.textSecondary },
                    ]}
                  >
                    {item.subtitle}
                  </AppText>
                </View>
                <View style={styles.checkWrap}>
                  <AnimatedCheckbox
                    selected={isSelected}
                    activeColor={theme.colors.brandPrimary}
                    inactiveColor={isDark ? '#3D3161' : theme.colors.surfaceBorder}
                    size={24}
                  />
                </View>
              </View>

              {/* Smooth Animated Nutrition Advice */}
              {isSelected && (
                <View
                  style={[
                    styles.adviceContainer,
                    {
                      borderTopColor: isDark
                        ? 'rgba(167, 139, 250, 0.25)'
                        : theme.colors.surfaceBorder,
                    },
                  ]}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                    <LightbulbIcon size={14} color={isDark ? '#FACC15' : '#D97706'} />
                    <AppText
                      style={[
                        styles.adviceHeading,
                        { color: isDark ? '#FDE047' : '#D97706' },
                      ]}
                    >
                      Lưu ý dinh dưỡng từ Kallo:
                    </AppText>
                  </View>
                  {item.dietAdvice.map((advice, idx) => (
                    <View key={idx} style={styles.adviceRow}>
                      <AppText
                        style={[
                          styles.bulletDot,
                          {
                            color: isDark
                              ? '#C084FC'
                              : theme.colors.brandPrimary,
                          },
                        ]}
                      >
                        •
                      </AppText>
                      <AppText
                        style={[
                          styles.adviceText,
                          { color: isDark ? '#E2E8F0' : theme.colors.textSecondary },
                        ]}
                      >
                        {advice}
                      </AppText>
                    </View>
                  ))}
                </View>
              )}
            </AnimatedCard>
          );
        })}
      </View>

      {/* ── Footnote Hint ──────────────────────────────────────── */}
      <AppText
        style={[
          styles.footnote,
          { color: isDark ? '#8E87AA' : theme.colors.textSecondary },
        ]}
      >
        *** Bạn có thể chọn nhiều bệnh lý cùng lúc nếu có. Dữ liệu này được mã hóa bảo mật để chăm sóc sức khỏe của bạn.
      </AppText>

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
    </ScrollView>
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

      {/* ── Progress Bar: 97% ────────────────────────────────── */}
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
              width: '97%',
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
    marginBottom: 16,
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
    marginBottom: 12,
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
  hintNotice: {
    fontSize: 13,
    color: '#CBD5E1',
    lineHeight: 18,
    paddingHorizontal: 20,
    marginBottom: 20,
  },
  cardsContainer: {
    paddingHorizontal: 20,
    gap: 14,
  },
  conditionCard: {
    padding: 16,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  iconWrapSelected: {
    backgroundColor: 'rgba(167, 139, 250, 0.22)',
  },
  iconWrapUnselected: {
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  titleWrap: {
    flex: 1,
    marginRight: 10,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 3,
  },
  cardTitleSelected: {
    color: '#E9D5FF',
  },
  cardSubtitle: {
    fontSize: 12,
    color: '#A098BD',
    lineHeight: 17,
  },
  checkWrap: {
    marginLeft: 4,
  },
  adviceContainer: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(167, 139, 250, 0.25)',
  },
  adviceHeading: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FDE047',
    marginBottom: 8,
  },
  adviceRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 6,
  },
  bulletDot: {
    fontSize: 14,
    color: '#C084FC',
    marginRight: 8,
    lineHeight: 18,
  },
  adviceText: {
    flex: 1,
    fontSize: 12.5,
    color: '#E2E8F0',
    lineHeight: 18,
  },
  footnote: {
    fontSize: 12,
    color: '#8E87AA',
    paddingHorizontal: 20,
    marginTop: 20,
    marginBottom: 16,
    lineHeight: 17,
    fontStyle: 'italic',
  },
  bottomArea: {
    paddingHorizontal: 20,
    paddingTop: 12,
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
