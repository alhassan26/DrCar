import { router } from 'expo-router';
import { store } from '../store';
import { addNotification, incrementBadgeCount, setBadgeCount } from '../store/slices/notificationSlice';
import { fetchNotifications } from '../store/slices/notificationSlice';
import pushNotificationService from './pushNotificationService';
import { CustomAlert } from '../components/CustomAlert';

export interface NotificationPayload {
  id?: string;
  title: string;
  message: string;
  type?: 'car' | 'brand' | 'category' | 'general';
  navigationData?: {
    type: 'car' | 'brand' | 'category' | 'general' | 'none';
    id?: string;
    name?: string;
    title?: string;
    message?: string;
    body?: string;
  };
  createdAt?: string;
}

export interface NotificationNavigationData {
  type: 'car' | 'brand' | 'category' | 'general' | 'none';
  id?: string;
  name?: string;
  title?: string;
  message?: string;
  body?: string;
}

class NotificationHandler {
  private static instance: NotificationHandler;
  static getInstance(): NotificationHandler {
    if (!NotificationHandler.instance) {
      NotificationHandler.instance = new NotificationHandler();
    }
    return NotificationHandler.instance;
  }

  /**
   * Handle notification received while app is in foreground
   */
  handleNotificationReceived = (notification: any) => {
    const payload = this.extractNotificationPayload(notification);
    if (payload) {
      // Check if this notification should skip in-app addition (to prevent duplication)
      const notificationData = notification?.request?.content?.data;
      if (notificationData?.skipInAppAdd) {
        return;
      }
      
      // Add to Redux store
      store.dispatch(addNotification({
        _id: payload.id || Date.now().toString(),
        title: payload.title,
        message: payload.message,
        type: payload.type || 'info',
        navigationData: payload.navigationData,
        createdAt: payload.createdAt || new Date().toISOString(),
        readBy: []
      }));

      // Update badge count
      this.updateBadgeCount();
    } else {
      console.warn('Failed to extract notification payload');
    }
  };

  /**
   * Handle notification tap/response
   */
  handleNotificationResponse = async (response: any) => {
    const payload = this.extractNotificationPayload(response.notification);
    if (payload) {
      // Mark notification as read when tapped
      if (payload.id) {
        try {
          // Get current user ID from auth state
          const currentState = store.getState();
          const currentUserId = currentState.auth?.user?.id || 'current-user';
          
          const { markAsReadLocal } = await import('../store/slices/notificationSlice');
          store.dispatch(markAsReadLocal({ notificationId: payload.id, userId: currentUserId }));
        } catch (error) {
          console.warn('Failed to mark notification as read:', error);
        }
      }
      
      // If there's navigation data, use it for navigation
      if (payload.navigationData) {
        this.navigateFromNotification(payload.navigationData);
      }
    } else {
      console.warn('Unable to extract notification payload from response');
    }
  };

  /**
   * Navigate based on notification data
   */
  navigateFromNotification = (navigationData: NotificationPayload['navigationData']) => {
    if (!navigationData) {
      console.warn('No navigation data provided');
      return;
    }

    // Validate navigation data before attempting navigation
    if (!this.validateNavigationData(navigationData)) {
      console.warn('Invalid navigation data:', navigationData);
      this.showNotificationAlert('Navigation Error', 'Invalid notification data - unable to navigate');
      return;
    }

    const { type, id, name } = navigationData;

    try {
      switch (type) {
        case 'car':
          if (id) {
            router.push(`/car/${id}`);
          } else {
            this.showNotificationAlert('Car Notification', 'Unable to navigate to car details - missing car ID');
          }
          break;

        case 'brand':
          if (id) {
            router.push(`/brand/${id}`);
          } else if (name) {
            router.push(`/brand/${encodeURIComponent(name)}`);
          } else {
            this.showNotificationAlert('Brand Notification', 'Unable to navigate to brand - missing brand information');
          }
          break;

        case 'category':
          if (id) {
            router.push(`/category/${id}`);
          } else if (name) {
            router.push(`/category/${encodeURIComponent(name)}`);
          } else {
            this.showNotificationAlert('Category Notification', 'Unable to navigate to category - missing category information');
          }
          break;

        case 'general':
        case 'none':
        default:
          // No direct navigation required for general notifications
          break;
      }
    } catch (error) {
      console.error('Error navigating from notification:', error);
      this.showNotificationAlert('Navigation Error', 'Unable to navigate from notification. Please try again.');
    }
  };

  /**
   * Extract notification payload from notification object
   */
  private extractNotificationPayload = (notification: any): NotificationPayload | null => {
    try {
      // Handle different notification formats
      let content, data;
      
      // Format 1: Expo notification format
      if (notification?.request?.content) {
        content = notification.request.content;
        // Use data instead of deprecated dataString
        data = content.data;
      }
      // Format 2: Direct notification object
      else if (notification?.title || notification?.message) {
        content = notification;
        data = notification.data || notification.navigationData;
      }
      // Format 3: Nested notification object
      else if (notification?.notification) {
        return this.extractNotificationPayload(notification.notification);
      }
      
      if (!content) {
        return null;
      }

      const payload: NotificationPayload = {
        id: data?.id || content.id || Date.now().toString(),
        title: content.title || 'Notification',
        message: content.body || content.message || '',
        type: data?.type || content.type,
        navigationData: data?.navigationData || content.navigationData,
        createdAt: data?.createdAt || content.createdAt || new Date().toISOString()
      };

      return payload;
    } catch (error) {
      console.error('Error extracting notification payload:', error);
      return null;
    }
  };

