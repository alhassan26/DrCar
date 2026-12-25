import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import safeSecureStore from '../utils/safeSecureStore';
import api from './api';

const FIREBASE_PROJECT_ID =
  (Constants?.expoConfig as any)?.extra?.firebaseProjectId ||
  process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID;

const SECURE_STORE_TOKEN_KEY = 'fcm_push_token';
const SecureStore = safeSecureStore;

// Configure notification handling - disable in-app banners/lists to prevent false popups
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    // Enable foreground notification display so users see banners immediately
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export interface NotificationData {
  id: string;
  title: string;
  message: string;
  type: 'car' | 'brand' | 'category' | 'general';
  navigationData?: {
    type: string;
    id?: string;
    name?: string;
  };
  createdAt: string;
}

class PushNotificationService {
  private devicePushToken: string | null = null;
  private notificationListeners: Notifications.Subscription[] = [];
  private initialized: boolean = false;
  private installationId: string | null = null;

  async initialize(): Promise<void> {
    if (this.initialized) {
      return;
    }

    try {
      // Set up notification channels for Android
      if (Platform.OS === 'android') {
        await this.setupAndroidChannels();
      }

      // Register for push notifications
      await this.registerForPushNotifications();
      
      this.initialized = true;
    } catch (error) {
      console.error('Failed to initialize push notification service:', error);
      // Don't throw error to prevent app crashes
    }
  }

  async forceInitialize(): Promise<void> {
    this.initialized = false;
    this.devicePushToken = null;
    
    // Try to restore token from storage first
    try {
      const storedToken = await this.getStoredToken();
      if (storedToken) {
        this.devicePushToken = storedToken;
      }
    } catch (error) {
      console.warn('Could not restore stored token:', error);
    }
    
    await this.initialize();
  }

