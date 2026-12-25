import React, { useEffect, useRef } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { RootState, AppDispatch } from '../store';
import { addNotification, updateUnreadCount, fetchNotifications } from '../store/slices/notificationSlice';
import NotificationService from '../services/NotificationService';
import notificationHandler from '../services/notificationHandler';
import * as SecureStore from 'expo-secure-store';

interface NotificationManagerProps {
  children?: React.ReactNode;
}
const NotificationManager: React.FC<NotificationManagerProps> = ({ children }) => {
  const dispatch = useDispatch<AppDispatch>();
  const { user } = useSelector((state: RootState) => state.auth);
  const { unreadCount } = useSelector((state: RootState) => state.notifications);
  const initialized = useRef(false);
  const hasHydratedUnread = useRef(false);

  useEffect(() => {
    // Only initialize once when user is available
    if (user?.id && !initialized.current) {
      if (__DEV__) {
        console.log('🚀 Initializing NotificationManager for user:', user.id);
      }
      initializeNotificationService();
      initialized.current = true;
    }

    // Cleanup on unmount
    return () => {
      if (initialized.current) {
        if (__DEV__) {
          console.log('🧹 Cleaning up NotificationManager');
        }
        NotificationService.disconnect();
        initialized.current = false;
        hasHydratedUnread.current = false;
      }
    };
  }, [user?.id]); // Only re-run if userId actually changes

  const initializeNotificationService = async () => {
    if (!user?.id) return;

    try {
      if (!hasHydratedUnread.current) {
        try {
          const stored = await SecureStore.getItemAsync('notifications_unread_count');
          if (stored !== null) {
            const parsed = parseInt(stored, 10);
            if (!Number.isNaN(parsed)) {
              dispatch(updateUnreadCount(parsed));
              await notificationHandler.updateBadgeCount();
            }
          }
        } catch (hydrateErr) {
          console.warn('Failed to hydrate unread count from storage:', hydrateErr);
        } finally {
          hasHydratedUnread.current = true;
        }
      }

      // Initialize the notification service
      await NotificationService.initialize(user.id);

      // Set up real-time notification callback
      NotificationService.setOnNotificationReceived((notification) => {
        dispatch(addNotification({
          _id: notification._id,
          title: notification.title,
          message: notification.body || notification.message || '',
          type: (notification.type as any) || 'info',
          navigationData: notification.navigationData,
          createdAt: notification.createdAt,
          readBy: notification.readBy || []
        }));
      });

      // Set up connection status callback
      NotificationService.setOnConnectionStatusChanged((connected) => {
        if (connected) {
          // Request notification history via socket (will be handled by socket listener)
          NotificationService.requestNotificationHistory();
          // Update badge count with current state
          notificationHandler.updateBadgeCount();
        }
      });

      // Set up push notification listeners
      NotificationService.addNotificationReceivedListener(
        notificationHandler.handleNotificationReceived
      );
      NotificationService.addNotificationResponseListener(
        notificationHandler.handleNotificationResponse
      );

      // Fetch initial notifications to calculate badge count correctly
      // Use cached data if available (not forceRefresh) to avoid unnecessary API calls
      try {
        await dispatch(fetchNotifications({ userId: user.id, forceRefresh: false })).unwrap();
        await notificationHandler.updateBadgeCount();
      } catch (error) {
        console.error('❌ Error fetching initial notifications for badge:', error);
        // Try to update badge with stored count as fallback
        await notificationHandler.updateBadgeCount();
      }

      if (__DEV__) {
        const status = NotificationService.getStatus();
        console.log('📊 NotificationService status:', status);
      }
    } catch (error) {
      console.error('❌ Failed to initialize NotificationManager:', error);
    }
  };

  // Update device badge via unified handler when unread count changes
  useEffect(() => {
    const sync = async () => {
      try {
        await SecureStore.setItemAsync('notifications_unread_count', String(unreadCount));
      } catch (persistErr) {
        console.warn('Failed to persist unread count:', persistErr);
      }
      await notificationHandler.updateBadgeCount();
    };

    sync();
  }, [unreadCount]);

  return <>{children}</>;
};

export default NotificationManager;
