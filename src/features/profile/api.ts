import { api } from "@/services/api/client";
import {
  getApiErrorMessage,
  getApiErrorCode,
  type ApiResponse,
} from "@/features/auth/api";
import type {
  HealthProfileRequestPayload,
  HealthProfileResponse,
  ChronicConditionResponse,
  UserChronicConditionResponse,
  UpdateUserChronicConditionsRequest,
  UserAllergyResponse,
  UpdateUserAllergiesRequest,
} from "./types";

export { getApiErrorMessage, getApiErrorCode };
export type { HealthProfileResponse };
export type HealthProfile = HealthProfileResponse;

function unwrapResponse<T>(response: { data: any }): T {
  if (response.data && typeof response.data === "object") {
    if (
      "data" in response.data &&
      response.data.data !== undefined &&
      response.data.data !== null
    ) {
      return response.data.data;
    }
    return response.data;
  }
  return response.data;
}

function toOptionalNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function normalizeProfile(raw: any): HealthProfileResponse {
  if (!raw || typeof raw !== "object") return raw;
  const dob = raw.dob || raw.birthDate;
  const heightCm = toOptionalNumber(raw.heightCm) ?? 0;
  const weightKg = toOptionalNumber(raw.weightKg) ?? 0;
  const targetWeightKg = toOptionalNumber(raw.targetWeightKg);
  const weeklyRateKg = toOptionalNumber(raw.weeklyRateKg) ?? 0;
  const bmi = toOptionalNumber(raw.bmi) ?? 0;
  const bmr = toOptionalNumber(raw.bmr) ?? 0;
  const tdee = toOptionalNumber(raw.tdee) ?? 0;
  const dailyCalorieGoal = toOptionalNumber(raw.dailyCalorieGoal) ?? 0;
  const waterLiters =
    toOptionalNumber(raw.waterLiters) ??
    (raw.waterGoalMl ? Number(raw.waterGoalMl) / 1000 : 0);
  const waterGoalMl = Math.round(
    toOptionalNumber(raw.waterGoalMl) ?? waterLiters * 1000,
  );
  const rateClamped = Boolean(raw.rateClamped ?? raw.safetyClamped ?? false);

  const proteinGrams =
    toOptionalNumber(raw.macronutrients?.proteinGrams) ??
    toOptionalNumber(raw.proteinGoalG) ??
    0;
  const carbGrams =
    toOptionalNumber(raw.macronutrients?.carbGrams) ??
    toOptionalNumber(raw.carbsGoalG) ??
    0;
  const fatGrams =
    toOptionalNumber(raw.macronutrients?.fatGrams) ??
    toOptionalNumber(raw.fatGoalG) ??
    0;

  return {
    ...raw,
    dob,
    birthDate: dob,
    age: toOptionalNumber(raw.age) ?? raw.age,
    heightCm,
    weightKg,
    targetWeightKg,
    weeklyRateKg,
    bmi,
    bmr,
    tdee,
    dailyCalorieGoal,
    waterLiters,
    waterGoalMl,
    latestLoggedWeightKg: toOptionalNumber(raw.latestLoggedWeightKg),
    recommendedTdee: toOptionalNumber(raw.recommendedTdee),
    recommendedDailyCalorieGoal: toOptionalNumber(
      raw.recommendedDailyCalorieGoal,
    ),
    stepGoal: toOptionalNumber(raw.stepGoal),
    rateClamped,
    safetyClamped: rateClamped,
    macronutrients: {
      proteinGrams,
      fatGrams,
      carbGrams,
    },
    proteinGoalG: proteinGrams,
    carbsGoalG: carbGrams,
    fatGoalG: fatGrams,
  };
}

/**
 * 1. Lấy thông tin hồ sơ sức khỏe hiện tại của người dùng.
 * Endpoint: GET /api/v1/users/me/profile
 * Trả về 404 (PROFILE_NOT_FOUND) nếu chưa tạo hồ sơ.
 */
export async function getHealthProfile(): Promise<HealthProfileResponse> {
  const response = await api.get<ApiResponse<HealthProfileResponse>>(
    "/v1/users/me/profile",
  );
  const data = unwrapResponse<HealthProfileResponse>(response);
  return normalizeProfile(data);
}

