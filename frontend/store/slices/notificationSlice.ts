import { createSlice, createAsyncThunk, current } from '@reduxjs/toolkit';
import { apiWithCache } from '../../services/api';
import safeSecureStore from '../../utils/safeSecureStore';

const SecureStore = safeSecureStore;

const setDeviceBadgeCount = async (count: number) => {
  const clamped = Math.max(0, count | 0);
  try {
    const { default: pushNotificationService } = await import('../../services/pushNotificationService');
    await pushNotificationService.setBadgeCount(clamped);
  } catch (error) {
    console.warn('Failed to set device badge count:', (error as any)?.message || error);
  }
};

export interface Notification {
  _id: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
  createdAt: string;
  readBy: Array<{
    user: string;
    readAt: string;
  }>;
  navigationData?: {
    type: 'car' | 'brand' | 'category' | 'none';
    id?: string;
    name?: string;
  };
}

interface NotificationState {
  notifications: Notification[];
  isLoading: boolean;
  error: string | null;
  unreadCount: number;
  pushToken: string | null;
  badgeCount: number;
  // Track recent deletions to avoid reappearing items during eventual consistency
  recentlyDeletedIds?: Record<string, number>; // _id -> timestamp
}

const initialState: NotificationState = {
  notifications: [],
  isLoading: false,
  error: null,
  unreadCount: 0,
  pushToken: null,
  badgeCount: 0,
  recentlyDeletedIds: {},
};

export const fetchNotifications = createAsyncThunk(
  'notifications/fetchNotifications',
  async (params: { page?: number; userId?: string; forceRefresh?: boolean } = {}, { rejectWithValue, getState }) => {
    try {
      // Check authentication state
      const state = getState() as any;
      if (!state.auth?.isAuthenticated || !state.auth?.user) {
        console.warn('User not authenticated, skipping notification fetch');
        return rejectWithValue('User not authenticated');
      }

      // Use forceRefresh to bypass cache when needed
      const useCache = !params.forceRefresh;
      const cacheOptions = params.forceRefresh ? 
        { 
          useCache: false, 
          timestamp: Date.now(),
          headers: {
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            'Pragma': 'no-cache',
            'Expires': '0'
          }
        } : // Force fresh data with aggressive cache-busting
        { useCache: true, cacheTTL: 30 * 1000 }; // 30 second cache for normal loads

      const response = await apiWithCache.get('/notifications', {
        ...cacheOptions,
        params: { 
          page: params.page,
          _t: params.forceRefresh ? Date.now() : undefined, // Additional cache-busting
          _nocache: params.forceRefresh ? Math.random() : undefined // Extra randomization
        }
      });
      
      // Get user ID from params or auth state
      let userId = params.userId;
      if (!userId) {
        userId = state.auth?.user?.id || 'current-user';
      }
      
      return {
        ...response.data,
        userId: userId // Include user ID in response
      };
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch notifications');
    }
  }
);

export const markAsRead = createAsyncThunk(
  'notifications/markAsRead',
  async ({ notificationId, userId }: { notificationId: string; userId?: string }, { rejectWithValue, getState }) => {
    try {
      // Get user ID from state if not provided
      const state = getState() as any;
      const currentUserId = userId || state.auth?.user?.id || 'current-user';
      
      // Try to mark as read on server, but don't fail if it doesn't work
      try {
        await apiWithCache.put(`/notifications/${notificationId}/read`);
        // Marked as read on server
      } catch (apiError: any) {
        console.warn(`Failed to mark notification ${notificationId} as read on server:`, apiError.response?.data?.message || apiError.message);
        // Don't reject - we'll still mark as read locally
      }
      
      return { notificationId, userId: currentUserId };
    } catch (error: any) {
      // Only reject if there's a critical error, not just API failure
      console.error('Critical error in markAsRead:', error);
      return rejectWithValue(error.message || 'Failed to mark as read');
    }
  }
);

export const createNotification = createAsyncThunk(
  'notifications/createNotification',
  async (notificationData: { title: string; message: string; type?: string; isGlobal?: boolean }, { rejectWithValue }) => {
    try {
      const response = await apiWithCache.post('/notifications', notificationData);
      return response.data.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to create notification');
    }
  }
);

