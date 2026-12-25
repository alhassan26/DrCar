import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, TouchableOpacity, FlatList, RefreshControl, TextInput, InteractionManager, Platform, ActivityIndicator, Animated, Easing, NativeSyntheticEvent, NativeScrollEvent } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useNavigation } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDispatch, useSelector } from 'react-redux';
import { RootState, AppDispatch } from '../../store';
import { fetchCars, fetchFeaturedCars, hydrateFullInventory, clearAllFilters, applyFilter, removeFilter, PAGE_SIZE } from '../../store/slices/carSlice';
import { fetchBrands } from '../../store/slices/brandSlice';
import { fetchCategories } from '../../store/slices/categorySlice';
import { useTheme } from '../../contexts/ThemeContext';
import { useLanguage } from '../../contexts/LanguageContext';
import CarCard from '../../components/CarCard';
import HeroSection from '../../components/HeroSection';
import FilterManager from '../../components/FilterManager';
import { imagePreloadService } from '../../services/ImagePreloadService';
import { apiWithCache } from '../../services/api';
// Note: Do not clear image caches globally on refresh to avoid reloading images that already succeeded

function HomeScreenComponent() {
  const dispatch = useDispatch<AppDispatch>();
  const { colors } = useTheme();
  const { t, isRTL } = useLanguage();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { user } = useSelector((state: RootState) => state.auth);
  const carState = useSelector((state: RootState) => state.cars);
  const { brands } = useSelector((state: RootState) => state.brands);
  const { categories } = useSelector((state: RootState) => state.categories);
  
  const { 
    cars, 
    featuredCars, 
    isLoading, 
    featuredLoading,
    error,
    featuredError,
    filters,
    cachedFullInventory,
    pagination
  } = carState;
  
  const [searchQuery, setSearchQuery] = useState('');
  const lastAppliedSearchRef = useRef<string>('');
  const [refreshing, setRefreshing] = useState(false);
  const [isScreenReady, setIsScreenReady] = useState(false);
  const isInitialLoad = useRef(true);
  const homeFiltersApplied = useRef(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [imageRefreshToken, setImageRefreshToken] = useState(0);
  const loadMoreHintOpacity = useRef(new Animated.Value(1)).current;
  const loadMoreSpinnerOpacity = useRef(new Animated.Value(0)).current;
  const loadMoreHintTranslate = useRef(new Animated.Value(0)).current;
  const loadMoreSpinnerTranslate = useRef(new Animated.Value(12)).current;
  const loadMoreFirstRender = useRef(true);
  const footerHeightRef = useRef(0);
  const footerVisibleRef = useRef(false);
  const flatListRef = useRef<FlatList<any> | null>(null);
  const lastScrollOffsetRef = useRef(0);
  const prevCarsLengthRef = useRef(cars.length);
  const isLoadingMoreRef = useRef(false);
  const lastLoadTimestampRef = useRef(0);
  const DATA_STALE_MS = 120000;
  // Differentiate bottom space for devices with physical buttons (no bottom inset)
  const bottomPadding = Platform.OS === 'android'
    ? (insets.bottom > 0 ? 75 + insets.bottom : 90)
    : 75 + insets.bottom;
  const refreshOffset = 10 + insets.top;

  // Defer heavy operations until after navigation is complete
  useEffect(() => {
    const task = InteractionManager.runAfterInteractions(() => {
      setIsScreenReady(true);
    });
    
    return () => task.cancel();
  }, []);

  const loadData = useCallback(async (options?: { force?: boolean }) => {
    const force = options?.force ?? false;
    if (!force) {
      const now = Date.now();
      const isFresh = now - lastLoadTimestampRef.current < DATA_STALE_MS;
      const hasInventory = cachedFullInventory.length > 0;
      const hasFeatured = featuredCars.length > 0;
      const hasBrands = brands.length > 0;
      const hasCategories = categories.length > 0;
      if (isFresh && hasInventory && hasFeatured && hasBrands && hasCategories) {
        return;
      }
    }
    try {
      // Smart loading - only fetch if data is not cached
      const promises = [];
      
      // Always fetch featured cars if not cached or cache is old
      if (featuredCars.length === 0) {
        promises.push(dispatch(fetchFeaturedCars()));
      }
      
      // Fetch cars inventory if not cached or cache is old
      if (cachedFullInventory.length === 0) {
        promises.push(dispatch(fetchCars({ page: 1, limit: PAGE_SIZE }) as any));
        promises.push(dispatch(hydrateFullInventory(undefined) as any));
      }
      
      // Fetch brands if not cached
      if (brands.length === 0) {
        promises.push(dispatch(fetchBrands({})));
      }
      
      // Fetch categories if not cached
      if (categories.length === 0) {
        promises.push(dispatch(fetchCategories({})));
      }
      
      if (promises.length > 0) {
        await Promise.all(promises);
      }
      lastLoadTimestampRef.current = Date.now();
    } catch (error) {
      console.error('Error loading data:', error);
    }
  }, [dispatch, featuredCars.length, cachedFullInventory.length, brands.length, categories.length, PAGE_SIZE]);

  useEffect(() => {
    // moved to useFocusEffect to only run when focused
  }, [dispatch, isScreenReady]);

  // Prefetch featured images once ready
  useEffect(() => {
    if (isScreenReady && featuredCars.length > 0) {
      imagePreloadService.preloadFeaturedCarImages(featuredCars);
    }
  }, [isScreenReady, featuredCars.length]);

  // Prefetch listing images on idle
  useEffect(() => {
    if (isScreenReady && cars.length > 0) {
      InteractionManager.runAfterInteractions(() => {
        imagePreloadService.preloadCarListingImages(cars);
      });
    }
  }, [isScreenReady, cars.length]);

  // Prefetch adjacent tab (Categories) assets to make first switch instant
  useEffect(() => {
    if (isScreenReady && categories.length > 0) {
      imagePreloadService.preloadCategoryImages(categories);
    }
  }, [isScreenReady, categories.length]);

  useEffect(() => {
    if (isScreenReady && brands.length > 0) {
      imagePreloadService.preloadBrandLogos(brands);
    }
  }, [isScreenReady, brands.length]);

  // Reset filters when returning from brand/category screens, but preserve advanced search results
  useFocusEffect(
    useCallback(() => {
      // Ensure heavy fetches run only when screen is focused
      if (isScreenReady && !refreshing) {
        loadData();
      }

      // Skip on initial load to avoid double loading
      if (isInitialLoad.current) {
        isInitialLoad.current = false;
        return;
      }
      
      // Only clear filters if they seem to be from brand/category detail screens
      // (these would typically have only brand or category filters without search/advanced filters)
      const hasOnlyBrandOrCategory = filters.isActive && 
        filters.appliedFilters.length <= 2 && 
        filters.appliedFilters.every(filter => 
          filter.type === 'brand' || filter.type === 'category'
        ) &&
        !filters.appliedFilters.some(filter => 
          filter.type === 'search' || 
          filter.type === 'priceRange' || 
          filter.type === 'yearRange' || 
          filter.type === 'transmission' || 
          filter.type === 'fuelType' || 
          filter.type === 'seatsRange'
        );
      
      // If we detect simple brand/category filters AND they weren't applied on home screen, clear them
      if (hasOnlyBrandOrCategory && !homeFiltersApplied.current) {
        dispatch(clearAllFilters());
        setSearchQuery('');
        dispatch(fetchCars({ page: 1, limit: PAGE_SIZE }) as any);
      } else if (homeFiltersApplied.current) {
        // Reset the flag after screen focus to allow future navigation-based clearing
        homeFiltersApplied.current = false;
      }
      // If no filters are active but cars don't match cached inventory, restore cache
      else if (
        !filters.isActive &&
        cachedFullInventory.length > 0 &&
        cars.length !== cachedFullInventory.length &&
        pagination.pages <= 1
      ) {
        dispatch({ type: 'cars/restoreFromCache' });
      }
    }, [dispatch, filters, cachedFullInventory.length, cars.length, pagination.pages, isScreenReady, refreshing])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      // Keep current list visible; don't clear filters during refresh to avoid flicker
      
      // Bypass cache and keep UI list intact while network fetch runs
      // Invalidate persistent API cache keys related to cars
      try {
        await apiWithCache.invalidateRelatedCache('/cars', 'GET');
      } catch (e) {
        // best effort; ignore cache invalidation errors
      }

      // Bump retry signal; CachedImage will retry only failed images (not all)
      setImageRefreshToken(Date.now());
      await Promise.all([
        dispatch(fetchFeaturedCars({ forceRefresh: true } as any)),
        dispatch(fetchCars({ page: 1, limit: PAGE_SIZE, forceRefresh: true } as any)),
        dispatch(hydrateFullInventory({ forceRefresh: true }) as any),
        dispatch(fetchBrands({ forceRefresh: true } as any)), // Always fetch fresh brands on refresh
        dispatch(fetchCategories({ forceRefresh: true } as any)) // Always fetch fresh categories on refresh
      ]);
      lastLoadTimestampRef.current = Date.now();
    } catch (error) {
      console.error('Error during refresh:', error);
    } finally {
      setRefreshing(false);
    }
  };

  const handleSearch = useCallback((query: string) => {
    setSearchQuery(query);
    const trimmed = query.trim();

    if (trimmed === lastAppliedSearchRef.current) {
      return;
    }

    lastAppliedSearchRef.current = trimmed;

    if (trimmed) {
      dispatch(applyFilter({
        type: 'search',
        value: trimmed,
        label: `Search: "${trimmed}"`
      }));
    } else {
      dispatch(removeFilter({ type: 'search' }));
    }
  }, [dispatch]);

  const handleClearSearch = useCallback(() => {
    if (!searchQuery) return;
    setSearchQuery('');
    lastAppliedSearchRef.current = '';
    dispatch(removeFilter({ type: 'search' }));
  }, [dispatch, searchQuery]);

  const handleClearAll = useCallback(() => {
    if (!filters.isActive && !searchQuery) return;
    setSearchQuery('');
    lastAppliedSearchRef.current = '';
    dispatch(clearAllFilters());
    InteractionManager.runAfterInteractions(() => {
      dispatch(fetchCars({ page: 1, limit: PAGE_SIZE }) as any);
    });
  }, [dispatch, filters.isActive, searchQuery]);

  const handleFilterChange = () => {
    // Mark that filters were applied on home screen
    homeFiltersApplied.current = true;
    
    // Check if search filter was cleared and update search input accordingly
    const searchFilter = filters.appliedFilters.find(f => f.type === 'search');
    if (!searchFilter && searchQuery) {
      setSearchQuery('');
    }
  };

  // Sync search input with filter state
  useEffect(() => {
    const searchFilter = filters.appliedFilters.find(f => f.type === 'search');
    if (!searchFilter && searchQuery) {
      setSearchQuery('');
    }
  }, [filters.appliedFilters]);

  const keyExtractor = useCallback((item: any) => item._id, []);

  const getItemLayout = useCallback(
    (_: any, index: number) => ({
      length: 280,
      offset: 280 * Math.floor(index / 2),
      index,
    }),
    []
  );

  const renderCarCard = useCallback(({ item }: { item: any }) => {
    return <CarCard car={item} imageRefreshToken={imageRefreshToken} />;
  }, [imageRefreshToken]);

  const styles = React.useMemo(() => createStyles(colors, isRTL), [colors, isRTL]);

  const isFooterLoading = isLoadingMore || (isLoading && !refreshing && pagination.page < pagination.pages);

  const loadMoreFooter = React.useMemo(() => {
    if (filters.isActive) {
      return <View style={{ height: 8 }} />;
    }

    const hasMore = pagination.page < pagination.pages;

    if (!hasMore && !isFooterLoading) {
      return <View style={{ height: 8 }} />;
    }

    const spinnerOpacity = loadMoreSpinnerOpacity;
    const hintOpacity = loadMoreHintOpacity;
    const spinnerTranslateY = loadMoreSpinnerTranslate;
    const hintTranslateY = loadMoreHintTranslate;

    return (
      <View style={styles.loadMoreContainer}>
        <View style={styles.loadMoreAnimatedWrap}>
          <Animated.View
            pointerEvents={isFooterLoading ? 'none' : 'auto'}
            style={[
              styles.loadMoreLayerBase,
              {
                opacity: hintOpacity,
                transform: [{ translateY: hintTranslateY }],
              },
            ]}
          >
            <View
              style={styles.loadMoreHintCard}
              onLayout={(event) => {
                const { height } = event.nativeEvent.layout;
                if (height && Math.abs(footerHeightRef.current - height) > 1) {
                  footerHeightRef.current = height;
                }
              }}
            >
              <Ionicons name="arrow-down-circle" size={20} color={colors.primary} />
              <Text style={styles.loadMoreHintText}>
                {t('home.pullDownToLoadMore') || 'Pull down to load more cars'}
              </Text>
            </View>
          </Animated.View>

          <Animated.View
            pointerEvents={isFooterLoading ? 'auto' : 'none'}
            style={[
              styles.loadMoreLayerBase,
              {
                opacity: spinnerOpacity,
                transform: [{ translateY: spinnerTranslateY }],
              },
            ]}
          >
            <View style={styles.loadMoreSpinnerWrap}>
              <ActivityIndicator size="small" color={colors.primary} />
            </View>
          </Animated.View>
        </View>
      </View>
    );
  }, [colors.primary, filters.isActive, isFooterLoading, loadMoreHintOpacity, loadMoreHintTranslate, loadMoreSpinnerOpacity, loadMoreSpinnerTranslate, pagination.page, pagination.pages, styles, t]);

  const handleScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { layoutMeasurement, contentOffset, contentSize } = event.nativeEvent;
    lastScrollOffsetRef.current = contentOffset.y;
    const distanceFromBottom = contentSize.height - (contentOffset.y + layoutMeasurement.height);
    const visibilityThreshold = Math.max(footerHeightRef.current + bottomPadding, bottomPadding + 16);
    const isVisible = distanceFromBottom <= visibilityThreshold;
    if (footerVisibleRef.current !== isVisible) {
      footerVisibleRef.current = isVisible;
    }
  }, [bottomPadding]);

  const isLoadMoreAllowed = useCallback(() => {
    if (filters.isActive) return false;
    if (pagination.page >= pagination.pages) return false;
    if (isLoading || isLoadingMore) return false;
    if (!footerVisibleRef.current) return false;
    return true;
  }, [filters.isActive, pagination.page, pagination.pages, isLoading, isLoadingMore]);

  const handleLoadMore = useCallback(async () => {
    if (!isLoadMoreAllowed()) return;
    try {
      setIsLoadingMore(true);
      isLoadingMoreRef.current = true;
      await dispatch(fetchCars({ page: pagination.page + 1, limit: PAGE_SIZE }) as any);
    } finally {
      setIsLoadingMore(false);
      isLoadingMoreRef.current = false;
    }
  }, [dispatch, isLoadMoreAllowed, pagination.page]);

  useEffect(() => {
    if (loadMoreFirstRender.current) {
      loadMoreFirstRender.current = false;
      loadMoreHintOpacity.setValue(isFooterLoading ? 0 : 1);
      loadMoreHintTranslate.setValue(isFooterLoading ? -10 : 0);
      loadMoreSpinnerOpacity.setValue(isFooterLoading ? 1 : 0);
      loadMoreSpinnerTranslate.setValue(isFooterLoading ? 0 : 12);
      return;
    }

    Animated.parallel([
      Animated.timing(loadMoreHintOpacity, {
        toValue: isFooterLoading ? 0 : 1,
        duration: 200,
        easing: isFooterLoading ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(loadMoreHintTranslate, {
        toValue: isFooterLoading ? -10 : 0,
        duration: 240,
        easing: isFooterLoading ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(loadMoreSpinnerOpacity, {
        toValue: isFooterLoading ? 1 : 0,
        duration: 240,
        easing: isFooterLoading ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(loadMoreSpinnerTranslate, {
        toValue: isFooterLoading ? 0 : 12,
        duration: 240,
        easing: isFooterLoading ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [isFooterLoading, loadMoreHintOpacity, loadMoreHintTranslate, loadMoreSpinnerOpacity, loadMoreSpinnerTranslate]);

  useEffect(() => {
    isLoadingMoreRef.current = isLoadingMore;
  }, [isLoadingMore]);

  useEffect(() => {
    const previousLength = prevCarsLengthRef.current;
    if (cars.length > previousLength && isLoadingMoreRef.current) {
      requestAnimationFrame(() => {
        const offset = lastScrollOffsetRef.current;
        if (flatListRef.current && typeof offset === 'number') {
          flatListRef.current.scrollToOffset({ offset, animated: false });
        }
      });
    }
    prevCarsLengthRef.current = cars.length;
  }, [cars.length, isLoadingMore]);


  return (
    <View style={styles.container}>
      <StatusBar style={colors.statusBar as any} />
      
      {/* Header */}
      <View style={styles.header}>
      
        
        <Text style={styles.welcomeText}>{t('home.DrCar')}</Text>
        <Text style={styles.welcomeSubtext}>{t('home.exploreNew')}</Text>
        
        {/* Search Bar */}
        <View style={styles.searchContainer}>
          <Ionicons name="search" size={20} color="#666" style={styles.searchIcon} />
          <TextInput
            style={styles.searchInput}
            placeholder={t('home.searchPlaceholder')}
            placeholderTextColor="#666"
            value={searchQuery}
            onChangeText={handleSearch}
            returnKeyType="search"
            autoCorrect={false}
            autoCapitalize="none"
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={handleClearSearch} style={styles.clearButton}>
              <Ionicons name="close-circle" size={20} color="#666" />
            </TouchableOpacity>
          )}
          <TouchableOpacity 
            onPress={() => router.push({ pathname: '/(tabs)/advanced-search', params: { query: searchQuery } })} 
            style={styles.filterButton}
          >
            <Ionicons name="options" size={20} color={colors.primary} />
          </TouchableOpacity>
        </View>

        {/* Search hint when filters are active */}
        {searchQuery.trim() && filters.isActive && (
          <View style={styles.searchHint}>
            <Ionicons name="information-circle" size={16} color="#4F46E5" />
            <Text style={styles.searchHintText}>{t('home.searchWithFilters') || 'Search combined with active filters'}</Text>
          </View>
        )}


      </View>

      <FlatList
        ref={flatListRef}
        data={cars}
        renderItem={renderCarCard}
        keyExtractor={keyExtractor}
        numColumns={2}
        columnWrapperStyle={styles.carsRow}
        contentContainerStyle={[
          styles.listContent,
          { paddingBottom: bottomPadding }
        ]}
        getItemLayout={getItemLayout}
        ListHeaderComponent={
          <View>
            {/* Filter Manager */}
            <FilterManager
              brands={brands}
              categories={categories}
              onFilterChange={handleFilterChange}
              showEmptyState={cars.length === 0 && (filters.isActive || cachedFullInventory.length > 0)}
              emptyStateMessage={
                filters.isActive 
                  ? `No cars match your current filters. Try adjusting your selection.`
                  : 'No cars available at the moment.'
              }
              imageRefreshToken={imageRefreshToken}
            />

            {/* Hero Section with Featured Car - Only show when no filters are active */}
            {!filters.isActive && (
              <HeroSection
                featuredCars={featuredCars}
                isLoading={featuredLoading}
                error={featuredError}
                onRetry={() => dispatch(fetchFeaturedCars())}
                imageRefreshToken={imageRefreshToken}
              />
            )}
          </View>
        }
        ListFooterComponent={loadMoreFooter}
        refreshControl={(
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
            progressBackgroundColor={colors.card}
            progressViewOffset={refreshOffset}
          />
        )}
        onEndReachedThreshold={0.1}
        onEndReached={handleLoadMore}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
      />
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
    paddingBottom: 16,
  },
  headerTop: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  userInfo: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
  },
  menuButton: {
    marginRight: isRTL ? 0 : 16,
    marginLeft: isRTL ? 16 : 0,
  },
  appName: {
    fontSize: 20,
    fontWeight: 'bold',
    color: colors.text,
  },
  profileButton: {
    padding: 4,
  },
  welcomeText: {
    fontSize: 24,
    fontWeight: 'bold',
    color: colors.text,
    marginBottom: 4,
    textAlign: isRTL ? 'right' : 'left',
  },
  welcomeSubtext: {
    fontSize: 16,
    color: colors.textSecondary,
    marginBottom: 16,
    textAlign: isRTL ? 'right' : 'left',
  },
  searchContainer: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: 16,
    paddingHorizontal: 16,
    height: 52,
    marginBottom: 2,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: colors.shadowOpacity || 0.15,
    shadowRadius: 8,
    elevation: 4,
  },
  searchIcon: {
    marginRight: isRTL ? 0 : 12,
    marginLeft: isRTL ? 12 : 0,
    color: colors.textMuted,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    color: colors.text,
    textAlign: isRTL ? 'right' : 'left',
    paddingVertical: 8,
  },
  clearButton: {
    padding: 4,
    marginLeft: isRTL ? 0 : 8,
    marginRight: isRTL ? 8 : 0,
    borderRadius: 10,
    backgroundColor: 'transparent',
  },
  filterButton: {
    padding: 4,
    marginLeft: isRTL ? 0 : 8,
    marginRight: isRTL ? 8 : 0,
    borderRadius: 10,
    backgroundColor: 'transparent',
  },
  content: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 60,
  },
  section: {
    paddingHorizontal: 4,
    marginBottom: 20,
    marginTop: 24,
  },
  listContent: {
    paddingHorizontal: 4,
  },
  carsRow: {
    justifyContent: 'space-between',
    marginHorizontal: 0,
    marginBottom: 20,
    flexDirection: isRTL ? 'row-reverse' : 'row',
  },
  carsGrid: {
    gap: 16,
    paddingBottom: 16,
  },
  loadMoreContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    marginTop: 2,
    marginBottom: 8,
  },
  loadMoreAnimatedWrap: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 56,
  },
  loadMoreLayerBase: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadMoreSpinnerWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: `${colors.primary}10`,
    borderWidth: 1,
    borderColor: `${colors.primary}18`,
  },
  loadMoreHintCard: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 22,
    backgroundColor: `${colors.primary}12`,
    borderWidth: 1,
    borderColor: `${colors.primary}20`,
  },
  loadMoreHintText: {
    marginLeft: isRTL ? 0 : 10,
    marginRight: isRTL ? 10 : 0,
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
    textAlign: isRTL ? 'right' : 'left',
  },
  loadMoreButton: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: colors.shadowOpacity || 0.1,
    shadowRadius: 6,
    elevation: 2,
  },
  loadMoreButtonPressed: {
    transform: [{ scale: 0.98 }],
    shadowOpacity: 0.08,
    elevation: 1,
  },
  loadMoreText: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: '600',
  },
  searchHint: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    backgroundColor: `${colors.primary}15`,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    marginTop: 12,
    borderWidth: 1,
    borderColor: `${colors.primary}30`,
  },
  searchHintText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '500',
    marginLeft: isRTL ? 0 : 8,
    marginRight: isRTL ? 8 : 0,
  },
});

// Export memoized version for better performance
export default React.memo(HomeScreenComponent);
