import api from './api';
import safeSecureStore from '../utils/safeSecureStore';

const SecureStore = safeSecureStore;

export interface User {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
  isVerified: boolean;
  googleId?: string;
  authProvider?: 'local' | 'google';
  profilePicture?: string;
}
 
export interface AuthResponse {
  success: boolean;
  message: string;
  token?: string;
  user?: User;
  requiresReauth?: boolean;
  autoAuthenticated?: boolean;
}

export interface LoginData {
  email: string;
  password: string;
}

export interface SignupData {
  name: string;
  email: string;
  password: string;
}

class AuthService {
  async login(data: LoginData, rememberMe: boolean = true): Promise<AuthResponse> {
    try {
      const response = await api.post('/auth/login', data);
      const { token, refreshToken, user } = response.data;
      
      if (token && user) {
        await SecureStore.setItemAsync('authToken', token);
        await SecureStore.setItemAsync('user', JSON.stringify(user));
        if (refreshToken) {
          await SecureStore.setItemAsync('refreshToken', refreshToken);
        }
        try { await SecureStore.deleteItemAsync('suppressAutoLoginUntilLogin'); } catch {}
        try { await SecureStore.deleteItemAsync('suppressAutoLoginOnce'); } catch {}
        
        if (rememberMe) {
          // Store credentials for prefilling
          await SecureStore.setItemAsync('savedEmail', data.email);
          await SecureStore.setItemAsync('savedPassword', data.password);
          await SecureStore.setItemAsync('rememberMe', 'true');
        } else {
          // Clear saved credentials but keep session
          await SecureStore.deleteItemAsync('savedEmail');
          await SecureStore.deleteItemAsync('savedPassword');
          await SecureStore.setItemAsync('rememberMe', 'false');
        }
      }
      
      return response.data;
    } catch (error: any) {
      // Preserve the structured error from API service if available
      if (error?.type) {
        throw error;
      }
      
      const statusCode = error?.response?.status;
      const responseData = error?.response?.data;
      
      // Handle email verification required (403 errors)
      if (statusCode === 403) {
        // Check if it's specifically about verification
        if (responseData?.requiresVerification) {
          throw {
            type: 'EMAIL_NOT_VERIFIED',
            message: responseData.message || 'Please verify your email before logging in',
            statusCode: 403,
            requiresVerification: true,
            email: responseData.email || data.email
          };
        }
        
        // Handle general 403 errors that might be about unverified accounts
        const message = responseData?.message || '';
        if (message.toLowerCase().includes('verify') || 
            message.toLowerCase().includes('verification') ||
            message.toLowerCase().includes('not verified')) {
          throw {
            type: 'EMAIL_NOT_VERIFIED',
            message: 'Please verify your email address to continue',
            statusCode: 403,
            requiresVerification: true,
            email: data.email
          };
        }
        
        // Generic 403 error
        throw {
          type: 'AUTHORIZATION_ERROR',
          message: responseData?.message || 'Access denied',
          statusCode: 403
        };
      }
      
      // Handle other authentication errors
      if (statusCode === 401) {
        throw {
          type: 'AUTHENTICATION_ERROR',
          message: responseData?.message || 'Invalid email or password',
          statusCode: 401
        };
      }
      
      throw new Error(responseData?.message || 'Login failed');
    }
  }

