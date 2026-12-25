import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Modal,
  RefreshControl,
  InteractionManager,
} from 'react-native';
import { useDispatch, useSelector } from 'react-redux';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { AppDispatch, RootState } from '../../store';
import { useFocusEffect, useNavigation } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fetchNotifications, markAsRead, markAllAsRead, deleteNotification, deleteAllNotifications, markAsReadLocal, saveNotificationsToCache } from '../../store/slices/notificationSlice';
import { useLanguage } from '../../contexts/LanguageContext';
import { useTheme } from '../../contexts/ThemeContext';
import NavigationLoadingOverlay from '../../components/NavigationLoadingOverlay';
import Toast from '../../components/Toast';
import { CustomAlert } from '../../components/CustomAlert';

function NotificationsScreenComponent() {
  const dispatch = useDispatch<AppDispatch>();
  const { colors } = useTheme();
  const { t, isRTL } = useLanguage();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { notifications } = useSelector((state: RootState) => state.notifications);
  const { user } = useSelector((state: RootState) => state.auth);
  const [showMenu, setShowMenu] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [isScreenReady, setIsScreenReady] = useState(false);
  const [isNavigating, setIsNavigating] = useState(false);
  const [navigatingNotificationId, setNavigatingNotificationId] = useState<string | null>(null);
  // Toast state for instant, non-blocking feedback
  const [toastVisible, setToastVisible] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [toastType, setToastType] = useState<'success' | 'error' | 'info'>('success');
  const lastFetchRef = useRef<number>(0);

  // Defer heavy operations until after navigation is complete
  useEffect(() => {
    const task = InteractionManager.runAfterInteractions(() => {
      setIsScreenReady(true);
    });
    
    return () => task.cancel();
  }, []);

  useFocusEffect(
    React.useCallback(() => {
      if (!isScreenReady) return;
      
      // Debounce: prevent fetching if we just fetched within last 2 seconds
      const now = Date.now();
      if (now - lastFetchRef.current < 2000) {
        console.log('⏩ Skipping fetch - too soon after last fetch');
        return;
      }
      lastFetchRef.current = now;
      
      const currentUserId = user?.id || 'current-user';
      // Force refresh to avoid cached old notifications reappearing
      dispatch(fetchNotifications({ userId: currentUserId, forceRefresh: true }));

      // Just update badge count - notifications are already fresh from fetch above
      import('../../services/notificationHandler').then(({ default: notificationHandler }) => {
        notificationHandler.updateBadgeCount();
      });
    }, [dispatch, user?.id, isScreenReady])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const currentUserId = user?.id || 'current-user';
      await dispatch(fetchNotifications({ userId: currentUserId })).unwrap();
    } catch (error) {
      console.error('Error refreshing notifications:', error);
      CustomAlert.alert(
        t('notifications.refreshError') || 'Refresh Failed',
        t('notifications.refreshErrorMessage') || 'Unable to refresh notifications. Please check your connection and try again.',
        [{ text: t('common.ok') || 'OK' }]
      );
    } finally {
      setRefreshing(false);
    }
  }, [dispatch, user?.id, t]);

  const handleMarkAllAsRead = async () => {
    try {
      await dispatch(markAllAsRead()).unwrap();
      setShowMenu(false);
      // Badge count will be automatically updated by the badge monitoring system
      setToastMessage(t('notifications.allMarkedAsRead') || 'All notifications marked as read');
      setToastType('success');
      setToastVisible(true);
    } catch (error: any) {
      setToastMessage(error?.message || t('common.error') || 'Error');
      setToastType('error');
      setToastVisible(true);
    }
  };
  const handleDeleteAll = async () => {
    CustomAlert.alert(
      t('notifications.deleteAllTitle') || 'Delete All Notifications',
      t('notifications.deleteAllConfirm') || 'Are you sure you want to delete all notifications? This action cannot be undone.',
      [
        { text: t('common.cancel') || 'Cancel', role: 'cancel' },
        {
          text: t('common.delete') || 'Delete',
          role: 'destructive',
          onPress: async () => {
            try {
              await dispatch(deleteAllNotifications()).unwrap();
              setShowMenu(false);
              setToastMessage(t('notifications.deletedAll') || 'All notifications deleted');
              setToastType('success');
              setToastVisible(true);
            } catch (error: any) {
              setToastMessage(error?.message || t('common.error') || 'Error');
              setToastType('error');
              setToastVisible(true);
            }
          },
        },
      ]
    );
  };

  const handleNotificationPress = async (notification: any) => {
    // Prevent double tap
    if (isNavigating && navigatingNotificationId === notification._id) return;

    // Check if this is a car notification that needs loading overlay
    const isCarNotification = notification.navigationData?.type === 'car';
    
    if (isCarNotification) {
      setIsNavigating(true);
      setNavigatingNotificationId(notification._id);
    }

    try {
      // Mark as read if not already read by current user
      const currentUserId = user?.id || 'current-user';

      // Check if already read by current user (with fallback IDs)
      const isRead = notification.readBy?.some((read: any) =>
        read.user === currentUserId ||
        read.user === 'current-user' ||
        read.user === 'user'
      );

      if (!isRead) {
        // Call the proper API to mark as read on server
        try {
          await dispatch(markAsRead({ notificationId: notification._id, userId: currentUserId })).unwrap();
        } catch (error) {
          console.warn('Failed to mark as read on server, marking locally:', error);
          dispatch(markAsReadLocal({ notificationId: notification._id, userId: currentUserId }));
        }

        // Force save to cache immediately after marking as read
        setTimeout(() => {
          dispatch(saveNotificationsToCache({}));
        }, 200);
      } else {
      }

      // Add slight delay for car notifications to show loading state
      if (isCarNotification) {
        await new Promise(resolve => setTimeout(resolve, 300));
      }

      const navigationType = notification.navigationData?.type;
      const shouldShowGeneralModal = !notification.navigationData || navigationType === 'general' || navigationType === 'none';

      if (shouldShowGeneralModal) {
        const title = notification.title
          || notification.navigationData?.title
          || t('notifications.generalNotification')
          || 'Notification';
        const message = notification.message
          || notification.navigationData?.message
          || notification.navigationData?.body
          || '';

        // Use CustomAlert instead of custom modal for consistency
        CustomAlert.alert(
          title,
          message,
          [{ text: t('common.ok') || 'OK' }]
        );
        return;
      }

      // Use the notification handler for consistent navigation logic
      const { default: notificationHandler } = await import('../../services/notificationHandler');
      notificationHandler.handleNotificationNavigation({
        navigationData: notification.navigationData,
        title: notification.title,
        message: notification.message
      });

      // Keep loading state for a bit longer for car navigation to feel responsive
      if (isCarNotification) {
        setTimeout(() => {
          setIsNavigating(false);
          setNavigatingNotificationId(null);
        }, 500);
      }
    } catch (error) {
      console.warn('Error handling notification press:', error);
      // Reset loading state on error
      if (isCarNotification) {
        setIsNavigating(false);
        setNavigatingNotificationId(null);
      }
    }
  };

  const handleDeleteNotification = async (notificationId: string, notificationTitle: string) => {
    CustomAlert.alert(
      t('notifications.deleteTitle') || 'Delete Notification',
      t('notifications.deleteConfirm') ? t('notifications.deleteConfirm').replace('{title}', notificationTitle) : `Are you sure you want to delete "${notificationTitle}"?`,
      [
        { text: t('common.cancel') || 'Cancel', role: 'cancel' },
        {
          text: t('common.delete') || 'Delete',
          role: 'destructive',
          onPress: async () => {
            // Show toast first so it appears before any list animation/removal
            setToastMessage(t('notifications.deleted') || 'Notification deleted');
            setToastType('success');
            setToastVisible(true);

            // Fire delete without waiting for the network to finish (optimistic thunk handles UI)
            dispatch(deleteNotification(notificationId));

            // Force cache save after deletion slightly later
            setTimeout(async () => {
              try {
                dispatch(saveNotificationsToCache({}));
              } catch (error) {
                console.warn('Failed to force cache save after deletion:', error);
              }
            }, 600);
          },
        },
      ]
    );
  };

  const styles = createStyles(colors, isRTL);

  const renderNotificationItem = useCallback(({ item }: { item: any }) => {
    const isRead = item.readBy?.some((read: any) => read.user === user?.id);
    const isThisNotificationNavigating = isNavigating && navigatingNotificationId === item._id;

    return (
      <View style={[
        styles.notificationCard,
        !isRead && styles.unreadNotification,
        isThisNotificationNavigating && styles.navigatingNotification
      ]}>
        <TouchableOpacity
          style={styles.notificationMain}
          disabled={isThisNotificationNavigating}
          onPress={() => handleNotificationPress(item)}
        >
          <View style={styles.notificationIcon}>
            <Ionicons
              name={getNotificationIcon(item.type)}
              size={24}
              color={getNotificationColor(item.type)}
            />
          </View>
          <View style={styles.notificationContent}>
            <Text style={styles.notificationTitle}>{item.title}</Text>
            <Text style={styles.notificationMessage}>{item.message}</Text>
            <Text style={styles.notificationTime}>
              {formatNotificationTime(item.createdAt)}
            </Text>
          </View>
          {!isRead && <View style={styles.notificationIndicator} />}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.deleteButton}
          onPress={() => handleDeleteNotification(item._id, item.title)}
        >
          <Ionicons name="trash-outline" size={20} color={colors.error} />
        </TouchableOpacity>
      </View>
    );
  }, [user?.id, isNavigating, navigatingNotificationId, colors, isRTL, styles]);

  // Show minimal skeleton while screen is getting ready
  if (!isScreenReady) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <StatusBar style={colors.statusBar as any} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar style={colors.statusBar as any} />

      {/* Fast success toast */}
      <Toast
        message={toastMessage}
        type={toastType}
        visible={toastVisible}
        onHide={() => setToastVisible(false)}
        duration={600}
        animationDuration={120}
        isRTL={isRTL}
      />

      <View style={styles.header}>
        <Text style={styles.title}>{t('notifications.title') || 'Notifications'}</Text>
        <TouchableOpacity style={styles.moreButton} onPress={() => setShowMenu(true)}>
          <Ionicons name="ellipsis-vertical" size={20} color={colors.text} />
        </TouchableOpacity>
      </View>

      <FlatList
        key={`notif-${isRTL ? 'rtl' : 'ltr'}`}
        data={notifications}
        renderItem={renderNotificationItem}
        keyExtractor={(item) => item._id}
        contentContainerStyle={[
          notifications.length === 0 ? styles.emptyStateContainer : styles.notificationsList,
          styles.scrollContent,
          { paddingBottom: insets.bottom === 0 ? 90 : 110 + insets.bottom }
        ]}
        showsVerticalScrollIndicator={false}
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        windowSize={7}
        updateCellsBatchingPeriod={16}
        removeClippedSubviews
        extraData={isRTL}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[colors.primary]}
            tintColor={colors.primary}
          />
        }
        ListEmptyComponent={() => (
          <View style={styles.emptyState}>
            <Ionicons name="notifications-off" size={64} color={colors.textMuted} />
            <Text style={styles.emptyStateText}>{t('notifications.noNotifications') || 'No notifications yet'}</Text>
            <Text style={styles.emptyStateSubtext}>{t('notifications.notifyWhenNew') || "We'll notify you when there's something new!"}</Text>
          </View>
        )}
      />

      <Modal
        visible={showMenu}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowMenu(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowMenu(false)}
        >
          <View style={styles.menuContainer}>
            <TouchableOpacity
              style={styles.menuItem}
              onPress={handleMarkAllAsRead}
            >
              <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
              <Text style={styles.menuItemText}>{t('notifications.markAllRead') || 'Mark all as read'}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuItem}
              onPress={handleDeleteAll}
            >
              <Ionicons name="trash" size={20} color={colors.error} />
              <Text style={[styles.menuItemText, styles.menuItemTextDelete]}>{t('notifications.deleteAll') || 'Delete all'}</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Navigation Loading Overlay for Car Notifications */}
      <NavigationLoadingOverlay 
        visible={isNavigating}
        type="loading_details"
      />
    </View>
  );

  function getNotificationIcon(type: string) {
    switch (type) {
      case 'success': return 'checkmark-circle';
      case 'warning': return 'warning';
      case 'error': return 'alert-circle';
      default: return 'information-circle';
    }
  }

  function getNotificationColor(type: string) {
    switch (type) {
      case 'success': return '#10B981';
      case 'warning': return '#F59E0B';
      case 'error': return '#EF4444';
      default: return '#4F46E5';
    }
  }

  function formatNotificationTime(dateString: string) {
    const date = new Date(dateString);
    const now = new Date();
    const diffInHours = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60));

    if (diffInHours < 1) {
      return t('notifications.justNow') || 'Just now';
    } else if (diffInHours < 24) {
      return `${diffInHours}${t('notifications.hoursAgo') || 'h ago'}`;
    } else {
      const diffInDays = Math.floor(diffInHours / 24);
      if (diffInDays === 1) {
        return t('notifications.yesterday') || 'Yesterday';
      } else if (diffInDays < 7) {
        return `${diffInDays}${t('notifications.daysAgo') || 'd ago'}`;
      } else {
        return date.toLocaleDateString();
      }
    }
  }
}

