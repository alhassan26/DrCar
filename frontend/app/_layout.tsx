import React, { useEffect, useCallback } from 'react';
import axios from 'axios';
import safeSecureStore from '../utils/safeSecureStore';
import { useFonts } from 'expo-font';
import { Stack, useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { AppState, AppStateStatus } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Provider, useDispatch, useSelector } from 'react-redux';
import { QueryClientProvider } from '@tanstack/react-query';
import { store, RootState, AppDispatch } from '../store';
import type { NativeStackNavigationOptions } from '@react-navigation/native-stack';
import { ThemeProvider, useTheme } from '../contexts/ThemeContext';
import { LanguageProvider, useLanguage } from '../contexts/LanguageContext';
import { InteractionLockProvider } from '../contexts/InteractionLockContext';
import { loadUser, login } from '../store/slices/authSlice';
import authService from '../services/authService';
import { fetchCars, fetchFeaturedCars } from '../store/slices/carSlice';
import { fetchBrands } from '../store/slices/brandSlice';
import { fetchCategories } from '../store/slices/categorySlice';
import NotificationManager from '../components/NotificationManager';
import deepLinkHandler from '../utils/deepLinkHandler';
import ThemeLoadingScreen from '../components/ThemeLoadingScreen';
import { queryClient, hydrateQueryCache } from '../lib/queryClient';
import { getApiBaseUrl } from '../config/appConfig';
import { cacheManager } from '../services/cache';
import { initializeImageCache } from '../utils/imageCache';
import { checkNetworkConnectivity } from '../utils/offlineUtils';
import 'react-native-reanimated';
import { enableScreens, enableFreeze } from 'react-native-screens';
import { AlertProvider } from '../components/AlertProvider';


const SecureStore = safeSecureStore;

// Enable native screen optimizations globally
enableScreens(true);
enableFreeze(true);

// Keep the splash screen visible while we load resources (fonts, caches)
try { SplashScreen.preventAutoHideAsync(); } catch {}

