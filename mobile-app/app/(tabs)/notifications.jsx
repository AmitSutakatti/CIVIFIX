import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Bell,
  CheckCheck,
  CircleCheck,
  Clock3,
  RefreshCw,
  TriangleAlert,
  UserRoundCheck,
  Wrench,
} from 'lucide-react-native';
import Toast from 'react-native-toast-message';
import BrandLogo from '../../components/branding/BrandLogo';
import { useAuth } from '../../context/AuthContext';
import { COLORS, RADIUS, SPACING } from '../../constants/theme';
import { notificationService } from '../../services/notificationService';

function formatNotificationDate(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  const elapsed = Date.now() - date.getTime();
  if (elapsed >= 0 && elapsed < 60 * 1000) return 'Just now';
  if (elapsed >= 0 && elapsed < 60 * 60 * 1000) {
    const minutes = Math.floor(elapsed / (60 * 1000));
    return `${minutes} min ago`;
  }
  if (elapsed >= 0 && elapsed < 24 * 60 * 60 * 1000) {
    const hours = Math.floor(elapsed / (60 * 60 * 1000));
    return `${hours} hr ago`;
  }

  return date.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric',
  });
}

function notificationIcon(type) {
  if (type === 'assignment') return Wrench;
  if (type === 'status_update') return UserRoundCheck;
  return Bell;
}