export const markAllAsRead = createAsyncThunk(
  'notifications/markAllAsRead',
  async (_, { rejectWithValue, getState, dispatch }) => {
    try {
      // Check authentication state
      const state = getState() as any;
      if (!state.auth?.isAuthenticated || !state.auth?.user) {
        console.warn('User not authenticated, skipping mark all as read');
        return rejectWithValue('User not authenticated');
      }

      // Try to mark all as read on server
      await apiWithCache.put('/notifications/mark-all-read');
      // Automatically refresh notifications after successful mark as read
      dispatch(fetchNotifications({ forceRefresh: true }));
      
      return null;
    } catch (error: any) {
      console.error('Critical error in markAllAsRead:', error);
      return rejectWithValue(error.message || 'Failed to mark all as read');
    }
  }
);

export const deleteNotification = createAsyncThunk(
  'notifications/deleteNotification',
  async (notificationId: string, { rejectWithValue, getState, dispatch }) => {
    try {
      // Check authentication state
      const state = getState() as any;
      if (!state.auth?.isAuthenticated || !state.auth?.user) {
        console.warn('User not authenticated, skipping notification deletion');
        return rejectWithValue('User not authenticated');
      }

      // Check if this is a client-generated ID (starts with 'notification-', 'temp-', or 'fallback-')
      const isClientGenerated = notificationId.startsWith('notification-') || 
                               notificationId.startsWith('temp-') || 
                               notificationId.startsWith('fallback-');
      
      if (isClientGenerated) {
        console.log(`🔧 Skipping server deletion for client-generated ID: ${notificationId}`);
        // For client-generated IDs, just return the ID for local deletion
        return notificationId;
      }
      
      // Optimistic UI: remove locally first for instant feedback
      dispatch(deleteNotificationLocal(notificationId));
      // Mark as recently deleted to suppress brief reappearance
      dispatch({ type: 'notifications/markRecentlyDeletedIds', payload: [notificationId] });

      // Attempt server deletion in foreground, but with tighter timeout
      try {
        const { apiWithCache } = await import('../../services/api');
        await apiWithCache.delete(`/notifications/${notificationId}`, {
          timeout: 10000,
          headers: {
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            'Pragma': 'no-cache',
            'Expires': '0',
          },
          params: { _t: Date.now() },
        } as any);
        // Background consistency fetch without blocking user
        setTimeout(() => {
          try { dispatch(fetchNotifications({ forceRefresh: true })); } catch {}
        }, 250);
      } catch (apiError: any) {
        console.warn(`⚠️ Failed to delete notification ${notificationId} from server:`, apiError.response?.data?.message || apiError.message);
        // Resync from server to rollback if needed
        dispatch(fetchNotifications({ forceRefresh: true }));
      }
      
      return notificationId;
    } catch (error: any) {
      // Only reject if there's a critical error, not just API failure
      console.error('Critical error in deleteNotification:', error);
      return rejectWithValue(error.message || 'Failed to delete notification');
    }
  }
);

export const deleteAllNotifications = createAsyncThunk(
  'notifications/deleteAllNotifications',
  async (_, { rejectWithValue, getState, dispatch }) => {
    try {
      // Check authentication state
      const state = getState() as any;
      if (!state.auth?.isAuthenticated || !state.auth?.user) {
        console.warn('User not authenticated, skipping delete all notifications');
        return rejectWithValue('User not authenticated');
      }

      // Capture IDs to suppress before clearing (to handle eventual consistency)
      const idsToSuppress: string[] = (state.notifications?.notifications || []).map((n: any) => n?._id).filter(Boolean);

      // Try to delete all notifications on server
      try {
        // Use cache-aware API for delete to trigger cache invalidation
        const { apiWithCache } = await import('../../services/api');
        const deleteResponse = await apiWithCache.delete('/notifications/all');
        
        // Clear all local notifications immediately
        const currentState = getState() as any;
        const currentNotifications = currentState.notifications.notifications;
        
        // Mark IDs as recently deleted BEFORE clearing and fetching
        dispatch({ type: 'notifications/markRecentlyDeletedIds', payload: idsToSuppress });

        // Clear local state
        dispatch(clearAllNotifications());
        
        // Add delay to ensure database consistency before refetching (backend uses 500ms + verification)
        await new Promise(resolve => setTimeout(resolve, 800));
        
        // Force refresh from server with aggressive cache busting
        dispatch(fetchNotifications({ forceRefresh: true }));
        
      } catch (apiError: any) {
        console.warn('Failed to delete all notifications on server:', apiError.response?.data?.message || apiError.message);
        // Don't reject - we'll still clear locally
      }
      
      // Return IDs to mark as recently deleted in reducer
      return idsToSuppress;
    } catch (error: any) {
      console.error('Critical error in deleteAllNotifications:', error);
      return rejectWithValue(error.message || 'Failed to delete all notifications');
    }
  }
);