function RootLayoutNav() {
  const dispatch = useDispatch<AppDispatch>();
  const { isAuthenticated, isLoading, pendingVerification, isOAuthInProgress } = useSelector((state: RootState) => state.auth);
  const { colors, isDark, isLoading: themeLoading } = useTheme();
  const { isRTL } = useLanguage();
  const [hasInitialized, setHasInitialized] = React.useState(false);
  const [isInitialLoading, setIsInitialLoading] = React.useState(true);
  const router = useRouter();
  const hasStayedOnWelcomeRef = React.useRef(false);
  const prevAuthStateRef = React.useRef<boolean | null>(null);
  const lastForegroundSyncRef = React.useRef(0);
  const prevOAuthInProgressRef = React.useRef(false);

  useEffect(() => {
    // Initialize cache manager, image cache, and query cache on startup
    const initializeCache = async () => {
      try {
        await cacheManager.initialize();
        if (__DEV__) {
          console.log('Smart cache system initialized successfully');
        }
      } catch (error) {
        console.warn('Failed to initialize smart cache system:', error);
      }
    };

    const initializeImageCacheSystem = async () => {
      try {
        await initializeImageCache();
      } catch (error) {
        console.warn('Failed to initialize smart image cache system:', error);
      }
    };

    Promise.all([
      initializeCache(),
      initializeImageCacheSystem(),
      hydrateQueryCache().catch(error => 
        console.warn('Failed to hydrate query cache on startup:', error)
      )
    ]);
  }, []);

  useEffect(() => {
    // Only load user and language once on app startup
    if (!hasInitialized) {
      const initializeAuth = async () => {
        try {
          if (__DEV__) console.log('[Auth:init] starting initializeAuth');
          const isOnline = await checkNetworkConnectivity().catch(() => false);
          // Attempt to load user from stored credentials
          const r1: any = await dispatch(loadUser());
          if (__DEV__) console.log('[Auth:init] loadUser#1 result', r1?.type, {
            hasUser: !!r1?.payload?.user,
            hasToken: !!r1?.payload?.token,
            verified: r1?.payload?.user?.isVerified
          });

          // Attempt silent refresh whenever a refreshToken exists (more robust across restarts)
          const [accessToken, refreshToken] = await Promise.all([
            SecureStore.getItemAsync('authToken'),
            SecureStore.getItemAsync('refreshToken'),
          ]);
          if (__DEV__) console.log('[Auth:init] tokens from storage', { accessToken: !!accessToken, refreshToken: !!refreshToken });

          if (refreshToken && isOnline) {
            const API_BASE_URL = getApiBaseUrl();
            const tryRefresh = async () => {
              const resp = await axios.post(`${API_BASE_URL}/auth/refresh`, { refreshToken }, { timeout: 15000 });
              const { token: newToken, refreshToken: newRefreshToken } = resp.data || {};
              if (newToken) await SecureStore.setItemAsync('authToken', newToken);
              if (newRefreshToken) await SecureStore.setItemAsync('refreshToken', newRefreshToken);
              // Fetch user profile to persist user for loadUser()
              try {
                const profileResp = await axios.get(`${API_BASE_URL}/auth/profile`, {
                  headers: { Authorization: `Bearer ${newToken}` },
                  timeout: 12000,
                });
                if (profileResp?.data?.user) {
                  await SecureStore.setItemAsync('user', JSON.stringify(profileResp.data.user));
                  if (__DEV__) console.log('[Auth:init] profile persisted after refresh', {
                    hasUser: true,
                    verified: profileResp?.data?.user?.isVerified
                  });
                }
              } catch {}
              const r2: any = await dispatch(loadUser());
              if (__DEV__) console.log('[Auth:init] loadUser#2 after refresh', r2?.type, {
                hasUser: !!r2?.payload?.user,
                hasToken: !!r2?.payload?.token,
                verified: r2?.payload?.user?.isVerified
              });
            };

            try {
              await tryRefresh();
            } catch (e: any) {
              // Retry once on network/timeout/server errors to handle cold starts
              const isNetwork = !e?.response;
              const isTimeout = e?.code === 'ECONNABORTED';
              const status = e?.response?.status;
              const isServer = typeof status === 'number' && status >= 500;
              if (__DEV__) console.log('[Auth:init] refresh failed', { isNetwork, isTimeout, status, isServer });
              if (isNetwork || isTimeout || isServer) {
                await new Promise(res => setTimeout(res, 1500));
                try {
                  await tryRefresh();
                } catch {
                  // Give up; fallback handled below
                }
              }
            }
          }

          // Auto-login fallback: if no valid access token after attempts, try saved credentials (remember me)
          try {
            const tokenNow = await SecureStore.getItemAsync('authToken');
            const refreshTokenNow = await SecureStore.getItemAsync('refreshToken');
            const cachedUser = await SecureStore.getItemAsync('user');
            if (__DEV__) {
              console.log('[Auth:init] storage snapshot', {
                hasAuthToken: !!tokenNow,
                hasRefreshToken: !!refreshTokenNow,
                hasCachedUser: !!cachedUser,
              });
            }

            if (!tokenNow && isOnline) {
              let suppress = false;
              try {
                const [persistentFlag, legacyFlag] = await Promise.all([
                  SecureStore.getItemAsync('suppressAutoLoginUntilLogin'),
                  SecureStore.getItemAsync('suppressAutoLoginOnce'),
                ]);
                suppress = persistentFlag === 'true' || legacyFlag === 'true';
                if (legacyFlag === 'true' && persistentFlag !== 'true') {
                  try { await SecureStore.setItemAsync('suppressAutoLoginUntilLogin', 'true'); } catch {}
                  try { await SecureStore.deleteItemAsync('suppressAutoLoginOnce'); } catch {}
                }
                if (__DEV__) {
                  console.log('[Auth:init] suppress flags', {
                    persistentFlag,
                    legacyFlag,
                    suppress,
                  });
                }
              } catch (flagError) {
                if (__DEV__) {
                  console.log('[Auth:init] suppress flag read error', flagError);
                }
              }

              if (!suppress) {
                const saved = await authService.getSavedCredentials();
                if (__DEV__) {
                  console.log('[Auth:init] saved credentials present?', !!saved);
                }
                if (saved) {
                  if (__DEV__) console.log('[Auth:init] auto-login fallback using saved credentials');
                  const r3: any = await dispatch(login({ data: saved, rememberMe: true }) as any);
                  if (__DEV__) console.log('[Auth:init] login fallback result', r3?.type, {
                    hasUser: !!r3?.payload?.user,
                    hasToken: !!r3?.payload?.token,
                    verified: r3?.payload?.user?.isVerified
                  });
                }
              } else if (__DEV__) {
                console.log('[Auth:init] auto-login suppressed after explicit logout');
              }
            }
          } catch (fallbackError) {
            if (__DEV__) {
              console.log('[Auth:init] auto-login fallback error', fallbackError);
            }
          }
        } finally {
          if (__DEV__) console.log('[Auth:init] finished initializeAuth');
          setIsInitialLoading(false);
        }
      };

      initializeAuth();

      // Initialize deep link handling
      deepLinkHandler.initialize();

      setHasInitialized(true);
    }
  }, [dispatch, hasInitialized]);


  // Push notification initialization is handled by NotificationManager when authenticated

  // Route to the correct stack once initial auth check resolves
  const ensureStoredTokensCleared = useCallback(async () => {
    try {
      await Promise.all([
        SecureStore.deleteItemAsync('authToken'),
        SecureStore.deleteItemAsync('refreshToken'),
        SecureStore.deleteItemAsync('user'),
      ]);
    } catch (error) {
      console.warn('Failed to clear stored auth tokens:', error);
    }
  }, []);

  useEffect(() => {
    if (isInitialLoading || isOAuthInProgress) {
      prevOAuthInProgressRef.current = isOAuthInProgress;
      return;
    }

    // Check if OAuth just finished (either success or cancellation)
    const oAuthJustFinished = prevOAuthInProgressRef.current && !isOAuthInProgress;
    prevOAuthInProgressRef.current = isOAuthInProgress;

    // If OAuth just finished and user is not authenticated, don't navigate
    // This keeps the user on the login/signup screen to see the error message
    if (oAuthJustFinished && !isAuthenticated) {
      return;
    }

    const prevAuthState = prevAuthStateRef.current;
    if (prevAuthState && !isAuthenticated) {
      hasStayedOnWelcomeRef.current = false;
      ensureStoredTokensCleared();
    }
    prevAuthStateRef.current = isAuthenticated;

    if (pendingVerification) {
      try { router.replace('/(auth)/verify'); } catch {}
      return;
    }
    if (isAuthenticated) {
      try { router.replace('/(tabs)'); } catch {}
    } else {
      if (!hasStayedOnWelcomeRef.current) {
        hasStayedOnWelcomeRef.current = true;
        return;
      }
      try { router.replace('/(auth)/login'); } catch {}
    }
  }, [isInitialLoading, isAuthenticated, pendingVerification, isOAuthInProgress, ensureStoredTokensCleared, router]);

  // Handle app state changes for badge updates
  useEffect(() => {
    if (!isAuthenticated) return;

    const handleAppStateChange = (nextAppState: AppStateStatus) => {
      if (nextAppState === 'active') {
        // App came to foreground - only sync badge and refresh notifications
        // Don't refresh all data to keep app fast
        const now = Date.now();
        if (now - lastForegroundSyncRef.current < 45000) {
          return;
        }
        
        checkNetworkConnectivity().then(isOnline => {
          if (!isOnline) {
            return;
          }
          lastForegroundSyncRef.current = Date.now();
          
          // Only refresh notifications and sync badge - this is fast
          import('../services/notificationHandler').then(({ default: notificationHandler }) => {
            notificationHandler.refreshNotifications().then(() => {
              notificationHandler.syncBadgeCount();
            }).catch((error) => {
              console.warn('Failed to refresh notifications on app active:', error);
              notificationHandler.syncBadgeCount();
            });
          });
          
          // Don't force refresh data - let cache handle it for faster loading
          // Data will be refreshed naturally when user navigates to screens
        });
      }
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);

    return () => {
      subscription?.remove();
    };
  }, [isAuthenticated, dispatch]);

  // (removed duplicate push initialization; NotificationManager handles this)

  // Only show loading screen for initial app load, not for login attempts
  // This prevents the loading screen from appearing during login failures
  const stackScreenOptions = React.useMemo<NativeStackNavigationOptions>(() => ({
    headerShown: false,
    animation: isRTL ? 'slide_from_left' : 'slide_from_right',
    gestureEnabled: true,
    fullScreenGestureEnabled: true,
    gestureDirection: 'horizontal',
    animationTypeForReplace: 'push',
    contentStyle: { backgroundColor: colors.background },
  }), [isRTL, colors.background]);

  if (isInitialLoading) {
    return <ThemeLoadingScreen />;
  }

  if (isAuthenticated) {
    return (
      <NotificationManager>
        <Stack screenOptions={stackScreenOptions}>
          <Stack.Screen key="tabs" name="(tabs)" />
          <Stack.Screen key="car-detail" name="car/[id]" />
          <Stack.Screen key="category" name="category/[category]" />
          <Stack.Screen key="brand" name="brand/[brand]" />
          <Stack.Screen key="admin-cars" name="admin/cars" />
          <Stack.Screen key="admin-categories" name="admin/categories" />
          <Stack.Screen key="admin-brands" name="admin/brands" />
        </Stack>
        <StatusBar style={colors.statusBar as any} />
      </NotificationManager>
    );
  }

  return (
    <>
      <Stack screenOptions={stackScreenOptions}>
        <Stack.Screen key="index" name="index" />
        <Stack.Screen key="login" name="(auth)/login" />
        <Stack.Screen key="signup" name="(auth)/signup" />
        <Stack.Screen key="verify" name="(auth)/verify" />
        <Stack.Screen key="forgot" name="(auth)/forgot" />
        <Stack.Screen key="reset" name="(auth)/reset-password" />
      </Stack>
      <StatusBar style={colors.statusBar as any} />
    </>
  );
}

export default function RootLayout() {
  // Gate initial render on fonts to prevent layout jank
  const [fontsLoaded] = useFonts({});

  useEffect(() => {
    if (fontsLoaded) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded]);

  if (!fontsLoaded) return null;

  return (
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <LanguageProvider>
            <AlertProvider>
              <InteractionLockProvider>
                <RootLayoutNav />
              </InteractionLockProvider>
            </AlertProvider>
          </LanguageProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </Provider>
  );
}
