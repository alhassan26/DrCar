import axios, { AxiosError, AxiosRequestConfig, AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import { Platform } from 'react-native';
import safeSecureStore from '../utils/safeSecureStore';
import { router } from 'expo-router';
import { getApiBaseUrl, APP_CONFIG } from '../config/appConfig';
import { cacheManager } from './cache';
import { CACHE_KEYS } from '../constants/CacheKeys';
// Note: Do not clear image caches automatically; user controls this from Settings

const API_BASE_URL = getApiBaseUrl();

// Cache-enabled API methods
interface CacheableRequestConfig extends AxiosRequestConfig {
  useCache?: boolean;
  cacheKey?: string;
  cacheTTL?: number;
}

// Error types for centralized error handling
export enum APIErrorType {
  NETWORK_ERROR = 'NETWORK_ERROR',
  TIMEOUT_ERROR = 'TIMEOUT_ERROR',
  AUTHENTICATION_ERROR = 'AUTHENTICATION_ERROR',
  AUTHORIZATION_ERROR = 'AUTHORIZATION_ERROR',
  VALIDATION_ERROR = 'VALIDATION_ERROR',
  SERVER_ERROR = 'SERVER_ERROR',
  NOT_FOUND_ERROR = 'NOT_FOUND_ERROR',
  UNKNOWN_ERROR = 'UNKNOWN_ERROR',
}
 
export interface APIError {
  type: APIErrorType;
  message: string;
  originalError?: any;
  statusCode?: number;
  details?: any;
  preserveForAuthService?: boolean;
}

// Retry configuration
interface RetryConfig {
  maxRetries: number;
  baseDelay: number;
  maxDelay: number;
  retryCondition: (error: AxiosError) => boolean;
}

const DEFAULT_RETRY_CONFIG: RetryConfig = {
  maxRetries: 3,
  baseDelay: 1000, // 1 second
  maxDelay: 10000, // 10 seconds
  retryCondition: (error: AxiosError) => {
    // Retry on network errors, timeouts, and 5xx server errors
    return (
      !error.response ||
      error.code === 'ECONNABORTED' ||
      (error.response.status >= 500 && error.response.status < 600)
    );
  },
};

// Exponential backoff calculation
const calculateDelay = (attempt: number, baseDelay: number, maxDelay: number): number => {
  const delay = baseDelay * Math.pow(2, attempt - 1);
  return Math.min(delay, maxDelay);
};

// Sleep utility for delays
const sleep = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));

// Centralized error handler
export class APIErrorHandler {
  static createError(error: AxiosError): APIError {
    if (!error.response) {
      // Network error or timeout
      if (error.code === 'ECONNABORTED') {
        return {
          type: APIErrorType.TIMEOUT_ERROR,
          message: 'Request timed out. Please check your connection and try again.',
          originalError: error,
        };
      }
      return {
        type: APIErrorType.NETWORK_ERROR,
        message: 'Network error. Please check your internet connection.',
        originalError: error,
      };
    }

    const { status, data } = error.response;
    const statusCode = status;
    const responseData = data as any;

    switch (status) {
      case 400:
        return {
          type: APIErrorType.VALIDATION_ERROR,
          message: responseData?.message || 'Invalid request. Please check your input.',
          statusCode,
          details: responseData?.errors || responseData?.details,
          originalError: error,
        };
      case 401:
        return {
          type: APIErrorType.AUTHENTICATION_ERROR,
          message: responseData?.message || 'Authentication required. Please log in again.',
          statusCode,
          originalError: error,
        };
      case 403:
        // For auth endpoints, preserve the original response for auth service to handle
        if (error.config?.url?.includes('/auth/')) {
          return {
            type: APIErrorType.AUTHORIZATION_ERROR,
            message: responseData?.message || 'Access denied',
            statusCode,
            originalError: error,
            preserveForAuthService: true
          };
        }
        return {
          type: APIErrorType.AUTHORIZATION_ERROR,
          message: 'Access denied. You don\'t have permission to perform this action.',
          statusCode,
          originalError: error,
        };
      case 404:
        return {
          type: APIErrorType.NOT_FOUND_ERROR,
          message: responseData?.message || 'The requested resource was not found.',
          statusCode,
          originalError: error,
        };
      case 422:
        return {
          type: APIErrorType.VALIDATION_ERROR,
          message: responseData?.message || 'Validation failed. Please check your input.',
          statusCode,
          details: responseData?.errors || responseData?.details,
          originalError: error,
        };
      default:
        if (status >= 500) {
          return {
            type: APIErrorType.SERVER_ERROR,
            message: 'Server error. Please try again later.',
            statusCode,
            originalError: error,
          };
        }
        return {
          type: APIErrorType.UNKNOWN_ERROR,
          message: responseData?.message || 'An unexpected error occurred.',
          statusCode,
          originalError: error,
        };
    }
  }