  async signup(data: SignupData, rememberMe: boolean = true): Promise<AuthResponse> {
    try {
      const response = await api.post('/auth/signup', data);
      const { token, refreshToken, user } = response.data;
      
      if (token && user) {
        // Always store auth token and user for current session
        await SecureStore.setItemAsync('authToken', token);
        await SecureStore.setItemAsync('user', JSON.stringify(user));
        if (refreshToken) {
          await SecureStore.setItemAsync('refreshToken', refreshToken);
        }
        try { await SecureStore.deleteItemAsync('suppressAutoLoginUntilLogin'); } catch {}
        try { await SecureStore.deleteItemAsync('suppressAutoLoginOnce'); } catch {}
        
        if (rememberMe) {
          // Store credentials for auto-login
          await SecureStore.setItemAsync('savedEmail', data.email);
          await SecureStore.setItemAsync('savedPassword', data.password);
          await SecureStore.setItemAsync('rememberMe', 'true');
        } else {
          // Clear saved credentials but keep session
          await SecureStore.deleteItemAsync('savedEmail');
          await SecureStore.deleteItemAsync('savedPassword');
          await SecureStore.setItemAsync('rememberMe', 'false');
        }
      }
      
      return response.data;
    } catch (error: any) {
      // Handle structured API errors, but check if auth service should handle them
      if (error?.type && error?.preserveForAuthService) {
        // This is a 403 from API service, we should handle it here
        const statusCode = error.statusCode;
        const message = error.message;
        
        if (statusCode === 403) {
          // Check if it's about email already being registered and verified
          if (message.toLowerCase().includes('already') && 
              message.toLowerCase().includes('verified')) {
            throw {
              type: 'EMAIL_EXISTS_VERIFIED',
              message: 'This email is already registered and verified. Please login instead.',
              statusCode: 403,
              requiresLogin: true
            };
          }
          
          // Check if it's about needing verification
          if (message.toLowerCase().includes('verify') || 
              message.toLowerCase().includes('verification')) {
            throw {
              type: 'EMAIL_NOT_VERIFIED',
              message: 'Please verify your email address to continue',
              statusCode: 403,
              requiresVerification: true
            };
          }
        }
      }
      
      // Preserve other structured errors from API service  
      if (error?.type && !error?.preserveForAuthService) {
        throw error;
      }
      
      const statusCode = error?.response?.status;
      const responseData = error?.response?.data;
      
      // Handle email already exists (400 status code)
      if (statusCode === 400) {
        const message = responseData?.message || '';
        if (message.toLowerCase().includes('already') && 
            message.toLowerCase().includes('exist')) {
          throw {
            type: 'EMAIL_EXISTS',
            message: 'This email is already registered. Please try signing in instead.',
            statusCode: 400
          };
        }
        
        throw {
          type: 'VALIDATION_ERROR',
          message: responseData?.message || 'Invalid input. Please check your details.',
          statusCode: 400
        };
      }
      
      // Handle other validation errors
      if (statusCode === 422) {
        throw {
          type: 'VALIDATION_ERROR',
          message: responseData?.message || 'Validation failed. Please check your input.',
          statusCode: 422
        };
      }
      
      throw new Error(responseData?.message || 'Signup failed');
    }
  }

  async verify(email: string, verificationCode: string): Promise<AuthResponse> {
    try {
      const startTime = Date.now();
      
      const response = await api.post('/auth/verify-email', { 
        email, 
        verificationCode 
      });
      
      const duration = Date.now() - startTime;
      
      const { user, token } = response.data;
      
      // Update stored user and token if provided
      if (user) {
        await SecureStore.setItemAsync('user', JSON.stringify(user));
      }
      
      // Some backends might provide a new token after verification
      if (token) {
        await SecureStore.setItemAsync('authToken', token);
      }
      
      return response.data;
    } catch (error: any) {
      console.log('❌ Verification API failed:', error.response?.status, error.response?.data);
      
      // Handle structured API errors
      if (error?.type) {
        throw error;
      }
      
      const statusCode = error?.response?.status;
      const responseData = error?.response?.data;
      
      // Handle specific verification errors
      if (statusCode === 403) {
        throw {
          type: 'AUTHORIZATION_ERROR',
          message: responseData?.message || 'Invalid or expired verification code. Please try again.',
          statusCode: 403
        };
      }
      
      if (statusCode === 400 || statusCode === 422) {
        throw {
          type: 'VALIDATION_ERROR',
          message: responseData?.message || 'Invalid verification code format.',
          statusCode: statusCode
        };
      }
      
      throw new Error(responseData?.message || 'Verification failed');
    }
  }

  async resendVerificationCode(email: string): Promise<AuthResponse> {
    try {
      const response = await api.post('/auth/resend-verification', { email });
      return response.data;
    } catch (error: any) {
      throw new Error(error.response?.data?.message || 'Failed to resend verification code');
    }
  }

  async resetPassword(email: string): Promise<AuthResponse> {
    try {
      const response = await api.post('/auth/forgot-password', { email });
      return response.data;
    } catch (error: any) {
      throw new Error(error.response?.data?.message || 'Password reset failed');
    }
  }

