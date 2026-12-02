// ─── HomeWidgets — các khối lặp lại của Home Dashboard ────────────────────────
// MacroColumn   : 1 cột dinh dưỡng (đạm / đường bột / chất béo)
// ActivityGrid  : lưới 2 × 3 nút hoạt động tập luyện
// WeightChart   : biểu đồ cân nặng (lưới + đường + điểm)
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop, Text as SvgText } from 'react-native-svg';
import { AppCard, AppText, ProgressBar } from '@/components/common';
import { useTheme } from '@/theme';
import { FoodThumbnail } from '../../components/FoodThumbnail';
import type { Food, FoodLog } from '../../types';
import { formatNumber, mealLabel } from '../../utils';
import { getLogNutrition } from '../FoodDiary/diaryUtils';
import type { HomeDashboardStyles } from './HomeDashboardScreen.styles';
import {
  BicycleIcon,
  ChevronRightIcon,
  MoreActivitiesIcon,
  PickleballIcon,
  RunningIcon,
  ShuttlecockIcon,
  YogaIcon,
  type IconProps,
} from '@/components/icons';

// ─── MacroColumn ──────────────────────────────────────────────────────────────

type MacroColumnProps = {
  styles: HomeDashboardStyles;
  title: string;
  icon: React.ReactNode;
  current: number;
  goal: number;
  color?: string;
  onPress?: () => void;
};

export function MacroColumn({ styles, title, icon, current, goal, color, onPress }: MacroColumnProps) {
  const { colors } = useTheme();
  // ProgressBar tự clamp 0–1; ở đây chỉ cần chặn chia cho 0
  const ratio = goal > 0 ? current / goal : 0;
  const thumbPercent = Math.min(95, Math.max(0, ratio * 100));

  const content = (
    <>
      <View style={styles.macroHeaderRow}>
        {icon}
        <AppText variant="labelMd" numberOfLines={1} style={styles.macroColTitle}>
          {title}
        </AppText>
      </View>
      <View style={styles.macroBarWrap}>
        <ProgressBar value={ratio} height={8} color={color ?? colors.brandAction} />
        <View style={[styles.macroThumb, { left: `${thumbPercent}%` }]} />
      </View>
      <View style={styles.macroValuesRow}>
        <AppText variant="headlineSm" style={styles.macroCurrentValue}>
          {formatNumber(current)}
        </AppText>
        <AppText variant="bodySm" color={colors.textSecondary} style={styles.macroGoalValue}>
          / {formatNumber(goal)}g
        </AppText>
      </View>
    </>
  );

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Xem hướng dẫn ${title}`}
        style={({ pressed }) => [styles.macroCol, pressed && styles.pressedOpacity]}
        onPress={onPress}
      >
        {content}
      </Pressable>
    );
  }

  return <View style={styles.macroCol}>{content}</View>;
}

// ─── ActivityGrid ─────────────────────────────────────────────────────────────

type ActivityEntry = {
  label: string;
  Icon: React.ComponentType<any>;
};

const ACTIVITIES: ActivityEntry[] = [
  { label: 'Chạy bộ', Icon: RunningIcon },
  { label: 'Đạp xe', Icon: BicycleIcon },
  { label: 'Cầu lông', Icon: ShuttlecockIcon },
  { label: 'Pickleball', Icon: PickleballIcon },
  { label: 'Yoga', Icon: YogaIcon },
  { label: 'Khác', Icon: MoreActivitiesIcon },
];

const ACTIVITY_ROWS: ActivityEntry[][] = [ACTIVITIES.slice(0, 3), ACTIVITIES.slice(3)];

type ActivityGridProps = {
  styles: HomeDashboardStyles;
  onSelect: (activityLabel: string) => void;
};

export function ActivityGrid({ styles, onSelect }: ActivityGridProps) {
  const { colors } = useTheme();

  return (
    <AppCard padding={0} style={styles.activityGridCard}>
      {ACTIVITY_ROWS.map((row, rowIndex) => (
        <View key={`activity-row-${rowIndex}`} style={styles.activityRow}>
          {row.map(({ label, Icon }) => (
            <Pressable
              key={label}
              accessibilityRole="button"
              accessibilityLabel={label}
              onPress={() => onSelect(label)}
              style={({ pressed }) => [styles.activityItem, pressed && styles.pressedOpacity]}
            >
              <View style={styles.activityCircle}>
                <Icon size={24} color={colors.textPrimary} cutoutColor={colors.surfaceHigh} />
              </View>
              <AppText variant="labelMd" align="center" style={styles.activityLabel}>
                {label}
              </AppText>
            </Pressable>
          ))}
        </View>
      ))}
    </AppCard>
  );
}

// ─── WeightChart ──────────────────────────────────────────────────────────────

const CHART_HEIGHT = 128;
const PLOT_TOP = 20;
const PLOT_BOTTOM = 104;
const Y_AXIS_WIDTH = 36;

export type DashboardWeightPoint = {
  date: string;
  weightKg: number;
};

type WeightChartProps = {
  width: number;
  weight: number;
  targetWeight?: number;
  points?: DashboardWeightPoint[];
};

function buildSmoothCurve(pts: Array<{ x: number; y: number }>): string {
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
}

function formatShortDay(iso: string): string {
  const parts = iso.split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}` : iso;
}

