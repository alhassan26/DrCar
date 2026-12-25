import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { Tabs, router } from 'expo-router';
import { useSelector, useDispatch } from 'react-redux';
import { View, Text, StyleSheet, TouchableOpacity, Platform, InteractionManager, BackHandler } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { RootState } from '../../store';
import { useTheme } from '../../contexts/ThemeContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { loadUser } from '../../store/slices/authSlice';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fetchBrands } from '../../store/slices/brandSlice';
import { fetchCategories } from '../../store/slices/categorySlice';
import { fetchCars, PAGE_SIZE } from '../../store/slices/carSlice';
import { imagePreloadService } from '../../services/ImagePreloadService';

const TabLayout = React.memo(function TabLayout() {
  const dispatch = useDispatch();
  const { user, isAuthenticated } = useSelector((state: RootState) => state.auth);
  const { unreadCount } = useSelector((state: RootState) => state.notifications);
  const { brands } = useSelector((state: RootState) => state.brands);
  const { categories } = useSelector((state: RootState) => state.categories);
  const { cars } = useSelector((state: RootState) => state.cars);
  const { colors } = useTheme();
  const { t, isRTL } = useLanguage();
  const [isAdmin, setIsAdmin] = useState(false);
  const insets = useSafeAreaInsets();

  // Exit app when back button is pressed on home screen
  React.useLayoutEffect(() => {
    const backHandler = BackHandler.addEventListener('hardwareBackPress', () => {
      BackHandler.exitApp();
      return true;
    });

    return () => backHandler.remove();
  }, []);

  // More robust admin check with fallback
  useEffect(() => {
    const checkAdminRole = async () => {
      // Ensure user is loaded from storage if not in state
      if (isAuthenticated && !user) {
        dispatch(loadUser() as any);
      }
      
      // Check admin status with multiple validation points
      const adminStatus = user && user.role === 'admin';
      setIsAdmin(!!adminStatus);
      
      // Only log in development for debugging
      if (__DEV__ && !adminStatus && user?.role === 'admin') {
        console.warn('Admin user detected but admin status not set');
      }
    };
    
    checkAdminRole();
  }, [user, isAuthenticated, dispatch]);

  // Warm up data after initial interactions for instant tab switch
  // Note: Notifications are loaded by useFocusEffect in notifications.tsx
  useEffect(() => {
    if (!isAuthenticated) return;
    const task = InteractionManager.runAfterInteractions(() => {
      // Prefetch data sources needed by secondary tabs
      if (!brands?.length) { try { dispatch(fetchBrands({}) as any); } catch {} }
      if (!categories?.length) { try { dispatch(fetchCategories({}) as any); } catch {} }
      if (!cars?.length) { try { dispatch(fetchCars({ page: 1, limit: PAGE_SIZE }) as any); } catch {} }
    });
    return () => { try { task?.cancel?.(); } catch {} };
  }, [dispatch, isAuthenticated, brands?.length, categories?.length, cars?.length]);

  useEffect(() => {
    if (!isAuthenticated) return;
    if (categories?.length) {
      InteractionManager.runAfterInteractions(() => { try { imagePreloadService.preloadCategoryImages(categories); } catch {} });
    }
    if (brands?.length) {
      InteractionManager.runAfterInteractions(() => { try { imagePreloadService.preloadBrandLogos(brands); } catch {} });
    }
  }, [isAuthenticated, categories?.length, brands?.length]);

  useEffect(() => {
    if (!isAuthenticated) return;
    const task = InteractionManager.runAfterInteractions(() => {
      try { router.prefetch('/(tabs)/categories'); } catch {}
      try { router.prefetch('/(tabs)/notifications'); } catch {}
      try { router.prefetch('/(tabs)/advanced-search'); } catch {}
      try { router.prefetch('/(tabs)/settings'); } catch {}
      if (isAdmin) {
        try { router.prefetch('/(tabs)/admin'); } catch {}
      }
    });
    return () => { try { task?.cancel?.(); } catch {} };
  }, [isAuthenticated, isAdmin]);

  // Memoized icon components for better performance
  const HomeIcon = React.useCallback(({ color, size }: { color: string; size: number }) => (
    <Ionicons name="home" size={size} color={color} />
  ), []);

  const CategoriesIcon = React.useCallback(({ color, size }: { color: string; size: number }) => (
    <Ionicons name="grid" size={size} color={color} />
  ), []);

  const SearchIcon = React.useCallback(({ color, size }: { color: string; size: number }) => (
    <Ionicons name="search" size={size} color={color} />
  ), []);

  const SettingsIcon = React.useCallback(({ color, size }: { color: string; size: number }) => (
    <Ionicons name="settings" size={size} color={color} />
  ), []);

  const AdminIcon = React.useCallback(({ color, size }: { color: string; size: number }) => (
    <Ionicons name="shield-checkmark" size={size} color={color} />
  ), []);

  // Memoized notification badge component
  const NotificationIcon = React.useCallback(({ color, size }: { color: string; size: number }) => (
    <View style={{ position: 'relative' }}>
      <Ionicons name="notifications" size={size} color={color} />
      {unreadCount > 0 && (
        <View style={[
          styles.badge, 
          { 
            backgroundColor: colors.error || '#FF3B30',
            right: isRTL ? undefined : -6,
            left: isRTL ? -6 : undefined,
          }
        ]}>
          <Text style={styles.badgeText}>
            {unreadCount > 99 ? '99+' : unreadCount.toString()}
          </Text>
        </View>
      )}
    </View>
  ), [unreadCount, colors.error, isRTL]);

  // Memoized screen options for better performance
  const commonScreenOptions = useMemo(() => {
    const androidExtraBottom = Platform.OS === 'android' && (insets?.bottom || 0) === 0 ? 12 : 8;
    const iosExtraBottom = Platform.OS === 'ios' && (insets?.bottom || 0) > 0 ? 8 : 0;
    const iosHeightBonus = Platform.OS === 'ios' ? 12 : 0;
    return {
      tabBarActiveTintColor: colors.tabActive,
      tabBarInactiveTintColor: colors.tabInactive,
      headerShown: false,
      lazy: true, // Enable lazy loading for better performance
      lazyPreloadDistance: 2, // Preload two adjacent tabs for snappier switching
      freezeOnBlur: true, // Freeze inactive tabs to avoid re-renders
      detachInactiveScreens: false, // Keep screens attached for instant switching
      sceneContainerStyle: { backgroundColor: 'transparent' }, // Prevent white flash
      tabBarAllowFontScaling: false, // Prevent font scaling for consistent performance
      tabBarStyle: {
        marginHorizontal: 8,
        borderTopWidth: 0,
        backgroundColor: colors.tabBackground,
        borderRadius: 20,
        height: 70 + iosHeightBonus + (insets?.bottom || 10),
        paddingBottom: 10,
        paddingTop: 10,
        position: 'absolute' as any,
        left: 8,
        right: 8,
        bottom: Math.max((insets?.bottom || 0) + (Platform.OS === 'ios' ? iosExtraBottom : androidExtraBottom), 10),
        shadowColor: '#000',
        shadowOffset: {
          width: 0,
          height: 4,
        },
        shadowOpacity: 0.08,
        shadowRadius: 8,
        elevation: 4,
      },
      tabBarLabelStyle: {
        fontSize: 9,
        fontWeight: '500' as any,
        writingDirection: (isRTL ? 'rtl' : 'ltr') as 'rtl' | 'ltr',
      },
      tabBarHideOnKeyboard: true, // Better UX when keyboard is open
      tabBarItemStyle: {
        paddingVertical: 4,
      },
    };
  }, [colors.tabActive, colors.tabInactive, colors.tabBackground, colors.error, insets?.bottom, isRTL]);

  // Define tab screens array for easy reordering
  const baseTabScreens = [
    {
      name: "index" as const,
      options: {
        title: t('tabs.home') || 'Home',
        tabBarIcon: HomeIcon,
        lazy: false,
      },
      listeners: undefined,
    },
    {
      name: "categories" as const,
      options: {
        title: t('tabs.categories') || 'Categories',
        tabBarIcon: CategoriesIcon,
        lazy: true,
      },
      listeners: {
        tabPress: () => {
          if (!brands?.length) { try { dispatch(fetchBrands({}) as any); } catch {} }
          if (!categories?.length) { try { dispatch(fetchCategories({}) as any); } catch {} }
        },
      },
    },
    {
      name: "notifications" as const,
      options: {
        title: t('tabs.notifications') || 'Notifications',
        tabBarIcon: NotificationIcon,
        lazy: true,
      },
      listeners: undefined,
    },
    {
      name: "advanced-search" as const,
      options: {
        title: t('tabs.advancedSearch') || 'Advanced Search',
        tabBarIcon: SearchIcon,
        lazy: true,
      },
      listeners: {
        tabPress: () => {
          if (!brands?.length) { try { dispatch(fetchBrands({}) as any); } catch {} }
          if (!categories?.length) { try { dispatch(fetchCategories({}) as any); } catch {} }
          if (!cars?.length) { try { dispatch(fetchCars({}) as any); } catch {} }
        },
      },
    },
    {
      name: "settings" as const,
      options: {
        title: t('tabs.settings') || 'Settings',
        tabBarIcon: SettingsIcon,
        lazy: true,
      },
      listeners: undefined,
    },
  ];

  // Add admin tab to the array if user is admin (maintains security)
  const tabScreens = isAdmin 
    ? [
        ...baseTabScreens,
        {
          name: "admin" as const,
          options: {
            title: t('tabs.admin') || 'Admin',
            tabBarIcon: AdminIcon,
            lazy: true,
          },
          listeners: undefined,
        },
      ]
    : baseTabScreens;

  // Reverse tab order for RTL
  const orderedTabs = isRTL ? [...tabScreens].reverse() : tabScreens;

  return (
    <Tabs 
      screenOptions={commonScreenOptions}
      backBehavior="history" // Better back navigation
    >        
      {orderedTabs.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={tab.options}
          listeners={tab.listeners}
        />
      ))}

      {/* Hidden admin tab for non-admin users - maintains route structure */}
      {!isAdmin && (
        <Tabs.Screen
          name="admin"
          options={{
            href: null, // This completely hides the tab
          }}
        />
      )}
    </Tabs>
  );
});

export default TabLayout;

const styles = StyleSheet.create({
  iconContainer: {
    position: 'relative',
  },
  badge: {
    position: 'absolute',
    top: -6,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: 'bold',
    textAlign: 'center',
  },
});
