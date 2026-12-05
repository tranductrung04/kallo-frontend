import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Share,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AppButton, AppCard, AppText, useAlert, useToast } from '@/components/common';
import {
  CheckIcon,
  ChevronLeftIcon,
  CloseXIcon,
  SearchIcon,
  ShareNodesIcon,
  UserSingleIcon,
  UsersIcon,
} from '@/components/icons';
import { IS_DEMO_MODE } from '@/features/auth/localAccount';
import type { RootStackParamList } from '@/navigation/types';
import { useTheme } from '@/theme';
import type { UserSearchResult } from '../types';
import { getFriendApiErrorMessage } from '../api';
import { useGamification } from '../GamificationProvider';

type Props = NativeStackScreenProps<RootStackParamList, 'FriendSearch'>;

export function FriendSearchScreen({ navigation }: Props) {
  const theme = useTheme();
  const { colors: c } = theme;
  const {
    gameSettings,
    isGameSettingsLoading,
    refreshGameSettings,
    searchUsers,
    sendFriendRequestToUser,
    respondFriendRequest,
    incomingRequests,
  } = useGamification();
  const { showAlert } = useAlert();
  const toast = useToast();

  useFocusEffect(
    useCallback(() => {
      void refreshGameSettings();
    }, [refreshGameSettings])
  );

  const [query, setQuery] = useState('');
  const [hasSearched, setHasSearched] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [sendingUserId, setSendingUserId] = useState<string | null>(null);
  const [results, setResults] = useState<UserSearchResult[]>([]);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchSeqRef = useRef(0);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const runSearch = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || (!IS_DEMO_MODE && trimmed.length < 3)) {
        searchSeqRef.current += 1;
        setResults([]);
        setHasSearched(false);
        setIsSearching(false);
        setSearchError(null);
        return;
      }

      const seq = ++searchSeqRef.current;
      setIsSearching(true);
      setSearchError(null);

      try {
        const found = await searchUsers(trimmed);
        if (seq !== searchSeqRef.current) return;
        setResults(found);
        setHasSearched(true);
      } catch (err) {
        if (seq !== searchSeqRef.current) return;
        setResults([]);
        setHasSearched(true);
        setSearchError(getFriendApiErrorMessage(err, 'tìm kiếm bạn bè'));
      } finally {
        if (seq === searchSeqRef.current) {
          setIsSearching(false);
        }
      }
    },
    [searchUsers]
  );

  const handleSearch = (text: string) => {
    setQuery(text);
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }

    const trimmed = text.trim();
    if (!trimmed || (!IS_DEMO_MODE && trimmed.length < 3)) {
      searchSeqRef.current += 1;
      setResults([]);
      setHasSearched(false);
      setIsSearching(false);
      setSearchError(null);
      return;
    }

    debounceTimerRef.current = setTimeout(() => {
      void runSearch(text);
    }, 300);
  };

  const handleSend = async (user: UserSearchResult) => {
    if (sendingUserId) return;
    setSendingUserId(user.id);
    try {
      const res = await sendFriendRequestToUser({
        userId: user.id,
        displayName: user.displayName,
      });
      if (res.success) {
        showAlert({
          variant: 'success',
          title: 'Thành công',
          message: res.message,
        });
        // Update relationship in local list
        setResults((prev) =>
          prev.map((u) =>
            u.id === user.id ? { ...u, relationship: 'PENDING_OUT' } : u
          )
        );
      } else {
        showAlert({
          variant: 'warning',
          title: 'Thông báo',
          message: res.message,
        });
      }
    } finally {
      setSendingUserId(null);
    }
  };

  const handleAcceptIncoming = async (user: UserSearchResult) => {
    const req = incomingRequests.find(
      (r) => r.user.id === user.id || r.user.displayName === user.displayName
    );
    if (!req) {
      showAlert({
        variant: 'warning',
        title: 'Thông báo',
        message: 'Không tìm thấy lời mời kết bạn, vui lòng thử lại.',
      });
      return;
    }

    setSendingUserId(user.id);
    try {
      const res = await respondFriendRequest(req.id, 'ACCEPT');
      if (res.success) {
        toast.success(res.message, { title: 'Đã kết bạn' });
        setResults((prev) =>
          prev.map((u) =>
            u.id === user.id ? { ...u, relationship: 'FRIENDS' } : u
          )
        );
      } else {
        toast.error(res.message, { title: 'Không thể chấp nhận' });
      }
    } finally {
      setSendingUserId(null);
    }
  };

  const handleShareMyCode = async () => {
    if (!gameSettings.friendCode) return;
    try {
      await Share.share({
        message: `Hãy kết bạn với mình trên ứng dụng Kallo qua mã kết bạn: ${gameSettings.friendCode} để cùng nhau theo dõi sức khỏe và thi đua nhé!`,
      });
    } catch {
      // Ignored
    }
  };

  const renderItem = ({ item }: { item: UserSearchResult }) => {
    return (
      <AppCard style={styles.userCard}>
        <View style={styles.userInfo}>
          <View style={[styles.avatarBox, { backgroundColor: c.brandSoftTint }]}>
            {item.avatarUrl ? (
              <Image source={{ uri: item.avatarUrl }} style={styles.avatarImage} />
            ) : (
              <UserSingleIcon size={24} color={c.brandPrimary} />
            )}
          </View>
          <View style={styles.userTextWrap}>
            <AppText variant="headlineSm" color={c.textPrimary}>
              {item.displayName}
            </AppText>
            <AppText variant="caption" color={c.textSecondary}>
              Người dùng Kallo
            </AppText>
          </View>
        </View>

        <View style={styles.actionWrap}>
          {item.relationship === 'FRIENDS' ? (
            <View style={[styles.badgePill, { backgroundColor: c.brandSoftTint, flexDirection: 'row', alignItems: 'center', gap: 4 }]}>
              <CheckIcon size={12} color={c.brandPrimary} />
              <AppText variant="caption" color={c.brandPrimary} style={styles.bold}>
                Bạn bè
              </AppText>
            </View>
          ) : item.relationship === 'PENDING_OUT' ? (
            <View style={[styles.badgePill, { backgroundColor: c.surfaceHigh }]}>
              <AppText variant="caption" color={c.textSecondary}>
                Đã gửi lời mời
              </AppText>
            </View>
          ) : item.relationship === 'PENDING_IN' ? (
            <AppButton
              label={sendingUserId === item.id ? 'Đang xử lý...' : 'Chấp nhận'}
              variant="primary"
              disabled={Boolean(sendingUserId)}
              onPress={() => {
                void handleAcceptIncoming(item);
              }}
            />
          ) : (
            <AppButton
              label={sendingUserId === item.id ? 'Đang gửi...' : '+ Kết bạn'}
              variant="primary"
              disabled={Boolean(sendingUserId)}
              onPress={() => {
                void handleSend(item);
              }}
            />
          )}
        </View>
      </AppCard>
    );
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: c.canvasBase }]}>
      {/* ── Top Bar ─────────────────────────────────────────────────── */}
      <View style={[styles.topBar, { borderBottomColor: c.surfaceBorder }]}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <ChevronLeftIcon size={24} color={c.textPrimary} />
        </TouchableOpacity>
        <AppText variant="headlineSm" color={c.textPrimary} style={styles.topBarTitle}>
          Tìm kiếm bạn bè
        </AppText>
        <View style={styles.backButtonPlaceholder} />
      </View>

      <View style={styles.container}>
        {/* ── Search Input ──────────────────────────────────────────── */}
        <View style={[styles.searchBox, { backgroundColor: c.surfaceHigh, borderColor: c.surfaceBorder }]}>
          <SearchIcon size={20} color={c.textSecondary} />
          <TextInput
            style={[styles.input, { color: c.textPrimary }]}
            placeholder="Tìm theo tên hoặc mã kết bạn (8 ký tự)..."
            placeholderTextColor={c.textSecondary}
            value={query}
            onChangeText={handleSearch}
            onSubmitEditing={() => {
              if (debounceTimerRef.current) {
                clearTimeout(debounceTimerRef.current);
                debounceTimerRef.current = null;
              }
              void runSearch(query);
            }}
            returnKeyType="search"
            autoCapitalize="none"
            autoCorrect={false}
          />
          {query.length > 0 && (
            <TouchableOpacity onPress={() => handleSearch('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <CloseXIcon size={18} color={c.textSecondary} />
            </TouchableOpacity>
          )}
        </View>

        {/* ── My Friend Code Banner ─────────────────────────────────── */}
        <AppCard style={styles.myCodeCard}>
          <View style={styles.myCodeRow}>
            <View style={styles.flex}>
              <AppText variant="caption" color={c.textSecondary}>
                MÃ KẾT BẠN CỦA BẠN
              </AppText>
              <AppText variant="headlineMd" color={c.brandPrimary} style={styles.codeText}>
                {gameSettings.friendCode || (isGameSettingsLoading ? 'Đang tải...' : '---')}
              </AppText>
            </View>
            <TouchableOpacity
              style={[
                styles.shareCodeBtn,
                { backgroundColor: c.brandAction },
                !gameSettings.friendCode && { opacity: 0.5 },
              ]}
              onPress={handleShareMyCode}
              disabled={!gameSettings.friendCode}
            >
              <ShareNodesIcon size={16} color={c.onBrand} />
              <AppText variant="caption" color={c.onBrand} style={styles.bold}>
                Chia sẻ mã
              </AppText>
            </TouchableOpacity>
          </View>
        </AppCard>

        {/* ── Results List ──────────────────────────────────────────── */}
        <FlatList
          data={results}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            !IS_DEMO_MODE && query.trim().length > 0 && query.trim().length < 3 ? (
              <View style={styles.emptyWrap}>
                <View style={[styles.emptyIconCircle, { backgroundColor: c.surfaceHigh }]}>
                  <SearchIcon size={32} color={c.textSecondary} />
                </View>
                <AppText variant="headlineSm" color={c.textPrimary} align="center">
                  Nhập thêm ký tự
                </AppText>
                <AppText variant="bodySm" color={c.textSecondary} align="center">
                  Nhập ít nhất 3 ký tự hoặc mã kết bạn 8 ký tự để tìm kiếm
                </AppText>
              </View>
            ) : isSearching ? (
              <View style={styles.emptyWrap}>
                <ActivityIndicator size="small" color={c.brandPrimary} />
                <AppText variant="bodySm" color={c.textSecondary} align="center">
                  Đang tìm kiếm người dùng...
                </AppText>
              </View>
            ) : searchError ? (
              <View style={styles.emptyWrap}>
                <View style={[styles.emptyIconCircle, { backgroundColor: c.surfaceHigh }]}>
                  <SearchIcon size={32} color={c.textSecondary} />
                </View>
                <AppText variant="headlineSm" color={c.textPrimary} align="center">
                  Không thể tìm kiếm
                </AppText>
                <AppText variant="bodySm" color={c.textSecondary} align="center">
                  {searchError}
                </AppText>
              </View>
            ) : hasSearched ? (
              <View style={styles.emptyWrap}>
                <View style={[styles.emptyIconCircle, { backgroundColor: c.surfaceHigh }]}>
                  <SearchIcon size={32} color={c.textSecondary} />
                </View>
                <AppText variant="headlineSm" color={c.textPrimary} align="center">
                  Không tìm thấy người dùng
                </AppText>
                <AppText variant="bodySm" color={c.textSecondary} align="center">
                  Hãy thử tìm kiếm với tên đầy đủ hoặc kiểm tra lại mã kết bạn 8 ký tự nhé.
                </AppText>
              </View>
            ) : (
              <View style={styles.emptyWrap}>
                <View style={[styles.emptyIconCircle]}>
                  <UsersIcon size={34} color={c.textPrimary} />
                </View>
                <AppText variant="headlineSm" color={c.textPrimary} align="center">
                  Kết nối bạn bè sống khỏe
                </AppText>
                <AppText variant="bodySm" color={c.textSecondary} align="center">
                  Cùng theo dõi tiến độ, duy trì chuỗi ngày và cổ vũ nhau rèn luyện thói quen dinh dưỡng mỗi ngày!
                </AppText>
              </View>
            )
          }
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
  },
  backButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBarTitle: {
    flex: 1,
    // textAlign: 'center',
  },
  backButtonPlaceholder: {
    width: 36,
  },
  container: {
    flex: 1,
    padding: 16,
    gap: 16,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    gap: 10,
  },
  input: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 0,
  },
  myCodeCard: {
    padding: 14,
    borderRadius: 18,
  },
  myCodeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  flex: { flex: 1 },
  codeText: {
    letterSpacing: 2,
    fontWeight: '800',
    marginTop: 2,
  },
  shareCodeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
  },
  bold: { fontWeight: '700' },
  listContent: {
    gap: 12,
    paddingBottom: 24,
  },
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: 18,
  },
  userInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  avatarBox: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  userTextWrap: {
    flex: 1,
    gap: 2,
  },
  actionWrap: {
    marginLeft: 8,
  },
  badgePill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    paddingHorizontal: 24,
    gap: 12,
  },
  emptyIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
});

