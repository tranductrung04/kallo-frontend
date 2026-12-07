import React, { useCallback, useEffect, useRef } from 'react';
import { ActivityIndicator, Platform, StyleSheet, TouchableOpacity, View } from 'react-native';
import * as ExpoSplashScreen from 'expo-splash-screen';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  createNavigationContainerRef,
  DarkTheme,
  DefaultTheme,
  NavigationContainer,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { RootStackParamList } from './types';
import { MainTabNavigator } from './MainTabNavigator';
import { AuthNavigator } from './AuthNavigator';
import { OnboardingNavigator } from './OnboardingNavigator';
import { ComponentShowcaseScreen } from '@/features/system/screens/ComponentShowcaseScreen';
import { ScanPlaceholderScreen } from '@/features/system/screens/PlaceholderScreens';
import { FoodSearchScreen } from '@/features/nutrition/screens/FoodSearchScreen';
import { FoodDetailScreen } from '@/features/nutrition/screens/FoodDetailScreen';
import { CustomFoodFormScreen } from '@/features/nutrition/screens/CustomFoodFormScreen';
import { CreateRecipeScreen } from '@/features/nutrition/screens/CreateRecipeScreen';
import { AIMealScanScreen } from '@/features/nutrition/screens/AIMealScanScreen';
import { MealScanResultScreen } from '@/features/nutrition/screens/MealScanResultScreen';
import { BarcodeScannerScreen } from '@/features/nutrition/screens/BarcodeScannerScreen';
import { ActivityTrackerScreen, HealthSyncScreen, StepDetailScreen, WorkoutStatisticsScreen, WorkoutLogScreen, WeightStatisticsScreen, RecordWeightScreen, BodyMetricScreen, HealthMetricsScreen, RunningWorkoutScreen, CyclingWorkoutScreen, BadmintonWorkoutScreen, PickleballWorkoutScreen, YogaWorkoutScreen, AddActivityScreen, ActivityWorkoutScreen, MeasurementGuideScreen } from '@/features/activity';
import { MealPlanOverviewScreen, MealPlanWizardScreen, MealPlanDetailScreen } from '@/features/meal-plan';
import { ChatHistoryScreen, NutritionChatScreen, VoiceLogModal } from '@/features/assistant';
import {
  StreakDetailModal,
  StreakRulesScreen,
  GameHubScreen,
  BadgesScreen,
  FriendsLeaderboardScreen,
  FriendsListScreen,
  FriendSearchScreen,
  FriendRequestsScreen,
  FriendProfileScreen,
  GameSettingsScreen,
  GameEventToast,
} from '@/features/gamification';
import {
  ChangePasswordScreen,
  NotificationCenterScreen,
  ReminderSettingsScreen,
  resolveNotificationTarget,
  useSystem,
} from '@/features/system';
import {
  clearLastNotificationResponseSafe,
  extractPushPayload,
  getLastNotificationResponseSafe,
  subscribeToNotificationResponses,
  type PushNotificationPayload,
} from '@/services/notifications';
import { ReportOverviewScreen } from '@/features/report/screens/ReportOverviewScreen';
import { useTheme } from '@/theme';
import { AppText } from '@/components/common';
import { ChevronLeftIcon } from '@/components/icons';
import { useAuth } from '@/features/auth/AuthProvider';

const Stack = createNativeStackNavigator<RootStackParamList>();
const navigationRef = createNavigationContainerRef<RootStackParamList>();

function PushNotificationBridge({ isSignedIn }: { isSignedIn: boolean }) {
  const { markAsRead } = useSystem();
  const pendingPayloadRef = useRef<PushNotificationPayload | null>(null);

  const handlePushPayload = useCallback(
    (payload: PushNotificationPayload) => {
      if (payload.notificationId) {
        void markAsRead(payload.notificationId);
      }
      if (!isSignedIn || !navigationRef.isReady()) {
        pendingPayloadRef.current = payload;
        return;
      }
      const target = resolveNotificationTarget(payload.type, payload.data);
      if (target) {
        (navigationRef.navigate as (screen: string, params?: unknown) => void)(
          target.screen,
          target.params
        );
      } else {
        navigationRef.navigate('NotificationCenter');
      }
    },
    [isSignedIn, markAsRead]
  );

  useEffect(() => {
    const initial = extractPushPayload(getLastNotificationResponseSafe());
    if (initial) {
      clearLastNotificationResponseSafe();
      handlePushPayload(initial);
    }

    return subscribeToNotificationResponses((payload) => {
      clearLastNotificationResponseSafe();
      handlePushPayload(payload);
    });
  }, [handlePushPayload]);

  useEffect(() => {
    if (!isSignedIn || !pendingPayloadRef.current || !navigationRef.isReady()) return;
    const pending = pendingPayloadRef.current;
    pendingPayloadRef.current = null;
    handlePushPayload(pending);
  }, [isSignedIn, handlePushPayload]);

  return null;
}

