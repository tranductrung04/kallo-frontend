import { useEffect, useMemo, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAuth } from "@/features/auth/AuthProvider";
import { IS_DEMO_MODE } from "@/features/auth/localAccount";
import {
  saveHealthProfile,
  updateUserChronicConditions,
  updateUserAllergies,
  getApiErrorMessage,
} from "../api";
import {
  toBackendGender,
  toBackendActivityLevel,
  toBackendGoalType,
  fromBackendGender,
  fromBackendActivityLevel,
  fromBackendGoalType,
  STANDARD_ALLERGENS,
  type HealthProfileCalculationResult,
  type HealthProfileDraft,
  type HealthProfileRequestPayload,
  type HealthProfileResponse,
  type MacroName,
} from "../types";
import {
  calculateHealthProfile,
  defaultMacroPercentages,
  isValidAge,
  isValidHeight,
  isValidWeight,
  isValidWeeklyRate,
  updateMacroPercentage,
} from "../utils/calculations";

export const HEALTH_PROFILE_DRAFT_KEY = "@kallo/onboarding-draft";

type DraftListener = (draft: HealthProfileDraft, loaded: boolean) => void;

type DraftStore = {
  draft: HealthProfileDraft;
  loaded: boolean;
  loadPromise?: Promise<void>;
  listeners: Set<DraftListener>;
};

const draftStores = new Map<string, DraftStore>();

export function clearHealthProfileDraftStores() {
  draftStores.forEach((store) => {
    store.draft = initialHealthProfileDraft;
    store.loaded = false;
    store.loadPromise = undefined;
    store.listeners.forEach((listener) => listener(store.draft, store.loaded));
  });
  draftStores.clear();
}

function getDraftStore(key: string): DraftStore {
  let store = draftStores.get(key);
  if (!store) {
    store = {
      draft: initialHealthProfileDraft,
      loaded: false,
      listeners: new Set(),
    };
    draftStores.set(key, store);
  }
  return store;
}

function notifyDraftStore(key: string, store: DraftStore) {
  store.listeners.forEach((listener) => listener(store.draft, store.loaded));
}

function ensureDraftLoaded(key: string) {
  const store = getDraftStore(key);
  if (store.loaded || store.loadPromise) return;
  store.loadPromise = AsyncStorage.getItem(key)
    .then((value) => {
      if (!value) return;
      try {
        const parsed = JSON.parse(value);
        store.draft = {
          ...initialHealthProfileDraft,
          ...parsed,
          age:
            parsed.age && isValidAge(Number(parsed.age))
              ? String(parsed.age)
              : "25",
          height:
            parsed.height && isValidHeight(Number(parsed.height))
              ? String(parsed.height)
              : initialHealthProfileDraft.height,
          weight:
            parsed.weight && isValidWeight(Number(parsed.weight))
              ? String(parsed.weight)
              : initialHealthProfileDraft.weight,
        };
      } catch {
        store.draft = initialHealthProfileDraft;
      }
    })
    .catch(() => undefined)
    .finally(() => {
      store.loaded = true;
      store.loadPromise = undefined;
      notifyDraftStore(key, store);
    });
}

export const initialHealthProfileDraft: HealthProfileDraft = {
  nickname: "",
  dependent: "me",
  gender: "female",
  age: "25",
  height: "160",
  weight: "53",
  activity: "moderate",
  goal: "maintain",
  targetWeight: "53",
  weeklyRate: "0",
  allergies: [],
  customAllergy: "",
  dietaryPreference: "standard",
  healthConditions: [],
  macros: defaultMacroPercentages("maintain"),
};