  async changePassword(data: { newPassword: string; confirmPassword: string }): Promise<AuthResponse> {
    try {
      const response = await api.post('/auth/change-password', data);
      
      // Check if backend provides a new token (indicating session preservation)
      if (response.data.token && response.data.user) {
        // Backend provided new token, update stored credentials to maintain session
        await SecureStore.setItemAsync('authToken', response.data.token);
        await SecureStore.setItemAsync('user', JSON.stringify(response.data.user));
        
        return {
          ...response.data,
          requiresReauth: false // Session maintained
        };
      } else {
        // No new token provided, clear auth tokens (security feature)
        await this.clearAuthTokens();
        
        return {
          ...response.data,
          requiresReauth: true // Indicate that user needs to login again
        };
      }
    } catch (error: any) {
      // Handle structured API errors
      if (error?.type) {
        throw error;
      }
      
      const statusCode = error?.response?.status;
      const responseData = error?.response?.data;
      
      // Handle authentication errors (expired token, etc.)
      if (statusCode === 401) {
        // For 401 errors during password change, it might be due to token invalidation
        // which is actually a successful password change in some backends
        if (responseData?.message && 
            (responseData.message.includes('password') && responseData.message.includes('changed') ||
             responseData.message.includes('success'))) {
          
          // Check if new token provided even in error response
          if (responseData.token && responseData.user) {
            // Update credentials to maintain session
            await SecureStore.setItemAsync('authToken', responseData.token);
            await SecureStore.setItemAsync('user', JSON.stringify(responseData.user));
            
            return {
              success: true,
              message: responseData.message || 'Password changed successfully',
              token: responseData.token,
              user: responseData.user,
              requiresReauth: false
            };
          } else {
            // Clear tokens and indicate successful password change
            await this.clearAuthTokens();
            
            return {
              success: true,
              message: responseData.message || 'Password changed successfully',
              requiresReauth: true
            };
          }
        }
        
        throw {
          type: 'AUTHENTICATION_ERROR',
          message: responseData?.message || 'Session expired. Please login again.',
          statusCode: 401
        };
      }
      
      // Handle validation errors
      if (statusCode === 400 || statusCode === 422) {
        throw {
          type: 'VALIDATION_ERROR',
          message: responseData?.message || 'Invalid password format. Please check your input.',
          statusCode: statusCode
        };
      }
      
      throw new Error(responseData?.message || 'Password change failed');
    }
  }

  async setToken(token: string): Promise<void> {
    await SecureStore.setItemAsync('authToken', token);
  }

  async clearAuthTokens(): Promise<void> {
    await SecureStore.deleteItemAsync('authToken');
    await SecureStore.deleteItemAsync('user');
  }

  async resetPasswordWithToken(token: string, newPassword: string): Promise<AuthResponse> {
    try {
      // Use a shorter timeout for this endpoint to avoid long waits on cold starts
      const response = await api.post('/auth/reset-password', { 
        token, 
        newPassword 
      }, { timeout: 20000 });
      
      const { token: authToken, user } = response.data;
      
      // If backend provides token after successful reset, auto-authenticate
      if (authToken && user) {
        await SecureStore.setItemAsync('authToken', authToken);
        await SecureStore.setItemAsync('user', JSON.stringify(user));
        
        return {
          ...response.data,
          autoAuthenticated: true
        };
      }
      
      return response.data;
    } catch (error: any) {
      // Handle structured API errors
      if (error?.type) {
        throw error;
      }
      
      const statusCode = error?.response?.status;
      const responseData = error?.response?.data;
      
      // Handle authentication errors (invalid/expired token)
      if (statusCode === 401) {
        throw {
          type: 'AUTHENTICATION_ERROR',
          message: responseData?.message || 'Invalid or expired reset token. Please request a new password reset.',
          statusCode: 401
        };
      }
      
      // Handle validation errors
      if (statusCode === 400 || statusCode === 422) {
        throw {
          type: 'VALIDATION_ERROR',
          message: responseData?.message || 'Invalid password format. Please check your input.',
          statusCode: statusCode
        };
      }
      
      throw new Error(responseData?.message || 'Password reset failed');
    }
  }

  async logout(): Promise<void> {
    try {
      // Attempt server-side logout to revoke refresh token and blacklist access token
      const refreshToken = await SecureStore.getItemAsync('refreshToken');
      if (refreshToken) {
        await api.post('/auth/logout', { refreshToken });
      } else {
        // Ensure we do not revoke all devices accidentally; just blacklist current access token
        await api.post('/auth/logout', { allDevices: false });
      }
    } catch (e) {
      // Continue with local cleanup even if server call fails
    } finally {
      await SecureStore.deleteItemAsync('authToken');
      await SecureStore.deleteItemAsync('refreshToken');
      await SecureStore.deleteItemAsync('user');
      // Suppress auto-login fallback once after explicit logout
      try { await SecureStore.setItemAsync('suppressAutoLoginOnce', 'true'); } catch {}
      // Also remove stored push token for privacy; it will be re-registered on next login
      try { await SecureStore.deleteItemAsync('expo_push_token'); } catch {}
      // Intentionally keep saved credentials and rememberMe flag to allow convenient re-login
    }
  }