export const updatePushToken = createAsyncThunk(
  'notifications/updatePushToken',
  async (token: string, { rejectWithValue, getState }) => {
    try {
      // Only send to backend when authenticated and verified
      const state = getState() as any;
      const isAuthed = !!state?.auth?.isAuthenticated && !!state?.auth?.user;
      const isVerified = !!state?.auth?.user?.isVerified;
      if (!isAuthed || !isVerified) {
        console.log('⏭️ Skipping push token upload (user not verified/authenticated yet)');
        return token;
      }

      await apiWithCache.post('/users/push-token', { pushToken: token });
      return token;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to update push token');
    }
  }
);

export const updateBadgeCount = createAsyncThunk(
  'notifications/updateBadgeCount',
  async (count: number, { rejectWithValue }) => {
    try {
      await setDeviceBadgeCount(count);
      return count;
    } catch (error: any) {
      return rejectWithValue(error.message || 'Failed to update badge count');
    }
  }
);

// Helper function to create clean notification copies for caching
const createCleanNotificationCopy = (notifications: Notification[]) => {
  try {
    
    // Convert to plain array first to avoid any proxy issues
    const plainArray = Array.isArray(notifications) ? [...notifications] : [];
    
    // First try the safest approach: JSON.parse(JSON.stringify())
    // This completely eliminates any proxy issues
    try {
      // Use current() to get non-proxy version if it's an Immer draft
      const safeNotifications = plainArray.map(notif => {
        if (notif && typeof notif === 'object') {
          // Create a completely new plain object
          return {
            _id: String(notif._id || ''),
            title: String(notif.title || ''),
            message: String(notif.message || ''),
            type: String(notif.type || 'info'),
            createdAt: String(notif.createdAt || new Date().toISOString()),
            readBy: Array.isArray(notif.readBy) ? notif.readBy.map(r => ({
              user: String(r?.user || ''),
              readAt: String(r?.readAt || new Date().toISOString())
            })) : [],
            navigationData: notif.navigationData ? {
              type: String(notif.navigationData.type || 'none'),
              id: String(notif.navigationData.id || ''),
              name: String(notif.navigationData.name || '')
            } : null
          };
        }
        return {};
      });
      
      const jsonString = JSON.stringify(safeNotifications);
      const cleanNotifications = JSON.parse(jsonString);
      return cleanNotifications;
    } catch (jsonError) {
      // Silent fallback to manual approach
    }
    
    // Fallback: Manual property extraction
    let cleanNotifications = [];
    
    for (let i = 0; i < notifications.length; i++) {
      try {
        const notif = notifications[i];
        
        // Create a completely new object without any references to the original
        const plainNotif: any = {};
        
        // Use try-catch for each property access to handle proxy issues
        try { plainNotif._id = notif._id ? String(notif._id) : `notification-${Date.now()}-${i}`; } catch (e) { plainNotif._id = `notification-${Date.now()}-${i}`; }
        try { plainNotif.title = notif.title ? String(notif.title) : ''; } catch (e) { plainNotif.title = 'Notification'; }
        try { plainNotif.message = notif.message ? String(notif.message) : ''; } catch (e) { plainNotif.message = 'Content unavailable'; }
        try { plainNotif.type = notif.type ? String(notif.type) : 'info'; } catch (e) { plainNotif.type = 'info'; }
        try { plainNotif.createdAt = notif.createdAt ? String(notif.createdAt) : new Date().toISOString(); } catch (e) { plainNotif.createdAt = new Date().toISOString(); }
        
        // Handle readBy array with individual try-catch
        plainNotif.readBy = [];
        try {
          if (notif.readBy && Array.isArray(notif.readBy)) {
            for (const read of notif.readBy) {
              try {
                if (read && typeof read === 'object') {
                  plainNotif.readBy.push({
                    user: read.user ? String(read.user) : '',
                    readAt: read.readAt ? String(read.readAt) : new Date().toISOString()
                  });
                }
              } catch (readError) {
                // Skip this readBy entry
                continue;
              }
            }
          }
        } catch (readByError) {
          plainNotif.readBy = [];
        }
        
        // Handle navigationData with try-catch
        plainNotif.navigationData = null;
        try {
          if (notif.navigationData && typeof notif.navigationData === 'object') {
            plainNotif.navigationData = {
              type: notif.navigationData.type ? String(notif.navigationData.type) : 'none',
              id: notif.navigationData.id ? String(notif.navigationData.id) : '',
              name: notif.navigationData.name ? String(notif.navigationData.name) : ''
            };
          }
        } catch (navError) {
          plainNotif.navigationData = null;
        }
        
        cleanNotifications.push(plainNotif);
        
      } catch (singleNotifError) {
        console.warn(`⚠️ Failed to clean notification ${i}:`, singleNotifError);
        // Add a minimal fallback notification
        cleanNotifications.push({
          _id: `fallback-${Date.now()}-${i}`,
          title: 'Notification',
          message: 'Content unavailable',
          type: 'info',
          createdAt: new Date().toISOString(),
          readBy: [],
          navigationData: null
        });
      }
    }
    
    return cleanNotifications;
    
  } catch (error) {
    console.error('❌ Critical error in createCleanNotificationCopy:', error);
    
    // Ultimate fallback - return empty array to prevent crashes
    return [];
  }
};

