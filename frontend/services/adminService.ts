import { apiWithCache } from './api';
import pushNotificationService from './pushNotificationService';

export interface AdminStats {
  totalCars: number;
  totalUsers: number;
  totalCategories: number;
  totalBrands: number;
}

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
  isVerified: boolean;
  createdAt: string;
}

export interface BroadcastNotificationData {
  title: string;
  message: string;
  type?: 'general' | 'promotion' | 'maintenance' | 'update';
}

export interface EnhancedNotificationData {
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
  isGlobal?: boolean;
  targetUsers?: string[];
  navigationData?: {
    type: 'car' | 'brand' | 'category' | 'general';
    id?: string;
    name?: string;
  };
}

class AdminService {
  async getStats(): Promise<AdminStats> {
    try {
      const response = await apiWithCache.get('/admin/stats', {
        useCache: true,
        cacheTTL: 2 * 60 * 1000 // 2 minutes - admin stats can be cached briefly
      });
      return response.data.data;
    } catch (error: any) {
      throw new Error(error.response?.data?.message || 'Failed to fetch admin stats');
    }
  }

  async getUsers(page: number = 1, limit: number = 10): Promise<{ users: AdminUser[]; pagination: any }> {
    try {
      const response = await apiWithCache.get(`/admin/users?page=${page}&limit=${limit}`, {
        useCache: true,
        cacheTTL: 1 * 60 * 1000 // 1 minute - user data should be relatively fresh
      });
      return {
        users: response.data.data,
        pagination: response.data.pagination
      };
    } catch (error: any) {
      throw new Error(error.response?.data?.message || 'Failed to fetch users');
    }
  }

  async broadcastNotification(data: BroadcastNotificationData): Promise<any> {
    try {
      const response = await apiWithCache.post('/admin/notifications/broadcast', data);
      return response.data;
    } catch (error: any) {
      throw new Error(error.response?.data?.message || 'Failed to send notification');
    }
  }

  async sendEnhancedNotification(data: EnhancedNotificationData): Promise<any> {
    try {
      // Default to global if no specific targets are provided
      const payload: EnhancedNotificationData = {
        ...data,
        isGlobal: data.isGlobal ?? !(data.targetUsers && data.targetUsers.length > 0),
      };

      // Send notification to backend (stores in database and triggers push notifications)
      const response = await apiWithCache.post('/notifications', payload);

      // Wait a moment for the backend to process, then refresh notifications
      setTimeout(async () => {
        try {
          const { default: notificationHandler } = await import('./notificationHandler');
          await notificationHandler.triggerNotificationRefresh();
        } catch (error) {
          console.error('Error refreshing notifications:', error);
        }
      }, 1000);

      return response.data;
    } catch (error: any) {
      console.error('Enhanced notification error:', error);
      throw new Error(error.response?.data?.message || 'Failed to send notification');
    }
  }

  private getNotificationChannelId(type: string): string {
    switch (type) {
      case 'car':
        return 'car-notifications';
      case 'brand':
      case 'category':
        return 'general-notifications';
      default:
        return 'default';
    }
  }

  async testPushNotification(title: string, message: string): Promise<boolean> {
    try {
      
      
      // Get current status
      const status = pushNotificationService.getStatus();
      
      // Check if push service is initialized
      if (!pushNotificationService.isInitialized()) {
        try {
          await pushNotificationService.forceInitialize();
        } catch (initError: any) {
          console.error('Force initialization failed:', initError);
          throw new Error(`Failed to initialize push service: ${initError?.message || 'Unknown error'}`);
        }
      }

      // Check if we have a valid token after initialization
      const statusAfterInit = pushNotificationService.getStatus();

      if (!pushNotificationService.getStatus().hasToken) {
        try {
          const token = await pushNotificationService.registerForPushNotifications();
          if (!token) {
            throw new Error('Failed to get push notification token. Please check permissions and ensure you are on a physical device.');
          }
        } catch (regError: any) {
          console.error('Registration failed:', regError);
          throw new Error(`Failed to register for push notifications: ${regError?.message || 'Unknown error'}`);
        }
      }

      // Final status check
      const finalStatus = pushNotificationService.getStatus();

      if (!pushNotificationService.getStatus().hasToken) {
        throw new Error('Still no valid token after initialization and registration attempts');
      }

      await pushNotificationService.sendImmediatePushNotification(
        title,
        message,
        { test: true, timestamp: Date.now() }
      );

      return true;
    } catch (error: any) {
      console.error('Test push notification failed:', error);
      throw new Error(error.message || 'Failed to send test notification');
    }
  }

