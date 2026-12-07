import type { BackendGoalType } from '../types';

export type WeightJourneyInput = {
  goalType?: BackendGoalType | null;
  baselineWeightKg?: number | null;
  currentWeightKg?: number | null;
  targetWeightKg?: number | null;
  weeklyRateKg?: number | null;
};

export type WeightJourneyTone =
  | 'neutral'
  | 'primary'
  | 'success'
  | 'warning'
  | 'danger';

export type WeightJourneyState = {
  title: string;
  subtitle: string;
  fillPct: number;
  dotPct: number;
  showTrack: boolean;
  isCenteredTrack: boolean;
  tone: WeightJourneyTone;
  leftLabel: string;
  centerLabel: string;
  rightLabel: string;
  badgeText?: string;
};

export function formatWeightKg(value: number): string {
  return `${Number(value.toFixed(1))} kg`;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function isPositiveFinite(value: number | null | undefined): value is number {
  return value != null && Number.isFinite(value) && value > 0;
}

export function computeWeightJourneyProgress(
  input: WeightJourneyInput
): WeightJourneyState {
  const { goalType, weeklyRateKg } = input;
  const currentWeightKg = isPositiveFinite(input.currentWeightKg)
    ? input.currentWeightKg
    : null;
  const baselineWeightKg = isPositiveFinite(input.baselineWeightKg)
    ? input.baselineWeightKg
    : null;
  const targetWeightKg = isPositiveFinite(input.targetWeightKg)
    ? input.targetWeightKg
    : null;

  // 1. No profile or no valid current weight
  if (currentWeightKg === null) {
    return {
      title: 'Chưa có dữ liệu hành trình',
      subtitle: 'Cập nhật hồ sơ thể chất để theo dõi tiến trình cân nặng',
      fillPct: 0,
      dotPct: 0,
      showTrack: false,
      isCenteredTrack: false,
      tone: 'neutral',
      leftLabel: '--',
      centerLabel: '--',
      rightLabel: '--',
    };
  }

  // 2. MAINTAIN_WEIGHT or missing targetWeightKg -> centered stability track [-5 kg, +5 kg]
  if (goalType === 'MAINTAIN_WEIGHT' || targetWeightKg === null) {
    const refWeight = baselineWeightKg ?? currentWeightKg;
    const delta = Number((currentWeightKg - refWeight).toFixed(1));
    const dotPct = clamp(50 + (delta / 5) * 50, 0, 100);
    const leftBound = Math.max(20, Number((refWeight - 5).toFixed(1)));
    const rightBound = Number((refWeight + 5).toFixed(1));
    const signedDelta = `${delta > 0 ? '+' : ''}${delta.toFixed(1)}`;

    if (Math.abs(delta) <= 1.0) {
      return {
        title: 'Bạn đang duy trì cân nặng ổn định!',
        subtitle:
          delta === 0
            ? `Đang giữ đúng mức mục tiêu ${formatWeightKg(refWeight)}`
            : `Dao động ${signedDelta} kg so với mức ${formatWeightKg(refWeight)} (trong ngưỡng ổn định)`,
        fillPct: Math.abs(dotPct - 50),
        dotPct,
        showTrack: true,
        isCenteredTrack: true,
        tone: 'success',
        leftLabel: formatWeightKg(leftBound),
        centerLabel: `Mục tiêu: ${formatWeightKg(refWeight)}`,
        rightLabel: formatWeightKg(rightBound),
        badgeText: 'Ổn định',
      };
    }

    return {
      title:
        delta > 0
          ? 'Cân nặng vượt mức duy trì'
          : 'Cân nặng thấp hơn mức duy trì',
      subtitle: `Hiện tại ${formatWeightKg(currentWeightKg)} (${signedDelta} kg so với mức ${formatWeightKg(refWeight)})`,
      fillPct: Math.abs(dotPct - 50),
      dotPct,
      showTrack: true,
      isCenteredTrack: true,
      tone: 'warning',
      leftLabel: formatWeightKg(leftBound),
      centerLabel: `Mục tiêu: ${formatWeightKg(refWeight)}`,
      rightLabel: formatWeightKg(rightBound),
      badgeText: `${signedDelta} kg`,
    };
  }

  // 3. LOSE_WEIGHT & GAIN_WEIGHT
  const isLose = goalType === 'LOSE_WEIGHT';
  const start = baselineWeightKg ?? currentWeightKg;
  const rawRemaining = isLose
    ? currentWeightKg - targetWeightKg
    : targetWeightKg - currentWeightKg;
  const remaining = Number(rawRemaining.toFixed(1));
  const rawTotalDistance = isLose
    ? start - targetWeightKg
    : targetWeightKg - start;
  const rawAchieved = isLose
    ? start - currentWeightKg
    : currentWeightKg - start;
  const achieved = Number(rawAchieved.toFixed(1));

  const rateText =
    weeklyRateKg != null && Number.isFinite(weeklyRateKg) && weeklyRateKg > 0
      ? ` • Tốc độ ${Number(weeklyRateKg.toFixed(2))} kg/tuần`
      : '';

  const baseTitle = isLose
    ? `Mục tiêu giảm còn ${formatWeightKg(targetWeightKg)}`
    : `Mục tiêu tăng lên ${formatWeightKg(targetWeightKg)}`;

  const labels = {
    leftLabel: formatWeightKg(start),
    centerLabel: `Hiện tại: ${formatWeightKg(currentWeightKg)}`,
    rightLabel: formatWeightKg(targetWeightKg),
  };

  // Sub-case A: Reached or exceeded target
  if (rawRemaining <= 0) {
    const overshoot = Number(Math.abs(rawRemaining).toFixed(1));
    if (overshoot < 0.1) {
      return {
        title: `Chúc mừng! Đã đạt mục tiêu ${formatWeightKg(targetWeightKg)}`,
        subtitle: 'Bạn có thể chuyển sang mục tiêu Duy trì cân nặng',
        fillPct: 100,
        dotPct: 100,
        showTrack: true,
        isCenteredTrack: false,
        tone: 'success',
        ...labels,
        badgeText: '100%',
      };
    }

    return {
      title: `Đã vượt mục tiêu ${formatWeightKg(targetWeightKg)}!`,
      subtitle: isLose
        ? `Thấp hơn mục tiêu ${overshoot.toFixed(1)} kg • Nên cân nhắc chuyển sang Duy trì cân nặng`
        : `Vượt mục tiêu +${overshoot.toFixed(1)} kg • Nên cân nhắc chuyển sang Duy trì cân nặng`,
      fillPct: 100,
      dotPct: 100,
      showTrack: true,
      isCenteredTrack: false,
      tone: 'success',
      ...labels,
      badgeText: '100%',
    };
  }

  const displayRemaining = Math.max(0.1, remaining).toFixed(1);

  // Sub-case B: Invalid / contradictory baseline (e.g. LOSE_WEIGHT with start <= target while current > target)
  if (rawTotalDistance <= 0) {
    return {
      title: baseTitle,
      subtitle: isLose
        ? `Cần giảm ${displayRemaining} kg để về lại mức mục tiêu${rateText}`
        : `Cần tăng ${displayRemaining} kg để đạt mức mục tiêu${rateText}`,
      fillPct: 0,
      dotPct: 0,
      showTrack: true,
      isCenteredTrack: false,
      tone: 'warning',
      ...labels,
      badgeText: '0%',
    };
  }

  // Sub-case C: Moving in the opposite direction
  if (achieved < 0) {
    const regressed = Math.abs(achieved).toFixed(1);
    return {
      title: baseTitle,
      subtitle: isLose
        ? `Tăng +${regressed} kg so với lúc bắt đầu • Còn ${displayRemaining} kg${rateText}`
        : `Giảm ${regressed} kg so với lúc bắt đầu • Còn ${displayRemaining} kg${rateText}`,
      fillPct: 0,
      dotPct: 0,
      showTrack: true,
      isCenteredTrack: false,
      tone: 'danger',
      ...labels,
      badgeText: 'Chưa đạt tiến độ',
    };
  }

  // Sub-case D: Just started, zero change yet
  if (Math.abs(rawAchieved) < 1e-6) {
    return {
      title: baseTitle,
      subtitle: `Mới bắt đầu • Còn ${displayRemaining} kg để đạt mục tiêu${rateText}`,
      fillPct: 0,
      dotPct: 0,
      showTrack: true,
      isCenteredTrack: false,
      tone: 'primary',
      ...labels,
      badgeText: '0%',
    };
  }

  // Sub-case E: In progress (0 < achieved < totalDistance)
  const rawPct = (rawAchieved / rawTotalDistance) * 100;
  const pct = clamp(Math.round(rawPct), 1, 99);
  const displayAchieved = Math.max(0.1, achieved).toFixed(1);

  return {
    title: baseTitle,
    subtitle: isLose
      ? `Đã giảm ${displayAchieved} kg (${pct}%) • Còn ${displayRemaining} kg${rateText}`
      : `Đã tăng ${displayAchieved} kg (${pct}%) • Còn ${displayRemaining} kg${rateText}`,
    fillPct: pct,
    dotPct: pct,
    showTrack: true,
    isCenteredTrack: false,
    tone: 'primary',
    ...labels,
    badgeText: `${pct}%`,
  };
}