const notificationSlice = createSlice({
  name: 'notifications',
  initialState,
  reducers: {
    clearError: (state) => {
      state.error = null;
    },
    markRecentlyDeletedIds: (state, action) => {
      const ids: string[] = action.payload || [];
      const now = Date.now();
      if (!state.recentlyDeletedIds) state.recentlyDeletedIds = {};
      ids.forEach(id => { if (id) state.recentlyDeletedIds![id] = now; });
    },
    updateUnreadCount: (state, action) => {
      state.unreadCount = action.payload;
      state.badgeCount = action.payload;
    },
    setPushToken: (state, action) => {
      state.pushToken = action.payload;
    },
    incrementBadgeCount: (state) => {
      state.badgeCount = Math.max(0, state.badgeCount + 1);
      state.unreadCount = Math.max(0, state.unreadCount + 1);
    },
    resetBadgeCount: (state) => {
      state.badgeCount = 0;
    },
    addNotification: (state, action) => {
      // Check if notification already exists to prevent duplicates
      const exists = state.notifications.some(notif => 
        notif._id === action.payload._id ||
        (notif.title === action.payload.title && 
         notif.message === action.payload.message &&
         Math.abs(new Date(notif.createdAt).getTime() - new Date(action.payload.createdAt).getTime()) < 5000)
      );
      
      if (!exists) {
        state.notifications.unshift(action.payload);
        state.unreadCount += 1;
        state.badgeCount += 1;
        
        // Skip caching to avoid proxy errors
      }
    },
    setBadgeCount: (state, action) => {
      state.badgeCount = action.payload;
    },
    markAsReadLocal: (state, action) => {
      const { notificationId, userId } = typeof action.payload === 'string' 
        ? { notificationId: action.payload, userId: 'current-user' }
        : action.payload;
        
      const notification = state.notifications.find(notif => notif._id === notificationId);
      if (notification) {
        if (!notification.readBy) {
          notification.readBy = [];
        }
        
        const alreadyRead = notification.readBy.some((read: any) => read.user === userId);
        
        if (!alreadyRead) {
          notification.readBy.push({
            user: userId,
            readAt: new Date().toISOString()
          });
          
          state.unreadCount = Math.max(0, state.unreadCount - 1);
          state.badgeCount = Math.max(0, state.badgeCount - 1);
          
          // Notification marked as read
        }
      }
    },
    loadCachedNotifications: (state, action) => {
      // Handle both old format (array) and new format (object with notifications and userId)
      const payload = action.payload || [];
      const cachedNotifications = Array.isArray(payload) ? payload : (payload.notifications || []);
      const userId = Array.isArray(payload) ? 'current-user' : (payload.userId || 'current-user');
      
      if (cachedNotifications.length > 0) {
        state.notifications = cachedNotifications.sort((a: Notification, b: Notification) => 
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        
        // Calculate unread count using the provided user ID
        state.unreadCount = state.notifications.filter((notif: Notification) => {
          if (!notif.readBy || notif.readBy.length === 0) {
            return true; // Unread if no readBy array
          }
          
          // Check if read by the current user (with fallback to common IDs)
          const isRead = notif.readBy.some((read: any) => 
            read.user === userId || 
            read.user === 'current-user' ||
            read.user === 'user'
          );
          
          return !isRead;
        }).length;
        state.badgeCount = state.unreadCount;
      }
    },
    saveNotificationsToCache: (state, action) => {
      // Manual action to save current notifications to cache - disabled
    },
    syncBadgeCount: (state) => {
      // Manual action to sync badge count with device
      const currentUnreadCount = state.unreadCount;
      state.badgeCount = currentUnreadCount;
      
      setTimeout(async () => {
        try {
          const pushNotificationService = await import('../../services/pushNotificationService');
          await pushNotificationService.default.setBadgeCount(currentUnreadCount);
        } catch (error) {
          console.warn('Failed to sync device badge count:', error);
        }
      }, 0);
    },
    deleteNotificationLocal: (state, action) => {
      const notificationId = action.payload;
      const notificationIndex = state.notifications.findIndex(n => n._id === notificationId);
      
      if (notificationIndex !== -1) {
        const notification = state.notifications[notificationIndex];
        
        // Check if it was unread and update counts
        const currentUserId = 'current-user'; // Could be improved to get actual user ID
        const isUnread = !notification.readBy?.some((read: any) => read.user === currentUserId);
        
        if (isUnread) {
          state.unreadCount = Math.max(0, state.unreadCount - 1);
          state.badgeCount = Math.max(0, state.badgeCount - 1);
        }
        
        // Remove the notification
        state.notifications.splice(notificationIndex, 1);

        // Mark as recently deleted to suppress reappearance during eventual consistency
        const now = Date.now();
        if (!state.recentlyDeletedIds) state.recentlyDeletedIds = {} as any;
        state.recentlyDeletedIds![notificationId] = now;
      }
    },
    clearAllNotifications: (state) => {
      state.notifications = [];
      state.unreadCount = 0;
      state.badgeCount = 0;
    },
  },
  extraReducers: (builder) => {
    builder
      // Fetch Notifications
      .addCase(fetchNotifications.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchNotifications.fulfilled, (state, action) => {
        state.isLoading = false;
        
        // Get server notifications and user ID
        let serverNotifications = action.payload.data || [];
        const currentUserId = action.payload.userId || 'current-user';

        // Filter out notifications that were very recently deleted locally (e.g., within last 2 minutes)
        try {
          const now = Date.now();
          serverNotifications = serverNotifications.filter((n: Notification) => {
            const deletedAt = state.recentlyDeletedIds?.[n._id];
            return !deletedAt || now - deletedAt > 120000; // 2 minutes TTL
          });
          // Periodically prune old entries
          Object.keys(state.recentlyDeletedIds || {}).forEach(id => {
            const ts = state.recentlyDeletedIds![id];
            if (now - ts > 10 * 60 * 1000) { // 10 minutes
              delete state.recentlyDeletedIds![id];
            }
          });
        } catch {}
        
        // Simplified cache logic: server is source of truth, only keep recent client-generated notifications
        const originalLocalCount = state.notifications.length;
        const localNotifications = state.notifications.filter(localNotif => {
          // Only keep client-generated notifications that are recent and not on server
          const isClientGenerated = localNotif._id && (
            localNotif._id.startsWith('notification-') || 
            localNotif._id.startsWith('temp-') || 
            localNotif._id.startsWith('fallback-')
          );
          
          if (!isClientGenerated) {
            // Server notifications: trust server response completely
            return false;
          }
          
          const notificationAge = new Date().getTime() - new Date(localNotif.createdAt).getTime();
          const isRecent = notificationAge < 2 * 60 * 1000; // Only 2 minutes for client notifications
          
          const notOnServer = !serverNotifications.some((serverNotif: Notification) => 
            serverNotif._id === localNotif._id
          );
          
          if (notOnServer && isRecent) {
            return true;
          }
          
          return false;
        });
        
        // Debug server response (only when issues)
        if (serverNotifications.length === 0 && state.notifications.length > 0) {
          console.log(`⚠️ Server returned 0 notifications - this might indicate:`);
          console.log(`   1. No notifications exist on server`);
          console.log(`   2. API endpoint issue`);
          console.log(`   3. User authentication issue`);
          console.log(`   4. Database/backend issue`);
        }
        
        // Replace with server data as source of truth, but preserve local read status
        const finalNotifications = serverNotifications.map((serverNotif: Notification) => {
          if (!serverNotif._id) return serverNotif;
          
          // Find matching local notification to check for local read status
          const localMatch = state.notifications.find(localNotif => 
            localNotif._id === serverNotif._id
          );
          
          if (localMatch && localMatch.readBy && localMatch.readBy.length > 0) {
            // Merge read status - combine both local and server read status
            const combinedReadBy = [...(serverNotif.readBy || [])];
            
            // Add any local read status that's not already in server data
            localMatch.readBy.forEach(localRead => {
              const existsInServer = combinedReadBy.some(serverRead => 
                serverRead.user === localRead.user
              );
              if (!existsInServer) {
                combinedReadBy.push(localRead);
              }
            });
            
            return {
              ...serverNotif,
              readBy: combinedReadBy
            };
          }
          
          return serverNotif;
        });
        
        // Add any local-only notifications that are temporary/pending
        localNotifications.forEach(localNotif => {
          if (!localNotif._id) return;
          
          // Check if this notification exists on server
          const existsOnServer = serverNotifications.some((serverNotif: Notification) => 
            serverNotif._id === localNotif._id
          );
          
          if (!existsOnServer) {
            const age = Date.now() - new Date(localNotif.createdAt).getTime();
            const isClientGenerated = localNotif._id.startsWith('temp-');
            const isRecent = age < 5 * 60 * 1000; // 5 minutes only
            
            if (isClientGenerated && isRecent) {
              finalNotifications.push(localNotif);
            }
          }
        });
        
        // Sort notifications by date (newest first)
        state.notifications = finalNotifications.sort((a: Notification, b: Notification) => 
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        
        // Calculate unread notifications
        state.unreadCount = state.notifications.filter((notif: Notification) => {
          const isRead = notif.readBy?.some(read => read.user === currentUserId);
          return !isRead;
        }).length;
        
        state.badgeCount = state.unreadCount;
        
        // Skip caching to avoid proxy errors
      })
      .addCase(fetchNotifications.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      })
      // Mark as Read
      .addCase(markAsRead.fulfilled, (state, action) => {
        const { notificationId, userId } = action.payload;
        const notification = state.notifications.find(notif => notif._id === notificationId);
        if (notification) {
          // Mark as read locally
          if (!notification.readBy) {
            notification.readBy = [];
          }
          
          // Add current user to readBy array if not already there
          const alreadyRead = notification.readBy.some((read: any) => read.user === userId);
          
          if (!alreadyRead) {
            notification.readBy.push({
              user: userId,
              readAt: new Date().toISOString()
            });
            
            // Update counts
            state.unreadCount = Math.max(0, state.unreadCount - 1);
            state.badgeCount = Math.max(0, state.badgeCount - 1);
          }
        }
      })
      .addCase(markAsRead.rejected, (state, action) => {
        // Even if API fails, we can still mark as read locally
        console.warn('Mark as read API failed, but continuing with local update');
      })
      // Mark All as Read
      .addCase(markAllAsRead.fulfilled, (state) => {
        const currentUserId = 'current-user'; // You might want to get this from auth state
        
        // Mark all notifications as read locally
        state.notifications.forEach(notification => {
          if (!notification.readBy) {
            notification.readBy = [];
          }
          
          const alreadyRead = notification.readBy.some((read: any) => read.user === currentUserId);
          if (!alreadyRead) {
            notification.readBy.push({
              user: currentUserId,
              readAt: new Date().toISOString()
            });
          }
        });
        
        state.unreadCount = 0;
        state.badgeCount = 0;
      })
      .addCase(markAllAsRead.rejected, (state, action) => {
        console.warn('Mark all as read API failed, but continuing with local update');
        // Still mark as read locally even if API fails
        const currentUserId = 'current-user';
        
        state.notifications.forEach(notification => {
          if (!notification.readBy) {
            notification.readBy = [];
          }
          
          const alreadyRead = notification.readBy.some((read: any) => read.user === currentUserId);
          if (!alreadyRead) {
            notification.readBy.push({
              user: currentUserId,
              readAt: new Date().toISOString()
            });
          }
        });
        
        state.unreadCount = 0;
        state.badgeCount = 0;
      })
      // Delete Individual Notification
      .addCase(deleteNotification.fulfilled, (state, action) => {
        const notificationId = action.payload;
        const notificationIndex = state.notifications.findIndex(n => n._id === notificationId);
        if (notificationIndex !== -1) {
          const notification = state.notifications[notificationIndex];
          
          // Check if it was unread and update counts
          const currentUserId = 'current-user'; // Could be improved to get actual user ID
          const isUnread = !notification.readBy?.some((read: any) => read.user === currentUserId);
          
          if (isUnread) {
            state.unreadCount = Math.max(0, state.unreadCount - 1);
            state.badgeCount = Math.max(0, state.badgeCount - 1);
          }
          
          // Remove the notification from state
          state.notifications.splice(notificationIndex, 1);
          // Track deletion time to suppress reappearance due to eventual consistency
          if (!state.recentlyDeletedIds) state.recentlyDeletedIds = {};
          state.recentlyDeletedIds[notificationId] = Date.now();
          
        }
        
        // Clear loading state
        state.isLoading = false;
      })
      // Delete All Notifications
      .addCase(deleteAllNotifications.fulfilled, (state, action) => {
        // Clear ALL notifications from local state when delete all succeeds
        const now = Date.now();
        const ids: string[] = (action.payload as string[]) || [];
        if (!state.recentlyDeletedIds) state.recentlyDeletedIds = {};
        ids.forEach(id => { if (id) state.recentlyDeletedIds![id] = now; });
        state.notifications = [];
        state.unreadCount = 0;
        state.badgeCount = 0;
        state.isLoading = false;
      })
      // Create Notification
      .addCase(createNotification.fulfilled, (state, action) => {
        state.notifications.unshift(action.payload);
      })
      // Update Push Token
      .addCase(updatePushToken.fulfilled, (state, action) => {
        state.pushToken = action.payload;
      })
      // Update Badge Count
      .addCase(updateBadgeCount.fulfilled, (state, action) => {
        state.badgeCount = action.payload;
      });

      // Also reset notifications on successful logout to avoid stale items after re-login
      builder.addCase('auth/logout/fulfilled' as any, (state: any) => {
        state.notifications = [];
        state.unreadCount = 0;
        state.badgeCount = 0;
        state.pushToken = null;
        state.recentlyDeletedIds = {};
        state.isLoading = false;
        state.error = null;
      });
  },
});

export const { 
  clearError, 
  markRecentlyDeletedIds,
  updateUnreadCount, 
  setPushToken, 
  incrementBadgeCount, 
  resetBadgeCount,
  addNotification,
  setBadgeCount,
  markAsReadLocal,
  loadCachedNotifications,
  saveNotificationsToCache,
  syncBadgeCount,
  deleteNotificationLocal,
  clearAllNotifications
} = notificationSlice.actions;
export default notificationSlice.reducer;