export default function NotificationsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { isAuthenticated } = useAuth();
  const [isPullRefreshing, setIsPullRefreshing] = useState(false);
  const [markingId, setMarkingId] = useState(null);
  const [markingAll, setMarkingAll] = useState(false);

  const {
    data,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['notifications', 'list'],
    queryFn: notificationService.getNotifications,
    enabled: isAuthenticated,
  });

  useFocusEffect(
    useCallback(() => {
      if (isAuthenticated) refetch();
    }, [isAuthenticated, refetch])
  );

  const handleRefresh = useCallback(async () => {
    setIsPullRefreshing(true);
    try {
      await refetch();
    } finally {
      setIsPullRefreshing(false);
    }
  }, [refetch]);

  const notifications = Array.isArray(data?.notifications) ? data.notifications : [];
  const unreadCount = Number.isFinite(data?.unreadCount)
    ? data.unreadCount
    : notifications.filter((notification) => !notification.read).length;
  const errorMessage =
    error?.userMessage || error?.response?.data?.message || 'Could not load notifications.';

  const refreshUnreadCount = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['notifications', 'list'] }),
      queryClient.invalidateQueries({ queryKey: ['notifications', 'count'] }),
    ]);

  const handleNotificationPress = async (notification) => {
    if (!notification.read) {
      setMarkingId(notification._id);
      try {
        await notificationService.markAsRead(notification._id);
        queryClient.setQueryData(['notifications', 'list'], (current) =>
          current
            ? {
                ...current,
                unreadCount: Math.max(0, (current.unreadCount ?? 0) - 1),
                notifications: current.notifications.map((item) =>
                  item._id === notification._id ? { ...item, read: true } : item
                ),
              }
            : current
        );
        await refreshUnreadCount();
      } catch (requestError) {
        Toast.show({
          type: 'error',
          text1: 'Could not update notification',
          text2: requestError?.response?.data?.message || 'Please try again.',
        });
      } finally {
        setMarkingId(null);
      }
    }

    const complaintId =
      typeof notification.complaint === 'object'
        ? notification.complaint?._id
        : notification.complaint;
    if (complaintId) {
      router.push(`/complaint/${complaintId}`);
    }
  };

  const handleMarkAllAsRead = async () => {
    setMarkingAll(true);
    try {
      await notificationService.markAllAsRead();
      queryClient.setQueryData(['notifications', 'list'], (current) =>
        current
          ? {
              ...current,
              unreadCount: 0,
              notifications: current.notifications.map((item) => ({ ...item, read: true })),
            }
          : current
      );
      await refreshUnreadCount();
      Toast.show({
        type: 'success',
        text1: 'All notifications marked as read',
      });
    } catch (requestError) {
      Toast.show({
        type: 'error',
        text1: 'Could not mark notifications as read',
        text2: requestError?.response?.data?.message || 'Please try again.',
      });
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + SPACING.base, paddingBottom: insets.bottom + 24 },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={isPullRefreshing}
            onRefresh={handleRefresh}
            tintColor={COLORS.primary}
            colors={[COLORS.primary]}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.heading}>
          <BrandLogo size={48} />
          <View style={styles.headingCopy}>
            <Text style={styles.title}>Alerts</Text>
            <Text style={styles.subtitle}>
              {unreadCount > 0
                ? `${unreadCount} unread ${unreadCount === 1 ? 'notification' : 'notifications'}`
                : 'You are all caught up'}
            </Text>
          </View>
          {unreadCount > 0 ? (
            <Pressable
              style={[styles.markAll, markingAll && styles.disabled]}
              onPress={handleMarkAllAsRead}
              disabled={markingAll}
              accessibilityRole="button"
              accessibilityLabel="Mark all notifications as read"
            >
              {markingAll ? (
                <ActivityIndicator size="small" color={COLORS.primary} />
              ) : (
                <CheckCheck size={18} color={COLORS.primary} />
              )}
            </Pressable>
          ) : null}
        </View>

        {isLoading ? (
          <View style={styles.stateBox}>
            <ActivityIndicator size="large" color={COLORS.primary} />
            <Text style={styles.body}>Loading notifications...</Text>
          </View>
        ) : isError ? (
          <View style={styles.stateBox}>
            <TriangleAlert size={28} color={COLORS.error} />
            <Text style={styles.stateTitle}>Notifications unavailable</Text>
            <Text style={styles.body}>{errorMessage}</Text>
            <Pressable style={styles.action} onPress={() => refetch()}>
              <RefreshCw size={16} color={COLORS.primary} />
              <Text style={styles.actionText}>Try again</Text>
            </Pressable>
          </View>
        ) : notifications.length ? (
          <View style={styles.list}>
            {notifications.map((notification) => {
              const Icon = notificationIcon(notification.type);
              const isMarking = markingId === notification._id;
              return (
                <Pressable
                  key={notification._id}
                  style={[
                    styles.notificationCard,
                    !notification.read && styles.unreadCard,
                    isMarking && styles.disabled,
                  ]}
                  onPress={() => handleNotificationPress(notification)}
                  disabled={isMarking}
                  accessibilityRole="button"
                  accessibilityLabel={`${notification.title}. ${notification.message}`}
                >
                  <View
                    style={[
                      styles.iconBox,
                      notification.type === 'assignment' && styles.assignmentIcon,
                      notification.type === 'status_update' && styles.statusIcon,
                    ]}
                  >
                    <Icon size={20} color={COLORS.primary} />
                  </View>
                  <View style={styles.notificationCopy}>
                    <View style={styles.notificationHeader}>
                      <Text
                        style={[styles.notificationTitle, !notification.read && styles.unreadTitle]}
                        numberOfLines={1}
                      >
                        {notification.title}
                      </Text>
                      {!notification.read ? <View style={styles.unreadDot} /> : null}
                    </View>
                    <Text style={styles.notificationMessage}>{notification.message}</Text>
                    <View style={styles.timeRow}>
                      {notification.read ? (
                        <CircleCheck size={13} color={COLORS.gray400} />
                      ) : (
                        <Clock3 size={13} color={COLORS.primary} />
                      )}
                      <Text style={styles.timeText}>
                        {formatNotificationDate(notification.createdAt)}
                      </Text>
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </View>
        ) : (
          <View style={styles.stateBox}>
            <View style={styles.emptyIcon}>
              <Bell size={28} color={COLORS.primary} />
            </View>
            <Text style={styles.stateTitle}>No notifications yet</Text>
            <Text style={styles.body}>
              Updates about your complaints and assignments will appear here.
            </Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background },
  content: { paddingHorizontal: SPACING.lg },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginBottom: SPACING.lg,
  },
  headingCopy: { flex: 1 },
  title: { fontSize: 24, fontWeight: '800', color: COLORS.gray900 },
  subtitle: { marginTop: 4, color: COLORS.gray600 },
  markAll: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.primaryLight,
  },
  disabled: { opacity: 0.6 },
  list: { gap: SPACING.md },
  notificationCard: {
    flexDirection: 'row',
    gap: SPACING.md,
    padding: SPACING.base,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
  },
  unreadCard: {
    borderColor: '#C7D2FE',
    backgroundColor: '#F8FAFF',
  },
  iconBox: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryLight,
  },
  assignmentIcon: { backgroundColor: '#FFF7ED' },
  statusIcon: { backgroundColor: '#ECFDF5' },
  notificationCopy: { flex: 1 },
  notificationHeader: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  notificationTitle: { flex: 1, color: COLORS.gray700, fontSize: 15, fontWeight: '700' },
  unreadTitle: { color: COLORS.gray900, fontWeight: '800' },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.primary,
  },
  notificationMessage: { marginTop: 5, color: COLORS.gray600, lineHeight: 20 },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: SPACING.sm },
  timeText: { color: COLORS.gray500, fontSize: 12 },
  stateBox: {
    alignItems: 'center',
    padding: SPACING.xl,
    borderRadius: RADIUS.lg,
    backgroundColor: COLORS.white,
  },
  emptyIcon: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.sm,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.primaryLight,
  },
  stateTitle: { fontSize: 16, fontWeight: '800', color: COLORS.gray900, textAlign: 'center' },
  body: { marginTop: 8, color: COLORS.gray600, textAlign: 'center', lineHeight: 20 },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: SPACING.md,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.background,
  },
  actionText: { color: COLORS.primary, fontWeight: '700' },
});
