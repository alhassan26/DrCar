import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl, InteractionManager, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../../store';
import { useTheme } from '../../contexts/ThemeContext';
import { useLanguage } from '../../contexts/LanguageContext';
import Toast from '../../components/Toast';
import AdminRoute from '../../components/AdminRoute';
import { apiWithCache } from '../../services/api';
import { CustomAlert } from '../../components/CustomAlert';
import { deleteCar as deleteCarThunk, fetchCars as fetchCarsThunk, selectCachedFullInventory, selectIsLoading } from '../../store/slices/carSlice';

function CarsManagementScreen() {
  const dispatch = useDispatch<AppDispatch>();
  const { colors } = useTheme();
  const { t, isRTL } = useLanguage();
  const insets = useSafeAreaInsets();
  const cars = useSelector(selectCachedFullInventory as any) as any[];
  const loading = useSelector(selectIsLoading as any) as boolean;
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState<{
    visible: boolean;
    message: string;
    type: 'success' | 'error' | 'info';
  }>({
    visible: false,
    message: '',
    type: 'info',
  });

  useEffect(() => {
    const task = InteractionManager.runAfterInteractions(() => {
      fetchCars();
    });
    return () => {
      // @ts-ignore - cancel exists in RN InteractionManager task
      task?.cancel && task.cancel();
    };
  }, []);

  // Refetch whenever the screen regains focus (after add/edit)
  useFocusEffect(
    React.useCallback(() => {
      let cancelled = false;
      const task = InteractionManager.runAfterInteractions(() => {
        if (!cancelled) fetchCarsWithoutCache();
      });
      return () => {
        cancelled = true;
        // @ts-ignore - cancel exists in RN InteractionManager task
        task?.cancel && task.cancel();
      };
    }, [])
  );

  const showToast = (message: string, type: 'success' | 'error' | 'info') => {
    // Defer toast state updates to the next frame to avoid scheduling during insertion
    requestAnimationFrame(() => setToast({ visible: true, message, type }));
  };

  const hideToast = () => {
    // Defer to next frame to avoid updates during insertion
    requestAnimationFrame(() => setToast(prev => ({ ...prev, visible: false })));
  };

  const fetchCars = async () => {
    try {
      try { await apiWithCache.invalidateRelatedCache('/cars', 'GET'); } catch {}
      await dispatch(fetchCarsThunk({ forceRefresh: true, limit: 1000, _ts: Date.now() } as any));
    } catch (error) {
      showToast('Failed to fetch cars', 'error');
    }
  };

  const fetchCarsWithoutCache = async () => {
    try {
      try { await apiWithCache.invalidateRelatedCache('/cars', 'GET'); } catch {}
      await dispatch(fetchCarsThunk({ forceRefresh: true, limit: 1000, _ts: Date.now() } as any));
    } catch (error) {
      showToast('Failed to fetch cars', 'error');
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchCarsWithoutCache(); // Force fresh data on manual refresh
    setRefreshing(false);
  };

  const handleAddCar = () => {
    router.push('/admin/car-form');
  };

  const handleEditCar = (car: any) => {
    router.push(`/admin/car-form?id=${car._id}`);
  };

  const handleDeleteCar = (carId: string, carName: string) => {
    CustomAlert.alert(
      'Delete Car',
      `Are you sure you want to delete "${carName}"?`,
      [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Delete',
          role: 'destructive',
          onPress: async () => {
            try {
              // Use Redux thunk to keep Home in sync immediately
              await dispatch(deleteCarThunk(carId)).unwrap();
              // Invalidate API cache and fetch fresh list
              try { await apiWithCache.invalidateRelatedCache('/cars', 'DELETE'); } catch {}
              showToast('Car deleted successfully', 'success');
              // Small delay for DB consistency before refetching
              await new Promise(r => setTimeout(r, 200));
              await fetchCarsWithoutCache();
            } catch (error: any) {
              showToast(error.response?.data?.message || 'Failed to delete car', 'error');
            }
          }
        }
      ]
    );
  };

  const bottomPadding = Platform.OS === 'android'
    ? (insets.bottom > 0 ? 20 + insets.bottom : 20)
    : 20 + insets.bottom;

  const styles = React.useMemo(() => createStyles(colors, isRTL, bottomPadding), [colors, isRTL, bottomPadding]);

  return (
    <View style={styles.container}>
      <StatusBar style={colors.statusBar as any} />
      
      <Toast
        visible={toast.visible}
        message={toast.message}
        type={toast.type}
        onHide={hideToast}
      />
      
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name={isRTL ? "arrow-forward" : "arrow-back"} size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.title}>{t('admin.manageCars.title')}</Text>
        <TouchableOpacity onPress={handleAddCar}>
          <Ionicons name="add" size={24} color={colors.primary} />
        </TouchableOpacity>
      </View>

      <ScrollView 
        style={styles.content}
        contentContainerStyle={styles.contentContainer}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[colors.primary]}
            tintColor={colors.primary}
          />
        }
      >
        {loading && !refreshing ? (
          <Text style={styles.loadingText}>{t('admin.manageCars.loadingCars')}</Text>
        ) : cars.length === 0 ? (
          <Text style={styles.emptyText}>{t('admin.manageCars.noCarsFound')}</Text>
        ) : (
          cars.map((car: any) => (
            <View key={car._id} style={styles.carCard}>
              <View style={styles.carInfo}>
                <Text style={styles.carName}>{car.title || car.name}</Text>
                <Text style={styles.carPrice}>${car.price}</Text>
              </View>
              <View style={styles.carActions}>
                <TouchableOpacity
                  style={styles.editButton}
                  onPress={() => handleEditCar(car)}
                >
                  <Ionicons name="create-outline" size={20} color={colors.primary} />
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.deleteButton}
                  onPress={() => handleDeleteCar(car._id, car.title || car.name)}
                >
                  <Ionicons name="trash-outline" size={20} color={colors.error} />
                </TouchableOpacity>
              </View>
            </View>
          ))
        )}
      </ScrollView>


    </View>
  );
}

const createStyles = (colors: any, isRTL: boolean, bottomPadding: number) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 40,
    paddingBottom: 20,
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    color: colors.text,
  },
  content: {
    flex: 1,
    paddingHorizontal: 14,
  },
  contentContainer: {
    paddingBottom: bottomPadding,
  },
  loadingText: {
    fontSize: 16,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: 50,
  },
  emptyText: {
    fontSize: 16,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: 50,
  },
  carCard: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
  },
  carInfo: {
    flex: 1,
  },
  carName: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 4,
    textAlign: isRTL ? 'right' : 'left',
  },
  carDetails: {
    fontSize: 14,
    color: colors.textSecondary,
    marginBottom: 4,
    textAlign: isRTL ? 'right' : 'left',
  },
  carPrice: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.primary,
    textAlign: isRTL ? 'right' : 'left',
  },
  carActions: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    gap: 8,
  },
  editButton: {
    padding: 8,
  },
  deleteButton: {
    padding: 8,
  },
});

export default function CarsManagementScreenWithGuard() {
  return (
    <AdminRoute>
      <CarsManagementScreen />
    </AdminRoute>
  );
}