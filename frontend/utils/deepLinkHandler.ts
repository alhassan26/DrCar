import * as Linking from 'expo-linking';
import { router } from 'expo-router';

export interface DeepLinkParams {
  token?: string;
  action?: string;
}

export class DeepLinkHandler {
  private static instance: DeepLinkHandler;

  public static getInstance(): DeepLinkHandler {
    if (!DeepLinkHandler.instance) {
      DeepLinkHandler.instance = new DeepLinkHandler();
    }
    return DeepLinkHandler.instance;
  }

  /**
   * Initialize deep link handling
   */
  public initialize(): void {
    // Handle initial URL if app was opened via deep link
    this.handleInitialURL();
    
    // Listen for incoming URLs while app is running
    this.addLinkingListener();
  }

  /**
   * Handle the initial URL when app is opened via deep link
   */
  private async handleInitialURL(): Promise<void> {
    try {
      const initialUrl = await Linking.getInitialURL();
      if (initialUrl) {
        this.processURL(initialUrl);
      }
    } catch (error) {
      console.error('Error handling initial URL:', error);
    }
  }

  /**
   * Add listener for incoming URLs while app is running
   */
  private addLinkingListener(): () => void {
    const subscription = Linking.addEventListener('url', (event) => {
      this.processURL(event.url);
    });

    // Return cleanup function
    return () => {
      subscription?.remove();
    };
  }

  /**
   * Process incoming URL and route accordingly
   */
  private processURL(url: string): void {
    try {
      const parsed = Linking.parse(url);

      // In Expo, the path might be in hostname or path depending on URL format
      const routePath = parsed.path || parsed.hostname;
      
      if (!routePath) {
        return;
      }

      // Handle password reset URLs
      if (routePath === 'reset-password' || routePath === '/reset-password' || 
          routePath === '(auth)/reset-password' || routePath === 'auth/reset-password' ||
          routePath === '--/(auth)/reset-password' || routePath.includes('reset-password')) {
        this.handlePasswordReset(parsed.queryParams);
        return;
      }

      // Handle email verification URLs (if needed in the future)
      if (routePath === 'verify-email' || routePath === '/verify-email') {
        this.handleEmailVerification(parsed.queryParams);
        return;
      }
    } catch (error) {
      console.error('Error processing deep link URL:', error);
    }
  }

  /**
   * Handle password reset deep link
   */
  private handlePasswordReset(params: any): void {
    const token = params?.token;
    
    if (!token) {
      // Navigate to forgot password screen if no token
      router.push('/(auth)/forgot');
      return;
    }
    
    // Navigate to reset password screen with token
    router.push({
      pathname: '/(auth)/reset-password',
      params: { token }
    });
  }

  /**
   * Handle email verification deep link (for future use)
   */
  private handleEmailVerification(params: any): void {
    const token = params?.token;
    const email = params?.email;
    
    if (!token || !email) {
      router.push('/(auth)/verify');
      return;
    }
    
    // Navigate to verification screen with pre-filled data
    router.push({
      pathname: '/(auth)/verify',
      params: { token, email }
    });
  }

  /**
   * Generate a password reset URL (for testing or backend use)
   */
  public static generatePasswordResetURL(token: string): string {
    const baseUrl = Linking.createURL('');
    return `${baseUrl}reset-password?token=${encodeURIComponent(token)}`;
  }

  /**
   * Generate an email verification URL (for testing or backend use)
   */
  public static generateEmailVerificationURL(token: string, email: string): string {
    const baseUrl = Linking.createURL('');
    return `${baseUrl}verify-email?token=${encodeURIComponent(token)}&email=${encodeURIComponent(email)}`;
  }
}

export default DeepLinkHandler.getInstance();