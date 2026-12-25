import Constants from 'expo-constants';
import { Platform } from 'react-native';

export interface GoogleAuthConfig {
  clientId: string;
  isConfigured: boolean;
}

/**
 * Google OAuth configuration
 * 
 * To set up Google OAuth:
 * 1. Go to Google Cloud Console (https://console.cloud.google.com/)
 * 2. Create a new project or select an existing one
 * 3. Enable the Google+ API
 * 4. Create OAuth 2.0 credentials
 * 5. Add your app's bundle identifier to authorized redirect URIs
 * 6. Set EXPO_PUBLIC_GOOGLE_CLIENT_ID in your .env file
 */
export const getGoogleAuthConfig = (): GoogleAuthConfig => {
  // Determine platform-specific client ID
  const extra = Constants.expoConfig?.extra || {};
  const platformClientId = Platform.select({
    ios: extra?.googleClientIdIos,
    android: extra?.googleClientIdAndroid,
    default: extra?.googleWebClientId || extra?.googleClientId
  });

  const clientIdFromExtra = platformClientId || extra?.googleClientId || extra?.googleWebClientId;
  const clientIdFromEnv = Platform.select({
    ios: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID_IOS,
    android: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID_ANDROID,
    default: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID
  });

  // Use the first available source
  const clientId = clientIdFromExtra || clientIdFromEnv || '';

  // Debug logging (remove in production)
  if (__DEV__) {
    console.log('Google Auth Config Debug:', {
      clientIdFromExtra: clientIdFromExtra ? `${clientIdFromExtra.substring(0, 10)}...` : 'undefined',
      clientIdFromEnv: clientIdFromEnv ? `${clientIdFromEnv.substring(0, 10)}...` : 'undefined',
      finalClientId: clientId ? `${clientId.substring(0, 10)}...` : 'undefined',
      isConfigured: !!clientId && clientId.length > 0,
    });
  }

  return {
    clientId,
    isConfigured: !!clientId && clientId.length > 0,
  };
};

export const GOOGLE_AUTH_SCOPES = [
  'openid',
  'profile', 
  'email'
];

export const GOOGLE_AUTH_ENDPOINTS = {
  authorization: 'https://accounts.google.com/o/oauth2/v2/auth',
  token: 'https://oauth2.googleapis.com/token',
  userInfo: 'https://www.googleapis.com/oauth2/v2/userinfo',
};

export const GOOGLE_DISCOVERY_URL = 'https://accounts.google.com';