export function WeightChart({ width, weight, targetWeight, points = [] }: WeightChartProps) {
  const { colors, typography } = useTheme();
  const plotLeft = 8;
  const plotRight = Math.max(plotLeft + 80, width - Y_AXIS_WIDTH);
  const plotW = plotRight - plotLeft;
  const plotH = PLOT_BOTTOM - PLOT_TOP;

  // Keep up to the 10 most recent entries chronologically
  const visiblePoints: DashboardWeightPoint[] =
    points.length > 0 ? points.slice(-10) : [{ date: '', weightKg: weight }];

  const allValues = visiblePoints.map((p) => p.weightKg);
  if (typeof targetWeight === 'number' && Number.isFinite(targetWeight) && targetWeight > 0) {
    allValues.push(targetWeight);
  }

  const minRaw = Math.min(...allValues);
  const maxRaw = Math.max(...allValues);
  const rawSpan = maxRaw - minRaw;

  let step = 0.5;
  if (rawSpan <= 1.5) step = 0.5;
  else if (rawSpan <= 4) step = 1;
  else if (rawSpan <= 8) step = 2;
  else if (rawSpan <= 14) step = 3;
  else step = Math.ceil(rawSpan / 4);

  const center = (minRaw + maxRaw) / 2;
  let minVal = Math.floor((center - step * 2) / step) * step;
  let maxVal = minVal + step * 4;
  while (maxVal < maxRaw + step * 0.25) {
    minVal += step;
    maxVal += step;
  }
  while (minVal > minRaw - step * 0.25) {
    minVal -= step;
    maxVal -= step;
  }

  const ticks: number[] = [];
  for (let i = 4; i >= 0; i--) {
    ticks.push(Number((minVal + i * step).toFixed(1)));
  }
  const minScale = ticks[ticks.length - 1];
  const maxScale = ticks[0];
  const scaleRange = Math.max(0.5, maxScale - minScale);

  const toY = (val: number) => {
    const frac = Math.max(0, Math.min(1, (val - minScale) / scaleRange));
    return PLOT_TOP + (1 - frac) * plotH;
  };

  const mapped = visiblePoints.map((p, idx) => {
    const x =
      visiblePoints.length === 1
        ? plotLeft + plotW * 0.25
        : plotLeft + 10 + (idx / (visiblePoints.length - 1)) * (plotW - 20);
    return { ...p, x, y: toY(p.weightKg) };
  });

  const lastPt = mapped[mapped.length - 1];
  const hasTarget = typeof targetWeight === 'number' && Number.isFinite(targetWeight) && targetWeight > 0;
  const targetY = hasTarget ? toY(targetWeight!) : null;

  // Pick up to 4 evenly spaced x-axis labels
  const xLabels: Array<{ x: number; text: string }> = [];
  const datedPoints = mapped.filter((p) => Boolean(p.date));
  if (datedPoints.length === 1) {
    xLabels.push({ x: datedPoints[0].x, text: formatShortDay(datedPoints[0].date) });
  } else if (datedPoints.length > 1) {
    const indices = new Set<number>([
      0,
      Math.floor((datedPoints.length - 1) / 2),
      datedPoints.length - 1,
    ]);
    Array.from(indices)
      .sort((a, b) => a - b)
      .forEach((idx) => {
        xLabels.push({ x: datedPoints[idx].x, text: formatShortDay(datedPoints[idx].date) });
      });
  }

  return (
    <Svg width={width} height={CHART_HEIGHT}>
      <Defs>
        <LinearGradient id="dashWeightGrad" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={colors.brandSecondary} stopOpacity="0.26" />
          <Stop offset="1" stopColor={colors.brandSecondary} stopOpacity="0.02" />
        </LinearGradient>
      </Defs>

      {/* Unit header above right Y-axis */}
      <SvgText
        x={width - 2}
        y={10}
        fill={colors.textSecondary}
        fontSize={10}
        fontWeight="600"
        textAnchor="end"
        fontFamily={typography.labelSm.fontFamily}
      >
        kg
      </SvgText>

      {/* Horizontal dashed grid lines + right Y-axis ticks */}
      {ticks.map((tick) => {
        const y = toY(tick);
        return (
          <React.Fragment key={`t-${tick}`}>
            <Line
              x1={plotLeft}
              y1={y}
              x2={plotRight}
              y2={y}
              stroke={colors.surfaceBorder}
              strokeOpacity={0.75}
              strokeWidth={1}
              strokeDasharray="3 3"
            />
            <SvgText
              x={width - 2}
              y={y + 3.5}
              fill={colors.textSecondary}
              fontSize={10.5}
              fontWeight="500"
              textAnchor="end"
              fontFamily={typography.labelSm.fontFamily}
            >
              {tick.toFixed(1).replace('.', ',')}
            </SvgText>
          </React.Fragment>
        );
      })}

      {/* Target weight dashed reference line */}
      {targetY !== null && (
        <React.Fragment>
          <Line
            x1={plotLeft}
            y1={targetY}
            x2={plotRight - 8}
            y2={targetY}
            stroke={colors.textPrimary}
            strokeOpacity={0.65}
            strokeWidth={1.5}
            strokeDasharray="4 4"
          />
          <Circle
            cx={plotRight - 4}
            cy={targetY}
            r={3.5}
            stroke={colors.textPrimary}
            strokeWidth={1.8}
            fill={colors.surfaceMid}
          />
        </React.Fragment>
      )}

      {/* Recorded weight curve / single point */}
      {mapped.length === 1 ? (
        <React.Fragment>
          <Line
            x1={plotLeft}
            y1={lastPt.y}
            x2={plotRight}
            y2={lastPt.y}
            stroke={colors.brandSecondary}
            strokeWidth={1.6}
            strokeDasharray="4 4"
            strokeOpacity={0.45}
          />
          <Circle cx={lastPt.x} cy={lastPt.y} r={8.5} fill={colors.brandSecondary} fillOpacity={0.2} />
          <Circle
            cx={lastPt.x}
            cy={lastPt.y}
            r={4.5}
            fill={colors.brandSecondary}
            stroke={colors.surfaceMid}
            strokeWidth={2}
          />
        </React.Fragment>
      ) : (
        (() => {
          const curveD = buildSmoothCurve(mapped);
          const areaD = `${curveD} L ${lastPt.x.toFixed(1)} ${PLOT_BOTTOM} L ${mapped[0].x.toFixed(1)} ${PLOT_BOTTOM} Z`;
          return (
            <React.Fragment>
              <Path d={areaD} fill="url(#dashWeightGrad)" />
              <Path
                d={curveD}
                stroke={colors.brandSecondary}
                strokeWidth={2.4}
                fill="none"
                strokeLinecap="round"
              />
              {mapped.map((pt, idx) => {
                const isLast = idx === mapped.length - 1;
                return (
                  <React.Fragment key={`p-${pt.date}-${idx}`}>
                    {isLast && (
                      <Circle cx={pt.x} cy={pt.y} r={8.5} fill={colors.brandSecondary} fillOpacity={0.2} />
                    )}
                    <Circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isLast ? 4.5 : 3.2}
                      fill={isLast ? colors.brandSecondary : colors.surfaceMid}
                      stroke={colors.brandSecondary}
                      strokeWidth={1.8}
                    />
                  </React.Fragment>
                );
              })}
            </React.Fragment>
          );
        })()
      )}

      {/* Latest weight value annotation */}
      <SvgText
        x={Math.max(plotLeft + 20, Math.min(plotRight - 20, lastPt.x))}
        y={lastPt.y < PLOT_TOP + 16 ? lastPt.y + 16 : lastPt.y - 10}
        fill={colors.brandPrimary}
        fontSize={11}
        fontWeight="700"
        textAnchor="middle"
        fontFamily={typography.labelLg.fontFamily}
      >
        {lastPt.weightKg.toFixed(1).replace('.', ',')} kg
      </SvgText>

      {/* X-axis date labels */}
      {xLabels.map((lbl, idx) => (
        <SvgText
          key={`x-${idx}`}
          x={Math.max(plotLeft + 14, Math.min(plotRight - 14, lbl.x))}
          y={CHART_HEIGHT - 4}
          fill={colors.textSecondary}
          fontSize={10}
          fontWeight="500"
          textAnchor="middle"
          fontFamily={typography.labelSm.fontFamily}
        >
          {lbl.text}
        </SvgText>
      ))}
    </Svg>
  );
}

