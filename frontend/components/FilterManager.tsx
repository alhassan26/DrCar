import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator } from 'react-native';

import { Ionicons } from '@expo/vector-icons';
import { useDispatch, useSelector } from 'react-redux';
import { RootState, AppDispatch } from '../store';
import { applyFilter, removeFilter, clearAllFilters, hydrateFullInventory } from '../store/slices/carSlice';
import { useTheme } from '../contexts/ThemeContext';
import { useLanguage } from '../contexts/LanguageContext';
import { Brand } from '../store/slices/brandSlice';
import { Category } from '../store/slices/categorySlice';
import CachedImage from './ui/CachedImage';

interface FilterManagerProps {
  brands: Brand[];
  categories: Category[];
  onFilterChange?: () => void;
  showEmptyState?: boolean;
  emptyStateMessage?: string;
  imageRefreshToken?: number;
}

function FilterManager({ 
  brands, 
  categories, 
  onFilterChange,
  showEmptyState = false,
  emptyStateMessage = "No cars found for the selected filters",
  imageRefreshToken
}: FilterManagerProps) {
  const dispatch = useDispatch<AppDispatch>();
  const { colors } = useTheme();
  const { t, isRTL } = useLanguage();
  const { 
    filters, 
    isLoading,
    cars,
    cachedFullInventory 
  } = useSelector((state: RootState) => state.cars);

  const isHydratingFullInventory = useRef(false);

  const ensureFullInventory = useCallback(async () => {
    if (cachedFullInventory.length === 0 && !isHydratingFullInventory.current) {
      isHydratingFullInventory.current = true;
      try {
        await dispatch(hydrateFullInventory(undefined)).unwrap();
      } catch (error) {
        console.warn('Failed to hydrate full inventory for filters:', error);
      } finally {
        isHydratingFullInventory.current = false;
      }
    }
  }, [cachedFullInventory.length, dispatch]);

  const styles = React.useMemo(() => createStyles(colors, isRTL), [colors, isRTL]);

  // Refs and sizes to reset horizontal scroll positions on RTL changes
  const brandsScrollRef = useRef<ScrollView>(null);
  const categoriesScrollRef = useRef<ScrollView>(null);
  const [brandsContainerW, setBrandsContainerW] = useState(0);
  const [brandsContentW, setBrandsContentW] = useState(0);
  const [categoriesContainerW, setCategoriesContainerW] = useState(0);
  const [categoriesContentW, setCategoriesContentW] = useState(0);

  useEffect(() => {
    if (brandsScrollRef.current) {
      const x = isRTL ? Math.max(0, brandsContentW - brandsContainerW) : 0;
      brandsScrollRef.current.scrollTo({ x, y: 0, animated: false });
    }
  }, [isRTL, brandsContentW, brandsContainerW]);

  useEffect(() => {
    if (categoriesScrollRef.current) {
      const x = isRTL ? Math.max(0, categoriesContentW - categoriesContainerW) : 0;
      categoriesScrollRef.current.scrollTo({ x, y: 0, animated: false });
    }
  }, [isRTL, categoriesContentW, categoriesContainerW]);

  const handleBrandFilter = useCallback(async (brandId: string, brandName: string) => {
    await ensureFullInventory();
    if (filters.brandId === brandId) {
      // Remove brand filter if already selected
      dispatch(removeFilter({ type: 'brand' }));
    } else {
      // Apply brand filter
      dispatch(applyFilter({ 
        type: 'brand', 
        value: brandId, 
        label: brandName 
      }));
    }
    
    // Call immediately without timeout
    onFilterChange?.();
  }, [dispatch, ensureFullInventory, filters.brandId, onFilterChange]);

  const handleCategoryFilter = useCallback(async (categoryId: string, categoryName: string) => {
    await ensureFullInventory();
    if (filters.categoryId === categoryId) {
      // Remove category filter if already selected
      dispatch(removeFilter({ type: 'category' }));
    } else {
      // Apply category filter
      dispatch(applyFilter({ 
        type: 'category', 
        value: categoryId, 
        label: categoryName 
      }));
    }
    onFilterChange?.();
  }, [dispatch, ensureFullInventory, filters.categoryId, onFilterChange]);

  const handleClearAllFilters = useCallback(() => {
    dispatch(clearAllFilters());

    onFilterChange?.();
  }, [dispatch, onFilterChange]);

  const handleRemoveSpecificFilter = useCallback((filterType: 'brand' | 'category' | 'search' | 'featured' | 'priceRange' | 'yearRange' | 'transmission' | 'fuelType' | 'seatsRange') => {
    dispatch(removeFilter({ type: filterType }));

    onFilterChange?.();
  }, [dispatch, onFilterChange]);

  const renderBrandFilter = (brand: Brand) => {
    const isSelected = filters.brandId === brand._id;

    const renderBrandLogo = () => {
      if (brand.logo) {
        return (
          <CachedImage
            source={{ uri: brand.logo }}
            style={styles.brandLogo}
            contentFit="contain"
            priority="normal"
            cacheBuster={(brand as any).updatedAt || (brand as any).lastModified}
            retrySignal={imageRefreshToken}
            onError={() => console.log('Brand logo failed to load')}
          />
        );
      } else {
        const initials = brand.name.split(' ').map((word: string) => word[0]).join('').toUpperCase().slice(0, 2);
        return (
          <View style={[styles.brandLogo, styles.brandLogoFallback]}>
            <Text style={styles.brandInitials}>{initials}</Text>
          </View>
        );
      }
    };

    return (
      <TouchableOpacity
        key={brand._id}
        style={[
          styles.brandItem,
          isSelected && styles.brandItemSelected
        ]}
        onPress={() => handleBrandFilter(brand._id, brand.name)}
        disabled={isLoading}
        activeOpacity={1}
      >
        {renderBrandLogo()}
        <Text style={[styles.brandName, isSelected && styles.brandNameSelected]}>{brand.name}</Text>
      </TouchableOpacity>
    );
  };

  const renderCategoryFilter = (category: Category) => {
    const isSelected = filters.categoryId === category._id;
    
    return (
      <TouchableOpacity
        key={category._id}
        style={[
          styles.categoryTab,
          isSelected && styles.categoryTabActive
        ]}
        onPress={() => handleCategoryFilter(category._id, category.name)}
        disabled={isLoading}
        activeOpacity={1}
      >
        <Text style={[
          styles.categoryTabText,
          isSelected && styles.categoryTabTextActive
        ]}>
          {category.name}
        </Text>
      </TouchableOpacity>
    );
  };

  const renderAppliedFilters = () => {
    if (filters.appliedFilters.length === 0) return null;

    return (
      <View style={styles.appliedFiltersContainer}>
        <Text style={styles.appliedFiltersTitle}>
          {t('filters.activeFilters') || 'Active Filters:'}
        </Text>
        <ScrollView 
          horizontal 
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.appliedFiltersList}
          key={isRTL ? 'rtl-filters' : 'ltr-filters'}
          style={{ transform: [{ scaleX: isRTL ? -1 : 1 }] }}
        >
          {filters.appliedFilters.map((filter, index) => (
            <TouchableOpacity
              key={`${filter.type}-${index}`}
              style={[
                styles.appliedFilterChip, 
                { 
                  backgroundColor: colors.primary,
                  transform: [{ scaleX: isRTL ? -1 : 1 }]
                }
              ]}
              onPress={() => handleRemoveSpecificFilter(filter.type)}
            >
              <Text style={[styles.appliedFilterText, { color: '#FFFFFF' }]}>
                {filter.label}
              </Text>
              <Ionicons 
                name="close" 
                size={14} 
                color="#FFFFFF" 
                style={styles.appliedFilterRemove}
              />
            </TouchableOpacity>
          ))}
          <TouchableOpacity
            style={[
              styles.clearAllButton, 
              { 
                backgroundColor: colors.error,
                transform: [{ scaleX: isRTL ? -1 : 1 }]
              }
            ]}
            onPress={handleClearAllFilters}
          >
            <Text style={[styles.clearAllText, { color: '#FFFFFF' }]}>
              {t('filters.clearAll') || 'Clear All'}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </View>
    );
  };

  const renderEmptyState = () => {
    if (!showEmptyState) return null;

    return (
      <View style={styles.emptyStateContainer}>
        <Ionicons 
          name="car-sport-outline" 
          size={64} 
          color={colors.textMuted} 
          style={styles.emptyStateIcon}
        />
        <Text style={[styles.emptyStateTitle, { color: colors.text }]}>
          {t('filters.noCarsFound') || 'No Cars Found'}
        </Text>
        <Text style={[styles.emptyStateMessage, { color: colors.textSecondary }]}>
          {emptyStateMessage}
        </Text>
        {filters.isActive && (
          <TouchableOpacity
            style={[styles.clearFiltersButton, { backgroundColor: colors.primary }]}
            onPress={handleClearAllFilters}
          >
            <Text style={[styles.clearFiltersButtonText, { color: '#FFFFFF' }]}>
              {t('filters.clearFilters') || 'Clear Filters'}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  const renderFilterStats = () => {
    const totalCars = cachedFullInventory.length;
    const filteredCars = cars.length;
    
    if (!filters.isActive || totalCars === 0) return null;

    return (
      <View style={styles.filterStatsContainer}>
        <Text style={styles.filterStatsText}>
          {t('filters.showing') || 'Showing'} {filteredCars} {t('filters.of') || 'of'} {totalCars} {t('filters.cars') || 'cars'}
        </Text>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {/* Applied Filters */}
      {renderAppliedFilters()}

      {/* Filter Stats */}
      {renderFilterStats()}

      {/* Brand Filters */}
      {brands.length > 0 && (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>{t('home.browseByBrands') || 'Browse by Brands'}</Text>
          </View>
          <ScrollView 
            ref={brandsScrollRef}
            horizontal 
            showsHorizontalScrollIndicator={false}
            onLayout={(e) => setBrandsContainerW(e.nativeEvent.layout.width)}
            onContentSizeChange={(w: number, _h: number) => setBrandsContentW(w)}
            contentContainerStyle={styles.brandsList}
          >
            {brands.map(renderBrandFilter)}
          </ScrollView>
        </View>
      )}

      {/* Category Filters */}
      {categories.length > 0 && (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { textAlign: isRTL ? 'right' : 'left' }]}>
              {t('home.selectByCategory') || 'Select by Category'}
            </Text>
          </View>
          <ScrollView 
            ref={categoriesScrollRef}
            horizontal 
            showsHorizontalScrollIndicator={false}
            onLayout={(e) => setCategoriesContainerW(e.nativeEvent.layout.width)}
            onContentSizeChange={(w: number, _h: number) => setCategoriesContentW(w)}
            contentContainerStyle={styles.categoryTabs}
          >
            <TouchableOpacity
              style={[
                styles.categoryTab,
                { flexDirection: isRTL ? 'row-reverse' : 'row' },
                !filters.categoryId && styles.categoryTabActiveOutline,
              ]}
              onPress={() => {
                if (filters.categoryId) {
                  dispatch(removeFilter({ type: 'category' }));
                  onFilterChange?.();
                }
              }}
            >
              <Text style={[
                styles.categoryTabText,
                !filters.categoryId && styles.categoryTabTextOutlineActive,
              ]}>
                {t('home.all') || 'All'}
              </Text>
            </TouchableOpacity>
            {categories.map(renderCategoryFilter)}
          </ScrollView>
        </View>
      )}

      {/* Loading State (only when applying filters and no results yet) */}
      {filters.isActive && isLoading && cars.length === 0 && (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={[styles.loadingText, { color: colors.textSecondary }]}>
            {t('filters.applyingFilters') || 'Applying filters...'}
          </Text>
        </View>
      )}

      {/* Empty State */}
      {renderEmptyState()}
    </View>
  );
}

const createStyles = (colors: any, isRTL: boolean = false) => StyleSheet.create({
  container: {
    paddingVertical: 12,
  },
  appliedFiltersContainer: {
    marginBottom: 12,
    paddingHorizontal: 14,
  },
  appliedFiltersTitle: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
    color: colors.text,
    textAlign: isRTL ? 'right' : 'left',
  },
  appliedFiltersList: {
    gap: 8,
  },
  appliedFilterChip: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    gap: 6,
  },
  appliedFilterText: {
    fontSize: 12,
    fontWeight: '500',
  },
  appliedFilterRemove: {
    marginLeft: isRTL ? 0 : 2,
    marginRight: isRTL ? 2 : 0,
  },
  clearAllButton: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
  },
  clearAllText: {
    fontSize: 12,
    fontWeight: '600',
  },
  filterStatsContainer: {
    paddingHorizontal: 14,
    marginBottom: 12,
  },
  filterStatsText: {
    fontSize: 12,
    fontStyle: 'italic',
    color: colors.textSecondary,
    textAlign: isRTL ? 'right' : 'left',
  },
  section: {
    paddingHorizontal: 14,
    marginBottom: 20,
  },
  sectionHeader: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.text,
    textAlign: isRTL ? 'right' : 'left',
  },

  brandsList: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    paddingRight: isRTL ? 0 : 14,
    paddingLeft: isRTL ? 14 : 0,
    marginBottom: 1,
  },
  brandItem: {
    alignItems: 'center',
    marginRight: isRTL ? 0 : 16,
    marginLeft: isRTL ? 16 : 0,
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.card,
    minWidth: 80,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: colors.shadowOpacity || 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  brandItemSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  brandLogo: {
    width: 80,
    height: 60,
    borderRadius: 20,
    marginBottom: 8,
    resizeMode:"contain"
  },
  brandLogoFallback: {
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  brandInitials: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
  },
  brandName: {
    fontSize: 12,
    color: colors.text,
    textAlign: 'center',
  },
  brandNameSelected: {
    color: '#FFFFFF',
  },

  categoryTabs: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    gap: 12,
    paddingRight: isRTL ? 0 : 24,
    paddingLeft: isRTL ? 24 : 0,
    marginBottom: 1,
  },
  categoryTab: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: colors.shadowOpacity || 0.1,
    shadowRadius: 2,
    elevation: 1,
  },
  categoryTabActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  categoryTabActiveOutline: {
    backgroundColor: colors.card,
    borderColor: colors.primary,
    borderWidth: 2,
  },
  categoryTabText: {
    fontSize: 14,
    color: colors.textSecondary,
  },
  categoryTabTextActive: {
    color: '#FFFFFF',
  },
  categoryTabTextOutlineActive: {
    color: colors.primary,
  },
  loadingContainer: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    gap: 8,
  },
  loadingText: {
    fontSize: 14,
  },
  emptyStateContainer: {
    alignItems: 'center',
    paddingVertical: 40,
    paddingHorizontal: 32,
  },
  emptyStateIcon: {
    marginBottom: 16,
    opacity: 0.6,
  },
  emptyStateTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 8,
    textAlign: 'center',
  },
  emptyStateMessage: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
  },
  clearFiltersButton: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  clearFiltersButtonText: {
    fontSize: 14,
    fontWeight: '600',
  },
});

export default React.memo(FilterManager);