import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import safeSecureStore from '../utils/safeSecureStore';

// Complete the auth session for web
WebBrowser.maybeCompleteAuthSession();

export interface GoogleAuthResult {
  success: boolean;
  user?: {
    id: string;
    name: string;
    email: string;
    role: 'user' | 'admin';
    isVerified: boolean;
    googleId?: string;
    authProvider?: 'local' | 'google';
    profilePicture?: string;
  };
  token?: string;
  refreshToken?: string;
  message?: string;
}

const FALLBACK_FRONTEND_URL = 'http://localhost:8081';

const resolveBaseUrl = () => {
  const configuredUrl = Constants.expoConfig?.extra?.frontendUrl;
  if (configuredUrl) {
    return configuredUrl;
  }

  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return window.location.origin;
  }

  return FALLBACK_FRONTEND_URL;
};

const getDiscovery = (): AuthSession.DiscoveryDocument => ({
  authorizationEndpoint: `${resolveBaseUrl()}/api/auth/authorize`,
});

class GoogleAuthService {
  private normalizePath(path?: string) {
    if (!path) return undefined;
    return path.startsWith('/') ? path.slice(1) : path;
  }

  private createAuthRequest(returnPath?: string | null) {
    if (typeof window === 'undefined') {
      return null;
    }

    const redirectUri = AuthSession.makeRedirectUri({
      path: this.normalizePath(returnPath || undefined),
    });

    const request = new AuthSession.AuthRequest({
      clientId: 'google',
      scopes: ['openid', 'profile', 'email'],
      redirectUri,
      responseType: AuthSession.ResponseType.Code,
      usePKCE: true,
    });

    if (__DEV__) {
      console.log('==========================================');
      console.log('🔐 Google OAuth (API Routes)');
      console.log('==========================================');
      console.log('Base URL:', resolveBaseUrl());
      console.log('Redirect URI:', redirectUri);
      console.log('Return Path:', returnPath || '[default]');
      console.log('==========================================');
    }

    return request;
  }

  async signInWithGoogle(returnPath?: string): Promise<GoogleAuthResult> {
    return this.performAuth('signin', returnPath);
  }

  async signUpWithGoogle(returnPath?: string): Promise<GoogleAuthResult> {
    return this.performAuth('signup', returnPath);
  }

  private async performAuth(flow: 'signin' | 'signup', returnPath?: string): Promise<GoogleAuthResult> {
    try {
      const authRequest = this.createAuthRequest(returnPath);

      if (!authRequest) {
        console.error('[GoogleAuth] AuthRequest cannot be created in this environment');
        return { success: false, message: 'OAuth not initialized' };
      }

      // Step 1: Prepare the auth request to ensure PKCE values are generated
      await authRequest.makeAuthUrlAsync(getDiscovery());

      // Step 2: Launch the OAuth flow
      const authResult = await authRequest.promptAsync(getDiscovery());

      if (__DEV__) {
        console.log('[GoogleAuth] Auth result:', {
          type: authResult.type,
          hasCode: !!(authResult.type === 'success' && authResult.params?.code),
          hasVerifier: !!authRequest.codeVerifier,
        });
      }

      if (authResult.type !== 'success' || !authResult.params.code) {
        if (authResult.type === 'dismiss') {
          return { success: false, message: 'Google sign-in cancelled' };
        }
        return { success: false, message: 'Google authentication failed' };
      }

      //Step 3: Exchange code for tokens via our token API route
      const tokenResponse = await fetch(`${resolveBaseUrl()}/api/auth/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: authResult.params.code,
          codeVerifier: authRequest.codeVerifier,
          flow,
        }),
      });

      const tokenData = await tokenResponse.json();

      if (!tokenResponse.ok || !tokenData.success) {
        return {
          success: false,
          message: tokenData.error || 'Token exchange failed',
        };
      }

      await this.persistTokens(tokenData.token, tokenData.refreshToken, tokenData.user);

      return {
        success: true,
        user: tokenData.user,
        token: tokenData.token,
        refreshToken: tokenData.refreshToken,
      };
    } catch (error: any) {
      console.error('[GoogleAuth] Error:', error);
      return {
        success: false,
        message: error.message || 'Authentication failed',
      };
    }
  }

  isConfigured(): boolean {
    return typeof window !== 'undefined';
  }

  getRedirectUri(path?: string): string {
    return AuthSession.makeRedirectUri({ path: this.normalizePath(path) });
  }

  private async persistTokens(token?: string | null, refreshToken?: string | null, user?: any) {
    try {
      if (token) {
        await safeSecureStore.setItemAsync('authToken', token);
      }

      if (refreshToken) {
        await safeSecureStore.setItemAsync('refreshToken', refreshToken);
      }

      if (user) {
        await safeSecureStore.setItemAsync('user', JSON.stringify(user));
      }
    } catch (error) {
      console.warn('[GoogleAuth] Failed to persist tokens', error);
    }
  }
}

export default new GoogleAuthService();