// ─── RecentDiaryCard ──────────────────────────────────────────────────────────

const MAX_RECENT_DIARY_ITEMS = 4;

type RecentDiaryCardProps = {
  styles: HomeDashboardStyles;
  logs: FoodLog[];
  foods: Food[];
  onPressLog: (log: FoodLog) => void;
  onPressSeeAll: () => void;
};

/** Thẻ hiển thị các món ăn đã ghi gần đây trong ngày trên Dashboard */
export function RecentDiaryCard({
  styles,
  logs,
  foods,
  onPressLog,
  onPressSeeAll,
}: RecentDiaryCardProps) {
  const { colors } = useTheme();
  const visibleLogs = logs.slice(0, MAX_RECENT_DIARY_ITEMS);
  const remainingCount = logs.length - visibleLogs.length;

  return (
    <AppCard padding={0} style={styles.recentDiaryCard}>
      {visibleLogs.map((log, index) => {
        const nutrition = getLogNutrition(log, foods);
        const food = foods.find((f) => f.id === log.foodId);
        const thumbnailUri = log.imageUri || food?.imageUrl;
        const metaParts = [mealLabel(log.meal)];
        if (log.time) metaParts.push(log.time);
        metaParts.push(`${Math.round(log.grams)}g`);

        return (
          <Pressable
            key={log.id}
            accessibilityRole="button"
            accessibilityLabel={`Xem chi tiết ${log.foodName}`}
            onPress={() => onPressLog(log)}
            style={({ pressed }) => [
              styles.recentDiaryRow,
              index > 0 && styles.recentDiaryRowBorder,
              pressed && styles.pressedOpacity,
            ]}
          >
            <FoodThumbnail
              uri={thumbnailUri}
              size={44}
              borderRadius={12}
              accessibilityLabel={log.foodName}
            />

            <View style={styles.recentDiaryInfo}>
              <AppText variant="labelLg" color={colors.textPrimary} numberOfLines={1}>
                {log.foodName}
              </AppText>
              <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
                {metaParts.join(' • ')}
              </AppText>
              {log.hasAllergyWarning ? (
                <AppText variant="caption" color={colors.statusDanger} numberOfLines={1}>
                  Cảnh báo dị ứng
                </AppText>
              ) : null}
            </View>

            <View style={styles.recentDiaryRight}>
              <AppText variant="labelLg" color={colors.textPrimary}>
                {formatNumber(Math.round(nutrition.calories))} kcal
              </AppText>
              <ChevronRightIcon size={16} color={colors.textDisabled} />
            </View>
          </Pressable>
        );
      })}

      {remainingCount > 0 && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Xem thêm ${remainingCount} món trong nhật ký`}
          onPress={onPressSeeAll}
          style={({ pressed }) => [styles.recentDiaryFooterBtn, pressed && styles.pressedOpacity]}
        >
          <AppText variant="labelMd" color={colors.brandPrimary}>
            Xem thêm {remainingCount} món trong nhật ký
          </AppText>
        </Pressable>
      )}
    </AppCard>
  );
}
