import type {
  ActivityLevel,
  Gender,
  GoalType,
  MacroName,
  MacroPercentages,
  MacroTargets,
  HealthProfileCalculationResult,
} from '../types';

const activityFactors: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  high: 1.725,
  veryHigh: 1.9,
};

export function round2(value: number): number {
  return Math.round((value + 1e-9) * 100) / 100;
}

export function isValidHeight(value: number): boolean {
  return Number.isFinite(value) && value >= 50 && value <= 250;
}

export function isValidWeight(value: number): boolean {
  return Number.isFinite(value) && value >= 20 && value <= 300;
}

export function isValidAge(value: number): boolean {
  return Number.isInteger(value) && value >= 13 && value <= 120;
}

export function isValidWeeklyRate(value: number): boolean {
  return Number.isFinite(value) && value >= 0 && value <= 1.5;
}

export function calculateBmi(weightKg: number, heightCm: number): number {
  const heightM = heightCm / 100;
  return round2(weightKg / (heightM * heightM));
}

export function bmiCategory(bmi: number): string {
  if (bmi < 18.5) return 'Thiếu cân';
  if (bmi < 23) return 'Bình thường';
  if (bmi < 25) return 'Thừa cân';
  return 'Béo phì';
}

export function calculateBmr(gender: Gender, weightKg: number, heightCm: number, age: number): number {
  return round2(10 * weightKg + 6.25 * heightCm - 5 * age + (gender === 'female' ? -161 : 5));
}

export function calculateTdee(bmr: number, activityLevel: ActivityLevel): number {
  return round2(bmr * activityFactors[activityLevel]);
}

export function defaultMacroPercentages(goalType: GoalType): MacroPercentages {
  if (goalType === 'lose') return { protein: 30, carbs: 40, fat: 30 };
  if (goalType === 'gain') return { protein: 25, carbs: 50, fat: 25 };
  return { protein: 20, carbs: 50, fat: 30 };
}

export function normalizeMacroPercentages(percentages: MacroPercentages): MacroPercentages {
  const safe = {
    protein: Math.max(0, Number(percentages.protein) || 0),
    carbs: Math.max(0, Number(percentages.carbs) || 0),
    fat: Math.max(0, Number(percentages.fat) || 0),
  };
  const total = safe.protein + safe.carbs + safe.fat;
  if (!total) return { protein: 30, carbs: 40, fat: 30 };
  return {
    protein: (safe.protein * 100) / total,
    carbs: (safe.carbs * 100) / total,
    fat: (safe.fat * 100) / total,
  };
}

export function updateMacroPercentage(
  percentages: MacroPercentages,
  changed: MacroName,
  value: number
): MacroPercentages {
  const nextValue = Math.min(100, Math.max(0, Number.isFinite(value) ? value : 0));
  const others = (Object.keys(percentages) as MacroName[]).filter((name) => name !== changed);
  const remaining = 100 - nextValue;
  const otherTotal = percentages[others[0]] + percentages[others[1]];
  if (!otherTotal) {
    return { ...percentages, [changed]: nextValue, [others[0]]: remaining / 2, [others[1]]: remaining / 2 };
  }
  return {
    ...percentages,
    [changed]: nextValue,
    [others[0]]: (remaining * percentages[others[0]]) / otherTotal,
    [others[1]]: (remaining * percentages[others[1]]) / otherTotal,
  };
}

export function calculateMacroTargets(calories: number, percentages: MacroPercentages): MacroTargets {
  const normalized = normalizeMacroPercentages(percentages);
  return {
    ...normalized,
    proteinGrams: (calories * normalized.protein) / 100 / 4,
    carbsGrams: (calories * normalized.carbs) / 100 / 4,
    fatGrams: (calories * normalized.fat) / 100 / 9,
  };
}

export function calculateBackendMacroTargets(
  weightKg: number,
  dailyCalorieGoal: number
): MacroTargets {
  const proteinGrams = round2(Math.max(0, weightKg) * 2.0);
  const fatGrams = round2((Math.max(0, dailyCalorieGoal) * 0.25) / 9);
  const carbKcal = dailyCalorieGoal - proteinGrams * 4 - fatGrams * 9;
  const carbsGrams = carbKcal > 0 ? round2(carbKcal / 4) : 0;

  const proteinKcal = proteinGrams * 4;
  const fatKcal = fatGrams * 9;
  const carbsKcal = carbsGrams * 4;
  const totalKcal = proteinKcal + fatKcal + carbsKcal;

  if (totalKcal <= 0) {
    return {
      protein: 0,
      carbs: 0,
      fat: 0,
      proteinGrams,
      carbsGrams,
      fatGrams,
    };
  }

  return {
    protein: (proteinKcal * 100) / totalKcal,
    carbs: (carbsKcal * 100) / totalKcal,
    fat: (fatKcal * 100) / totalKcal,
    proteinGrams,
    carbsGrams,
    fatGrams,
  };
}

export function calculateDailyCalorieGoal(
  tdee: number,
  bmr: number,
  gender: Gender,
  goalType: GoalType,
  weeklyRateKg: number,
  weightKg?: number
): number {
  if (goalType === 'maintain') {
    return round2(tdee);
  }

  const clampedMaxRate =
    weightKg !== undefined && Number.isFinite(weightKg) && weightKg > 0
      ? round2(weightKg * 0.01)
      : 1.5;
  const effectiveRate = Math.min(Math.max(0, weeklyRateKg), clampedMaxRate, 1.5);
  const dailyDelta = (effectiveRate * 7700) / 7;

  if (goalType === 'gain') {
    return round2(tdee + dailyDelta);
  }

  const minSafe = gender === 'female' ? 1200 : 1500;
  const raw = tdee - dailyDelta;
  if (tdee <= minSafe) {
    return round2(Math.max(raw, bmr));
  }
  return round2(Math.max(raw, minSafe));
}

export function hasUnsafeCalorieTarget(
  tdee: number,
  bmr: number,
  gender: Gender,
  goalType: GoalType,
  weeklyRateKg: number
): boolean {
  if (goalType !== 'lose') return false;
  const adjustment = (Math.max(0, weeklyRateKg) * 7700) / 7;
  const minimum = Math.max(bmr, gender === 'female' ? 1200 : 1500);
  return adjustment > 1000 || tdee - adjustment < minimum;
}

export function calculateHealthProfile(input: {
  gender: Gender;
  age: number;
  heightCm: number;
  weightKg: number;
  activityLevel: ActivityLevel;
  goalType: GoalType;
  weeklyRateKg: number;
  macroPercentages: MacroPercentages;
}): HealthProfileCalculationResult {
  const bmi = calculateBmi(input.weightKg, input.heightCm);
  const bmr = calculateBmr(input.gender, input.weightKg, input.heightCm, input.age);
  const tdee = calculateTdee(bmr, input.activityLevel);
  const dailyCalorieGoal = calculateDailyCalorieGoal(
    tdee,
    bmr,
    input.gender,
    input.goalType,
    input.weeklyRateKg,
    input.weightKg
  );
  return {
    bmi,
    bmr,
    tdee,
    dailyCalorieGoal,
    macros: calculateBackendMacroTargets(input.weightKg, dailyCalorieGoal),
    unsafe: hasUnsafeCalorieTarget(tdee, bmr, input.gender, input.goalType, input.weeklyRateKg),
  };
}