  static getUserFriendlyMessage(error: APIError): string {
    return error.message;
  }

  static logError(error: APIError, context?: string): void {
    const logData = {
      type: error.type,
      message: error.message,
      statusCode: error.statusCode,
      context,
      timestamp: new Date().toISOString(),
      details: error.details,
    };
    
    if (__DEV__) {
      // Reduce console noise for expected auth-related errors
      const isExpectedAuthError = (
        // Login authentication failures
        (error.type === APIErrorType.AUTHENTICATION_ERROR && error.statusCode === 401) ||
        // Auth validation errors (unverified accounts, existing users)
        (error.type === APIErrorType.AUTHORIZATION_ERROR && error.statusCode === 403 && 
         error.originalError?.config?.url?.includes('/auth/')) ||
        (error.type === APIErrorType.VALIDATION_ERROR && error.statusCode === 400 && 
         error.originalError?.config?.url?.includes('/auth/'))
      ) && context === 'API Response Error';
      
      if (!isExpectedAuthError) {
        console.error('API Error:', logData);
        if (error.originalError) {
          console.error('Original Error:', error.originalError);
        }
      } else {
        // Just log a simple message for expected auth responses
        console.log(`Auth response (${error.statusCode}):`, error.message);
      }
    }
    
    // In production, you might want to send this to a logging service
    // Example: LoggingService.logError(logData);
  }
}

// Token refresh state management
let isRefreshing = false;
let failedQueue: Array<{
  resolve: (value?: any) => void;
  reject: (reason?: any) => void;
}> = [];

const processQueue = (error: any, token: string | null = null) => {
  failedQueue.forEach(({ resolve, reject }) => {
    if (error) {
      reject(error);
    } else {
      resolve(token);
    }
  });
  
  failedQueue = [];
};

// Enhanced logout function
const performLogout = async (): Promise<void> => {
  try {
    await safeSecureStore.deleteItemAsync('authToken');
    await safeSecureStore.deleteItemAsync('refreshToken');
    await safeSecureStore.deleteItemAsync('user');
    // Preserve rememberMe and saved credentials to allow convenient re-login after token expiry
    // await SecureStore.deleteItemAsync('rememberMe');

    // Inform Redux to update auth state so _layout routes correctly
    try {
      const { store } = await import('../store');
      const { clearAuth } = await import('../store/slices/authSlice');
      store.dispatch(clearAuth());
    } catch {}

    // Avoid direct navigation here to prevent races with _layout's routing logic
    // _layout listens to auth state and will route to unauthenticated stack automatically
  } catch (error) {
    console.error('Error during logout:', error);
  }
};