/**
 * 2. Tạo mới hoặc cập nhật toàn diện hồ sơ sức khỏe.
 * Endpoint: PUT /api/v1/users/me/profile
 */
export async function saveHealthProfile(
  payload: HealthProfileRequestPayload,
): Promise<HealthProfileResponse> {
  // Chuẩn hoá payload khớp với ProfileRequestDto Spring Boot
  const cleanPayload: Record<string, unknown> = {
    gender: payload.gender,
    dob: payload.dob || payload.birthDate,
    heightCm: payload.heightCm,
    weightKg: payload.weightKg,
    activityLevel: payload.activityLevel,
    goalType: payload.goalType,
    targetWeightKg:
      payload.goalType === "MAINTAIN_WEIGHT" ? null : payload.targetWeightKg,
    weeklyRateKg:
      payload.goalType === "MAINTAIN_WEIGHT" ? 0.0 : payload.weeklyRateKg,
  };
  if (payload.stepGoal !== undefined && payload.stepGoal !== null) {
    cleanPayload.stepGoal = payload.stepGoal;
  }

  const response = await api.put<ApiResponse<HealthProfileResponse>>(
    "/v1/users/me/profile",
    cleanPayload,
  );
  const data = unwrapResponse<HealthProfileResponse>(response);
  return normalizeProfile(data);
}

/**
 * 3. Áp dụng đề xuất cập nhật calo/TDEE từ cân nặng mới nhất.
 * Endpoint: POST /api/v1/users/me/profile/recalculate
 */
export async function recalculateHealthProfile(): Promise<HealthProfileResponse> {
  const response = await api.post<ApiResponse<HealthProfileResponse>>(
    "/v1/users/me/profile/recalculate",
  );
  const data = unwrapResponse<HealthProfileResponse>(response);
  return normalizeProfile(data);
}

/**
 * 4. Lấy danh mục bệnh mạn tính hệ thống.
 * Endpoint: GET /api/v1/chronic-conditions
 */
export async function getSystemChronicConditions(): Promise<
  ChronicConditionResponse[]
> {
  const response = await api.get<ApiResponse<ChronicConditionResponse[]>>(
    "/v1/chronic-conditions",
  );
  return unwrapResponse<ChronicConditionResponse[]>(response);
}

/**
 * 5. Lấy danh sách bệnh mạn tính của người dùng hiện tại.
 * Endpoint: GET /api/v1/users/me/chronic-conditions
 */
export async function getUserChronicConditions(): Promise<
  UserChronicConditionResponse[]
> {
  const response = await api.get<ApiResponse<UserChronicConditionResponse[]>>(
    "/v1/users/me/chronic-conditions",
  );
  return unwrapResponse<UserChronicConditionResponse[]>(response);
}

/**
 * 6. Cập nhật danh sách bệnh mạn tính của người dùng.
 * Endpoint: PUT /api/v1/users/me/chronic-conditions
 */
export async function updateUserChronicConditions(
  payload: UpdateUserChronicConditionsRequest,
): Promise<UserChronicConditionResponse[]> {
  const response = await api.put<ApiResponse<UserChronicConditionResponse[]>>(
    "/v1/users/me/chronic-conditions",
    payload,
  );
  return unwrapResponse<UserChronicConditionResponse[]>(response);
}

/**
 * 7. Lấy danh sách dị ứng nguyên liệu của người dùng hiện tại.
 * Endpoint: GET /api/v1/users/me/allergies
 */
export async function getUserAllergies(): Promise<UserAllergyResponse[]> {
  const response = await api.get<ApiResponse<UserAllergyResponse[]>>(
    "/v1/users/me/allergies",
  );
  return unwrapResponse<UserAllergyResponse[]>(response);
}

/**
 * 8. Cập nhật danh sách dị ứng nguyên liệu của người dùng.
 * Endpoint: PUT /api/v1/users/me/allergies
 */
export async function updateUserAllergies(
  payload: UpdateUserAllergiesRequest,
): Promise<UserAllergyResponse[]> {
  const response = await api.put<ApiResponse<UserAllergyResponse[]>>(
    "/v1/users/me/allergies",
    payload,
  );
  return unwrapResponse<UserAllergyResponse[]>(response);
}
