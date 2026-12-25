import React, { useEffect, useState, useRef, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, FlatList, InteractionManager, ActivityIndicator } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useNavigation } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState, store } from '../../store';
import { fetchAdminStats } from '../../store/slices/adminSlice';
import { useTheme } from '../../contexts/ThemeContext';
import { useLanguage } from '../../contexts/LanguageContext';
import AdminRoute from '../../components/AdminRoute';
import { useInteractionLock } from '../../contexts/InteractionLockContext';

export default function AdminDashboard() {
  return (
    <AdminRoute>
      <AdminDashboardContent />
    </AdminRoute>
  );
}

function AdminDashboardContent() {
  const dispatch = useDispatch<AppDispatch>();
  const { stats, isLoading, error } = useSelector((state: RootState) => state.admin);
  const { colors } = useTheme();
  const { t, isRTL } = useLanguage();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const [isScreenReady, setIsScreenReady] = useState(false);
  const [isRefreshingFocus, setIsRefreshingFocus] = useState(false);
  const lastFetchTimeRef = useRef<number | null>(null);
  const inFlightRef = useRef(false);
  const { lock, isLocked } = useInteractionLock();
  const lockReleaseRef = useRef<(() => void) | null>(null);

  // Defer heavy operations until after navigation is complete
  useEffect(() => {
    const task = InteractionManager.runAfterInteractions(() => {
      setIsScreenReady(true);
    });
    
    return () => task.cancel();
  }, []);

  // Fetch when screen is focused to avoid duplicate initial fetches
  // (useFocusEffect below handles initial focus and subsequent re-focuses)

  // Refresh data when screen comes into focus
  useFocusEffect(
    React.useCallback(() => {
      if (!isScreenReady) return;
      const now = Date.now();
      if (lastFetchTimeRef.current && now - lastFetchTimeRef.current < 600) {
        return; // debounce rapid tab toggles
      }
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      setIsRefreshingFocus(true);
      dispatch(fetchAdminStats())
        .finally(() => {
          lastFetchTimeRef.current = Date.now();
          inFlightRef.current = false;
          setIsRefreshingFocus(false);
        });
    }, [dispatch, isScreenReady])
  );




  const statsArray = [
    { label: t('admin.totalCars'), value: stats.totalCars.toString(), icon: 'car' },
    { label: t('admin.users'), value: stats.totalUsers.toString(), icon: 'people' },
    { label: t('admin.categories'), value: stats.totalCategories.toString(), icon: 'grid' },
    { label: t('admin.brands'), value: stats.totalBrands.toString(), icon: 'business' },
  ];

  const createPushHandler = useCallback((path: string, message: string) => () => {
    if (lockReleaseRef.current) {
      return;
    }
    const release = lock({ type: 'loading_details', message });
    if (!release) {
      return;
    }
    lockReleaseRef.current = release;
    router.push(path as any);
    setTimeout(() => {
      lockReleaseRef.current?.();
      lockReleaseRef.current = null;
    }, 320);
  }, [lock]);

  React.useEffect(() => () => {
    lockReleaseRef.current?.();
    lockReleaseRef.current = null;
  }, []);

  const quickActions = [
    { title: t('admin.addNewCar'), icon: 'add-circle', color: '#4F46E5', onPress: createPushHandler('/admin/car-form', t('admin.loadingCarForm') || 'Loading car form...') },
    { title: t('admin.sendNotification'), icon: 'notifications', color: '#F59E0B', onPress: createPushHandler('/admin/send-notification', t('admin.loadingSendNotification') || 'Loading notification tool...') },
  ];



  const manageItems = [
    { title: t('admin.cars'), subtitle: t('admin.manageInventory'), icon: 'car', onPress: createPushHandler('/admin/cars', t('admin.loadingCars') || 'Loading cars...') },
    { title: t('admin.categories'), subtitle: t('admin.organizeTypes'), icon: 'grid', onPress: createPushHandler('/admin/categories', t('admin.loadingCategories') || 'Loading categories...') },
    { title: t('admin.brands'), subtitle: t('admin.brandManagement'), icon: 'business', onPress: createPushHandler('/admin/brands', t('admin.loadingBrands') || 'Loading brands...') },
  ];

  const StatCard = ({ label, value, icon }: any) => (
    <View style={[styles.statCard, { backgroundColor: colors.card }]}>
      <View style={[styles.statIcon, { backgroundColor: colors.background }]}>
        <Ionicons name={icon} size={24} color={colors.primary} />
      </View>
      <Text style={[styles.statValue, { color: colors.text }]}>{value}</Text>
      <Text style={[styles.statLabel, { color: colors.textSecondary }]}>{label}</Text>
    </View>
  );

  const QuickActionCard = ({ title, icon, color, onPress }: any) => (
    <TouchableOpacity
      style={[styles.quickActionCard, { backgroundColor: color }]}
      onPress={onPress}
      disabled={Boolean(lockReleaseRef.current) || isLocked}
      activeOpacity={Boolean(lockReleaseRef.current) || isLocked ? 1 : 0.7}
    >
      <Ionicons name={icon} size={32} color="#FFFFFF" />
      <Text style={styles.quickActionTitle}>{title}</Text>
    </TouchableOpacity>
  );

  const ManageCard = ({ title, subtitle, icon, onPress }: any) => (
    <TouchableOpacity
      style={[styles.manageCard, { backgroundColor: colors.card }]}
      onPress={onPress}
      disabled={Boolean(lockReleaseRef.current) || isLocked}
      activeOpacity={Boolean(lockReleaseRef.current) || isLocked ? 1 : 0.7}
    >
      <View style={[styles.manageIcon, { backgroundColor: colors.background }]}>
        <Ionicons name={icon} size={24} color={colors.primary} />
      </View>
      <View style={styles.manageContent}>
        <Text style={[styles.manageTitle, { color: colors.text }]}>{title}</Text>
        <Text style={[styles.manageSubtitle, { color: colors.textSecondary }]}>{subtitle}</Text>
      </View>
      <Ionicons name={isRTL ? "chevron-back" : "chevron-forward"} size={20} color={colors.textMuted} />
    </TouchableOpacity>
  );

  const styles = createStyles(colors, isRTL);

  // Show minimal skeleton while screen is getting ready
  if (!isScreenReady) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <StatusBar style={colors.statusBar as any} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar style={colors.statusBar as any} />

      <View style={styles.header}>
        <Text style={styles.title}>{t('admin.title')}</Text>
        {isRefreshingFocus && (
          <ActivityIndicator size="small" color={colors.primary} />
        )}
      </View>

      <ScrollView 
        style={styles.content} 
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom === 0 ? 70 : 60 + insets.bottom }
        ]} 
        showsVerticalScrollIndicator={false}
      >
        {/* Stats Grid - 2x2 Layout */}
        <View style={styles.statsContainer}>
          <FlatList
            data={statsArray}
            renderItem={({ item }) => <StatCard {...item} />}
            keyExtractor={(item, index) => index.toString()}
            numColumns={2}
            scrollEnabled={false}
            columnWrapperStyle={styles.statsRow}
            contentContainerStyle={styles.statsGrid}
          />
        </View>

        {/* Quick Actions */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('admin.quickActions')}</Text>
          <View style={styles.quickActionsGrid}>
            {quickActions.map((action, index) => (
              <QuickActionCard key={index} {...action} />
            ))}
          </View>

          
         

        </View>

        {/* Manage Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('admin.manage')}</Text>
          <View style={styles.manageList}>
            {manageItems.map((item, index) => (
              <ManageCard key={index} {...item} />
            ))}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const createStyles = (colors: any, isRTL: boolean) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    paddingHorizontal: 14,
    paddingTop: 40,
    paddingBottom: 20,
  },
  title: {
    fontSize: 26,
    fontWeight: 'bold',
    color: colors.text,
    textAlign: isRTL ? 'right' : 'left',
  },
  content: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 60,
  },
  statsContainer: {
    paddingHorizontal: 14,
    marginBottom: 16,
  },
  statsGrid: {
    paddingBottom: 6,
  },
  statsRow: {
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  statCard: {
    width: '47%',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: colors.shadowOpacity || 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  statIcon: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  statValue: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 14,
    textAlign: 'center',
  },
  section: {
    paddingHorizontal: 14,
    marginBottom: 32,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 16,
    textAlign: isRTL ? 'right' : 'left',
  },
  quickActionsGrid: {
    flexDirection: 'row',
    gap: 16,
  },
  quickActionCard: {
    flex: 1,
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 120,
  },
  quickActionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
    marginTop: 12,
    textAlign: 'center',
  },
  manageList: {
    gap: 1,
  },
  manageCard: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    padding: 20,
    borderRadius: 12,
    marginBottom: 12,
  },
  manageIcon: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: isRTL ? 0 : 16,
    marginLeft: isRTL ? 16 : 0,
  },
  manageContent: {
    flex: 1,
  },
  manageTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
    textAlign: isRTL ? 'right' : 'left',
  },
  manageSubtitle: {
    fontSize: 14,
    textAlign: isRTL ? 'right' : 'left',
  },
  testNotificationButton: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderWidth: 1,
  },
  testNotificationText: {
    fontSize: 14,
    fontWeight: '500',
    marginLeft: isRTL ? 0 : 8,
    marginRight: isRTL ? 8 : 0,
  },

});