  private async setupAndroidChannels(): Promise<void> {
    // Default channel
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Default',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#FF231F7C',
      sound: 'default',
    });

    // Car notifications channel
    await Notifications.setNotificationChannelAsync('car-notifications', {
      name: 'Car Notifications',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#4F46E5',
      sound: 'default',
    });

    // General notifications channel
    await Notifications.setNotificationChannelAsync('general-notifications', {
      name: 'General Notifications',
      importance: Notifications.AndroidImportance.DEFAULT,
      vibrationPattern: [0, 250],
      lightColor: '#10B981',
      sound: 'default',
    });
  }

  async registerForPushNotifications(): Promise<string | null> {
    if (!Device.isDevice) {
      const error = 'Must use physical device for Push Notifications';
      if (__DEV__) console.log(error);
      throw new Error(error);
    }

    try {
      // Check for existing permissions
      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      
      let finalStatus = existingStatus;
      
      // Request permissions if not granted
      if (existingStatus !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync({
          ios: {
            allowAlert: true,
            allowBadge: true,
            allowSound: true,
          },
        });
        finalStatus = status;
      }
      
      if (finalStatus !== 'granted') {
        const error = `Push notification permissions not granted. Status: ${finalStatus}`;
        if (__DEV__) console.log(error);
        throw new Error(error);
      }
      
      if (!FIREBASE_PROJECT_ID) {
        throw new Error('Missing Firebase project ID for push notifications');
      }

      const tokenData = await Notifications.getDevicePushTokenAsync();

      if (!tokenData?.data) {
        throw new Error('Failed to obtain device push token');
      }

      const token = tokenData.data;
      this.devicePushToken = token;
      
      // Store token securely
      await this.storeTokenSecurely(token);
      
      // Send token to backend
      try {
        await this.sendTokenToBackend(token);
      } catch (backendError) {
        if (__DEV__) {
          console.warn('Failed to send token to backend, but continuing...', backendError);
        }
      }
      // Token obtained
      return token;
    } catch (error: any) {
      console.error('Error registering for push notifications:', error);
      throw error; // Re-throw the error instead of swallowing it
    }
  }

  private async storeTokenSecurely(token: string): Promise<void> {
    try {
      await SecureStore.setItemAsync(SECURE_STORE_TOKEN_KEY, token);
    } catch (error) {
      console.error('Error storing push token:', error);
    }
  }

  async getStoredToken(): Promise<string | null> {
    try {
      return await SecureStore.getItemAsync(SECURE_STORE_TOKEN_KEY);
    } catch (error) {
      console.error('Error retrieving stored push token:', error);
      return null;
    }
  }

  private async sendTokenToBackend(token: string): Promise<void> {
    try {
      // Gate during pending verification/auth
      try {
        const { store } = await import('../store');
        const state: any = store.getState();
        const isAuthed = !!state?.auth?.isAuthenticated && !!state?.auth?.user;
        if (!isAuthed) {
          return;
        }
      } catch {
        // If store is unavailable, proceed and let backend guard handle it
      }

      const installationId = await this.getInstallationId();

      await api.post('/pushtokens', { 
        token,
        platform: Platform.OS,
        deviceId: installationId
      });
      // Token sent to backend successfully
    } catch (error) {
      console.error('Error sending push token to backend:', error);
      // Don't throw error here as this shouldn't prevent app functionality
    }
  }

  private async getInstallationId(): Promise<string> {
    if (this.installationId) {
      return this.installationId;
    }

    try {
      const stored = await SecureStore.getItemAsync('installation_id');
      if (stored) {
        this.installationId = stored;
        return stored;
      }
    } catch (error) {
      if (__DEV__) {
        console.warn('Failed to read installation_id from storage:', error);
      }
    }

    const randomSuffix = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
    const generated = `pns-${Date.now().toString(36)}-${randomSuffix.slice(0, 16)}`;
    try {
      await SecureStore.setItemAsync('installation_id', generated);
    } catch (error) {
      if (__DEV__) {
        console.warn('Failed to persist installation_id:', error);
      }
    }

    this.installationId = generated;
    return generated;
  }

  async updateTokenOnBackend(): Promise<void> {
    if (this.devicePushToken) {
      await this.sendTokenToBackend(this.devicePushToken);
    }
  }

  async schedulePushNotification(
    title: string, 
    body: string, 
    data?: any,
    channelId: string = 'default'
  ): Promise<string> {
    return await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        data,
        sound: 'default',
        ...(Platform.OS === 'android' && { channelId }),
      },
      trigger: { type: 'timeInterval', seconds: 1 } as any,
    });
  }

  async sendImmediatePushNotification(
    title: string,
    body: string,
    data?: any,
    channelId: string = 'default'
  ): Promise<string> {
    return await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        data,
        sound: 'default',
        ...(Platform.OS === 'android' && { channelId }),
      },
      trigger: null, // Send immediately
    });
  }

  getDevicePushToken(): string | null {
    return this.devicePushToken;
  }

  // Enhanced notification listeners
  addNotificationResponseListener(
    listener: (response: Notifications.NotificationResponse) => void
  ): Notifications.Subscription {
    const subscription = Notifications.addNotificationResponseReceivedListener(listener);
    this.notificationListeners.push(subscription);
    return subscription;
  }

  addNotificationReceivedListener(
    listener: (notification: Notifications.Notification) => void
  ): Notifications.Subscription {
    const subscription = Notifications.addNotificationReceivedListener(listener);
    this.notificationListeners.push(subscription);
    return subscription;
  }

  // Badge management
  async setBadgeCount(count: number): Promise<void> {
    try {
      await Notifications.setBadgeCountAsync(count);
    } catch (error) {
      console.error('Error setting badge count:', error);
    }
  }

  async getBadgeCount(): Promise<number> {
    try {
      return await Notifications.getBadgeCountAsync();
    } catch (error) {
      console.error('Error getting badge count:', error);
      return 0;
    }
  }

  async clearBadge(): Promise<void> {
    await this.setBadgeCount(0);
  }

  // Cleanup method
  removeAllListeners(): void {
    this.notificationListeners.forEach(subscription => {
      try {
        subscription.remove();
      } catch {
        // Fallback for older API if needed
        try { (Notifications as any).removeNotificationSubscription?.(subscription); } catch {}
      }
    });
    this.notificationListeners = [];
  }

  removeNotificationSubscription(subscription: Notifications.Subscription): void {
    try {
      subscription.remove();
    } catch {
      try { (Notifications as any).removeNotificationSubscription?.(subscription); } catch {}
    }
    const index = this.notificationListeners.indexOf(subscription);
    if (index > -1) {
      this.notificationListeners.splice(index, 1);
    }
  }

  // Permission management
  async checkPermissions(): Promise<Notifications.NotificationPermissionsStatus> {
    return await Notifications.getPermissionsAsync();
  }

  async requestPermissions(): Promise<Notifications.NotificationPermissionsStatus> {
    return await Notifications.requestPermissionsAsync({
      ios: {
        allowAlert: true,
        allowBadge: true,
        allowSound: true,
      },
    });
  }

  // Utility methods
  isInitialized(): boolean {
    return this.initialized;
  }

  getStatus(): { initialized: boolean; hasToken: boolean; token: string | null } {
    return {
      initialized: this.initialized,
      hasToken: this.devicePushToken !== null,
      token: this.devicePushToken
    };
  }
}

export default new PushNotificationService();