  /**
   * Validate navigation data
   */
  private validateNavigationData = (navigationData: NotificationPayload['navigationData']): boolean => {
    if (!navigationData) return false;
    
    const { type, id, name } = navigationData;
    
    // For car notifications, we need an ID
    if (type === 'car') {
      return !!id;
    }
    
    // For brand and category notifications, we need either ID or name
    if (type === 'brand' || type === 'category') {
      return !!(id || name);
    }
    
    // General notifications are always valid
    if (type === 'general') {
      return true;
    }
    
    return false;
  };

  /**
   * Get notification message for display
   */
  private getNotificationMessage = (navigationData: NotificationPayload['navigationData']): string => {
    if (!navigationData) return 'General notification';
    
    const { type, name } = navigationData;
    
    switch (type) {
      case 'car':
        return name ? `Car notification: ${name}` : 'Car notification';
      case 'brand':
        return name ? `Brand notification: ${name}` : 'Brand notification';
      case 'category':
        return name ? `Category notification: ${name}` : 'Category notification';
      case 'general':
      default:
        return name || 'General notification';
    }
  };

  /**
   * Show notification alert using CustomAlert for consistency
   */
  private showNotificationAlert = (title: string, message: string) => {
    CustomAlert.alert(
      title,
      message,
      [{ text: 'OK' }]
    );
  };

  /**
   * Update badge count based on unread notifications
   */
  updateBadgeCount = async () => {
    try {
      const state = store.getState();
      const unreadCount = state.notifications.unreadCount;
      
      // Update the device badge
      await pushNotificationService.setBadgeCount(unreadCount);
      
      // Update Redux state synchronously to avoid conflicts
      const { setBadgeCount } = await import('../store/slices/notificationSlice');
      store.dispatch(setBadgeCount(unreadCount));
    } catch (error) {
      console.error('Error updating badge count:', error);
    }
  };

  /**
   * Sync badge count with server data
   */
  syncBadgeCount = async () => {
    try {
      // Get current user ID
      const authState = store.getState().auth;
      const currentUserId = authState.user?.id || 'current-user';
      
      // Fetch latest notifications to get accurate unread count
      await store.dispatch(fetchNotifications({ userId: currentUserId }));
      
      // Update badge count based on fresh data
      await this.updateBadgeCount();
    } catch (error) {
      console.error('Error syncing badge count:', error);
    }
  };

  /**
   * Clear badge count
   */
  clearBadgeCount = async () => {
    try {
      await pushNotificationService.clearBadge();
      const { setBadgeCount } = await import('../store/slices/notificationSlice');
      store.dispatch(setBadgeCount(0));
    } catch (error) {
      console.error('Error clearing badge count:', error);
    }
  };

  /**
   * Refresh notifications from server
   */
  refreshNotifications = async () => {
    try {
      // Get current user ID
      const authState = store.getState().auth;
      const currentUserId = authState.user?.id || 'current-user';
      
      await store.dispatch(fetchNotifications({ userId: currentUserId }));
    } catch (error) {
      console.error('Error refreshing notifications:', error);
    }
  };

  /**
   * Handle notification navigation (can be called from anywhere)
   */
  handleNotificationNavigation = (notification: {
    navigationData?: NotificationNavigationData;
    title?: string;
    message?: string;
    body?: string;
  }) => {
    if (notification.navigationData) {
      // Enhance navigation data with actual notification content for general notifications
      const enhancedNavigationData = {
        ...notification.navigationData,
        title: notification.navigationData.title || notification.title,
        message: notification.navigationData.message || notification.message || notification.body,
        body: notification.navigationData.body || notification.body || notification.message
      };
      this.navigateFromNotification(enhancedNavigationData);
    } else {
      // Create navigation data for general notifications without specific navigation
      const generalNavigationData: NotificationNavigationData = {
        type: 'general',
        title: notification.title,
        message: notification.message || notification.body,
        body: notification.body || notification.message
      };
      this.navigateFromNotification(generalNavigationData);
    }
  };

  /**
   * Initialize badge count monitoring
   */
  initializeBadgeMonitoring = () => {
    // Subscribe to store changes to automatically update badge
    let previousUnreadCount = 0;
    
    store.subscribe(() => {
      const state = store.getState();
      const currentUnreadCount = state.notifications.unreadCount;
      
      // Only update badge if unread count changed
      if (currentUnreadCount !== previousUnreadCount) {
        this.updateBadgeCount();
        previousUnreadCount = currentUnreadCount;
      }
    });
  };

  /**
   * Handle when notifications screen is viewed
   */
  handleNotificationsViewed = async () => {
    try {
      // Refresh notifications to get latest data
      await this.refreshNotifications();
      
      // Update badge count based on fresh data
      await this.updateBadgeCount();
    } catch (error) {
      console.error('Error handling notifications viewed:', error);
    }
  };

  /**
   * Trigger notification refresh after sending notifications
   */
  triggerNotificationRefresh = async () => {
    try {
      await this.refreshNotifications();
      await this.updateBadgeCount();
    } catch (error) {
      console.error('Error triggering notification refresh:', error);
    }
  };

  /**
   * Process notification for sending (used by admin)
   */
  processNotificationForSending = (notificationData: {
    title: string;
    message: string;
    type?: string;
    navigationData?: any;
  }) => {
    return {
      title: notificationData.title,
      body: notificationData.message,
      data: {
        type: notificationData.type || 'general',
        navigationData: notificationData.navigationData,
        createdAt: new Date().toISOString(),
        id: Date.now().toString()
      },
      sound: 'default',
    };
  };
}

export default NotificationHandler.getInstance();