import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, FlatList, Image, RefreshControl, ActivityIndicator, Platform } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useDispatch, useSelector } from 'react-redux';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { AppDispatch, RootState } from '../../store';
import { fetchCategories } from '../../store/slices/categorySlice';
import CarCard from '../../components/CarCard';
import { useTheme } from '../../contexts/ThemeContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { apiWithCache } from '../../services/api';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function CategoryScreen() {
  const dispatch = useDispatch<AppDispatch>();
  const { colors } = useTheme();
  const { t, isRTL } = useLanguage();
  const { categories } = useSelector((state: RootState) => state.categories);
  const insets = useSafeAreaInsets();
  const bottomPadding = Platform.OS === 'android'
    ? (insets.bottom > 0 ? 20 + insets.bottom : 20)
    : 20 + insets.bottom;
  
  const styles = createStyles(colors, isRTL);
  const { category } = useLocalSearchParams();
  const [refreshing, setRefreshing] = useState(false);
  const [categoryData, setCategoryData] = useState<any>(null);
  
  // Local state to avoid polluting global Redux car state
  const [localCars, setLocalCars] = useState<any[]>([]);
  const [localLoading, setLocalLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  // Find category data by ID (prioritize ID lookup)
  useEffect(() => {
    if (categories.length > 0 && category) {
      // First try to find by ID (24-character hex string)
      let foundCategory = categories.find(c => c._id === category);
      // If not found and category doesn't look like an ID, try by name
      if (!foundCategory && !category.toString().match(/^[0-9a-fA-F]{24}$/)) {
        foundCategory = categories.find(c => c.name === category);
      }
      setCategoryData(foundCategory);
    }
  }, [categories, category]);

  const loadData = async (options?: { skipPrimaryLoader?: boolean }) => {
    const showFullLoader = !options?.skipPrimaryLoader && localCars.length === 0;
    if (showFullLoader) {
      setLocalLoading(true);
    }
    setLocalError(null);
    try {
      
      // Ensure categories are loaded first
      if (categories.length === 0) {
        await dispatch(fetchCategories({}));
      }
      
      if (category && category !== 'All') {
        // Use categoryId parameter for API call - prefer the actual ID from categoryData
        const categoryId = categoryData?._id || (category.toString().match(/^[0-9a-fA-F]{24}$/) ? category : null);
        if (categoryId) {
          const response = await apiWithCache.get('/cars', { 
            params: { categoryId: categoryId as string },
            useCache: true,
            cacheTTL: 5 * 60 * 1000 // 5 minutes
          });
          setLocalCars(response.data.data || []);
        } else {
          console.warn('Invalid category ID for fetching cars:', category);
          const response = await apiWithCache.get('/cars', {
            useCache: true,
            cacheTTL: 5 * 60 * 1000 // 5 minutes
          });
          setLocalCars(response.data.data || []);
        }
      } else {
        const response = await apiWithCache.get('/cars', {
          useCache: true,
          cacheTTL: 5 * 60 * 1000 // 5 minutes
        });
        setLocalCars(response.data.data || []);
      }
    } catch (error: any) {
      console.error('Error loading category data:', error);
      setLocalError(error.response?.data?.message || 'Failed to load cars');
    } finally {
      if (showFullLoader) {
        setLocalLoading(false);
      }
    }
  };

  useEffect(() => {
    loadData();
  }, [dispatch, category, categoryData]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData({ skipPrimaryLoader: true });
    setRefreshing(false);
  };

  const renderCarCard = ({ item }: { item: any }) => {
    return <CarCard car={item} />;
  };

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Ionicons name={isRTL ? 'arrow-forward' : 'arrow-back'} size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.title}>{categoryData?.name || category} Cars</Text>
        <View style={styles.placeholder} />
      </View>

      <ScrollView 
        style={styles.content} 
        contentContainerStyle={{ paddingBottom: bottomPadding }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
        {localLoading && !refreshing ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.loadingText}>Loading {categoryData?.name || category} cars...</Text>
          </View>
        ) : localError ? (
          <View style={styles.errorState}>
            <Ionicons name="alert-circle" size={64} color={colors.error} />
            <Text style={styles.errorTitle}>Error Loading Cars</Text>
            <Text style={styles.errorSubtitle}>{localError}</Text>
            <TouchableOpacity 
              style={styles.retryButton}
              onPress={onRefresh}
            >
              <Text style={styles.retryButtonText}>Try Again</Text>
            </TouchableOpacity>
          </View>
        ) : localCars.length > 0 ? (
          <FlatList
            data={localCars}
            renderItem={renderCarCard}
            keyExtractor={(item) => item._id}
            numColumns={2}
            scrollEnabled={false}
            contentContainerStyle={styles.carsGrid}
            ListHeaderComponent={
              <Text style={styles.resultsText}>
                {isRTL
                  ? `${t('listing.foundPrefix') || t('listing.found') || 'found'} ${localCars.length} ${localCars.length === 1 ? (t('listing.car') || 'car') : (t('listing.cars') || 'cars')} ${categoryData?.name || (category as string)}`
                  : `${localCars.length} ${categoryData?.name || (category as string)} ${localCars.length === 1 ? (t('listing.car') || 'car') : (t('listing.cars') || 'cars')} ${t('listing.found') || 'found'}`}
              </Text>
            }
          />
        ) : (
          <View style={styles.emptyState}>
            <Ionicons name="car-sport" size={64} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>No cars found</Text>
            <Text style={styles.emptySubtitle}>There are no {categoryData?.name || category} cars available at the moment.</Text>
            <TouchableOpacity 
              style={styles.retryButton}
              onPress={onRefresh}
            >
              <Text style={styles.retryButtonText}>Retry</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const createStyles = (colors: any, isRTL: boolean = false) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 60,
    paddingBottom: 20,
  },
  backButton: {
    padding: 8,
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    color: colors.text,
    textAlign: 'center',
  },
  placeholder: {
    width: 40,
  },
  content: {
    flex: 1,
  },
  resultsText: {
    textAlign: isRTL ? 'right' : 'left',
    fontSize: 16,
    color: colors.textSecondary,
    marginHorizontal: 24,
    marginBottom: 16,
  },
  carsGrid: {
    gap: 16,
    paddingHorizontal: 14,
    paddingBottom: 24,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  loadingText: {
    fontSize: 16,
    color: colors.textSecondary,
    marginTop: 16,
  },
  errorState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    paddingHorizontal: 32,
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.text,
    marginTop: 16,
    marginBottom: 8,
  },
  errorSubtitle: {
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: 20,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    paddingHorizontal: 32,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.text,
    marginTop: 16,
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: 20,
  },
  retryButton: {
    backgroundColor: colors.primary,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
});