// Create axios instance with enhanced configuration
const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: APP_CONFIG.API_TIMEOUT,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Enhanced request interceptor
api.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    try {
      // Add request timestamp for debugging
      (config as any).metadata = { startTime: Date.now() };
      
      // Add auth token if available
      const token = await safeSecureStore.getItemAsync('authToken');
      if (token && config.headers) {
        config.headers.Authorization = `Bearer ${token}`;
      }
      
      // Add request ID for tracking
      if (config.headers) {
        config.headers['X-Request-ID'] = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      }
      
      return config;
    } catch (error) {
      console.error('Request interceptor error:', error);
      return config;
    }
  },
  (error) => {
    const apiError = APIErrorHandler.createError(error);
    APIErrorHandler.logError(apiError, 'Request Interceptor');
    return Promise.reject(apiError);
  }
);

// Enhanced response interceptor with retry logic
api.interceptors.response.use(
  (response: AxiosResponse) => {
    // Only log slow requests in development for performance monitoring
    if (__DEV__ && (response.config as any).metadata?.startTime) {
      const duration = Date.now() - (response.config as any).metadata.startTime;
      if (duration > 2000) { // Only log requests slower than 2 seconds
        console.warn(`⚠️ Slow API Response: ${response.config.method?.toUpperCase()} ${response.config.url} - ${duration}ms`);
      }
    }
    
    return response;
  },
  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & { 
      _retry?: boolean; 
      _retryCount?: number;
      _retryConfig?: RetryConfig;
    };
    
    // Handle token refresh for 401 errors
    // Skip token refresh for login/signup/verify requests as they establish authentication
    const isAuthRequest = originalRequest.url?.includes('/auth/login') || 
                         originalRequest.url?.includes('/auth/signup') ||
                         originalRequest.url?.includes('/auth/verify') ||
                         originalRequest.url?.includes('/auth/refresh');
    
    if (error.response?.status === 401 && !originalRequest._retry && !isAuthRequest) {
      // If user is pending verification, do NOT attempt refresh or logout.
      // Keep the temporary session alive until verification completes.
      let isPendingVerification = false;
      try {
        const storedUser = await safeSecureStore.getItemAsync('user');
        if (storedUser) {
          const parsed = JSON.parse(storedUser || 'null');
          isPendingVerification = !!parsed && parsed.isVerified === false;
        }
      } catch {}

      if (isPendingVerification) {
        // Suppress noisy error logs during pending verification; this 401 is expected
        if (__DEV__) {
          console.log('Auth: skipping token refresh/logout (pending verification). Suppressing 401 error log.');
        }
        const apiError = APIErrorHandler.createError(error);
        // Do not log as error here to avoid console noise on verify screen
        return Promise.reject(apiError);
      }
      // Check if we have an auth token before attempting refresh
      const authToken = await safeSecureStore.getItemAsync('authToken');
      if (!authToken) {
        // No auth token means user is logged out, don't attempt refresh
        const apiError = APIErrorHandler.createError(error);
        return Promise.reject(apiError);
      }

      if (isRefreshing) {
        // If already refreshing, queue this request
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        }).then(token => {
          if (originalRequest.headers) {
            originalRequest.headers.Authorization = `Bearer ${token}`;
          }
          return api(originalRequest);
        }).catch(err => {
          return Promise.reject(err);
        });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const refreshToken = await safeSecureStore.getItemAsync('refreshToken');
        if (!refreshToken) {
          throw new Error('No refresh token available');
        }

        const response = await axios.post(`${API_BASE_URL}/auth/refresh`, {
          refreshToken
        });

        const { token: newToken, refreshToken: newRefreshToken } = response.data as any;
        await safeSecureStore.setItemAsync('authToken', newToken);
        if (newRefreshToken) {
          await safeSecureStore.setItemAsync('refreshToken', newRefreshToken);
        }

        processQueue(null, newToken);
        
        // Retry original request with new token
        if (originalRequest.headers) {
          originalRequest.headers.Authorization = `Bearer ${newToken}`;
        }
        
        return api(originalRequest);
      } catch (refreshError: any) {
        processQueue(refreshError, null);
        
        // Determine if this is a network/timeout/server error vs. an auth error
        const axiosErr = refreshError as import('axios').AxiosError;
        const status = axiosErr?.response?.status;
        const isNetworkOrTimeout = !axiosErr?.response || axiosErr?.code === 'ECONNABORTED';
        const isServerError = typeof status === 'number' && status >= 500;

        // Do NOT force logout on network/timeouts/5xx. Let the app keep the session and recover later.
        if (isNetworkOrTimeout || isServerError) {
          const apiError = APIErrorHandler.createError(axiosErr);
          APIErrorHandler.logError(apiError, 'Token Refresh Deferred');
          return Promise.reject(apiError);
        }

        // Only logout if refresh explicitly fails with 401/403 (invalid/expired refresh token)
        const shouldLogout = status === 401 || status === 403;
        if (shouldLogout) {
          // Avoid logging out users who are pending verification
          try {
            const storedUser = await safeSecureStore.getItemAsync('user');
            const parsed = storedUser ? JSON.parse(storedUser) : null;
            const isPendingVerification = parsed && parsed.isVerified === false;
            if (!isPendingVerification) {
              await performLogout();
            }
          } catch {
            // Fallback to logout if parsing fails
            await performLogout();
          }
        }

        const apiError = APIErrorHandler.createError(axiosErr || error);
        APIErrorHandler.logError(apiError, 'Token Refresh Failed');
        return Promise.reject(apiError);
      } finally {
        isRefreshing = false;
      }
    }

    // Implement retry logic for retryable errors
    const retryConfig = originalRequest._retryConfig || DEFAULT_RETRY_CONFIG;
    const retryCount = originalRequest._retryCount || 0;

    if (
      retryCount < retryConfig.maxRetries &&
      retryConfig.retryCondition(error) &&
      !originalRequest._retry && // Don't retry auth errors
      !isAuthRequest // Don't retry auth requests at all for faster response
    ) {
      originalRequest._retryCount = retryCount + 1;
      
      const delay = calculateDelay(retryCount + 1, retryConfig.baseDelay, retryConfig.maxDelay);
      
      if (__DEV__) {
        console.log(`Retrying request (attempt ${retryCount + 1}/${retryConfig.maxRetries}) after ${delay}ms delay`);
      }
      
      await sleep(delay);
      return api(originalRequest);
    }

    // Create and log API error
    const apiError = APIErrorHandler.createError(error);
    APIErrorHandler.logError(apiError, 'API Response Error');
    
    // Create a serializable version for Redux (remove non-serializable originalError)
    const serializableError = {
      type: apiError.type,
      message: apiError.message,
      statusCode: apiError.statusCode,
      details: apiError.details,
      preserveForAuthService: apiError.preserveForAuthService
    };
    
    return Promise.reject(serializableError);
  }
);

