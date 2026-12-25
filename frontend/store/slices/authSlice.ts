import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import api from '../../services/api';
import safeSecureStore from '../../utils/safeSecureStore';
import authService, { User, LoginData, SignupData } from '../../services/authService';
import googleAuthService from '../../services/googleAuthService';
import { cacheManager } from '../../services/cache';

const SecureStore = safeSecureStore;
import AsyncStorage from '@react-native-async-storage/async-storage';

interface AuthState {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  error: string | null;
  pendingVerification: boolean;
  verificationEmail: string | null;
  isOAuthInProgress: boolean;
}

const initialState: AuthState = {
  user: null,
  token: null,
  isLoading: false,
  isAuthenticated: false,
  error: null,
  pendingVerification: false,
  verificationEmail: null,
  isOAuthInProgress: false,
};

// Async thunks
export const login = createAsyncThunk(
  'auth/login',
  async ({ data, rememberMe }: { data: LoginData; rememberMe: boolean }, { rejectWithValue }) => {
    try {
      const response = await authService.login(data, rememberMe);
      return response;
    } catch (error: any) {
      // Handle email verification required error specially
      if (error?.type === 'EMAIL_NOT_VERIFIED') {
        return rejectWithValue({
          type: 'EMAIL_NOT_VERIFIED',
          message: error.message,
          requiresVerification: true,
          email: error.email
        });
      }
      return rejectWithValue(error.message || error);
    }
  }
);

export const signup = createAsyncThunk(
  'auth/signup',
  async (data: SignupData, { rejectWithValue }) => {
    try {
      const response = await authService.signup(data);
      return response;
    } catch (error: any) {
      // Return the full error object to preserve type and message
      if (error?.type) {
        return rejectWithValue(error);
      }
      return rejectWithValue(error.message || error);
    }
  }
);

