import React, { useEffect, useMemo, useState } from 'react';
import {
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import type { RootStackParamList } from '@/navigation/types';
import {
  CircleAlertIcon,
  CircleCheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseXIcon,
  InfoIcon,
  PlusIcon,
  TriangleAlertIcon,
} from '@/components/icons';
import { images } from '@/assets/images';
import { useTheme, type ThemeContextValue } from '@/theme';
import { formatNumber, todayKey } from '@/features/nutrition/utils';
import { useNutrition } from '@/features/nutrition/NutritionProvider';
import { getHealthProfile, type HealthProfileResponse } from '@/features/health-profile/api';
import { useActivity } from '../ActivityProvider';
import { StepConnectModal } from '../components/StepConnectModal';
import { ShareJourneyModal } from '../components/ShareJourneyModal';
import { useAlert, AppText } from '@/components/common';

type Props = NativeStackScreenProps<RootStackParamList, 'WeightStatistics'>;

type TimeTab = '1_month' | '6_months' | '12_months';

export function WeightStatisticsScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const { colors: c } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { state: nutritionState, addWeight } = useNutrition();
  const { state: activityState, refreshWeightLogs } = useActivity();
  const { showAlert } = useAlert();

  const [healthProfile, setHealthProfile] = useState<HealthProfileResponse | null>(null);

  useEffect(() => {
    void refreshWeightLogs();
    void getHealthProfile()
      .then((profile) => setHealthProfile(profile))
      .catch(() => undefined);
  }, [refreshWeightLogs]);

  const isConnected =
    activityState.syncStatus.healthConnect === 'CONNECTED' ||
    (Platform.OS === 'ios' && activityState.syncStatus.appleHealth === 'CONNECTED');

  const [activeTab, setActiveTab] = useState<TimeTab>('1_month');
  const [monthOffset, setMonthOffset] = useState(0); // 0 = current month
  const [sixMonthsOffset, setSixMonthsOffset] = useState(0);
  const [yearOffset, setYearOffset] = useState(0);
  const [showConnectModal, setShowConnectModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [plotAreaWidth, setPlotAreaWidth] = useState(260);
  const [bmiPlotWidth, setBmiPlotWidth] = useState(260);
  const [selectedPointIndex, setSelectedPointIndex] = useState<number | null>(null);

  // Weight logs sorted chronologically (oldest to newest), keeping the latest entry per day & preserving photoUri
  const sortedWeightLogs = useMemo(() => {
    const raw: Array<{ date?: string; loggedAt?: string; weightKg: number; photoUri?: string }> =
      activityState.weightLogs && activityState.weightLogs.length > 0
        ? activityState.weightLogs
        : (nutritionState.weightLogs as unknown as Array<{
            date?: string;
            loggedAt?: string;
            weightKg: number;
            photoUri?: string;
          }>) || [];

    // Sort ascending by loggedAt/date first so later entries on the same day override earlier ones
    const chronological = [...raw].sort((a, b) => {
      const ta = a.loggedAt || a.date || '';
      const tb = b.loggedAt || b.date || '';
      return ta.localeCompare(tb);
    });

    const map = new Map<string, { weightKg: number; photoUri?: string }>();
    for (const item of chronological) {
      const d = item.date || (item.loggedAt ? item.loggedAt.split('T')[0] : '');
      if (d) {
        const existing = map.get(d);
        map.set(d, {
          weightKg: Number(item.weightKg),
          photoUri: item.photoUri ?? existing?.photoUri,
        });
      }
    }

    const list = Array.from(map.entries()).map(([date, val]) => ({
      date,
      weightKg: val.weightKg,
      photoUri: val.photoUri,
    }));

    return list.sort((a, b) => a.date.localeCompare(b.date));
  }, [activityState.weightLogs, nutritionState.weightLogs]);

  const handlePrevTime = () => {
    if (activeTab === '1_month') setMonthOffset((prev) => prev - 1);
    else if (activeTab === '6_months') setSixMonthsOffset((prev) => prev - 1);
    else setYearOffset((prev) => prev - 1);
  };

  const handleNextTime = () => {
    if (activeTab === '1_month') setMonthOffset((prev) => Math.min(0, prev + 1));
    else if (activeTab === '6_months') setSixMonthsOffset((prev) => Math.min(0, prev + 1));
    else setYearOffset((prev) => Math.min(0, prev + 1));
  };

  const isLatestTime =
    activeTab === '1_month'
      ? monthOffset >= 0
      : activeTab === '6_months'
        ? sixMonthsOffset >= 0
        : yearOffset >= 0;

  const profileBaselineWeight =
    healthProfile?.weightKg && Number(healthProfile.weightKg) > 0
      ? Number(healthProfile.weightKg)
      : null;

  const latestWeight =
    sortedWeightLogs.length > 0
      ? sortedWeightLogs[sortedWeightLogs.length - 1].weightKg
      : healthProfile?.latestLoggedWeightKg
      ? Number(healthProfile.latestLoggedWeightKg)
      : profileBaselineWeight ?? 50;

  // Initial weight comes from Health Profile baseline first, falling back to oldest weight log
  const initialWeight =
    profileBaselineWeight ??
    (sortedWeightLogs.length > 0 ? sortedWeightLogs[0].weightKg : latestWeight);

  const weightDifference = Number((latestWeight - initialWeight).toFixed(1));

  // Target weight from Health Profile or nutrition goals (fallback 60kg)
  const targetWeight =
    (healthProfile?.targetWeightKg && Number(healthProfile.targetWeightKg) > 0
      ? Number(healthProfile.targetWeightKg)
      : null) ??
    nutritionState.goals?.targetWeightKg ??
    60;

  // Real chart data points based on timeframe tab
  const { chartPoints, timeInfo } = useMemo(() => {
    const now = new Date();

    if (activeTab === '6_months') {
      const endTarget = new Date(now.getFullYear(), now.getMonth() + sixMonthsOffset * 6, 1);
      const startTarget = new Date(endTarget.getFullYear(), endTarget.getMonth() - 5, 1);
      const startLabel = `${String(startTarget.getMonth() + 1).padStart(2, '0')}/${startTarget.getFullYear()}`;
      const endLabel = `${String(endTarget.getMonth() + 1).padStart(2, '0')}/${endTarget.getFullYear()}`;

      const xLabels: string[] = [];
      const points: Array<{
        date: string;
        label: string;
        weightKg: number;
        xPercent: number;
      }> = [];

      for (let i = 5; i >= 0; i--) {
        const m = new Date(endTarget.getFullYear(), endTarget.getMonth() - i, 1);
        const y = m.getFullYear();
        const mon = m.getMonth();
        const prefix = `${y}-${String(mon + 1).padStart(2, '0')}`;
        const lbl = `Th ${mon + 1}`;
        xLabels.push(lbl);

        const inMonth = sortedWeightLogs.filter((l) => l.date.startsWith(prefix));
        if (inMonth.length > 0) {
          const latestInMonth = inMonth[inMonth.length - 1];
          points.push({
            date: latestInMonth.date,
            label: lbl,
            weightKg: latestInMonth.weightKg,
            xPercent: (5 - i) / 5,
          });
        }
      }

      return {
        chartPoints: points,
        timeInfo: {
          label: `${startLabel} - ${endLabel}`,
          xLabels,
        },
      };
    }

    if (activeTab === '12_months') {
      const targetYear = now.getFullYear() + yearOffset;
      const xLabels = ['T1', 'T3', 'T5', 'T7', 'T9', 'T11'];
      const points: Array<{
        date: string;
        label: string;
        weightKg: number;
        xPercent: number;
      }> = [];

      for (let m = 0; m < 12; m++) {
        const prefix = `${targetYear}-${String(m + 1).padStart(2, '0')}`;
        const inMonth = sortedWeightLogs.filter((l) => l.date.startsWith(prefix));
        if (inMonth.length > 0) {
          const latestInMonth = inMonth[inMonth.length - 1];
          points.push({
            date: latestInMonth.date,
            label: `T${m + 1}`,
            weightKg: latestInMonth.weightKg,
            xPercent: m / 11,
          });
        }
      }

      return {
        chartPoints: points,
        timeInfo: {
          label: `Năm ${targetYear}`,
          xLabels,
        },
      };
    }

    // Default: 1_month
    const d = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
    const y = d.getFullYear();
    const mon = d.getMonth();
    const daysInMonth = new Date(y, mon + 1, 0).getDate();
    const prefix = `${y}-${String(mon + 1).padStart(2, '0')}`;

    const monthLogs = sortedWeightLogs.filter((l) => l.date.startsWith(prefix));
    const points: Array<{
      date: string;
      label: string;
      weightKg: number;
      xPercent: number;
    }> = [];

    for (const log of monthLogs) {
      const parts = log.date.split('-');
      const day = parseInt(parts[2], 10);
      if (!isNaN(day)) {
        const xPercent = daysInMonth > 1 ? (day - 1) / (daysInMonth - 1) : 0.5;
        points.push({
          date: log.date,
          label: `Ngày ${day}`,
          weightKg: log.weightKg,
          xPercent,
        });
      }
    }

    return {
      chartPoints: points,
      timeInfo: {
        label: `Tháng ${mon + 1}/${y}`,
        xLabels: ['01', '05', '10', '15', '20', '25', String(daysInMonth).padStart(2, '0')],
      },
    };
  }, [activeTab, monthOffset, sixMonthsOffset, yearOffset, sortedWeightLogs]);

  // Reset selected chart point when timeframe or data changes
  useEffect(() => {
    setSelectedPointIndex(chartPoints.length > 0 ? chartPoints.length - 1 : null);
  }, [activeTab, monthOffset, sixMonthsOffset, yearOffset, chartPoints.length]);

  // Helper: build smooth cubic Bezier SVG path
  const buildSmoothPath = (pts: Array<{ x: number; y: number }>): string => {
    if (pts.length === 0) return '';
    if (pts.length === 1) return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const midX = (p0.x + p1.x) / 2;
      d += ` C ${midX.toFixed(1)} ${p0.y.toFixed(1)}, ${midX.toFixed(1)} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
    }
    return d;
  };

  // Dynamic fine-grained Y-axis scale (7 ticks, step down to 0.5 kg like BMI chart)
  const { minScale, maxScale, weightTicks } = useMemo(() => {
    const weightsToConsider = [targetWeight];
    if (chartPoints.length > 0) {
      chartPoints.forEach((p) => weightsToConsider.push(p.weightKg));
    } else {
      weightsToConsider.push(latestWeight);
    }

    const minW = Math.min(...weightsToConsider);
    const maxW = Math.max(...weightsToConsider);
    const rawSpan = maxW - minW;

    let step = 0.5;
    if (rawSpan <= 2) step = 0.5;
    else if (rawSpan <= 5) step = 1;
    else if (rawSpan <= 10) step = 2;
    else if (rawSpan <= 16) step = 3;
    else if (rawSpan <= 24) step = 4;
    else step = Math.ceil(rawSpan / 5);

    const center = (minW + maxW) / 2;
    const halfSpan = step * 3;
    let minVal = Math.floor((center - halfSpan) / step) * step;
    let maxVal = minVal + step * 6;

    while (maxVal < maxW + step * 0.25) {
      minVal += step;
      maxVal += step;
    }
    while (minVal > minW - step * 0.25) {
      minVal -= step;
      maxVal -= step;
    }

    const ticks: number[] = [];
    for (let i = 6; i >= 0; i--) {
      ticks.push(Number((minVal + i * step).toFixed(1)));
    }

    return { minScale: ticks[ticks.length - 1], maxScale: ticks[0], weightTicks: ticks };
  }, [chartPoints, targetWeight, latestWeight]);

  // BMI calculation using user's actual height from Health Profile (fallback 170cm = 1.7m)
  const heightM =
    healthProfile?.heightCm && Number(healthProfile.heightCm) > 0
      ? Number(healthProfile.heightCm) / 100
      : 1.7;
  const bmiValue = Number((latestWeight / (heightM * heightM)).toFixed(1));
  const bmiPoints = useMemo(
    () =>
      chartPoints.map((p) => ({
        ...p,
        bmi: Number((p.weightKg / (heightM * heightM)).toFixed(1)),
      })),
    [chartPoints, heightM]
  );

  const bmiStatus = useMemo(() => {
    if (bmiValue < 18.5) return { label: 'Thiếu cân', color: c.statusWarning, type: 'warning' as const };
    if (bmiValue <= 24.9) return { label: 'Bình thường', color: c.quickScanner, type: 'normal' as const };
    if (bmiValue <= 29.9) return { label: 'Thừa cân', color: c.statusWarning, type: 'warning' as const };
    return { label: 'Béo phì', color: c.statusDanger, type: 'danger' as const };
  }, [bmiValue, c]);

  // BMI Y-axis ticks dynamic around current BMI & points
  const { bmiTicks, minBmiTick, maxBmiTick } = useMemo(() => {
    const vals = bmiPoints.length > 0 ? bmiPoints.map((p) => p.bmi) : [bmiValue];
    const minB = Math.min(...vals);
    const maxB = Math.max(...vals);
    const center = (minB + maxB) / 2;
    const step = maxB - minB <= 2.5 ? 0.5 : Math.ceil(((maxB - minB) / 5) * 2) / 2;
    const base = Math.floor((center - step * 3) / step) * step;
    const ticks: number[] = [];
    for (let i = 6; i >= 0; i--) {
      ticks.push(Number((base + i * step).toFixed(1)));
    }
    return {
      bmiTicks: ticks,
      minBmiTick: ticks[ticks.length - 1],
      maxBmiTick: ticks[0],
    };
  }, [bmiValue, bmiPoints]);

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
          style={styles.headerBtn}
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
        >
          <ChevronLeftIcon size={22} color={c.textPrimary} />
        </TouchableOpacity>

        <Text style={styles.headerTitle}>Thống kê cân nặng</Text>

        <TouchableOpacity
          onPress={() => navigation.navigate('RecordWeight')}
          style={styles.headerUpdateBtn}
          accessibilityRole="button"
          accessibilityLabel="Cập nhật cân nặng"
          activeOpacity={0.8}
        >
          <AppText variant="labelLg" color={c.onBrand} style={styles.headerUpdateBtnText}>
            Cập nhật
          </AppText>
        </TouchableOpacity>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(36, insets.bottom + 24) },
        ]}
      >
        {/* ── Timeframe Tabs: 1 tháng / 6 tháng / 12 tháng ─────── */}
        <View style={styles.tabContainer}>
          <TouchableOpacity
            style={[styles.tabPill, activeTab === '1_month' && styles.tabPillActive]}
            onPress={() => setActiveTab('1_month')}
            activeOpacity={0.8}
          >
            <Text style={[styles.tabText, activeTab === '1_month' && styles.tabTextActive]}>
              1 tháng
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabPill, activeTab === '6_months' && styles.tabPillActive]}
            onPress={() => setActiveTab('6_months')}
            activeOpacity={0.8}
          >
            <Text style={[styles.tabText, activeTab === '6_months' && styles.tabTextActive]}>
              6 tháng
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabPill, activeTab === '12_months' && styles.tabPillActive]}
            onPress={() => setActiveTab('12_months')}
            activeOpacity={0.8}
          >
            <Text style={[styles.tabText, activeTab === '12_months' && styles.tabTextActive]}>
              12 tháng
            </Text>
          </TouchableOpacity>
        </View>

        {/* ── Month Navigator ─────────────────────────────────── */}
        <View style={styles.dateNavigator}>
          <TouchableOpacity
            onPress={handlePrevTime}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            style={styles.dateNavBtn}
          >
            <ChevronLeftIcon size={16} color={c.textSecondary} />
          </TouchableOpacity>

          <Text style={styles.dateRangeText}>{timeInfo.label}</Text>

          <TouchableOpacity
            onPress={handleNextTime}
            disabled={isLatestTime}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            style={[styles.dateNavBtn, isLatestTime && { opacity: 0.3 }]}
          >
            <ChevronRightIcon size={16} color={c.textSecondary} />
          </TouchableOpacity>
        </View>

        {/* ── Weight Line Chart Card (aligned with BMI visual style) ── */}
        <View style={styles.chartCard}>
          {/* Card Header */}
          <View style={styles.bmiHeaderRow}>
            <Text style={styles.bmiCardTitle}>Biểu đồ cân nặng</Text>
            <View style={styles.weightTargetPill}>
              <Text style={styles.weightTargetPillText}>
                Mục tiêu: {targetWeight.toFixed(1).replace('.', ',')} kg
              </Text>
            </View>
          </View>

          {/* Plot Area with right-aligned fine-grained Y-axis (like BMI chart) */}
          <View
            style={styles.chartPlotArea}
            onLayout={(e) => {
              const w = e.nativeEvent.layout.width;
              if (w > 60) setPlotAreaWidth(w - 40);
            }}
          >
            <Text style={styles.bmiRightHeader}>kg</Text>

            {/* Horizontal Dashed Lines with Right Ticks */}
            {weightTicks.map((tick) => (
              <View key={tick} style={styles.bmiGridRow}>
                <View style={styles.dashedLine} />
                <Text style={styles.bmiYAxisLabel}>
                  {tick.toFixed(1).replace('.', ',')}
                </Text>
              </View>
            ))}

            {/* SVG Plot Overlay: Target Line + Smooth Weight Curve + Interactive Dots */}
            {(() => {
              const chartH = 176;
              const padY = 8;
              const usableH = chartH - padY * 2;
              const scaleRange = Math.max(0.5, maxScale - minScale);
              const toY = (val: number) => {
                const frac = Math.max(0, Math.min(1, (val - minScale) / scaleRange));
                return padY + (1 - frac) * usableH;
              };

              const mapped = chartPoints.map((p) => {
                const x = Math.max(
                  12,
                  Math.min(plotAreaWidth - 14, p.xPercent * (plotAreaWidth - 28) + 14)
                );
                return { ...p, x, y: toY(p.weightKg) };
              });

              const activeIdx =
                selectedPointIndex !== null && mapped[selectedPointIndex]
                  ? selectedPointIndex
                  : mapped.length - 1;
              const activePt = mapped.length > 0 ? mapped[activeIdx] : null;
              const targetY = toY(targetWeight);

              const formatShortDate = (iso: string) => {
                const parts = iso.split('-');
                return parts.length === 3 ? `${parts[2]}/${parts[1]}` : iso;
              };

              return (
                <View style={styles.chartSvgOverlay}>
                  <Svg width={plotAreaWidth} height={chartH} pointerEvents="none">
                    <Defs>
                      <LinearGradient id="weightGradient" x1="0" y1="0" x2="0" y2="1">
                        <Stop offset="0" stopColor={c.brandSecondary} stopOpacity="0.28" />
                        <Stop offset="1" stopColor={c.brandSecondary} stopOpacity="0.02" />
                      </LinearGradient>
                    </Defs>

                    {/* Target Weight Line */}
                    <Line
                      x1={0}
                      y1={targetY}
                      x2={plotAreaWidth - 10}
                      y2={targetY}
                      stroke={c.textPrimary}
                      strokeWidth={1.6}
                      strokeDasharray="5 4"
                      opacity={0.75}
                    />
                    <Circle
                      cx={plotAreaWidth - 6}
                      cy={targetY}
                      r={4.5}
                      stroke={c.textPrimary}
                      strokeWidth={2}
                      fill={c.surfaceMid}
                    />

                    {/* Vertical guide line at selected point */}
                    {activePt && (
                      <Line
                        x1={activePt.x}
                        y1={padY}
                        x2={activePt.x}
                        y2={chartH - padY}
                        stroke={c.brandSecondary}
                        strokeWidth={1}
                        strokeDasharray="3 3"
                        opacity={0.4}
                      />
                    )}

                    {/* Real Data Points and Smooth Connecting Curve */}
                    {mapped.length === 0 ? (
                      <Line
                        x1={0}
                        y1={toY(latestWeight)}
                        x2={plotAreaWidth}
                        y2={toY(latestWeight)}
                        stroke={c.brandSecondary}
                        strokeWidth={1.5}
                        strokeDasharray="4 4"
                        opacity={0.35}
                      />
                    ) : mapped.length === 1 ? (
                      <React.Fragment>
                        <Line
                          x1={0}
                          y1={mapped[0].y}
                          x2={plotAreaWidth}
                          y2={mapped[0].y}
                          stroke={c.brandSecondary}
                          strokeWidth={1.8}
                          strokeDasharray="4 4"
                          opacity={0.45}
                        />
                        <Circle cx={mapped[0].x} cy={mapped[0].y} r={9} fill={c.brandSecondary} opacity={0.22} />
                        <Circle
                          cx={mapped[0].x}
                          cy={mapped[0].y}
                          r={5}
                          fill={c.brandSecondary}
                          stroke={c.surfaceMid}
                          strokeWidth={2}
                        />
                      </React.Fragment>
                    ) : (
                      (() => {
                        const curveD = buildSmoothPath(mapped);
                        const areaD = `${curveD} L ${mapped[mapped.length - 1].x.toFixed(1)} ${chartH - padY} L ${mapped[0].x.toFixed(1)} ${chartH - padY} Z`;
                        return (
                          <React.Fragment>
                            <Path d={areaD} fill="url(#weightGradient)" />
                            <Path
                              d={curveD}
                              stroke={c.brandSecondary}
                              strokeWidth={2.5}
                              fill="none"
                              strokeLinecap="round"
                            />
                            {mapped.map((pt, idx) => {
                              const isSelected = idx === activeIdx;
                              return (
                                <React.Fragment key={pt.date}>
                                  {isSelected && (
                                    <Circle
                                      cx={pt.x}
                                      cy={pt.y}
                                      r={9}
                                      fill={c.brandSecondary}
                                      opacity={0.22}
                                    />
                                  )}
                                  <Circle
                                    cx={pt.x}
                                    cy={pt.y}
                                    r={isSelected ? 5 : 3.8}
                                    fill={isSelected ? c.brandSecondary : c.surfaceMid}
                                    stroke={c.brandSecondary}
                                    strokeWidth={2}
                                  />
                                </React.Fragment>
                              );
                            })}
                          </React.Fragment>
                        );
                      })()
                    )}
                  </Svg>

                  {/* Interactive tap hit targets for each recorded point */}
                  {mapped.map((pt, idx) => (
                    <TouchableOpacity
                      key={`hit-${pt.date}`}
                      onPress={() => setSelectedPointIndex(idx)}
                      activeOpacity={0.8}
                      style={{
                        position: 'absolute',
                        left: pt.x - 16,
                        top: pt.y - 16,
                        width: 32,
                        height: 32,
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={`${pt.weightKg} kg ngày ${formatShortDate(pt.date)}`}
                    />
                  ))}

                  {/* Floating Value Badge above selected point */}
                  {activePt && (
                    <View
                      pointerEvents="none"
                      style={[
                        styles.pointBadge,
                        {
                          left: Math.max(0, Math.min(plotAreaWidth - 96, activePt.x - 48)),
                          top: activePt.y < 38 ? activePt.y + 12 : Math.max(2, activePt.y - 32),
                        },
                      ]}
                    >
                      <Text style={styles.pointBadgeText}>
                        {activePt.weightKg.toFixed(1).replace('.', ',')} kg • {formatShortDate(activePt.date)}
                      </Text>
                    </View>
                  )}
                </View>
              );
            })()}
          </View>

          {/* X-axis labels */}
          <View style={styles.weightXAxisRow}>
            {timeInfo.xLabels.map((lbl) => (
              <Text key={lbl} style={styles.xAxisLabel}>{lbl}</Text>
            ))}
          </View>

          {/* Chart Legend */}
          <View style={styles.legendRow}>
            <View style={styles.legendItem}>
              <View style={styles.legendTargetIcon}>
                <View style={styles.legendLineWhite} />
                <View style={styles.legendHollowCircle} />
                <View style={styles.legendLineWhite} />
              </View>
              <Text style={styles.legendText}>Đường mục tiêu</Text>
            </View>

            <View style={styles.legendItem}>
              <View style={styles.legendRecordedIcon}>
                <View style={styles.legendLinePurple} />
                <View style={styles.legendSolidDot} />
                <View style={styles.legendLinePurple} />
              </View>
              <Text style={styles.legendText}>Dữ liệu ghi nhận</Text>
            </View>
          </View>
        </View>

        {/* ── Banner: Connect Health Connect (if not connected) ── */}
        {!isConnected && (
          <TouchableOpacity
            style={styles.connectBanner}
            onPress={() => setShowConnectModal(true)}
            activeOpacity={0.85}
          >
            <View style={styles.healthConnectIconBox}>
              <Image
                source={images.healthConnectIcon}
                style={styles.healthConnectImg}
                resizeMode="contain"
              />
            </View>
            <Text style={styles.connectBannerText}>
              Kết nối Health Connect để tự động cập nhật.{' '}
              <Text style={styles.connectBannerLink}>Kết nối ngay</Text>
            </Text>
          </TouchableOpacity>
        )}

        {/* ── 3 Stats Cards: BAN ĐẦU | HIỆN TẠI | THAY ĐỔI ─────── */}
        <View style={styles.threeStatsRow}>
          <View style={styles.statBox}>
            <Text style={styles.statBoxLabel}>BAN ĐẦU</Text>
            <Text style={styles.statBoxValue}>
              {formatNumber(initialWeight)}{' '}
              <Text style={styles.statBoxUnit}>kg</Text>
            </Text>
          </View>

          <TouchableOpacity
            style={styles.statBox}
            onPress={() => navigation.navigate('RecordWeight')}
            activeOpacity={0.7}
          >
            <Text style={styles.statBoxLabel}>HIỆN TẠI</Text>
            <Text style={styles.statBoxValue}>
              {formatNumber(latestWeight)}{' '}
              <Text style={styles.statBoxUnit}>kg</Text>
            </Text>
          </TouchableOpacity>

          <View style={styles.statBox}>
            <Text style={styles.statBoxLabel}>THAY ĐỔI</Text>
            <Text style={styles.statBoxValue}>
              {weightDifference > 0 ? `+${weightDifference}` : `${weightDifference}`}{' '}
              <Text style={styles.statBoxUnit}>kg</Text>
            </Text>
          </View>
        </View>

        {/* ── Section: Hình ảnh tiến trình ────────────────────── */}
        <Text style={styles.sectionHeading}>Hình ảnh tiến trình</Text>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.progressPhotosRow}
        >
          <TouchableOpacity
            style={styles.addPhotoDashedBtn}
            onPress={() => navigation.navigate('RecordWeight')}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Ghi lại cân nặng"
          >
            <PlusIcon size={24} color={c.textSecondary} strokeWidth={2} />
          </TouchableOpacity>

          {[...sortedWeightLogs].reverse().map((entry) => {
            const parts = entry.date.split('-');
            const shortDate = parts.length === 3 ? `${parts[2]}/${parts[1]}` : entry.date;
            const hasCustomPhoto = Boolean(entry.photoUri);
            return (
              <TouchableOpacity
                key={entry.date}
                style={styles.progressPhotoCard}
                onPress={() =>
                  navigation.navigate('RecordWeight', {
                    initialWeight: entry.weightKg,
                    date: entry.date,
                  })
                }
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel={`Cân nặng ${entry.weightKg} kg ngày ${shortDate}`}
              >
                <Image
                  source={hasCustomPhoto ? { uri: entry.photoUri } : images.weightScale}
                  style={hasCustomPhoto ? styles.progressPhotoImg : styles.progressDefaultImg}
                  resizeMode={hasCustomPhoto ? 'cover' : 'contain'}
                />
                <View style={styles.progressPhotoOverlay}>
                  <Text style={styles.progressPhotoWeight}>
                    {entry.weightKg.toFixed(1).replace('.', ',')} kg
                  </Text>
                  <Text style={styles.progressPhotoDate}>{shortDate}</Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Chia sẻ hành trình button */}
        <TouchableOpacity
          style={styles.shareJourneyBtn}
          onPress={() => setShowShareModal(true)}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Chia sẻ hành trình"
        >
          <AppText variant="labelLg" color={c.onBrand} style={styles.shareJourneyBtnText}>
            Chia sẻ hành trình
          </AppText>
        </TouchableOpacity>

        {/* ── Section: Chỉ số BMI ────────────────────────────── */}
        <View style={styles.bmiCard}>
          {/* Header */}
          <View style={styles.bmiHeaderRow}>
            <Text style={styles.bmiCardTitle}>Chỉ số BMI</Text>
            <InfoIcon size={16} color={c.textSecondary} />
          </View>

          {/* Metric Row */}
          <View style={styles.bmiMetricRow}>
            <View style={styles.bmiMetricCol}>
              <Text style={styles.bmiColLabel}>BMI</Text>
              <View style={styles.bmiStatusRow}>
                {bmiStatus.type === 'normal' ? (
                  <CircleCheckIcon size={18} color={bmiStatus.color} />
                ) : bmiStatus.type === 'danger' ? (
                  <CircleAlertIcon size={18} color={bmiStatus.color} />
                ) : (
                  <TriangleAlertIcon size={18} color={bmiStatus.color} />
                )}
                <Text style={[styles.bmiStatusText, { color: bmiStatus.color }]}>
                  {bmiStatus.label}
                </Text>
              </View>
            </View>
          </View>

          {/* BMI Chart */}
          <View
            style={styles.bmiChartArea}
            onLayout={(e) => {
              const w = e.nativeEvent.layout.width;
              if (w > 60) setBmiPlotWidth(w - 40);
            }}
          >
            <Text style={styles.bmiRightHeader}>BMI</Text>

            {bmiTicks.map((tick) => (
              <View key={tick} style={styles.bmiGridRow}>
                <View style={styles.dashedLine} />
                <Text style={styles.bmiYAxisLabel}>
                  {tick.toFixed(1).replace('.', ',')}
                </Text>
              </View>
            ))}

            {/* SVG BMI Trend Curve + Current BMI Badge */}
            {(() => {
              const chartH = 160;
              const padY = 8;
              const usableH = chartH - padY * 2;
              const range = Math.max(0.5, maxBmiTick - minBmiTick);
              const toY = (val: number) => {
                const frac = Math.max(0, Math.min(1, (val - minBmiTick) / range));
                return padY + (1 - frac) * usableH;
              };
              const mapped = bmiPoints.map((p) => ({
                ...p,
                x: Math.max(12, Math.min(bmiPlotWidth - 14, p.xPercent * (bmiPlotWidth - 28) + 14)),
                y: toY(p.bmi),
              }));
              const activePt =
                mapped.length > 0
                  ? { x: mapped[mapped.length - 1].x, y: mapped[mapped.length - 1].y, bmi: mapped[mapped.length - 1].bmi }
                  : { x: 24, y: toY(bmiValue), bmi: bmiValue };

              return (
                <View style={styles.bmiSvgOverlay} pointerEvents="none">
                  <Svg width={bmiPlotWidth} height={chartH}>
                    {mapped.length === 0 ? (
                      <React.Fragment>
                        <Circle cx={activePt.x} cy={activePt.y} r={8} fill={bmiStatus.color} opacity={0.2} />
                        <Circle
                          cx={activePt.x}
                          cy={activePt.y}
                          r={5}
                          stroke={bmiStatus.color}
                          strokeWidth={2.5}
                          fill={c.surfaceMid}
                        />
                      </React.Fragment>
                    ) : mapped.length === 1 ? (
                      <React.Fragment>
                        <Circle cx={mapped[0].x} cy={mapped[0].y} r={8} fill={bmiStatus.color} opacity={0.2} />
                        <Circle
                          cx={mapped[0].x}
                          cy={mapped[0].y}
                          r={5}
                          stroke={bmiStatus.color}
                          strokeWidth={2.5}
                          fill={c.surfaceMid}
                        />
                      </React.Fragment>
                    ) : (
                      <React.Fragment>
                        <Path
                          d={buildSmoothPath(mapped)}
                          stroke={bmiStatus.color}
                          strokeWidth={2.2}
                          fill="none"
                          strokeLinecap="round"
                        />
                        {mapped.map((pt, idx) => (
                          <Circle
                            key={pt.date}
                            cx={pt.x}
                            cy={pt.y}
                            r={idx === mapped.length - 1 ? 5 : 3.5}
                            stroke={bmiStatus.color}
                            strokeWidth={2}
                            fill={idx === mapped.length - 1 ? bmiStatus.color : c.surfaceMid}
                          />
                        ))}
                      </React.Fragment>
                    )}
                  </Svg>

                  {/* Compact Current BMI Badge */}
                  <View
                    style={[
                      styles.pointBadge,
                      {
                        backgroundColor: bmiStatus.color,
                        left: Math.max(0, Math.min(bmiPlotWidth - 68, activePt.x - 34)),
                        top: activePt.y < 34 ? activePt.y + 10 : Math.max(2, activePt.y - 30),
                      },
                    ]}
                  >
                    <Text style={styles.pointBadgeText}>
                      BMI {activePt.bmi.toFixed(1).replace('.', ',')}
                    </Text>
                  </View>
                </View>
              );
            })()}
          </View>

          {/* X-axis aligned with active timeframe */}
          <View style={styles.bmiXAxisRow}>
            {timeInfo.xLabels.map((m) => (
              <Text key={m} style={styles.bmiXAxisLabel}>{m}</Text>
            ))}
          </View>
        </View>

        {/* ── Bottom Actions List ───────────────────────────── */}
        {/* <View style={styles.bottomActionsCard}>
          <TouchableOpacity
            style={styles.actionRow}
            onPress={() => navigation.navigate('RecordWeight')}
            activeOpacity={0.7}
          >
            <Text style={styles.actionRowTitle}>Nhật ký cân nặng</Text>
            <View style={styles.actionRowRight}>
              <Text style={styles.actionRowValue}>Xem lịch sử</Text>
              <ChevronRightIcon size={16} color={c.textSecondary} />
            </View>
          </TouchableOpacity>
        </View> */}
      </ScrollView>

      {/* ── Health Connect Modal ────────────────────────────── */}
      <StepConnectModal
        visible={showConnectModal}
        type="step"
        title="Kallo cần quyền truy cập dữ liệu cân nặng"
        description="Kết nối với Health Connect để Kallo có thể đồng bộ cân nặng tự động từ cân thông minh của bạn."
        onClose={() => setShowConnectModal(false)}
        onSuccess={() => setShowConnectModal(false)}
      />

      {/* ── Chia sẻ hành trình Modal ─────────────────────────── */}
      <ShareJourneyModal
        visible={showShareModal}
        onClose={() => setShowShareModal(false)}
        initialWeight={initialWeight}
        currentWeight={latestWeight}
        startDate={
          sortedWeightLogs.length > 0 && sortedWeightLogs[0].date
            ? sortedWeightLogs[0].date.split('-').reverse().join('/')
            : undefined
        }
        currentDate={
          sortedWeightLogs.length > 0 && sortedWeightLogs[sortedWeightLogs.length - 1].date
            ? sortedWeightLogs[sortedWeightLogs.length - 1].date.split('-').reverse().join('/')
            : undefined
        }
        startPhotoUri={sortedWeightLogs[0]?.photoUri}
        currentPhotoUri={sortedWeightLogs[sortedWeightLogs.length - 1]?.photoUri}
      />
    </View>
  );
}

function createStyles(theme: ThemeContextValue) {
  const { colors: c, spacing: s, radii: r } = theme;

  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: c.canvasBase,
    },
    header: {
      height: 50,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
    },
    headerBtn: {
      width: 40,
      height: 40,
      justifyContent: 'center',
      alignItems: 'center',
    },
    headerUpdateBtn: {
      paddingHorizontal: 16,
      paddingVertical: 7,
      borderRadius: r.full,
      backgroundColor: c.brandPrimary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerUpdateBtnText: {
      fontSize: 13,
      fontWeight: '600',
    },
    headerTitle: {
      color: c.textPrimary,
      fontSize: 18,
      fontWeight: '700',
    },
    scrollContent: {
      paddingTop: 8,
    },
    tabContainer: {
      flexDirection: 'row',
      backgroundColor: c.surfaceMid,
      borderRadius: 24,
      padding: 4,
      marginHorizontal: 16,
      marginBottom: 14,
    },
    tabPill: {
      flex: 1,
      paddingVertical: 10,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 20,
    },
    tabPillActive: {
      backgroundColor: c.surfaceHigh,
    },
    tabText: {
      color: c.textSecondary,
      fontSize: 14,
      fontWeight: '600',
    },
    tabTextActive: {
      color: c.textPrimary,
      fontWeight: '700',
    },
    dateNavigator: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 16,
      marginBottom: 18,
    },
    dateNavBtn: {
      padding: 6,
    },
    dateRangeText: {
      color: c.textPrimary,
      fontSize: 15,
      fontWeight: '600',
    },
    sectionHeading: {
      color: c.textPrimary,
      fontSize: 18,
      fontWeight: '700',
      paddingHorizontal: 16,
      marginBottom: 12,
    },
    chartCard: {
      backgroundColor: c.surfaceMid,
      borderRadius: 18,
      borderColor: c.border,
      marginHorizontal: 16,
      padding: 18,
      overflow: 'hidden',
      position: 'relative',
      marginBottom: 16,
    },
    weightTargetPill: {
      marginLeft: 'auto',
      backgroundColor: c.surfaceHigh,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 12,
    },
    weightTargetPillText: {
      color: c.textSecondary,
      fontSize: 11,
      fontWeight: '600',
    },
    weightSubStatus: {
      fontSize: 12,
      fontWeight: '600',
      marginTop: 2,
    },
    chartPlotArea: {
      height: 176,
      position: 'relative',
      justifyContent: 'space-between',
      marginTop: 12,
    },
    gridRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    yAxisLabel: {
      width: 26,
      color: c.textSecondary,
      fontSize: 12,
      fontWeight: '500',
    },
    dashedLine: {
      flex: 1,
      height: 1,
      borderWidth: 0.5,
      borderColor: c.surfaceBorder,
      borderStyle: 'dashed',
    },
    chartSvgOverlay: {
      position: 'absolute',
      left: 0,
      top: 0,
      bottom: 0,
      right: 40,
    },
    bmiSvgOverlay: {
      position: 'absolute',
      left: 0,
      top: 0,
      bottom: 0,
      right: 40,
    },
    weightXAxisRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      paddingRight: 40,
      marginTop: 10,
    },
    pointBadge: {
      position: 'absolute',
      backgroundColor: c.brandPrimary,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.15,
      shadowRadius: 4,
      elevation: 3,
    },
    pointBadgeText: {
      color: '#FFFFFF',
      fontSize: 11,
      fontWeight: '700',
      fontFamily: 'PlusJakartaSans_700Bold',
    },
    targetWeightLineContainer: {
      position: 'absolute',
      left: 32,
      right: 8,
      flexDirection: 'row',
      alignItems: 'center',
    },
    targetLineSolid: {
      flex: 1,
      height: 2.5,
      backgroundColor: c.textPrimary,
      borderRadius: 1,
    },
    targetCircleHandle: {
      width: 10,
      height: 10,
      borderRadius: 5,
      borderWidth: 2.5,
      borderColor: c.textPrimary,
      backgroundColor: c.surfaceMid,
      marginLeft: -2,
    },
    recordedWeightLineContainer: {
      position: 'absolute',
      left: 32,
      right: 70,
      flexDirection: 'row',
      alignItems: 'center',
    },
    recordedLineSolid: {
      flex: 1,
      height: 2.5,
      backgroundColor: c.brandSecondary,
      borderRadius: 1,
    },
    recordedDotStart: {
      width: 8,
      height: 8,
      borderRadius: 4,
      borderWidth: 2,
      borderColor: c.brandSecondary,
      backgroundColor: c.surfaceMid,
    },
    recordedDotEnd: {
      width: 8,
      height: 8,
      borderRadius: 4,
      borderWidth: 2,
      borderColor: c.brandSecondary,
      backgroundColor: c.surfaceMid,
    },
    xAxisRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      paddingLeft: 32,
      paddingRight: 6,
      marginTop: 8,
    },
    xAxisLabel: {
      color: c.textSecondary,
      fontSize: 11,
      fontWeight: '600',
    },
    legendRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 24,
      marginTop: 16,
      paddingTop: 12,
      borderTopWidth: 1,
      borderTopColor: c.surfaceBorder,
    },
    legendItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    legendTargetIcon: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    legendLineWhite: {
      width: 8,
      height: 2,
      backgroundColor: c.textPrimary,
    },
    legendHollowCircle: {
      width: 8,
      height: 8,
      borderRadius: 4,
      borderWidth: 2,
      borderColor: c.textPrimary,
      backgroundColor: c.surfaceMid,
    },
    legendRecordedIcon: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    legendLinePurple: {
      width: 8,
      height: 2,
      backgroundColor: c.brandSecondary,
    },
    legendSolidDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      borderWidth: 2,
      borderColor: c.brandSecondary,
      backgroundColor: c.surfaceMid,
    },
    legendText: {
      color: c.textSecondary,
      fontSize: 12,
      fontWeight: '500',
    },
    connectBanner: {
      backgroundColor: c.surfaceHigh,
      borderRadius: 14,
      padding: 12,
      marginHorizontal: 16,
      marginBottom: 16,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    healthConnectIconBox: {
      width: 38,
      height: 38,
      borderRadius: 10,
      backgroundColor: c.onBrand,
      alignItems: 'center',
      justifyContent: 'center',
    },
    healthConnectImg: {
      width: 26,
      height: 26,
    },
    connectBannerText: {
      flex: 1,
      color: c.textPrimary,
      fontSize: 13,
      lineHeight: 18,
    },
    connectBannerLink: {
      color: c.brandSecondary,
      fontWeight: '700',
    },
    threeStatsRow: {
      flexDirection: 'row',
      gap: 10,
      marginHorizontal: 16,
      marginBottom: 20,
    },
    statBox: {
      flex: 1,
      backgroundColor: c.surface,
      borderRadius: 16,
      borderColor: c.border,
      paddingVertical: 14,
      paddingHorizontal: 8,
      alignItems: 'center',
    },
    statBoxLabel: {
      color: c.textSecondary,
      fontSize: 11,
      fontWeight: '700',
      marginBottom: 6,
    },
    statBoxValue: {
      color: c.brandSecondary,
      fontSize: 22,
      fontWeight: '800',
    },
    statBoxUnit: {
      color: c.brandSecondary,
      fontSize: 13,
      fontWeight: '600',
    },
    progressPhotosRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 16,
      marginBottom: 14,
    },
    addPhotoDashedBtn: {
      width: 82,
      height: 102,
      borderRadius: 16,
      borderWidth: 1.5,
      borderColor: c.surfaceBorder,
      borderStyle: 'dashed',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.surfaceMid,
    },
    progressPhotoCard: {
      width: 82,
      height: 102,
      borderRadius: 16,
      overflow: 'hidden',
      backgroundColor: c.surfaceHigh,
      borderWidth: 1,
      borderColor: c.surfaceBorder,
      alignItems: 'center',
      justifyContent: 'center',
      position: 'relative',
    },
    progressPhotoImg: {
      width: '100%',
      height: '100%',
    },
    progressDefaultImg: {
      width: 54,
      height: 54,
      marginBottom: 22,
    },
    progressPhotoOverlay: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(16, 12, 26, 0.72)',
      paddingVertical: 4,
      paddingHorizontal: 6,
      alignItems: 'center',
    },
    progressPhotoWeight: {
      color: '#FFFFFF',
      fontSize: 11,
      fontWeight: '700',
    },
    progressPhotoDate: {
      color: 'rgba(255, 255, 255, 0.8)',
      fontSize: 9.5,
      fontWeight: '500',
    },
    shareJourneyBtn: {
      backgroundColor: c.brandPrimary,
      height: 48,
      borderRadius: r.full,
      marginHorizontal: 16,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 16,
      shadowColor: c.brandPrimary,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.2,
      shadowRadius: 8,
      elevation: 3,
    },
    shareJourneyBtnText: {
      fontSize: 15,
      fontWeight: '600',
    },
    bmiCard: {
      backgroundColor: c.surfaceMid,
      borderRadius: 18,
      marginHorizontal: 16,
      padding: 18,
      marginBottom: 16,
    },
    bmiHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginBottom: 14,
    },
    bmiCardTitle: {
      color: c.textPrimary,
      fontSize: 17,
      fontWeight: '700',
    },
    bmiMetricRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginBottom: 18,
    },
    bmiMetricCol: {},
    bmiStatusRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    bmiColLabel: {
      color: c.textSecondary,
      fontSize: 13,
      marginBottom: 4,
    },
    bmiStatusText: {
      fontSize: 18,
      fontWeight: '700',
    },
    bmiTrendCol: {
      alignItems: 'flex-end',
    },
    bmiTrendValue: {
      color: c.textPrimary,
      fontSize: 18,
      fontWeight: '700',
    },
    bmiChartArea: {
      height: 160,
      position: 'relative',
      justifyContent: 'space-between',
    },
    bmiRightHeader: {
      position: 'absolute',
      right: 0,
      top: -18,
      color: c.textSecondary,
      fontSize: 11,
      fontWeight: '600',
    },
    bmiGridRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    bmiYAxisLabel: {
      width: 32,
      color: c.textSecondary,
      fontSize: 11,
      fontWeight: '500',
      textAlign: 'right',
    },
    bmiPlotMarker: {
      position: 'absolute',
      left: 40,
    },
    bmiMarkerHollowDot: {
      width: 10,
      height: 10,
      borderRadius: 5,
      borderWidth: 2.5,
      borderColor: c.textPrimary,
      backgroundColor: c.surfaceMid,
    },
    bmiXAxisRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      paddingRight: 34,
      marginTop: 8,
    },
    bmiXAxisLabel: {
      color: c.textSecondary,
      fontSize: 10,
      fontWeight: '500',
    },
    bottomActionsCard: {
      backgroundColor: c.surfaceMid,
      borderRadius: 16,
      marginHorizontal: 16,
      overflow: 'hidden',
    },
    actionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingVertical: 18,
    },
    actionRowTitle: {
      color: c.textPrimary,
      fontSize: 15,
      fontWeight: '600',
    },
    actionRowRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    actionRowValue: {
      color: c.textSecondary,
      fontSize: 14,
    },
    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0, 0, 0, 0.7)',
      justifyContent: 'center',
      alignItems: 'center',
      padding: 24,
    },
    modalCard: {
      width: '100%',
      backgroundColor: c.surfaceMid,
      borderRadius: 20,
      padding: 20,
    },
    modalHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 20,
    },
    modalTitle: {
      color: c.textPrimary,
      fontSize: 17,
      fontWeight: '700',
    },
    weightInputRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.surfaceHigh,
      borderRadius: 14,
      paddingVertical: 12,
      paddingHorizontal: 16,
      marginBottom: 20,
    },
    weightTextInput: {
      color: c.textPrimary,
      fontSize: 28,
      fontWeight: '800',
      textAlign: 'center',
      minWidth: 80,
    },
    weightInputUnit: {
      color: c.brandSecondary,
      fontSize: 18,
      fontWeight: '700',
      marginLeft: 8,
    },
    saveWeightBtn: {
      backgroundColor: c.brandPrimary,
      height: 48,
      borderRadius: 24,
      alignItems: 'center',
      justifyContent: 'center',
    },
    saveWeightBtnText: {
      color: c.onBrand,
      fontSize: 16,
      fontWeight: '700',
    },
  });
}