// Enhanced API wrapper with retry configuration
export const apiWithRetry = (retryConfig?: Partial<RetryConfig>) => {
  const instance = axios.create(api.defaults);
  
  // Copy interceptors
  instance.interceptors.request = api.interceptors.request;
  instance.interceptors.response = api.interceptors.response;
  
  // Override retry config for this instance
  instance.interceptors.request.use((config: any) => {
    config._retryConfig = { ...DEFAULT_RETRY_CONFIG, ...retryConfig };
    return config;
  });
  
  return instance;
};

// Utility functions for common API operations
export const apiUtils = {
  // Check if error is retryable
  isRetryableError: (error: APIError): boolean => {
    return [
      APIErrorType.NETWORK_ERROR,
      APIErrorType.TIMEOUT_ERROR,
      APIErrorType.SERVER_ERROR,
    ].includes(error.type);
  },
  
  // Check if error requires authentication
  requiresAuth: (error: APIError): boolean => {
    return error.type === APIErrorType.AUTHENTICATION_ERROR;
  },
  
  // Check if error is due to insufficient permissions
  isAuthorizationError: (error: APIError): boolean => {
    return error.type === APIErrorType.AUTHORIZATION_ERROR;
  },
  
  // Extract validation errors
  getValidationErrors: (error: APIError): Record<string, string[]> | null => {
    if (error.type === APIErrorType.VALIDATION_ERROR && error.details) {
      return error.details;
    }
    return null;
  },
};

