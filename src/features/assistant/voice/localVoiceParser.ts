import type { Food } from '@/features/nutrition/types';
import type { MealType } from '@/features/nutrition/foodTypes';
import type { ParsedVoiceFoodItem, VoiceFoodCandidate, VoiceFoodParseResponse } from '../types';

const DEFAULT_UNIT_GRAMS: Record<string, number> = {
  chen: 150,
  bat: 350,
  to: 450,
  dia: 300,
  phan: 250,
  suat: 300,
  o: 180,
  cai: 120,
  chiec: 120,
  mieng: 60,
  lat: 40,
  qua: 100,
  trai: 100,
  ly: 250,
  coc: 250,
  chai: 330,
  lon: 330,
  hop: 180,
  hu: 100,
  goi: 75,
  muong: 15,
  thia: 15,
  cuon: 70,
};

export function normalizeVietnamese(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function inferMealTypeFromTranscript(transcript: string): MealType | null {
  const norm = normalizeVietnamese(transcript);
  if (/(bua sang|an sang|sang nay|buoi sang)/.test(norm)) return 'BREAKFAST';
  if (/(bua trua|an trua|trua nay|buoi trua)/.test(norm)) return 'LUNCH';
  if (/(bua toi|an toi|toi nay|buoi toi|chieu toi)/.test(norm)) return 'DINNER';
  if (/(an vat|bua phu|bua xe|xe chieu|chieu nay|chieu vua|an nhe)/.test(norm)) return 'SNACK';
  return null;
}

function replaceWordNumbers(text: string): string {
  const pairs: Array<[RegExp, string]> = [
    [/(^|\s)một\s+trăm\s+rưỡi(?=\s|$)/gi, '$1150'],
    [/(^|\s)hai\s+trăm\s+rưỡi(?=\s|$)/gi, '$1250'],
    [/(^|\s)một\s+trăm(?=\s|$)/gi, '$1100'],
    [/(^|\s)hai\s+trăm(?=\s|$)/gi, '$1200'],
    [/(^|\s)ba\s+trăm(?=\s|$)/gi, '$1300'],
    [/(^|\s)bốn\s+trăm(?=\s|$)/gi, '$1400'],
    [/(^|\s)năm\s+trăm(?=\s|$)/gi, '$1500'],
    [/(^|\s)một\s+nửa(?=\s|$)/gi, '$10.5'],
    [/(^|\s)nửa(?=\s|$)/gi, '$10.5'],
    [/(^|\s)một\s+rưỡi(?=\s|$)/gi, '$11.5'],
    [/(^|\s)hai\s+rưỡi(?=\s|$)/gi, '$12.5'],
    [/(^|\s)một(?=\s|$)/gi, '$11'],
    [/(^|\s)hai(?=\s|$)/gi, '$12'],
    [/(^|\s)ba(?=\s|$)/gi, '$13'],
    [/(^|\s)bốn(?=\s|$)/gi, '$14'],
    [/(^|\s)năm(?=\s|$)/gi, '$15'],
    [/(^|\s)sáu(?=\s|$)/gi, '$16'],
    [/(^|\s)bảy(?=\s|$)/gi, '$17'],
    [/(^|\s)tám(?=\s|$)/gi, '$18'],
    [/(^|\s)chín(?=\s|$)/gi, '$19'],
    [/(^|\s)mười(?=\s|$)/gi, '$110'],
  ];
  let out = text;
  for (const [pattern, replacement] of pairs) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

function stripLeadingFillers(text: string): string {
  const fillerRegex =
    /^(?:(?:cho\s+(?:tôi|mình|em)\s+)?(?:ghi|lưu|thêm|nhập)\s*(?:giúp|dùm|nhật\s*ký)?\s*)?(?:(?:hôm\s+nay|lúc\s+nãy|mới\s+nãy|sáng\s+nay|trưa\s+nay|chiều\s+nay|tối\s+nay|bữa\s+sáng|bữa\s+trưa|bữa\s+tối|bữa\s+phụ|bữa\s+xế)\s*)*(?:(?:tôi|mình|em|anh|chị)\s+)?(?:(?:có|đã|vừa|mới|đang)\s+)*(?:(?:ăn\s+sáng|ăn\s+trưa|ăn\s+tối|ăn\s+vặt|ăn\s+nhẹ|ăn|uống|dùng)\s+)?/i;
  let current = text.trim();
  for (let i = 0; i < 3; i += 1) {
    const next = current.replace(fillerRegex, '').trim();
    if (next === current) break;
    current = next;
  }
  return current;
}

function parseNumber(raw: string): number | null {
  const clean = raw.trim().replace(',', '.');
  if (clean.includes('/')) {
    const [a, b] = clean.split('/').map((v) => Number(v.trim()));
    if (Number.isFinite(a) && Number.isFinite(b) && b > 0) return a / b;
    return null;
  }
  const n = Number(clean);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function parseSegment(rawPhrase: string) {
  let working = replaceWordNumbers(rawPhrase);
  let explicitGrams: number | null = null;
  let quantity = 1;
  let unit: string | null = null;

  const weightMatch = working.match(
    /(?:(?:khoảng|tầm|chừng|cỡ|gần|hơn)\s+)?(\d+(?:[.,]\d+)?|\d+\s*\/\s*\d+)\s*(kg|kí|ký|kilo|lạng|gam|gram|gr|g|lít|lit|ml|l)(?=\s|$|[.,;])/i
  );
  if (weightMatch && weightMatch.index !== undefined) {
    const val = parseNumber(weightMatch[1]);
    const rawUnit = normalizeVietnamese(weightMatch[2]);
    if (val) {
      const mult = rawUnit === 'kg' || rawUnit === 'ki' || rawUnit === 'ky' || rawUnit === 'kilo' || rawUnit === 'lit' || rawUnit === 'l'
        ? 1000
        : rawUnit === 'lang'
        ? 100
        : 1;
      explicitGrams = Math.round(val * mult * 10) / 10;
      unit = weightMatch[2].toLowerCase();
    }
    working = `${working.slice(0, weightMatch.index)} ${working.slice(weightMatch.index + weightMatch[0].length)}`
      .replace(/\s+/g, ' ')
      .replace(/(?:khoảng|tầm|chừng|cỡ|nặng)\s*$/i, '')
      .trim();
  }

  const servingMatch = working.match(
    /^(?:(?:khoảng|tầm|chừng|cỡ)\s+)?(\d+(?:[.,]\d+)?|\d+\s*\/\s*\d+)\s*(?:(chén|bát|tô|đĩa|dĩa|phần|suất|ổ|cái|chiếc|miếng|lát|quả|trái|ly|cốc|chai|lon|hộp|hũ|gói|muỗng|thìa|cuốn)(?=\s|$))?\s*(?:(rưỡi)(?=\s|$)\s*)?/i
  );
  if (servingMatch && servingMatch[0].trim()) {
    const qty = parseNumber(servingMatch[1]);
    if (qty) {
      quantity = qty + (servingMatch[3] ? 0.5 : 0);
      if (servingMatch[2]) unit = servingMatch[2].toLowerCase();
      const rest = working.slice(servingMatch[0].length).trim();
      if (rest) working = rest;
    }
  }

  const query = working.replace(/^(?:của|món|là|gồm)\s+/i, '').replace(/[.,;:]+$/, '').trim() || rawPhrase.trim();
  return { rawPhrase, query, quantity, unit, explicitGrams };
}

function foodPer100g(food: Food) {
  const baseGrams = food.servingGrams > 0 ? food.servingGrams : 100;
  const ratio = 100 / baseGrams;
  return {
    caloriesPer100g: food.caloriesPer100g ?? Math.round(food.calories * ratio * 10) / 10,
    proteinPer100g: food.proteinPer100g ?? Math.round(food.protein * ratio * 10) / 10,
    carbsPer100g: food.carbsPer100g ?? Math.round(food.carbs * ratio * 10) / 10,
    fatPer100g: food.fatPer100g ?? Math.round(food.fat * ratio * 10) / 10,
  };
}

function scoreFoodMatch(queryNorm: string, food: Food): number {
  const nameNorm = normalizeVietnamese(food.name);
  if (nameNorm === queryNorm) return 100;
  if (nameNorm.includes(queryNorm) || queryNorm.includes(nameNorm)) return 80;
  const qTokens = queryNorm.split(' ').filter((t) => t.length >= 2);
  if (!qTokens.length) return 0;
  const hitCount = qTokens.filter((token) => nameNorm.includes(token)).length;
  return Math.round((hitCount / qTokens.length) * 70);
}

export function isPureNoiseTranscript(text: string): boolean {
  const withoutNoise = text
    .replace(
      /(^|\s)(?:xin\s+chào|chào\s+bạn|chào|a\s*lô|alo|hello|hi|test|thử\s+mic|mic|micro|cảm\s+ơn|ok|okay|ừ|ờ|à|vâng|dạ)(?=\s|$|[.,!?])/gi,
      ' '
    )
    .replace(/[0-9.,;:!?\-+/]+/g, ' ')
    .trim();
  return withoutNoise.length === 0;
}

/**
 * Local Vietnamese parser used in IS_DEMO_MODE or offline fallback.
 */
export function parseVoiceFoodLocally(
  transcript: string,
  catalog: Food[],
  defaultMealType?: MealType | null
): VoiceFoodParseResponse {
  const cleaned = transcript.replace(/[“”"'!?()]+/g, ' ').replace(/\s+/g, ' ').trim();
  const inferredMealType = inferMealTypeFromTranscript(cleaned) ?? defaultMealType ?? null;
  if (isPureNoiseTranscript(cleaned)) {
    return { transcript: cleaned, inferredMealType, parserMode: 'DEMO_LOCAL', items: [] };
  }
  const stripped = stripLeadingFillers(cleaned);
  if (!stripped || isPureNoiseTranscript(stripped)) {
    return { transcript: cleaned, inferredMealType, parserMode: 'DEMO_LOCAL', items: [] };
  }

  const segments = stripped
    .split(/\s*(?:,|;|\+|(?:^|\s)(?:và|với|cùng\s+với|cùng|kèm\s+theo|kèm|thêm)(?=\s|$))\s*/i)
    .map((s) => stripLeadingFillers(s.trim()))
    .filter(Boolean)
    .slice(0, 8);

  const items: ParsedVoiceFoodItem[] = segments.map((segment) => {
    const parsed = parseSegment(segment);
    const qNorm = normalizeVietnamese(parsed.query);
    const ranked = catalog
      .map((food) => ({ food, score: scoreFoodMatch(qNorm, food) }))
      .filter((entry) => entry.score >= 35)
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);

    const candidates: VoiceFoodCandidate[] = ranked.map(({ food }) => {
      const per100 = foodPer100g(food);
      return {
        foodId: food.id,
        foodName: food.name,
        defaultServingName: food.defaultServingName ?? null,
        defaultServingGrams: food.servingGrams,
        caloriesPer100g: per100.caloriesPer100g,
        proteinPer100g: per100.proteinPer100g,
        carbsPer100g: per100.carbsPer100g,
        fatPer100g: per100.fatPer100g,
        hasAllergyWarning: false,
        allergicIngredients: [],
      };
    });

    const best = ranked[0]?.food ?? null;
    const unitNorm = parsed.unit ? normalizeVietnamese(parsed.unit) : '';
    const estimatedServingGrams =
      parsed.explicitGrams ??
      (best?.servingGrams
        ? Math.round(best.servingGrams * parsed.quantity * 10) / 10
        : Math.round((DEFAULT_UNIT_GRAMS[unitNorm] ?? 100) * parsed.quantity * 10) / 10);

    if (!best) {
      return {
        rawPhrase: parsed.rawPhrase,
        query: parsed.query,
        quantity: parsed.quantity,
        unit: parsed.unit,
        estimatedServingGrams,
        confidence: 0,
        matched: false,
        foodId: null,
        foodName: parsed.query,
        hasAllergyWarning: false,
        allergicIngredients: [],
        candidates: [],
      };
    }

    const per100 = foodPer100g(best);
    const factor = estimatedServingGrams / 100;
    return {
      rawPhrase: parsed.rawPhrase,
      query: parsed.query,
      quantity: parsed.quantity,
      unit: parsed.unit,
      estimatedServingGrams,
      confidence: Math.min(0.96, ranked[0].score / 100),
      matched: true,
      foodId: best.id,
      foodName: best.name,
      defaultServingName: best.defaultServingName ?? null,
      defaultServingGrams: best.servingGrams,
      caloriesPer100g: per100.caloriesPer100g,
      proteinPer100g: per100.proteinPer100g,
      carbsPer100g: per100.carbsPer100g,
      fatPer100g: per100.fatPer100g,
      estimatedCalories: Math.round(per100.caloriesPer100g * factor),
      estimatedProteinG: Math.round(per100.proteinPer100g * factor * 10) / 10,
      estimatedCarbsG: Math.round(per100.carbsPer100g * factor * 10) / 10,
      estimatedFatG: Math.round(per100.fatPer100g * factor * 10) / 10,
      hasAllergyWarning: false,
      allergicIngredients: [],
      candidates,
    };
  });

  return { transcript: cleaned, inferredMealType, parserMode: 'DEMO_LOCAL', items };
}