export const verify = createAsyncThunk(
  'auth/verify',
  async ({ email, verificationCode }: { email: string; verificationCode: string }, { rejectWithValue }) => {
    try {
      const response = await authService.verify(email, verificationCode);
      return response;
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const resendVerificationCode = createAsyncThunk(
  'auth/resendVerificationCode',
  async (email: string, { rejectWithValue }) => {
    try {
      const response = await authService.resendVerificationCode(email);
      return response;
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const resetPassword = createAsyncThunk(
  'auth/resetPassword',
  async (email: string, { rejectWithValue }) => {
    try {
      const response = await authService.resetPassword(email);
      return response;
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const changePassword = createAsyncThunk(
  'auth/changePassword',
  async (data: { newPassword: string; confirmPassword: string }, { rejectWithValue, dispatch }) => {
    try {
      const response = await authService.changePassword(data);
      
      // If password change requires re-authentication, clear auth state
      if (response.requiresReauth) {
        dispatch(clearAuth());
      }
      
      return response;
    } catch (error: any) {
      return rejectWithValue(error);
    }
  }
);

export const resetPasswordWithToken = createAsyncThunk(
  'auth/resetPasswordWithToken',
  async ({ token, newPassword }: { token: string; newPassword: string }, { rejectWithValue }) => {
    try {
      const response = await authService.resetPasswordWithToken(token, newPassword);
      return response;
    } catch (error: any) {
      return rejectWithValue(error);
    }
  }
);

export const loadUser = createAsyncThunk(
  'auth/loadUser',
  async (_, { rejectWithValue }) => {
    try {
      // Always try to load token first
      const token = await authService.getToken();
      let user = await authService.getCurrentUser();

      // If we have a token but no user persisted, fetch profile to rehydrate session
      if (token && !user) {
        try {
          const resp = await api.get('/auth/profile');
          if (resp?.data?.user) {
            user = resp.data.user;
            try { await SecureStore.setItemAsync('user', JSON.stringify(user)); } catch {}
          }
        } catch (e) {
          // Ignore profile fetch failure and fall back to existing state
        }
      }
      
      return { user, token };
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const updateProfile = createAsyncThunk(
  'auth/updateProfile',
  async (profileData: { name: string; email: string }, { rejectWithValue }) => {
    try {
      const response = await authService.updateProfile(profileData);
      return response;
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const logout = createAsyncThunk(
  'auth/logout',
  async (_, { rejectWithValue }) => {
    try {
      // Clear auth credentials first
      await authService.logout();
      // Do NOT clear caches here; preserve image cache and app caches for better UX.
      // Users can clear caches explicitly from Settings.

      return null;
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const googleSignIn = createAsyncThunk(
  'auth/googleSignIn',
  async (_, { rejectWithValue }) => {
    try {
      const result = await googleAuthService.signInWithGoogle();
      if (!result.success) {
        return rejectWithValue(result.message || 'Google sign-in failed');
      }
      return {
        user: result.user,
        token: result.token,
      };
    } catch (error: any) {
      return rejectWithValue(error.message || 'Google sign-in failed');
    }
  }
);

export const googleSignUp = createAsyncThunk(
  'auth/googleSignUp',
  async (_, { rejectWithValue }) => {
    try {
      const result = await googleAuthService.signUpWithGoogle();
      if (!result.success) {
        return rejectWithValue(result.message || 'Google sign-up failed');
      }
      return {
        user: result.user,
        token: result.token,
      };
    } catch (error: any) {
      return rejectWithValue(error.message || 'Google sign-up failed');
    }
  }
);

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    clearError: (state) => {
      state.error = null;
    },
    clearAuth: (state) => {
      state.user = null;
      state.token = null;
      state.isAuthenticated = false;
      state.error = null;
      state.pendingVerification = false;
      state.verificationEmail = null;
    },
    setPendingVerification: (state, action: PayloadAction<string>) => {
      state.pendingVerification = true;
      state.verificationEmail = action.payload;
      state.isAuthenticated = false;
    },
    clearPendingVerification: (state) => {
      state.pendingVerification = false;
      state.verificationEmail = null;
    },
    setVerificationError: (state, action: PayloadAction<string>) => {
      state.error = action.payload;
      state.isLoading = false;
    },
    setPasswordChangedSuccess: (state, action: PayloadAction<string>) => {
      state.isLoading = false;
      state.error = null;
      // Clear auth state for security after password change
      state.user = null;
      state.token = null;
      state.isAuthenticated = false;
      state.pendingVerification = false;
      state.verificationEmail = null;
    },
    setUser: (state, action: PayloadAction<User | null>) => {
      state.user = action.payload;
      state.isAuthenticated = !!action.payload;
    },
    setToken: (state, action: PayloadAction<string | null>) => {
      state.token = action.payload;
      state.isAuthenticated = state.isAuthenticated || !!action.payload;
    },
    setOAuthInProgress: (state, action: PayloadAction<boolean>) => {
      state.isOAuthInProgress = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      // Login
      .addCase(login.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(login.fulfilled, (state, action) => {
        state.isLoading = false;
        state.user = action.payload.user || null;
        state.token = action.payload.token || null;
        
        // Check if user is verified
        if (action.payload.user && !action.payload.user.isVerified) {
          state.isAuthenticated = false;
          state.pendingVerification = true;
          state.verificationEmail = action.payload.user.email;
        } else {
          state.isAuthenticated = !!action.payload.user;
          state.pendingVerification = false;
          state.verificationEmail = null;
        }
        
        state.error = null;
      })
      .addCase(login.rejected, (state, action) => {
        state.isLoading = false;
        const error = action.payload as any;
        
        // Handle email verification required error
        if (error?.type === 'EMAIL_NOT_VERIFIED') {
          state.error = error.message;
          state.isAuthenticated = false;
          state.pendingVerification = true;
          state.verificationEmail = error.email;
        } else {
          state.error = typeof error === 'string' ? error : error?.message || 'Login failed';
          state.isAuthenticated = false;
          state.pendingVerification = false;
          state.verificationEmail = null;
        }
      })
      // Signup
      .addCase(signup.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(signup.fulfilled, (state, action) => {
        state.isLoading = false;
        state.user = action.payload.user || null;
        
        // Always store the token - needed for API calls even for unverified users
        state.token = action.payload.token || null;
        
        // Check if user needs verification
        if (action.payload.user && !action.payload.user.isVerified) {
          // For unverified users, store token but mark as not authenticated for UI purposes
          state.isAuthenticated = false;
          state.pendingVerification = true;
          state.verificationEmail = action.payload.user.email;
          console.log('📧 Signup successful but user needs verification, token stored for API calls');
        } else {
          // User is already verified (e.g., Google OAuth)
          state.isAuthenticated = true;
          state.pendingVerification = false;
          state.verificationEmail = null;
          console.log('✅ Signup successful and user verified, fully authenticated');
        }
        
        state.error = null;
      })
      .addCase(signup.rejected, (state, action) => {
        state.isLoading = false;
        const error = action.payload as any;
        
        // Handle structured error objects
        if (error?.type) {
          state.error = error.message || 'Signup failed';
        } else {
          state.error = typeof error === 'string' ? error : error?.message || 'Signup failed';
        }
        
        state.isAuthenticated = false;
        state.pendingVerification = false;
      })
      // Verify
      .addCase(verify.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(verify.fulfilled, (state, action) => {
        state.isLoading = false;
        if (action.payload.user) {
          state.user = action.payload.user;
          state.isAuthenticated = true;
          state.pendingVerification = false;
          state.verificationEmail = null;
          console.log('✅ User verification successful, setting authenticated state');
        }
        // Update token if provided by backend
        if (action.payload.token) {
          state.token = action.payload.token;
          console.log('🔑 Token updated after verification');
        }
        state.error = null;
      })
      .addCase(verify.rejected, (state, action) => {
        state.isLoading = false;
        const error = action.payload as any;
        state.error = typeof error === 'string' ? error : error?.message || 'Verification failed';
      })
      // Resend Verification Code
      .addCase(resendVerificationCode.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(resendVerificationCode.fulfilled, (state) => {
        state.isLoading = false;
        state.error = null;
      })
      .addCase(resendVerificationCode.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      })
      // Reset Password
      .addCase(resetPassword.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(resetPassword.fulfilled, (state) => {
        state.isLoading = false;
        state.error = null;
      })
      .addCase(resetPassword.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      })
      // Reset Password With Token
      .addCase(resetPasswordWithToken.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(resetPasswordWithToken.fulfilled, (state, action) => {
        state.isLoading = false;
        state.error = null;
        
        // If auto-authenticated, update auth state
        if (action.payload.autoAuthenticated && action.payload.user && action.payload.token) {
          state.user = action.payload.user;
          state.token = action.payload.token;
          state.isAuthenticated = true;
          state.pendingVerification = false;
          state.verificationEmail = null;
        }
        // Password reset successful
      })
      .addCase(resetPasswordWithToken.rejected, (state, action) => {
        state.isLoading = false;
        const error = action.payload as any;
        state.error = typeof error === 'string' ? error : error?.message || 'Password reset failed';
      })
      // Change Password
      .addCase(changePassword.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(changePassword.fulfilled, (state, action) => {
        state.isLoading = false;
        state.error = null;
        
        // Handle different password change scenarios
        if (action.payload.requiresReauth) {
          // Password changed successfully but requires re-authentication
          // Auth state is already cleared by the thunk dispatch
        } else {
          // Password changed successfully and session is maintained
          // Update auth state with new token/user data if provided
          if (action.payload.token && action.payload.user) {
            state.token = action.payload.token;
            state.user = action.payload.user;
            state.isAuthenticated = true;
          }
        }
      })
      .addCase(changePassword.rejected, (state, action) => {
        state.isLoading = false;
        const error = action.payload as any;
        // Ensure we only store serializable data
        state.error = typeof error === 'string' ? error : error?.message || 'Password change failed';
      })
      // Load User
      .addCase(loadUser.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(loadUser.fulfilled, (state, action) => {
        state.isLoading = false;
        state.user = action.payload.user;
        state.token = action.payload.token;
        
        // Consider authenticated if we have a token.
        // If a user exists and is explicitly unverified, gate to verification.
        const hasToken = !!action.payload.token;
        const hasUser = !!action.payload.user;
        const isVerified = !!action.payload.user?.isVerified;

        if (hasToken) {
          if (hasUser && !isVerified) {
            state.isAuthenticated = false;
            state.pendingVerification = true;
            state.verificationEmail = action.payload.user?.email || null;
          } else {
            state.isAuthenticated = true;
            state.pendingVerification = false;
            state.verificationEmail = null;
          }
        } else {
          state.isAuthenticated = false;
          state.pendingVerification = false;
          state.verificationEmail = null;
        }
        
        state.error = null;
      })
      .addCase(loadUser.rejected, (state, action) => {
        state.isLoading = false;
        state.isAuthenticated = false;
        state.user = null;
        state.token = null;
        const error = action.payload as any;
        state.error = typeof error === 'string' ? error : error?.message || 'Failed to load user';
      })
      // Update Profile
      .addCase(updateProfile.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(updateProfile.fulfilled, (state, action) => {
        state.isLoading = false;
        if (action.payload.user) {
          state.user = action.payload.user;
        }
        state.error = null;
      })
      .addCase(updateProfile.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      })
      // Logout
      .addCase(logout.fulfilled, (state) => {
        state.user = null;
        state.token = null;
        state.isAuthenticated = false;
        state.error = null;
      })
      // Google Sign In
      .addCase(googleSignIn.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(googleSignIn.fulfilled, (state, action) => {
        state.isLoading = false;
        state.user = action.payload.user || null;
        state.token = action.payload.token || null;
        state.isAuthenticated = !!action.payload.user;
        state.pendingVerification = false; // Google users are auto-verified
        state.verificationEmail = null;
        state.error = null;
      })
      .addCase(googleSignIn.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
        state.isAuthenticated = false;
      })
      // Google Sign Up
      .addCase(googleSignUp.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(googleSignUp.fulfilled, (state, action) => {
        state.isLoading = false;
        state.user = action.payload.user || null;
        state.token = action.payload.token || null;
        state.isAuthenticated = !!action.payload.user;
        state.pendingVerification = false; // Google users are auto-verified
        state.verificationEmail = null;
        state.error = null;
      })
      .addCase(googleSignUp.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
        state.isAuthenticated = false;
      });
  },
});

export const {
  clearError,
  clearAuth,
  setPendingVerification,
  clearPendingVerification,
  setVerificationError,
  setPasswordChangedSuccess,
  setUser,
  setToken,
  setOAuthInProgress,
} = authSlice.actions;
export default authSlice.reducer;
