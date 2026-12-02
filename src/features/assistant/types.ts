import type { AllergicIngredientWarning, MealSlot, NutritionSummary } from '@/features/nutrition/types';
import type { MealType } from '@/features/nutrition/foodTypes';

export type MessageRole = 'user' | 'assistant' | 'system';
export type ChatApiRole = 'USER' | 'ASSISTANT' | 'SYSTEM';
export type ChatMessageStatus = 'PENDING' | 'COMPLETED' | 'FAILED';

export type SuggestedFood = {
  foodId?: string | null;
  name: string;
  kcal?: number | null;
};

export type ChatMessageMetadata = {
  suggestedFoods?: SuggestedFood[];
  allergenWarning?: boolean;
  disclaimerAdded?: boolean;
  intent?: string;
  [key: string]: unknown;
};

export type ChatMessage = {
  id: string;
  role: MessageRole;
  content: string;
  timestamp: string;
  status?: ChatMessageStatus | 'sending' | 'sent' | 'failed';
  feedback?: -1 | 1 | null;
  isStreaming?: boolean;
  clientMessageId?: string;
  retryContent?: string;
  metadata?: ChatMessageMetadata | null;
  errorText?: string;
};

export type ChatApiMessage = {
  id: string;
  role: ChatApiRole;
  content: string | null;
  status?: ChatMessageStatus;
  clientMessageId?: string | null;
  metadata?: ChatMessageMetadata | null;
  feedback?: -1 | 1 | null;
  createdAt: string;
};

export type ChatReply = {
  conversationId: string;
  userMessage: ChatApiMessage;
  assistantMessage: ChatApiMessage;
};

export type ChatSuggestion = {
  prompt: string;
  reason: string;
};

export type Conversation = {
  id: string;
  title?: string | null;
  messageCount: number;
  lastMessageAt?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AssistantContext = {
  summary: NutritionSummary;
  allergens: string[];
  userName?: string;
  weightKg?: number;
};

export type VoiceRecognitionStatus =
  | 'idle'
  | 'requesting_permission'
  | 'listening'
  | 'error';

export type VoiceErrorCode =
  | 'permission_denied'
  | 'not_available'
  | 'no_speech'
  | 'network'
  | 'audio_capture'
  | 'unknown';

export type VoiceFoodCandidate = {
  foodId: string;
  foodName: string;
  defaultServingName?: string | null;
  defaultServingGrams?: number | null;
  caloriesPer100g?: number | null;
  proteinPer100g?: number | null;
  carbsPer100g?: number | null;
  fatPer100g?: number | null;
  hasAllergyWarning: boolean;
  allergicIngredients: AllergicIngredientWarning[];
};

export type ParsedVoiceFoodItem = {
  rawPhrase: string;
  query: string;
  quantity?: number | null;
  unit?: string | null;
  estimatedServingGrams: number;
  confidence: number;
  matched: boolean;
  foodId?: string | null;
  foodName: string;
  defaultServingName?: string | null;
  defaultServingGrams?: number | null;
  caloriesPer100g?: number | null;
  proteinPer100g?: number | null;
  carbsPer100g?: number | null;
  fatPer100g?: number | null;
  estimatedCalories?: number | null;
  estimatedProteinG?: number | null;
  estimatedCarbsG?: number | null;
  estimatedFatG?: number | null;
  hasAllergyWarning: boolean;
  allergicIngredients: AllergicIngredientWarning[];
  candidates: VoiceFoodCandidate[];
};

export type VoiceFoodParseResponse = {
  transcript: string;
  inferredMealType?: MealType | null;
  parserMode: 'LLM' | 'RULE_BASED' | 'DEMO_LOCAL' | string;
  items: ParsedVoiceFoodItem[];
};

export type EditableVoiceFoodItem = {
  localId: string;
  rawPhrase: string;
  query: string;
  selected: boolean;
  matched: boolean;
  foodId: string | null;
  foodName: string;
  defaultServingName: string | null;
  defaultServingGrams: number | null;
  grams: number;
  caloriesPer100g: number | null;
  proteinPer100g: number | null;
  carbsPer100g: number | null;
  fatPer100g: number | null;
  hasAllergyWarning: boolean;
  allergicIngredients: AllergicIngredientWarning[];
  candidates: VoiceFoodCandidate[];
};

export type VoiceMealSlot = MealSlot;