export function useHealthProfileDraft(
  draftStorageKey = HEALTH_PROFILE_DRAFT_KEY,
) {
  const { completeOnboarding, refreshProfileStatus } = useAuth();
  const initialStore = getDraftStore(draftStorageKey);
  const [draft, setLocalDraft] = useState<HealthProfileDraft>(
    initialStore.draft,
  );
  const [loaded, setLocalLoaded] = useState(initialStore.loaded);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    const store = getDraftStore(draftStorageKey);
    const listener: DraftListener = (nextDraft, nextLoaded) => {
      setLocalDraft(nextDraft);
      setLocalLoaded(nextLoaded);
    };
    store.listeners.add(listener);
    setLocalDraft(store.draft);
    setLocalLoaded(store.loaded);
    ensureDraftLoaded(draftStorageKey);
    return () => {
      store.listeners.delete(listener);
    };
  }, [draftStorageKey]);

  const setDraft = (
    updater:
      | HealthProfileDraft
      | ((current: HealthProfileDraft) => HealthProfileDraft),
  ) => {
    const store = getDraftStore(draftStorageKey);
    const nextDraft =
      typeof updater === "function" ? updater(store.draft) : updater;
    store.draft = nextDraft;
    store.loaded = true;
    notifyDraftStore(draftStorageKey, store);
    void AsyncStorage.setItem(draftStorageKey, JSON.stringify(nextDraft)).catch(
      () => undefined,
    );
  };

  const parsedAge = parseInt(draft.age, 10);
  const age = !isNaN(parsedAge) && isValidAge(parsedAge) ? parsedAge : 25;

  const parsedHeight = parseFloat(draft.height);
  const height =
    !isNaN(parsedHeight) && isValidHeight(parsedHeight) ? parsedHeight : 160;

  const parsedWeight = parseFloat(draft.weight);
  const weight =
    !isNaN(parsedWeight) && isValidWeight(parsedWeight) ? parsedWeight : 53;

  const parsedTargetWeight = parseFloat(draft.targetWeight);
  const targetWeight =
    !isNaN(parsedTargetWeight) && isValidWeight(parsedTargetWeight)
      ? parsedTargetWeight
      : weight;

  const parsedWeeklyRate = parseFloat(draft.weeklyRate);
  const weeklyRate =
    !isNaN(parsedWeeklyRate) && isValidWeeklyRate(parsedWeeklyRate)
      ? parsedWeeklyRate
      : draft.goal === "maintain"
        ? 0
        : 0.5;

  const result = useMemo(() => {
    if (
      isValidAge(age) &&
      isValidHeight(height) &&
      isValidWeight(weight) &&
      isValidWeight(targetWeight) &&
      isValidWeeklyRate(weeklyRate)
    ) {
      return calculateHealthProfile({
        gender: draft.gender || "female",
        age,
        heightCm: height,
        weightKg: weight,
        activityLevel: draft.activity || "moderate",
        goalType: draft.goal || "maintain",
        weeklyRateKg: weeklyRate,
        macroPercentages:
          draft.macros || defaultMacroPercentages(draft.goal || "maintain"),
      });
    }
    return undefined;
  }, [
    age,
    height,
    weight,
    targetWeight,
    weeklyRate,
    draft.gender,
    draft.activity,
    draft.goal,
    draft.macros,
  ]);

  const updateDraft = <K extends keyof HealthProfileDraft>(
    key: K,
    value: HealthProfileDraft[K],
  ) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const updateMacro = (name: MacroName, value: number) => {
    setDraft((current) => ({
      ...current,
      macros: updateMacroPercentage(current.macros, name, value),
    }));
  };

  const toggleAllergy = (allergy: string) => {
    setDraft((current) => ({
      ...current,
      allergies: current.allergies.includes(allergy)
        ? current.allergies.filter((item) => item !== allergy)
        : [...current.allergies, allergy],
    }));
  };

  const addCustomAllergy = () => {
    const trimmed = draft.customAllergy.trim();
    if (trimmed && !draft.allergies.includes(trimmed)) {
      setDraft((current) => ({
        ...current,
        allergies: [...current.allergies, trimmed],
        customAllergy: "",
      }));
    }
  };

  const toggleHealthCondition = (conditionKey: string) => {
    setDraft((current) => {
      const existing = current.healthConditions || [];
      if (conditionKey === "none") {
        return {
          ...current,
          healthConditions: existing.includes("none") ? [] : ["none"],
        };
      }
      const filtered = existing.filter((item) => item !== "none");
      return {
        ...current,
        healthConditions: filtered.includes(conditionKey)
          ? filtered.filter((item) => item !== conditionKey)
          : [...filtered, conditionKey],
      };
    });
  };

  const setDietaryPreference = (pref: string) => {
    setDraft((current) => ({ ...current, dietaryPreference: pref }));
  };

  const validateHealthMetrics = (): string | undefined => {
    if (!isValidAge(age)) return "Tuổi phải từ 13 đến 120.";
    if (!isValidHeight(height)) return "Chiều cao phải từ 100 đến 250 cm.";
    if (!isValidWeight(weight)) return "Cân nặng phải từ 20 đến 300 kg.";
    if (!isValidWeight(targetWeight) || !isValidWeeklyRate(weeklyRate)) {
      return "Cân nặng mục tiêu hoặc tốc độ thay đổi không hợp lệ.";
    }
    return undefined;
  };

  const populateFromProfile = (profile: HealthProfileResponse) => {
    const pG = profile.macronutrients?.proteinGrams ?? profile.proteinGoalG ?? 0;
    const cG = profile.macronutrients?.carbGrams ?? profile.carbsGoalG ?? 0;
    const fG = profile.macronutrients?.fatGrams ?? profile.fatGoalG ?? 0;
    const totalKcal = profile.dailyCalorieGoal || pG * 4 + cG * 4 + fG * 9;
    const derivedProteinPct =
      profile.proteinPct ||
      (totalKcal > 0 ? Math.round(((pG * 4) / totalKcal) * 100) : 20);
    const derivedFatPct =
      profile.fatPct ||
      (totalKcal > 0 ? Math.round(((fG * 9) / totalKcal) * 100) : 30);
    const derivedCarbsPct =
      profile.carbsPct || Math.max(0, 100 - derivedProteinPct - derivedFatPct);

    setDraft((current) => ({
      ...current,
      gender: fromBackendGender(profile.gender),
      age: String(
        profile.age ||
          (profile.birthDate
            ? new Date().getFullYear() -
              parseInt(profile.birthDate.split("-")[0], 10)
            : 25),
      ),
      height: String(profile.heightCm),
      weight: String(profile.weightKg),
      targetWeight: String(profile.targetWeightKg ?? profile.weightKg),
      weeklyRate: String(profile.weeklyRateKg ?? 0),
      activity: fromBackendActivityLevel(profile.activityLevel),
      goal: fromBackendGoalType(profile.goalType),
      allergies: profile.allergies || [],
      macros: {
        protein: derivedProteinPct,
        carbs: derivedCarbsPct,
        fat: derivedFatPct,
      },
    }));
  };

  const saveProfile = async (
    overrideResult?: HealthProfileCalculationResult,
  ): Promise<{ ok: boolean; error?: string }> => {
    const finalResult = overrideResult || result;
    if (!finalResult) {
      const msg = "Vui lòng hoàn tất thông tin hồ sơ hợp lệ.";
      setError(msg);
      return { ok: false, error: msg };
    }
    setSaving(true);
    setError(undefined);
    try {
      // 1. Prepare backend payload with UPPERCASE enums matching Spring Boot DTO & DB constraint
      const computedDob = `${new Date().getFullYear() - age}-01-01`;
      const isMaintain = (draft.goal || "maintain") === "maintain";

      const backendPayload: HealthProfileRequestPayload = {
        gender: toBackendGender(draft.gender || "female"),
        dob: computedDob,
        birthDate: computedDob,
        heightCm: height,
        weightKg: weight,
        activityLevel: toBackendActivityLevel(draft.activity || "moderate"),
        goalType: toBackendGoalType(draft.goal || "maintain"),
        targetWeightKg: isMaintain ? null : targetWeight,
        weeklyRateKg: isMaintain ? 0.0 : weeklyRate,
      };

      // 2. Prepare local cache fallback
      const localProfile = {
        nickname: draft.nickname?.trim() || undefined,
        gender: draft.gender || "female",
        dob: computedDob,
        birthDate: computedDob,
        heightCm: height,
        weightKg: weight,
        activityLevel: draft.activity || "moderate",
        goalType: draft.goal || "maintain",
        targetWeightKg: isMaintain ? null : targetWeight,
        weeklyRateKg: isMaintain ? 0.0 : weeklyRate,
        allergies: draft.allergies || [],
        dietaryPreference: draft.dietaryPreference || "standard",
        healthConditions: draft.healthConditions || [],
        chronicConditionIds: draft.chronicConditionIds || [],
        allergyIngredientIds: draft.allergyIngredientIds || [],
        bmi: finalResult.bmi,
        bmr: finalResult.bmr,
        tdee: finalResult.tdee,
        dailyCalorieGoal: finalResult.dailyCalorieGoal,
        proteinGoalGrams: finalResult.macros.proteinGrams,
        carbsGoalGrams: finalResult.macros.carbsGrams,
        fatGoalGrams: finalResult.macros.fatGrams,
        waterGoalMl: Math.round(weight * 35),
      };

      if (IS_DEMO_MODE) {
        await AsyncStorage.setItem(
          "@kallo/health-profile",
          JSON.stringify(localProfile),
        );
        await AsyncStorage.removeItem(draftStorageKey);
        if (completeOnboarding) {
          await completeOnboarding();
        } else {
          await refreshProfileStatus();
        }
        return { ok: true };
      }

      // 3. Real backend request - errors will be caught and reported
      const serverProfile = await saveHealthProfile(backendPayload);

      // 4. Sync Chronic Conditions to Backend (always sync when selected, including empty to clear)
      try {
        if (draft.chronicConditionIds !== undefined) {
          await updateUserChronicConditions({
            conditions: draft.chronicConditionIds.map((id) => ({
              conditionId: id,
            })),
          });
        }
      } catch (condErr) {
        console.warn("Không thể đồng bộ bệnh mạn tính:", condErr);
      }

      // 5. Sync Allergies to Backend (always sync when selected, including empty to clear)
      try {
        if (draft.allergyIngredientIds !== undefined) {
          await updateUserAllergies({
            allergies: draft.allergyIngredientIds.map((id) => ({
              ingredientId: id,
            })),
          });
        } else if (draft.allergies?.length) {
          const allergyIds: string[] = [];
          draft.allergies.forEach((name) => {
            const found = STANDARD_ALLERGENS.find(
              (item) =>
                item.nameVi.toLowerCase().includes(name.toLowerCase()) ||
                item.name.toLowerCase().includes(name.toLowerCase()),
            );
            if (found && !allergyIds.includes(found.id)) {
              allergyIds.push(found.id);
            }
          });
          if (allergyIds.length > 0) {
            await updateUserAllergies({
              allergies: allergyIds.map((id) => ({ ingredientId: id })),
            });
          }
        }
      } catch (allergyErr) {
        console.warn("Không thể đồng bộ dị ứng:", allergyErr);
      }

      // Persist exact server response to local cache
      await AsyncStorage.setItem(
        "@kallo/health-profile",
        JSON.stringify(serverProfile),
      );

      await AsyncStorage.removeItem(draftStorageKey);
      if (completeOnboarding) {
        await completeOnboarding();
      } else {
        await refreshProfileStatus();
      }
      return { ok: true };
    } catch (requestError) {
      const msg = getApiErrorMessage(requestError);
      setError(msg);
      return { ok: false, error: msg };
    } finally {
      setSaving(false);
    }
  };

  return {
    draft,
    setDraft,
    loaded,
    saving,
    error,
    setError,
    age,
    height,
    weight,
    targetWeight,
    weeklyRate,
    result,
    updateDraft,
    updateMacro,
    toggleAllergy,
    addCustomAllergy,
    toggleHealthCondition,
    setDietaryPreference,
    validateHealthMetrics,
    populateFromProfile,
    saveProfile,
  };
}