function SplashScreen() { const insets = useSafeAreaInsets(); return <View style={[styles.splash, { backgroundColor: '#8B57E8', paddingTop: insets.top, paddingBottom: insets.bottom }]}><ActivityIndicator color="#FFFFFF" accessibilityLabel="Đang khởi động" /><AppText variant="title" color="#FFFFFF">Kallo</AppText><AppText color="#FFFFFF">Chăm sóc sức khỏe mỗi ngày</AppText></View>; }

export function RootNavigator() {
  const theme = useTheme(); const { status } = useAuth();
  const splashHiddenRef = useRef(false);

  const hideNativeSplash = useCallback(() => {
    if (Platform.OS === 'web' || splashHiddenRef.current) return;
    splashHiddenRef.current = true;
    void ExpoSplashScreen.hideAsync().catch(() => undefined);
  }, []);

  useEffect(() => {
    if (status !== 'loading') {
      hideNativeSplash();
    }
  }, [status, hideNativeSplash]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const safetyTimer = setTimeout(hideNativeSplash, 5000);
    return () => clearTimeout(safetyTimer);
  }, [hideNativeSplash]);

  if (status === 'loading') return <SplashScreen />;
  const baseTheme = theme.scheme === 'dark' ? DarkTheme : DefaultTheme;
  const navigationTheme = { ...baseTheme, colors: { ...baseTheme.colors, background: theme.colors.background, card: theme.colors.surface, text: theme.colors.text, border: theme.colors.border, primary: theme.colors.primary } };
  return <NavigationContainer ref={navigationRef} theme={navigationTheme}>
    <PushNotificationBridge isSignedIn={status === 'signedIn'} />
    <GameEventToast />
    <Stack.Navigator
      screenOptions={({ navigation }) => ({
        headerStyle: { backgroundColor: theme.colors.surface },
        headerTintColor: theme.colors.text,
        contentStyle: { backgroundColor: theme.colors.background },
        headerLeft: ({ canGoBack, tintColor }) =>
          canGoBack ? (
            <TouchableOpacity
              onPress={() => navigation.goBack()}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              accessibilityRole="button"
              accessibilityLabel="Quay lại"
              style={{ marginRight: 12, paddingVertical: 4, paddingRight: 4 }}
            >
              <ChevronLeftIcon size={22} color={tintColor || theme.colors.text} />
            </TouchableOpacity>
          ) : null,
      })}
    >
      {status === 'signedOut' || status === 'needsVerification' ? (
        <Stack.Screen name="Auth" component={AuthNavigator} options={{ headerShown: false }} />
      ) : status === 'needsProfile' ? (
        <Stack.Screen name="Onboarding" component={OnboardingNavigator} options={{ headerShown: false }} />
      ) : (
        <>
          <Stack.Screen name="MainTabs" component={MainTabNavigator} options={{ headerShown: false }} />
          <Stack.Screen name="ComponentShowcase" component={ComponentShowcaseScreen} options={{ title: 'Bộ UI Kit' }} />
        <Stack.Screen name="AIScanPlaceholder" component={ScanPlaceholderScreen} options={{ title: 'AI Meal Scan' }} />
        <Stack.Screen name="FoodSearch" component={FoodSearchScreen} options={{ headerShown: false }} />
        <Stack.Screen name="FoodDetail" component={FoodDetailScreen} options={{ title: 'Chi tiết món ăn' }} />
        <Stack.Screen name="CustomFoodForm" component={CustomFoodFormScreen} options={{ headerShown: false }} />
        <Stack.Screen name="CreateRecipe" component={CreateRecipeScreen} options={{ headerShown: false }} />
        <Stack.Screen name="AIMealScan" component={AIMealScanScreen} options={{ headerShown: false, presentation: 'fullScreenModal' }} />
        <Stack.Screen name="MealScanResult" component={MealScanResultScreen} options={{ title: 'Kết quả nhận diện' }} />
        <Stack.Screen name="BarcodeScanner" component={BarcodeScannerScreen} options={{ headerShown: false, presentation: 'fullScreenModal' }} />
        <Stack.Screen name="ActivityTracker" component={ActivityTrackerScreen} options={{ title: 'Vận động & Thể thao' }} />
        <Stack.Screen name="RunningWorkout" component={RunningWorkoutScreen} options={{ headerShown: false }} />
        <Stack.Screen name="CyclingWorkout" component={CyclingWorkoutScreen} options={{ headerShown: false }} />
        <Stack.Screen name="BadmintonWorkout" component={BadmintonWorkoutScreen} options={{ headerShown: false }} />
        <Stack.Screen name="PickleballWorkout" component={PickleballWorkoutScreen} options={{ headerShown: false }} />
        <Stack.Screen name="YogaWorkout" component={YogaWorkoutScreen} options={{ headerShown: false }} />
        <Stack.Screen name="ActivityWorkout" component={ActivityWorkoutScreen} options={{ headerShown: false }} />
        <Stack.Screen name="AddActivity" component={AddActivityScreen} options={{ headerShown: false }} />
        <Stack.Screen name="HealthSync" component={HealthSyncScreen} options={{ headerShown: false }} />
        <Stack.Screen name="StepDetail" component={StepDetailScreen} options={{ headerShown: false }} />
        <Stack.Screen name="WorkoutStatistics" component={WorkoutStatisticsScreen} options={{ headerShown: false }} />
        <Stack.Screen name="WorkoutLog" component={WorkoutLogScreen} options={{ headerShown: false }} />
        <Stack.Screen name="WeightStatistics" component={WeightStatisticsScreen} options={{ headerShown: false }} />
        <Stack.Screen name="RecordWeight" component={RecordWeightScreen} options={{ headerShown: false, presentation: 'fullScreenModal' }} />
        <Stack.Screen name="BodyMetric" component={BodyMetricScreen} options={{ title: 'Chỉ số eo / mông' }} />
        <Stack.Screen name="HealthMetrics" component={HealthMetricsScreen} options={{ headerShown: false }} />
        <Stack.Screen name="MeasurementGuide" component={MeasurementGuideScreen} options={{ headerShown: false, presentation: 'modal' }} />
        <Stack.Screen name="MealPlanOverview" component={MealPlanOverviewScreen} options={{ headerShown: false }} />
        <Stack.Screen name="MealPlanWizard" component={MealPlanWizardScreen} options={{ headerShown: false }} />
        <Stack.Screen name="MealPlanDetail" component={MealPlanDetailScreen} options={{ headerShown: false }} />
        <Stack.Screen name="NutritionChat" component={NutritionChatScreen} options={{ headerShown: false }} />
        <Stack.Screen name="ChatHistory" component={ChatHistoryScreen} options={{ headerShown: false }} />
        <Stack.Screen name="VoiceLogModal" component={VoiceLogModal} options={{ headerShown: false, presentation: 'modal' }} />
        <Stack.Screen name="GameHub" component={GameHubScreen} options={{ headerShown: false }} />
        <Stack.Screen name="StreakDetail" component={StreakDetailModal} options={{ headerShown: false, presentation: 'fullScreenModal' }} />
        <Stack.Screen name="StreakRules" component={StreakRulesScreen} options={{ headerShown: false, presentation: 'fullScreenModal' }} />
        <Stack.Screen name="Badges" component={BadgesScreen} options={{ headerShown: false }} />
        <Stack.Screen name="FriendsList" component={FriendsListScreen} options={{ headerShown: false }} />
        <Stack.Screen name="FriendsLeaderboard" component={FriendsLeaderboardScreen} options={{ headerShown: false }} />
        <Stack.Screen name="FriendSearch" component={FriendSearchScreen} options={{ headerShown: false }} />
        <Stack.Screen name="FriendRequests" component={FriendRequestsScreen} options={{ headerShown: false }} />
        <Stack.Screen name="FriendProfile" component={FriendProfileScreen} options={{ headerShown: false }} />
        <Stack.Screen name="GameSettings" component={GameSettingsScreen} options={{ headerShown: false }} />
        <Stack.Screen name="NotificationCenter" component={NotificationCenterScreen} options={{ title: 'Trung tâm thông báo' }} />
        <Stack.Screen name="ReminderSettings" component={ReminderSettingsScreen} options={{ title: 'Cài đặt nhắc nhở' }} />
        <Stack.Screen name="ChangePassword" component={ChangePasswordScreen} options={{ title: 'Đổi mật khẩu' }} />
        <Stack.Screen name="ReportOverview" component={ReportOverviewScreen} options={{ headerShown: false }} />

      </>
      )}
    </Stack.Navigator>
  </NavigationContainer>;
}
const styles = StyleSheet.create({ splash: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 } });
