import Constants from 'expo-constants';

// App configuration constants
export const APP_CONFIG = {
  // Dealership contact information (real values come from .env, ignored by Git)
  DEALERSHIP_PHONE: (Constants.expoConfig?.extra as any)?.dealershipPhone || '+1-555-0100',
  DEALERSHIP_EMAIL: (Constants.expoConfig?.extra as any)?.dealershipEmail || 'info@example.com',
  DEALERSHIP_NAME: 'Premium Auto Dealership',
  DEALERSHIP_ADDRESS: '123 Auto Street, Car City, CC 12345',
  
  // App settings
  DEFAULT_CURRENCY: 'USD',
  ITEMS_PER_PAGE: 10,
  MAX_UPLOAD_SIZE: 10 * 1024 * 1024, // 10MB
  
  // API configuration
  API_TIMEOUT: 180000, // 3 minutes for large file uploads
  API_RETRY_ATTEMPTS: 3,
  API_RETRY_BASE_DELAY: 1000, // 1 second
  API_RETRY_MAX_DELAY: 10000, // 10 seconds
  
  // Image settings
  DEFAULT_CAR_IMAGE: 'https://via.placeholder.com/400x300/2A2A3E/FFFFFF?text=Car+Image',
  DEFAULT_PROFILE_IMAGE: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100&h=100&fit=crop&crop=face',
  
  // Theme settings
  DEFAULT_THEME: 'dark' as const,
  DEFAULT_LANGUAGE: 'en' as const,
};

// Environment-specific configurations
export const getApiBaseUrl = () => {
  // Prefer runtime config from Expo extra (set in app.config.js)
  const extra = (Constants?.expoConfig?.extra || {}) as any;
  const fromExtra = extra.apiBaseUrl as string | undefined;
  if (fromExtra && typeof fromExtra === 'string') return fromExtra;

  // Fallback to build-time public env (EXPO_PUBLIC_* are embedded at build time)
  const fromEnv = (typeof process !== 'undefined' && (process as any).env?.EXPO_PUBLIC_API_BASE_URL)
    ? (process as any).env.EXPO_PUBLIC_API_BASE_URL as string
    : undefined;
  if (fromEnv) return fromEnv;

  // Local development default (set EXPO_PUBLIC_API_BASE_URL for devices/production)
  return 'http://localhost:5000/api';
};

export const getImageUploadUrl = () => {
  return `${getApiBaseUrl()}/upload`;
};

export const getEnvironment = () => {
  const extra = (Constants?.expoConfig?.extra || {}) as any;
  return extra.environment || (__DEV__ ? 'development' : 'production');
};
