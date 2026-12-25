import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import adminService, { AdminStats, AdminUser, BroadcastNotificationData, EnhancedNotificationData } from '../../services/adminService';

interface AdminState {
  stats: AdminStats;
  users: AdminUser[];
  usersPagination: any;
  isLoading: boolean;
  error: string | null;
  notificationSending: boolean;
  lastNotificationResult: any;
}

const initialState: AdminState = {
  stats: {
    totalCars: 0,
    totalUsers: 0,
    totalCategories: 0,
    totalBrands: 0,
  },
  users: [],
  usersPagination: null,
  isLoading: false,
  error: null,
  notificationSending: false,
  lastNotificationResult: null,
};

// Async thunks
export const fetchAdminStats = createAsyncThunk(
  'admin/fetchStats',
  async (_, { rejectWithValue }) => {
    try {
      const stats = await adminService.getStats();
      return stats;
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const fetchUsers = createAsyncThunk(
  'admin/fetchUsers',
  async ({ page = 1, limit = 10 }: { page?: number; limit?: number }, { rejectWithValue }) => {
    try {
      const result = await adminService.getUsers(page, limit);
      return result;
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const broadcastNotification = createAsyncThunk(
  'admin/broadcastNotification',
  async (data: BroadcastNotificationData, { rejectWithValue }) => {
    try {
      const result = await adminService.broadcastNotification(data);
      return result;
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const sendEnhancedNotification = createAsyncThunk(
  'admin/sendEnhancedNotification',
  async (data: EnhancedNotificationData, { rejectWithValue }) => {
    try {
      const result = await adminService.sendEnhancedNotification(data);
      return result;
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const testPushNotification = createAsyncThunk(
  'admin/testPushNotification',
  async ({ title, message }: { title: string; message: string }, { rejectWithValue }) => {
    try {
      const result = await adminService.testPushNotification(title, message);
      return result;
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const testSimplePushNotification = createAsyncThunk(
  'admin/testSimplePushNotification',
  async (data: { title: string; message: string; type?: string; navigationData?: any } | { title: string; message: string }, { rejectWithValue }) => {
    try {
      const result = await adminService.testSimplePushNotification(data);
      return result;
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

const adminSlice = createSlice({
  name: 'admin',
  initialState,
  reducers: {
    clearError: (state) => {
      state.error = null;
    },
    clearNotificationResult: (state) => {
      state.lastNotificationResult = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // Fetch Stats
      .addCase(fetchAdminStats.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchAdminStats.fulfilled, (state, action) => {
        state.isLoading = false;
        state.stats = action.payload;
        state.error = null;
      })
      .addCase(fetchAdminStats.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      })
      // Fetch Users
      .addCase(fetchUsers.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchUsers.fulfilled, (state, action) => {
        state.isLoading = false;
        state.users = action.payload.users;
        state.usersPagination = action.payload.pagination;
        state.error = null;
      })
      .addCase(fetchUsers.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      })
      // Broadcast Notification
      .addCase(broadcastNotification.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(broadcastNotification.fulfilled, (state) => {
        state.isLoading = false;
        state.error = null;
      })
      .addCase(broadcastNotification.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      })
      // Enhanced Notification
      .addCase(sendEnhancedNotification.pending, (state) => {
        state.notificationSending = true;
        state.error = null;
      })
      .addCase(sendEnhancedNotification.fulfilled, (state, action) => {
        state.notificationSending = false;
        state.lastNotificationResult = action.payload;
        state.error = null;
      })
      .addCase(sendEnhancedNotification.rejected, (state, action) => {
        state.notificationSending = false;
        state.error = action.payload as string;
      })
      // Test Push Notification
      .addCase(testPushNotification.pending, (state) => {
        state.notificationSending = true;
        state.error = null;
      })
      .addCase(testPushNotification.fulfilled, (state, action) => {
        state.notificationSending = false;
        state.lastNotificationResult = { test: true, success: action.payload };
        state.error = null;
      })
      .addCase(testPushNotification.rejected, (state, action) => {
        state.notificationSending = false;
        state.error = action.payload as string;
      })
      // Test Simple Push Notification
      .addCase(testSimplePushNotification.pending, (state) => {
        state.notificationSending = true;
        state.error = null;
      })
      .addCase(testSimplePushNotification.fulfilled, (state, action) => {
        state.notificationSending = false;
        state.lastNotificationResult = { test: true, simple: true, success: action.payload };
        state.error = null;
      })
      .addCase(testSimplePushNotification.rejected, (state, action) => {
        state.notificationSending = false;
        state.error = action.payload as string;
      });
  },
});

export const { clearError, clearNotificationResult } = adminSlice.actions;
export default adminSlice.reducer;
