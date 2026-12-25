import React, { useEffect, useState, useCallback, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, FlatList, RefreshControl, InteractionManager } from 'react-native';
import { router, useNavigation } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDispatch, useSelector } from 'react-redux';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { AppDispatch, RootState } from '../../store';
import { fetchBrands } from '../../store/slices/brandSlice';
import { fetchCategories } from '../../store/slices/categorySlice';
import { useTheme } from '../../contexts/ThemeContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { imagePreloadService } from '../../services/ImagePreloadService';
import { apiWithCache } from '../../services/api';
import CachedImage from '../../components/ui/CachedImage';
import { useInteractionLock, waitForInteractionOverlay } from '../../contexts/InteractionLockContext';

function CategoriesScreenComponent() {
  const dispatch = useDispatch<AppDispatch>();
  const { colors } = useTheme();
  const { t, isRTL } = useLanguage();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { brands, isLoading: brandsLoading } = useSelector((state: RootState) => state.brands);
  const { categories, isLoading: categoriesLoading } = useSelector((state: RootState) => state.categories);
  const [refreshing, setRefreshing] = useState(false);
  const [isScreenReady, setIsScreenReady] = useState(false);
  const { lock, isLocked } = useInteractionLock();
  const lockReleaseRef = useRef<(() => void) | null>(null);

  // Defer heavy operations until after navigation is complete
  useEffect(() => {
    const task = InteractionManager.runAfterInteractions(() => {
      setIsScreenReady(true);
    });
    
    return () => task.cancel();
  }, []);

  const loadData = async () => {
    try {
      const promises = [];
      if (brands.length === 0) {
        promises.push(dispatch(fetchBrands({} as any)));
      }
      if (categories.length === 0) {
        promises.push(dispatch(fetchCategories({} as any)));
      }
      if (promises.length > 0) {
        await Promise.all(promises);
      }
    } catch (error) {
      console.error('Error loading data:', error);
    }
  };

  useEffect(() => {
    if (isScreenReady) {
      loadData();
    }
  }, [dispatch, isScreenReady]);

  // Preload brand logos and category images when data changes
  useEffect(() => {
    if (brands && brands.length > 0) {
      imagePreloadService.preloadBrandLogos(brands);
    }
  }, [brands]);

  useEffect(() => {
    if (categories && categories.length > 0) {
      imagePreloadService.preloadCategoryImages(categories);
    }
  }, [categories]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      // Best-effort: invalidate related API caches before fetching fresh data
      try {
        await Promise.all([
          apiWithCache.invalidateRelatedCache('/brands', 'GET'),
          apiWithCache.invalidateRelatedCache('/categories', 'GET'),
        ]);
      } catch {
        // ignore invalidation errors
      }

      // Force-refresh to bypass any stale cache
      await Promise.all([
        dispatch(fetchBrands({ forceRefresh: true }) as any),
        dispatch(fetchCategories({ forceRefresh: true }) as any),
      ]);
    } catch (e) {
      console.error('Refresh error (categories tab):', e);
    } finally {
      setRefreshing(false);
    }
  };

  const styles = createStyles(colors, isRTL);

  const pushWithLock = useCallback(async (path: string, message: string) => {
    if (lockReleaseRef.current) {
      return;
    }
    const release = lock({ type: 'loading_details', message });
    if (!release) {
      return;
    }
    lockReleaseRef.current = release;
    await waitForInteractionOverlay();
    router.push(path as any);
    setTimeout(() => {
      lockReleaseRef.current?.();
      lockReleaseRef.current = null;
    }, 160);
  }, [lock]);

  React.useEffect(() => () => {
    lockReleaseRef.current?.();
    lockReleaseRef.current = null;
  }, []);

  const renderCategoryItem = useCallback(({ item }: { item: any }) => (
    <TouchableOpacity 
      style={styles.categoryCard}
      onPress={() => pushWithLock(`/category/${item._id}`, t('categories.loadingCategory') || 'Loading category...')}
      disabled={Boolean(lockReleaseRef.current) || isLocked}
      activeOpacity={Boolean(lockReleaseRef.current) || isLocked ? 1 : 0.8}
    >
      <View style={styles.categoryImageContainer}>
        {item.image ? (
          <CachedImage 
            source={{ uri: item.image }} 
            style={styles.categoryImage} 
            contentFit="contain"
            priority="normal"
            cacheBuster={item.updatedAt || item.lastModified}
          />
        ) : (
          <View style={styles.categoryIcon}>
            <Ionicons name="car" size={32} color={colors.primary} />
          </View>
        )}
      </View>
      <Text style={styles.categoryName}>{item.name}</Text>
    </TouchableOpacity>
  ), [styles, colors.primary, pushWithLock, t]);

  const renderBrandItem = useCallback(({ item }: { item: any }) => (
    <TouchableOpacity 
      style={styles.brandCard}
      onPress={() => pushWithLock(`/brand/${item._id}`, t('categories.loadingBrand') || 'Loading brand...')}
      disabled={Boolean(lockReleaseRef.current) || isLocked}
      activeOpacity={Boolean(lockReleaseRef.current) || isLocked ? 1 : 0.8}
    >
      <CachedImage 
        source={{ uri: item.logo }} 
        style={styles.brandLogo} 
        contentFit="contain"
        priority="normal"
        cacheBuster={item.updatedAt || item.lastModified}
      />
      <Text style={styles.brandName}>{item.name}</Text>
    </TouchableOpacity>
  ), [styles, pushWithLock, t]);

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
        <Text style={styles.title}>{t('categories.title') || 'Categories'}</Text>
      </View>

      <ScrollView 
        style={styles.content} 
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom === 0 ? 70 : 60 + insets.bottom }
        ]}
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
        {/* Categories Section */}
        <View style={styles.section}>
          {categoriesLoading ? (
            <View style={styles.loadingContainer}>
              <Text style={styles.loadingText}>{t('categories.loadingCategories') || 'Loading categories...'}</Text>
            </View>
          ) : categories.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Ionicons name="grid-outline" size={48} color={colors.textMuted} />
              <Text style={styles.emptyText}>{t('categories.noCategories') || 'No categories available'}</Text>
            </View>
          ) : (
            <FlatList
              data={categories}
              renderItem={renderCategoryItem}
              keyExtractor={(item) => item._id}
              numColumns={2}
              scrollEnabled={false}
              contentContainerStyle={styles.categoriesGrid}
              initialNumToRender={8}
              maxToRenderPerBatch={8}
              windowSize={5}
              updateCellsBatchingPeriod={16}
              extraData={colors.card}
            />
          )}
        </View>

        {/* Brands Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('categories.brands') || 'Brands'}</Text>
          {brandsLoading ? (
            <View style={styles.loadingContainer}>
              <Text style={styles.loadingText}>{t('categories.loadingBrands') || 'Loading brands...'}</Text>
            </View>
          ) : brands.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Ionicons name="business-outline" size={48} color={colors.textMuted} />
              <Text style={styles.emptyText}>{t('categories.noBrands') || 'No brands available'}</Text>
            </View>
          ) : (
            <FlatList
              data={brands}
              renderItem={renderBrandItem}
              keyExtractor={(item) => item._id}
              numColumns={2}
              scrollEnabled={false}
              contentContainerStyle={styles.brandsGrid}
              initialNumToRender={8}
              maxToRenderPerBatch={8}
              windowSize={5}
              updateCellsBatchingPeriod={16}
              extraData={colors.card}
            />
          )}
        </View>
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
  section: {
    paddingHorizontal: 6,
    marginBottom: 32,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 16,
    textAlign: isRTL ? 'right' : 'left',
    marginLeft: 6,
  },
  categoriesGrid: {
    gap: 12,
    paddingHorizontal: 4,
  },
  categoryCard: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 14,
    alignItems: 'center',
    marginHorizontal: 6,
    marginBottom: 12,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: colors.shadowOpacity || 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  categoryImageContainer: {
    width: 100,
    height: 80,
    marginBottom: 12,
    borderRadius: 12,
    overflow: 'hidden',
  },
  categoryImage: {
    width: "100%",
    height: "100%",
  },
  categoryIcon: {
    width: 100,
    height: 80,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryName: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.text,
    textAlign: 'center',
  },
  brandsGrid: {
    gap: 10,
    paddingHorizontal: 4,
  },
  brandCard: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginHorizontal: 4,
    marginBottom: 12,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: colors.shadowOpacity || 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  brandLogo: {
    width: 60,
    height: 60,
    borderRadius: 8,
    marginBottom: 8,
  },
  brandName: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.text,
    textAlign: 'center',
  },
  loadingContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  loadingText: {
    fontSize: 16,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  emptyText: {
    fontSize: 16,
    color: colors.textSecondary,
    marginTop: 12,
    textAlign: 'center',
  },
});

// Export memoized version for better performance
export default React.memo(CategoriesScreenComponent);