const createStyles = (colors: any, isRTL: boolean = false) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    writingDirection: isRTL ? 'rtl' : 'ltr',
  },
  scrollContent: {
    paddingBottom: 90,
  },
  header: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingTop: 40,
    paddingBottom: 20,
  },
  title: {
    fontSize: 26,
    fontWeight: 'bold',
    color: colors.text,
    textAlign: isRTL ? 'right' : 'left',
  },
  moreButton: {
    padding: 8,
  },
  dateHeader: {
    paddingHorizontal: 24,
    marginBottom: 16,
  },
  dateText: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.textSecondary,
    textAlign: isRTL ? 'right' : 'left',
  },
  notificationsList: {
    paddingHorizontal: 14,
    paddingBottom: 20,
  },
  notificationCard: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    marginBottom: 12,
    padding: 16,
    borderRadius: 12,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: colors.shadowOpacity || 0.1,
    shadowRadius: 4,
    elevation: 3,
    writingDirection: isRTL ? 'rtl' : 'ltr',
  },
  notificationMain: {
    flex: 1,
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    writingDirection: isRTL ? 'rtl' : 'ltr',
  },
  notificationContent: {
    flex: 1,
    alignItems: isRTL ? 'flex-end' : 'flex-start',
    writingDirection: isRTL ? 'rtl' : 'ltr',
  },
  notificationTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 4,
    textAlign: isRTL ? 'right' : 'left',
  },
  notificationMessage: {
    fontSize: 14,
    color: colors.textSecondary,
    marginBottom: 4,
    textAlign: isRTL ? 'right' : 'left',
  },
  notificationTime: {
    fontSize: 12,
    color: colors.textMuted,
    textAlign: isRTL ? 'right' : 'left',
  },
  notificationIndicator: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primary,
    marginLeft: isRTL ? 0 : 12,
    marginRight: isRTL ? 12 : 0,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-start',
    alignItems: isRTL ? 'flex-start' : 'flex-end',
    paddingTop: 50,
    paddingRight: isRTL ? 0 : 14,
    paddingLeft: isRTL ? 14 : 0,
  },
  menuContainer: {
    backgroundColor: colors.card,
    borderRadius: 12,
    paddingVertical: 8,
    minWidth: 180,
  },
  menuItem: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  menuItemText: {
    fontSize: 16,
    color: colors.text,
    marginLeft: isRTL ? 0 : 12,
    marginRight: isRTL ? 12 : 0,
  },
  menuItemTextDelete: {
    color: colors.error,
  },
  notificationIcon: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: `${colors.primary}20`,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: isRTL ? 0 : 16,
    marginLeft: isRTL ? 16 : 0,
  },
  unreadNotification: {
    borderLeftWidth: isRTL ? 0 : 3,
    borderRightWidth: isRTL ? 3 : 0,
    borderLeftColor: colors.primary,
    borderRightColor: colors.primary,
  },
  navigatingNotification: {
    opacity: 0.7,
    transform: [{ scale: 0.98 }],
    borderColor: colors.primary,
    borderWidth: 1,
  },
  emptyStateContainer: {
    flexGrow: 1,
    paddingHorizontal: 14,
    paddingBottom: 20,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
  },
  emptyStateText: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.text,
    marginTop: 16,
    marginBottom: 8,
    textAlign: isRTL ? 'right' : 'center',
  },
  emptyStateSubtext: {
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: isRTL ? 'right' : 'center',
    lineHeight: 20,
  },
  deleteButton: {
    padding: 8,
    marginLeft: isRTL ? 0 : 8,
    marginRight: isRTL ? 8 : 0,
  },
});

// Export memoized version for better performance
export default React.memo(NotificationsScreenComponent);
