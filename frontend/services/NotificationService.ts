import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import safeSecureStore from '../utils/safeSecureStore';
import { io, Socket } from 'socket.io-client';
import api from './api';
import pushNotificationService from './pushNotificationService';

const SecureStore = safeSecureStore;

// Configure notification handling
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    // shouldShowAlert is deprecated in SDK 53; use shouldShowBanner/shouldShowList
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export interface NotificationData {
  _id: string;
  title: string;
  body: string;
  message?: string; // Legacy compatibility
  type: string;
  data?: any;
  navigationData?: {
    type: string;
    id?: string;
    name?: string;
  };
  createdAt: string;
  read: boolean;
  readBy?: Array<{ user: string; readAt: string }>;
}

class NotificationService {
  private devicePushToken: string | null = null;
  private socket: Socket | null = null;
  private userId: string | null = null;
  private notificationListeners: Notifications.Subscription[] = [];
  private initialized: boolean = false;
  private onNotificationReceived?: (notification: NotificationData) => void;
  private onConnectionStatusChanged?: (connected: boolean) => void;

  async initialize(userId: string): Promise<void> {
    if (this.initialized && this.userId === userId) {
      return;
    }


    try {
      this.userId = userId;
      
      // Initialize push notifications
      await this.initializePushNotifications();
      
      // Initialize Socket.IO connection
      await this.initializeSocketIO();
      
      this.initialized = true;
      
      // Only log success in development
      if (__DEV__) {
        console.log('✅ NotificationService initialized successfully');
      }
    } catch (error) {
      console.error('❌ Failed to initialize NotificationService:', error);
      throw error;
    }
  }

  private async initializePushNotifications(): Promise<void> {
    try {
      // Set up notification channels for Android
      if (Platform.OS === 'android') {
        await this.setupAndroidChannels();
      }

      // Register for push notifications
      await pushNotificationService.initialize();
      this.devicePushToken = pushNotificationService.getDevicePushToken();
    } catch (error) {
      console.error('❌ Failed to initialize push notifications:', error);
      // Don't throw - allow app to continue without push notifications
    }
  }

