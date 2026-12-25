import React, { useEffect } from 'react';
import { View, Text, ActivityIndicator, Platform } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTheme } from '../../contexts/ThemeContext';
import * as WebBrowser from 'expo-web-browser';

export default function GoogleAuthCallback() {
  const { colors } = useTheme();
  const params = useLocalSearchParams();

  useEffect(() => {
    const handleOAuthCallback = () => {
      // On web platform, check if this is an OAuth callback from Google
      if (Platform.OS === 'web' && (params.code || params.error)) {
        console.log('[GoogleAuthCallback] Handling OAuth callback on web', {
          hasCode: !!params.code,
          hasError: !!params.error,
        });

        // Build the full callback URL with all params
        const callbackUrl = new URL(window.location.href);
        
        // Try to communicate with mobile app via postMessage
        try {
          const message = JSON.stringify({
            type: 'expo-auth-session',
            url: callbackUrl.href,
          });
          
          // Post to opener (Chrome Custom Tab)
          if (window.opener) {
            window.opener.postMessage(message, '*');
          }
          
          // Post to parent (iframe scenario)
          if (window.parent && window.parent !== window) {
            window.parent.postMessage(message, '*');
          }

          // Also try ReactNativeWebView for embedded scenarios
          if ((window as any).ReactNativeWebView) {
            (window as any).ReactNativeWebView.postMessage(message);
          }
        } catch (e) {
          console.error('[GoogleAuthCallback] Error posting message:', e);
        }

        // Try deep link redirect for native apps
        try {
          const deepLinkUrl = `drcar://auth/google${callbackUrl.search}`;
          console.log('[GoogleAuthCallback] Attempting deep link:', deepLinkUrl);
          window.location.replace(deepLinkUrl);
        } catch (e) {
          console.error('[GoogleAuthCallback] Deep link failed:', e);
        }

        // Show message to user
        return;
      }

      // On native or if no OAuth params, complete the web browser session
      if (Platform.OS !== 'web') {
        WebBrowser.maybeCompleteAuthSession();
      }
      
      // Redirect to login after a delay
      const timer = setTimeout(() => {
        router.replace('/(auth)/login');
      }, 3000);

      return () => clearTimeout(timer);
    };

    handleOAuthCallback();
  }, [params]);

  return (
    <View style={{
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: colors.background,
      padding: 20,
    }}>
      <ActivityIndicator size="large" color={colors.primary} />
      <Text style={{
        marginTop: 16,
        fontSize: 16,
        color: colors.text,
        textAlign: 'center',
      }}>
        {Platform.OS === 'web' && (params.code || params.error)
          ? 'Returning to app...\n\nIf the app doesn\'t open automatically, you can close this window.'
          : 'Completing Google authentication...'}
      </Text>
    </View>
  );
}