  async getCurrentUser(): Promise<User | null> {
    try {
      const userString = await SecureStore.getItemAsync('user');
      return userString ? JSON.parse(userString) : null;
    } catch {
      return null;
    }
  }

  async getToken(): Promise<string | null> {
    try {
      return await SecureStore.getItemAsync('authToken');
    } catch {
      return null;
    }
  }

  async updateProfile(profileData: { name: string; email: string }): Promise<AuthResponse> {
    try {
      const response = await api.put('/auth/profile', profileData);
      const { user } = response.data;
      
      if (user) {
        await SecureStore.setItemAsync('user', JSON.stringify(user));
      }
      
      return response.data;
    } catch (error: any) {
      throw new Error(error.response?.data?.message || 'Profile update failed');
    }
  }

  async shouldRememberMe(): Promise<boolean> {
    try {
      const rememberMe = await SecureStore.getItemAsync('rememberMe');
      return rememberMe === 'true';
    } catch {
      return false;
    }
  }

  async getSavedCredentials(): Promise<{ email: string; password: string } | null> {
    try {
      const rememberMe = await this.shouldRememberMe();
      if (!rememberMe) return null;
      
      const email = await SecureStore.getItemAsync('savedEmail');
      const password = await SecureStore.getItemAsync('savedPassword');
      
      if (email && password) {
        return { email, password };
      }
      return null;
    } catch {
      return null;
    }
  }

  async clearSavedCredentials(): Promise<void> {
    await SecureStore.deleteItemAsync('savedEmail');
    await SecureStore.deleteItemAsync('savedPassword');
    await SecureStore.setItemAsync('rememberMe', 'false');
  }

  async googleSignIn(googleData: {
    googleId: string;
    email: string;
    name: string;
    picture?: string;
  }): Promise<AuthResponse> {
    try {
      const response = await api.post('/auth/google/signin', googleData);
      const { token, refreshToken, user } = response.data;
      
      if (token && user) {
        await SecureStore.setItemAsync('authToken', token);
        await SecureStore.setItemAsync('user', JSON.stringify(user));
        if (refreshToken) {
          await SecureStore.setItemAsync('refreshToken', refreshToken);
        }
      }
      
      return response.data;
    } catch (error: any) {
      const message = error?.message || error?.response?.data?.message;
      throw new Error(message || 'Google sign-in failed');
    }
  }

  async googleSignUp(googleData: {
    googleId: string;
    email: string;
    name: string;
    picture?: string;
  }): Promise<AuthResponse> {
    try {
      const response = await api.post('/auth/google/signup', googleData);
      const { token, refreshToken, user } = response.data;
      
      if (token && user) {
        await SecureStore.setItemAsync('authToken', token);
        await SecureStore.setItemAsync('user', JSON.stringify(user));
        if (refreshToken) {
          await SecureStore.setItemAsync('refreshToken', refreshToken);
        }
      }
      
      return response.data;
    } catch (error: any) {
      const message = error?.message || error?.response?.data?.message;
      throw new Error(message || 'Google sign-up failed');
    }
  }

  async googleSignInWithCode(data: { code: string; codeVerifier?: string; redirectUri?: string }): Promise<AuthResponse> {
    try {
      const response = await api.post('/auth/google/signin-code', data);
      const { token, refreshToken, user } = response.data;

      if (token && user) {
        await SecureStore.setItemAsync('authToken', token);
        await SecureStore.setItemAsync('user', JSON.stringify(user));
        if (refreshToken) {
          await SecureStore.setItemAsync('refreshToken', refreshToken);
        }
      }

      return response.data;
    } catch (error: any) {
      const message = error?.message || error?.response?.data?.message;
      throw new Error(message || 'Google code sign-in failed');
    }
  }

  async googleSignUpWithCode(data: { code: string; codeVerifier?: string; redirectUri?: string }): Promise<AuthResponse> {
    try {
      const response = await api.post('/auth/google/signup-code', data);
      const { token, refreshToken, user } = response.data;

      if (token && user) {
        await SecureStore.setItemAsync('authToken', token);
        await SecureStore.setItemAsync('user', JSON.stringify(user));
        if (refreshToken) {
          await SecureStore.setItemAsync('refreshToken', refreshToken);
        }
      }

      return response.data;
    } catch (error: any) {
      const message = error?.message || error?.response?.data?.message;
      throw new Error(message || 'Google code sign-up failed');
    }
  }
}

export default new AuthService();
