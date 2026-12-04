import { Image as ExpoImage } from 'expo-image';
import { API_BASE_URL } from '@/services/api/client';
import { resolveMediaImageUri } from '@/services/api/apiUtils';
import type { ActivityTypeResponse } from './api';
import type { ActivityType } from './types';

/**
 * Các mã hoạt động ưu tiên xuất hiện trực tiếp trên lưới "Hoạt động tập luyện" ở Dashboard.
 */
export const DASHBOARD_PRIORITY_ACTIVITY_CODES = [
  'RUN_8KMH',
  'CYCLING_MODERATE',
  'BADMINTON',
  'PICKLEBALL',
  'YOGA_HATHA',
] as const;

const prefetchedUrls = new Set<string>();

/**
 * Chuẩn hóa URL ảnh loại hoạt động từ backend (MinIO/CDN/relative path) cho cả Web và Mobile.
 */
export function resolveActivityImageUri(uri?: string | null): string | null {
  return resolveMediaImageUri(uri, API_BASE_URL);
}

/**
 * Ánh xạ activityId / backendCode / tên / danh mục sang ActivityType để hiển thị icon placeholder tức thì.
 */
export function resolveFallbackActivityType(
  activityId?: string,
  activityName?: string,
  category?: string
): ActivityType {
  const combined = `${activityId ?? ''} ${activityName ?? ''} ${category ?? ''}`.toLowerCase();

  if (combined.includes('walk') || combined.includes('đi bộ') || combined.includes('hiking')) {
    return 'walking';
  }
  if (
    combined.includes('run') ||
    combined.includes('jog') ||
    combined.includes('chạy') ||
    combined.includes('marathon') ||
    combined.includes('track')
  ) {
    return 'running';
  }
  if (combined.includes('cycl') || combined.includes('bicycl') || combined.includes('đạp xe')) {
    return 'cycling';
  }
  if (
    combined.includes('swim') ||
    combined.includes('bơi') ||
    combined.includes('water') ||
    combined.includes('kayak') ||
    combined.includes('canoe') ||
    combined.includes('surf')
  ) {
    return 'swimming';
  }
  if (
    combined.includes('yoga') ||
    combined.includes('pilates') ||
    combined.includes('meditation') ||
    combined.includes('stretch') ||
    combined.includes('mind_body')
  ) {
    return 'yoga';
  }
  if (combined.includes('badminton') || combined.includes('cầu lông')) {
    return 'badminton';
  }
  if (combined.includes('pickleball')) {
    return 'pickleball';
  }
  if (
    combined.includes('soccer') ||
    combined.includes('football') ||
    combined.includes('futsal') ||
    combined.includes('bóng đá') ||
    combined.includes('bầu dục')
  ) {
    return 'football';
  }
  if (combined.includes('jump_rope') || combined.includes('nhảy dây') || combined.includes('hiit')) {
    return 'jump_rope';
  }
  if (
    combined.includes('gym') ||
    combined.includes('weight') ||
    combined.includes('calisthenics') ||
    combined.includes('tạ') ||
    combined.includes('workout') ||
    combined.includes('core')
  ) {
    return 'gym';
  }

  return 'other';
}

/**
 * Prefetch danh sách URL ảnh hoạt động vào memory-disk cache của expo-image (tự động bỏ qua URL đã prefetch).
 */
export async function prefetchActivityImageUrls(
  urls: Array<string | null | undefined>,
  cachePolicy: 'memory' | 'disk' | 'memory-disk' = 'memory-disk'
): Promise<void> {
  const pending: string[] = [];
  for (const raw of urls) {
    const resolved = resolveActivityImageUri(raw);
    if (resolved && !prefetchedUrls.has(resolved)) {
      prefetchedUrls.add(resolved);
      pending.push(resolved);
    }
  }

  if (pending.length === 0) return;

  try {
    await ExpoImage.prefetch(pending, cachePolicy);
  } catch {
    // Nếu mạng lỗi khi prefetch, xoá khỏi set để có thể thử lại lần sau
    for (const url of pending) {
      prefetchedUrls.delete(url);
    }
  }
}

/**
 * Prefetch ảnh từ danh sách ActivityTypeResponse: mặc định chỉ prefetch 5 môn ưu tiên trên Dashboard
 * để tránh bắn hàng chục request nền làm nghẽn kết nối.
 */
export function prefetchActivityTypesImages(
  activityTypes: ActivityTypeResponse[],
  options?: { priorityCodes?: readonly string[]; includeAll?: boolean }
): void {
  if (!activityTypes.length) return;

  const prioritySet = new Set(
    (options?.priorityCodes ?? DASHBOARD_PRIORITY_ACTIVITY_CODES).map((c) => c.toUpperCase())
  );

  const priorityUrls: string[] = [];
  const otherUrls: string[] = [];

  for (const item of activityTypes) {
    if (!item.imageUrl) continue;
    if (prioritySet.has(item.code.toUpperCase())) {
      priorityUrls.push(item.imageUrl);
    } else if (options?.includeAll === true) {
      otherUrls.push(item.imageUrl);
    }
  }

  if (priorityUrls.length > 0) {
    void prefetchActivityImageUrls(priorityUrls, 'memory-disk');
  }

  if (otherUrls.length > 0) {
    void prefetchActivityImageUrls(otherUrls, 'disk');
  }
}