  private async setupAndroidChannels(): Promise<void> {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Default',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#FF231F7C',
      sound: 'default',
    });

    await Notifications.setNotificationChannelAsync('car-notifications', {
      name: 'Car Notifications',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#4F46E5',
      sound: 'default',
    });
  }

  private async initializeSocketIO(): Promise<void> {
    try {
      // Only initialize if Socket.IO is enabled in environment or Expo extra
      const envEnable = process.env.EXPO_PUBLIC_ENABLE_SOCKET;
      const socketEnabled = (envEnable !== undefined)
        ? envEnable === 'true'
        : ((Constants as any)?.expoConfig?.extra?.enableSocket === true);
      const socketUrl = process.env.EXPO_PUBLIC_SOCKET_URL
        || (Constants as any)?.expoConfig?.extra?.socketUrl;
      
      if (!socketEnabled || !socketUrl) {
        if (__DEV__) {
          console.log('⚠️ Socket.IO disabled in environment configuration');
        }
        this.onConnectionStatusChanged?.(false);
        return;
      }

      // Get auth token for socket authentication (align with API layer key)
      const token = await SecureStore.getItemAsync('authToken');
      
      if (!token) {
        if (__DEV__) {
          console.log('⚠️ No auth token found, skipping Socket.IO connection');
        }
        this.onConnectionStatusChanged?.(false);
        return;
      }

      // Create socket connection
      this.socket = io(socketUrl, {
        // Server is configured with transports: ['polling'] for mobile stability,
        // and Expo Go SDK 53 removed Android remote push + often struggles with websockets.
        // Force polling first for reliability; websocket may work in dev builds.
        transports: ['polling', 'websocket'],
        auth:
          {
            token: token
          },
        query: {
          userId: this.userId
        },
        reconnection: true,
        reconnectionAttempts: 5,
        reconnectionDelay: 1000,
        timeout: 10000,
      });

      // Set up socket event listeners
      this.setupSocketListeners();
      
      if (__DEV__) {
        console.log('🔌 Socket.IO initialized for mobile');
      }
    } catch (error) {
      console.error('❌ Failed to initialize Socket.IO:', error);
      this.onConnectionStatusChanged?.(false);
    }
  }

  private setupSocketListeners(): void {
    if (!this.socket) return;

    this.socket.on('connect', () => {
      if (__DEV__) {
        console.log('✅ Socket connected:', this.socket?.id);
      }
      
      // Identify user to server
      this.socket?.emit('identify', { userId: this.userId });
      
      // Notify connection status (NotificationManager will request history via callback)
      this.onConnectionStatusChanged?.(true);
    });

    this.socket.on('disconnect', (reason) => {
      if (__DEV__) {
        console.log('🔌 Socket disconnected:', reason);
      }
      this.onConnectionStatusChanged?.(false);
    });

    this.socket.on('connect_error', (error) => {
      if (__DEV__) {
        console.error('❌ Socket connection error:', error.message);
      }
      this.onConnectionStatusChanged?.(false);
    });

    // Real-time notification handling
    this.socket.on('notification', (notification: NotificationData) => {
      if (__DEV__) {
        console.log('📱 Received real-time notification:', notification.title);
      }
      this.handleRealtimeNotification(notification);
    });

    // Notification history response
    this.socket.on('notificationHistory', (notifications: NotificationData[]) => {
      if (__DEV__) {
        console.log(`📋 Received ${notifications.length} notification history items`);
      }
      // Handle notification history update
      notifications.forEach(notification => {
        this.onNotificationReceived?.(notification);
      });
    });

    // Dataset update events for near-instant cross-device consistency
    this.socket.on('carsUpdated', async () => {
      if (__DEV__) console.log('🚗 carsUpdated event received');
      try {
        const { apiWithCache } = await import('./api');
        await apiWithCache.invalidateRelatedCache('/cars', 'GET');
      } catch {}
      this.refreshCarsData();
    });

    this.socket.on('brandsUpdated', () => {
      if (__DEV__) console.log('🏷️ brandsUpdated event received');
      this.refreshBrandsData();
    });

    this.socket.on('categoriesUpdated', () => {
      if (__DEV__) console.log('🗂️ categoriesUpdated event received');
      this.refreshCategoriesData();
    });

    // Handle reconnection
    this.socket.on('reconnect', (attemptNumber) => {
      if (__DEV__) {
        console.log(`🔄 Socket reconnected after ${attemptNumber} attempts`);
      }
      // Re-identify user after reconnection
      this.socket?.emit('identify', { userId: this.userId });
      this.onConnectionStatusChanged?.(true);
    });
  }

  // Trigger refresh helpers (dynamic imports to avoid circular deps)
  private async refreshCarsData(): Promise<void> {
    try {
      const { store } = await import('../store');
      const { fetchCars, fetchFeaturedCars } = await import('../store/slices/carSlice');
      store.dispatch((fetchCars({ forceRefresh: true }) as unknown) as any);
      store.dispatch((fetchFeaturedCars({ forceRefresh: true }) as unknown) as any);
    } catch (e) {
      console.warn('Failed to refresh cars after socket event:', (e as any)?.message || e);
    }
  }

  private async refreshBrandsData(): Promise<void> {
    try {
      const { store } = await import('../store');
      const { fetchBrands } = await import('../store/slices/brandSlice');
      store.dispatch((fetchBrands({ forceRefresh: true }) as unknown) as any);
    } catch (e) {
      console.warn('Failed to refresh brands after socket event:', (e as any)?.message || e);
    }
  }

  private async refreshCategoriesData(): Promise<void> {
    try {
      const { store } = await import('../store');
      const { fetchCategories } = await import('../store/slices/categorySlice');
      store.dispatch((fetchCategories({ forceRefresh: true }) as unknown) as any);
    } catch (e) {
      console.warn('Failed to refresh categories after socket event:', (e as any)?.message || e);
    }
  }

  private handleRealtimeNotification(notification: NotificationData): void {
    // Add to Redux store or handle as needed
    this.onNotificationReceived?.(notification);
    // Suppress local scheduling to avoid any foreground popups
  }

  async scheduleLocalNotification(
    title: string,
    body: string,
    data?: any
  ): Promise<string | null> {
    try {
      return await Notifications.scheduleNotificationAsync({
        content: {
          title,
          body,
          data,
          sound: 'default',
        },
        trigger: null, // Send immediately
      });
    } catch (error) {
      console.error('❌ Error scheduling local notification:', error);
      return null;
    }
  }

  // Notification listeners
  addNotificationReceivedListener(
    listener: (notification: Notifications.Notification) => void
  ): Notifications.Subscription {
    const subscription = Notifications.addNotificationReceivedListener(listener);
    this.notificationListeners.push(subscription);
    return subscription;
  }

  addNotificationResponseListener(
    listener: (response: Notifications.NotificationResponse) => void
  ): Notifications.Subscription {
    const subscription = Notifications.addNotificationResponseReceivedListener(listener);
    this.notificationListeners.push(subscription);
    return subscription;
  }

  // Real-time notification callback
  setOnNotificationReceived(callback: (notification: NotificationData) => void): void {
    this.onNotificationReceived = callback;
  }

  setOnConnectionStatusChanged(callback: (connected: boolean) => void): void {
    this.onConnectionStatusChanged = callback;
  }

  // Fetch notifications from API
  async fetchNotifications(): Promise<NotificationData[]> {
    try {
      const response = await api.get('/notifications');
      return response.data.data || [];
    } catch (error) {
      console.error('❌ Error fetching notifications:', error);
      return [];
    }
  }

  // Mark notification as read
  async markAsRead(notificationId: string): Promise<boolean> {
    try {
      await api.put(`/notifications/${notificationId}/read`);
      return true;
    } catch (error) {
      console.error('❌ Error marking notification as read:', error);
      return false;
    }
  }

  // Delete notification
  async deleteNotification(notificationId: string): Promise<boolean> {
    try {
      await api.delete(`/notifications/${notificationId}`);
      return true;
    } catch (error) {
      console.error('❌ Error deleting notification:', error);
      return false;
    }
  }

  // Badge management
  async setBadgeCount(count: number): Promise<void> {
    try {
      await Notifications.setBadgeCountAsync(count);
    } catch (error) {
      console.error('❌ Error setting badge count:', error);
    }
  }

  async clearBadge(): Promise<void> {
    await this.setBadgeCount(0);
  }

  // Request notification history from server
  requestNotificationHistory(): void {
    if (this.socket?.connected) {
      this.socket.emit('requestNotifications', { userId: this.userId });
      if (__DEV__) {
        console.log('📋 Requested notification history via Socket.IO');
      }
    } else {
      if (__DEV__) {
        console.log('📋 Socket not connected - using API fallback for notification history');
      }
    }
  }

  // Check connection status
  isConnected(): boolean {
    return this.socket?.connected || false;
  }

  // Get push token
  getPushToken(): string | null {
    return this.devicePushToken;
  }

  // Cleanup
  disconnect(): void {
    // Disconnect Socket.IO
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
      if (__DEV__) {
        console.log('🔌 Socket.IO disconnected');
      }
    }
    
    this.onConnectionStatusChanged?.(false);
    this.notificationListeners.forEach(subscription => {
      try {
        subscription.remove();
      } catch {
        try { (Notifications as any).removeNotificationSubscription?.(subscription); } catch {}
      }
    });
    this.notificationListeners = [];
    
    this.initialized = false;
    this.userId = null;
    
  }

  // Reconnect with new user
  async reconnect(userId: string): Promise<void> {
    if (this.userId !== userId) {
      this.disconnect();
      await this.initialize(userId);
    }
  }

  // Get service status
  getStatus(): {
    initialized: boolean;
    connected: boolean;
    hasPushToken: boolean;
    userId: string | null;
  } {
    return {
      initialized: this.initialized,
      connected: this.isConnected(),
      hasPushToken: this.devicePushToken !== null,
      userId: this.userId,
    };
  }
}

export default new NotificationService();