// Cache-enabled API methods
export const apiWithCache = {
  // GET request with caching
  async get<T = any>(url: string, config?: CacheableRequestConfig): Promise<AxiosResponse<T>> {
    // Generate cache key
    const cacheKey = config?.cacheKey || 
      CACHE_KEYS.API.RESPONSE(url, JSON.stringify(config?.params || {}));
    
    
    // Try to get from cache first
    if (config?.useCache !== false) {
      try {
        const cachedData = await cacheManager.get<T>(cacheKey);
        if (cachedData) {
          // Return cached data in axios response format
          return {
            data: cachedData,
            status: 200,
            statusText: 'OK (cached)',
            headers: {},
            config: config as InternalAxiosRequestConfig,
          } as AxiosResponse<T>;
        }
      } catch (cacheError) {
        // Continue to API call
      }
    }

    // Make actual API call
    const response = await api.get<T>(url, config);
    
    // Cache successful responses
    if (config?.useCache !== false && response.status >= 200 && response.status < 300) {
      try {
        await cacheManager.set(cacheKey, response.data, {
          ttl: config?.cacheTTL,
        });
      } catch (cacheError) {
        // Continue if cache fails
      }
    }
    
    return response;
  },

  // POST request with cache invalidation
  async post<T = any>(url: string, data?: any, config?: CacheableRequestConfig): Promise<AxiosResponse<T>> {
    const response = await api.post<T>(url, data, config);
    
    // Invalidate related cache entries after successful POST
    if (response.status >= 200 && response.status < 300) {
      await this.invalidateRelatedCache(url, 'POST');
    }
    
    return response;
  },

  // PUT request with cache invalidation
  async put<T = any>(url: string, data?: any, config?: CacheableRequestConfig): Promise<AxiosResponse<T>> {
    const response = await api.put<T>(url, data, config);
    
    // Invalidate related cache entries after successful PUT
    if (response.status >= 200 && response.status < 300) {
      await this.invalidateRelatedCache(url, 'PUT');
    }
    
    return response;
  },

  // DELETE request with cache invalidation
  async delete<T = any>(url: string, config?: CacheableRequestConfig): Promise<AxiosResponse<T>> {
    const response = await api.delete<T>(url, config);
    
    // Invalidate related cache entries after successful DELETE
    if (response.status >= 200 && response.status < 300) {
      await this.invalidateRelatedCache(url, 'DELETE');
    }
    
    return response;
  },

  // Cache management methods - aggressive invalidation for consistency
  async invalidateRelatedCache(url: string, method: string): Promise<void> {
    try {
      // Aggressively invalidate all related caches on mutations
      if (url.includes('/cars')) {
        // Invalidate only related API caches; keep image caches to avoid reload storms
        await cacheManager.invalidate({ pattern: 'api_response_cars*' });
        console.log('🧹 Invalidated car-related API caches (images preserved)');
      }
      
      if (url.includes('/brands')) {
        await cacheManager.invalidate({ pattern: 'api_response_brands*' });
        console.log('🧹 Invalidated brand-related API caches');
      }
      
      if (url.includes('/categories')) {
        await cacheManager.invalidate({ pattern: 'api_response_categories*' });
        console.log('🧹 Invalidated category-related API caches');
      }
      
      if (url.includes('/notifications')) {
        await cacheManager.invalidate({ pattern: 'api_response_notifications*' });
      }
    } catch (error) {
      if (__DEV__) {
        console.warn('Cache invalidation failed:', error);
      }
    }
  },

  // Clear all cache
  async clearCache(): Promise<void> {
    await cacheManager.clear();
  },

  // Get cache statistics
  async getCacheStats() {
    return await cacheManager.getStats();
  },
};

export default api;