  // Simple test method that tries to send a local notification without complex initialization
  async testSimplePushNotification(data: any): Promise<boolean> {
    try {
      
      
      // Handle both old format (title, message) and new format (enhanced data)
      let title, message, navigationData;
      
      if (typeof data === 'object' && data.title && data.message) {
        // Enhanced format with navigation data
        title = data.title;
        message = data.message;
        navigationData = data.navigationData || {
          type: 'general' as const,
          id: '',
          name: data.type === 'general' ? 'General Notification' : 'Notification'
        };
      } else {
        // Fallback for any other format
        title = typeof data === 'string' ? data : (data?.title || 'Notification');
        message = arguments[1] || data?.message || 'You have a new notification';
        navigationData = {
          type: 'general' as const,
          id: '',
          name: 'Simple Test'
        };
      }
      
      // Add to Redux store first (for in-app notification)
      const { store } = await import('../store');
      const { addNotification } = await import('../store/slices/notificationSlice');
      
      // Create a temporary notification for immediate display (will be replaced by server response)
      const tempNotificationPayload = {
        _id: `temp-notification-${Date.now()}`,
        title: title,
        message: message,
        type: 'info' as const,
        navigationData: navigationData,
        createdAt: new Date().toISOString(),
        readBy: []
      };
      
      store.dispatch(addNotification(tempNotificationPayload));
      
      // Send notification to backend for persistence
      try {
          

        // Add timeout to prevent hanging
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10000); // 10 second timeout
        
        try {
          // Allow callers to control broadcast vs targeted delivery
          const isGlobal = (typeof data === 'object' && data && 'isGlobal' in data) ? (data as any).isGlobal : false;
          const targetUsers = (typeof data === 'object' && (data as any).targetUsers && Array.isArray((data as any).targetUsers))
            ? (data as any).targetUsers
            : [];

          const response = await apiWithCache.post('/notifications', {
            title: title,
            message: message,
            type: 'info',
            navigationData: navigationData,
            isGlobal,
            targetUsers
          }, {
            signal: controller.signal
          });
          
          clearTimeout(timeoutId);


        // Replace temporary notification with server-generated one
        if (response.data && response.data.success && response.data.data && response.data.data.count > 0) {
          
          // Remove temporary notification first
          const { deleteNotificationLocal, addNotification } = await import('../store/slices/notificationSlice');
          store.dispatch(deleteNotificationLocal(tempNotificationPayload._id));
          
          // Add the first server notification (since it creates one per user, we just need the first one for the current user)
          const notifications = Array.isArray(response.data.data.notifications) ? response.data.data.notifications : [response.data.data.notifications];
          if (notifications.length > 0 && notifications[0]._id) {
            const serverNotification = notifications[0];
            
            // Validate the notification has required fields before adding
            if (serverNotification._id && serverNotification.title) {
                
              store.dispatch(addNotification({
                _id: serverNotification._id,
                title: serverNotification.title || title, // Use original title as fallback
                message: serverNotification.message || serverNotification.body || message, // Support both message and body
                navigationData: serverNotification.navigationData || navigationData,
                createdAt: serverNotification.createdAt || new Date().toISOString(),
                readBy: serverNotification.readBy || []
              }));
            } else {
              console.error('❌ Server notification missing required fields:', serverNotification);
            }
          } else {
            console.warn('⚠️ No valid server notifications received:', response.data);
          }
        } else {
          if (__DEV__) {
            console.warn('⚠️ Invalid server response format:', response.data);
            console.log('Expected format: {success: true, data: {count: number, notifications: array}}');
            console.log('Actual response structure:', JSON.stringify(response.data, null, 2));
          }
          // Try to handle malformed response by removing temp notification anyway
          const { deleteNotificationLocal } = await import('../store/slices/notificationSlice');
          store.dispatch(deleteNotificationLocal(tempNotificationPayload._id));
        }

        // Manually save notifications to cache after sending
        // Manual caching disabled to avoid proxy errors
        } catch (timeoutError) {
          clearTimeout(timeoutId);
          throw timeoutError;
        }
      } catch (backendError) {
        console.error('❌ Failed to send notification to backend:', backendError);
        
        // Remove the temporary notification since backend failed
        const { deleteNotificationLocal } = await import('../store/slices/notificationSlice');
        store.dispatch(deleteNotificationLocal(tempNotificationPayload._id));
        
        // Show user-friendly error message
        const error = backendError as any;
        const errorMessage = error?.name === 'AbortError' 
          ? 'Request timed out. Please try again.'
          : 'Failed to send notification. Please check your connection.';
          
        console.error('Backend error details:', {
          message: error?.message,
          name: error?.name,
          isTimeout: error?.name === 'AbortError'
        });
        
        // Re-throw error so calling code can handle it
        throw new Error(errorMessage);
      }
      
      // Update badge count
      const { default: notificationHandler } = await import('./notificationHandler');
      await notificationHandler.updateBadgeCount();
      
      return true;
    } catch (error: any) {
      console.error('Simple push notification failed:', error);
      throw new Error(error.message || 'Failed to send simple notification');
    }
  }
}

export default new AdminService();
