import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  InteractionManager,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams, useFocusEffect, useNavigation } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDispatch, useSelector } from 'react-redux';
import Slider from '@react-native-community/slider';
import { RootState, AppDispatch } from '../../store';
import { fetchCars, clearAllFilters, applyMultipleFilters } from '../../store/slices/carSlice';
import { fetchBrands } from '../../store/slices/brandSlice';
import { fetchCategories } from '../../store/slices/categorySlice';
import { useTheme } from '../../contexts/ThemeContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { useInteractionLock } from '../../contexts/InteractionLockContext';
import Button from '../../components/ui/Button';
import LoadingIndicator from '../../components/ui/LoadingIndicator';
import { CustomAlert } from '../../components/CustomAlert';

interface FilterState {
  searchQuery: string;
  brandId: string;
  categoryId: string;
  minPrice: number;
  maxPrice: number;
  minYear: number;
  maxYear: number;
  transmission: string;
  fuelType: string;
  minSeats: number;
  maxSeats: number;
}

function AdvancedSearchScreenComponent() {
  const dispatch = useDispatch<AppDispatch>();
  const { colors } = useTheme();
  const { t, isRTL } = useLanguage();
  const [isScreenReady, setIsScreenReady] = useState(false);
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { withLock, isLocked } = useInteractionLock();

  // Defer heavy operations until after navigation is complete
  useEffect(() => {
    const task = InteractionManager.runAfterInteractions(() => {
      setIsScreenReady(true);
    });
    
    return () => task.cancel();
  }, []);
  const params = useLocalSearchParams();

  const { isLoading, cars } = useSelector((state: RootState) => state.cars);
  const { brands, isLoading: brandsLoading } = useSelector((state: RootState) => state.brands);
  const { categories, isLoading: categoriesLoading } = useSelector((state: RootState) => state.categories);

  const currentYear = new Date().getFullYear();
  
  // Calculate dynamic limits based on actual car data
  const carLimits = React.useMemo(() => {
    if (!cars || !Array.isArray(cars) || cars.length === 0) {
      return {
        minPrice: 1000,
        maxPrice: 500000,
        minYear: 2000,
        maxYear: currentYear + 1,
        minSeats: 2,
        maxSeats: 8
      };
    }
    
    const prices = cars.map(car => car.price).filter((price): price is number => price != null && price > 0);
    const years = cars.map(car => car.year).filter((year): year is number => year != null && year > 0);
    const seats = cars.map(car => car.seats).filter((seat): seat is number => seat != null && seat > 0);
    
    return {
      minPrice: prices.length > 0 ? Math.min(...prices) : 1000,
      maxPrice: prices.length > 0 ? Math.max(...prices) : 500000,
      minYear: years.length > 0 ? Math.min(...years) : 2000,
      maxYear: years.length > 0 ? Math.max(...years) : currentYear + 1,
      minSeats: seats.length > 0 ? Math.min(...seats) : 2,
      maxSeats: seats.length > 0 ? Math.max(...seats) : 8
    };
  }, [cars, currentYear]);
  
  const [filters, setFilters] = useState<FilterState>({
    searchQuery: (params.query as string) || '',
    brandId: '',
    categoryId: '',
    minPrice: carLimits.minPrice,
    maxPrice: carLimits.maxPrice,
    minYear: carLimits.minYear,
    maxYear: carLimits.maxYear,
    transmission: '',
    fuelType: '',
    minSeats: carLimits.minSeats,
    maxSeats: carLimits.maxSeats,
  });

  const [showResults, setShowResults] = useState(false);

  const transmissionOptions = [
    { value: '', label: t('search.allTransmissions') || 'All Transmissions' },
    { value: 'Manual', label: t('search.manual') || 'Manual' },
    { value: 'Automatic', label: t('search.automatic') || 'Automatic' },
    { value: 'CVT', label: t('search.cvt') || 'CVT' },
    { value: 'Semi-Automatic', label: t('search.semiAutomatic') || 'Semi-Automatic' },
  ];

  const fuelTypeOptions = [
    { value: '', label: t('search.allFuelTypes') || 'All Fuel Types' },
    { value: 'Gasoline', label: t('search.gasoline') || 'Gasoline' },
    { value: 'Diesel', label: t('search.diesel') || 'Diesel' },
    { value: 'Electric', label: t('search.electric') || 'Electric' },
    { value: 'Hybrid', label: t('search.hybrid') || 'Hybrid' },
    { value: 'Plug-in Hybrid', label: t('search.pluginHybrid') || 'Plug-in Hybrid' },
    { value: 'Hydrogen', label: t('search.hydrogen') || 'Hydrogen' },
  ];

  useFocusEffect(
    React.useCallback(() => {
      if (!isScreenReady) return;
      const promises = [];
      if (brands.length === 0) {
        promises.push(dispatch(fetchBrands({} as any)));
      }
      if (categories.length === 0) {
        promises.push(dispatch(fetchCategories({} as any)));
      }
      if (cars.length === 0) {
        promises.push(dispatch(fetchCars({})));
      }
    }, [dispatch, brands.length, categories.length, cars.length, isScreenReady])
  );

  // Update filters when carLimits change
  useEffect(() => {
    setFilters(prev => ({
      ...prev,
      minPrice: carLimits.minPrice,
      maxPrice: carLimits.maxPrice,
      minYear: carLimits.minYear,
      maxYear: carLimits.maxYear,
      minSeats: carLimits.minSeats,
      maxSeats: carLimits.maxSeats,
    }));
  }, [carLimits]);

  const handleSearch = useCallback(async () => {
    await withLock(async () => {
      const appliedFilters = [] as {
        type: string;
        value: any;
        label: string;
      }[];

      if (filters.searchQuery.trim()) {
        appliedFilters.push({
          type: 'search',
          value: filters.searchQuery.trim(),
          label: `Search: "${filters.searchQuery.trim()}"`,
        });
      }

      if (filters.brandId) {
        const brand = brands.find(b => b._id === filters.brandId);
        appliedFilters.push({
          type: 'brand',
          value: filters.brandId,
          label: `Brand: ${brand?.name || 'Unknown'}`,
        });
      }

      if (filters.categoryId) {
        const category = categories.find(c => c._id === filters.categoryId);
        appliedFilters.push({
          type: 'category', 
          value: filters.categoryId,
          label: `Category: ${category?.name || 'Unknown'}`,
        });
      }

      if (filters.minPrice > 1000 || filters.maxPrice < 500000) {
        appliedFilters.push({
          type: 'priceRange',
          value: { min: filters.minPrice, max: filters.maxPrice },
          label: `Price: $${filters.minPrice.toLocaleString()} - $${filters.maxPrice.toLocaleString()}`,
        });
      }

      if (filters.minYear > 2000 || filters.maxYear < currentYear + 1) {
        appliedFilters.push({
          type: 'yearRange',
          value: { min: filters.minYear, max: filters.maxYear },
          label: `Year: ${filters.minYear} - ${filters.maxYear}`,
        });
      }

      if (filters.transmission) {
        appliedFilters.push({
          type: 'transmission',
          value: filters.transmission,
          label: `Transmission: ${filters.transmission}`,
        });
      }

      if (filters.fuelType) {
        appliedFilters.push({
          type: 'fuelType',
          value: filters.fuelType,
          label: `Fuel: ${filters.fuelType}`,
        });
      }

      if (filters.minSeats > 2 || filters.maxSeats < 8) {
        appliedFilters.push({
          type: 'seatsRange',
          value: { min: filters.minSeats, max: filters.maxSeats },
          label: `Seats: ${filters.minSeats} - ${filters.maxSeats}`,
        });
      }

      try {
        await dispatch(applyMultipleFilters(appliedFilters));
        setShowResults(true);
        router.push('/(tabs)');
      } catch (error) {
        CustomAlert.alert(
          t('search.searchFailed') || 'Search Failed',
          t('search.searchError') || 'An error occurred while searching. Please try again.',
          [{ text: t('common.ok') || 'OK' }]
        );
      }
    }, {
      type: 'loading_details',
      message: t('filters.applyingFilters') || 'Applying filters...',
    });
  }, [withLock, filters, brands, categories, currentYear, dispatch, t]);

  const handleClearAll = () => {
    setFilters({
      searchQuery: '',
      brandId: '',
      categoryId: '',
      minPrice: carLimits.minPrice,
      maxPrice: carLimits.maxPrice,
      minYear: carLimits.minYear,
      maxYear: carLimits.maxYear,
      transmission: '',
      fuelType: '',
      minSeats: carLimits.minSeats,
      maxSeats: carLimits.maxSeats,
    });
    dispatch(clearAllFilters());
  };

  const renderSelectOption = (
    options: { value: string; label: string }[],
    selectedValue: string,
    onSelect: (value: string) => void,
    title: string
  ) => (
    <View style={styles.filterSection}>
      <Text style={styles.filterTitle}>{title}</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={[ isRTL && styles.rtlFlip]}
        contentContainerStyle={styles.optionsContent}
      >
        {options.map((option) => (
          <TouchableOpacity
            key={option.value}
            style={[
              styles.optionButton,
              selectedValue === option.value && styles.optionButtonSelected,
              isRTL && styles.rtlUnflip,
            ]}
            onPress={() => onSelect(option.value)}
            disabled={isLocked}
            activeOpacity={isLocked ? 1 : 0.8}
          >
            <Text
              style={[
                styles.optionText,
                selectedValue === option.value && styles.optionTextSelected,
              ]}
            >
              {option.label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );

  const renderRangeSlider = (
    title: string,
    minValue: number,
    maxValue: number,
    currentMin: number,
    currentMax: number,
    onMinChange: (value: number) => void,
    onMaxChange: (value: number) => void,
    step: number = 1,
    formatValue: (value: number) => string = (v) => v.toString()
  ) => (
    <View style={styles.filterSection}>
      <Text style={styles.filterTitle}>{title}</Text>
      <View style={styles.rangeContainer}>
        <View style={styles.rangeLabels}>
          <Text style={styles.rangeLabel}>{formatValue(currentMin)}</Text>
          <Text style={styles.rangeLabel}>{formatValue(currentMax)}</Text>
        </View>
        <View style={styles.slidersContainer}>
          <View style={styles.sliderWrapper}>
            <Text style={styles.sliderLabel}>{t('search.min') || 'Min'}</Text>
            <Slider
              style={styles.slider}
              minimumValue={minValue}
              maximumValue={maxValue}
              step={step}
              value={currentMin}
              onValueChange={onMinChange}
              onSlidingComplete={onMinChange}
              minimumTrackTintColor={colors.primary}
              maximumTrackTintColor={colors.border}
              thumbTintColor={colors.primary}
            />
          </View>
          <View style={styles.sliderWrapper}>
            <Text style={styles.sliderLabel}>{t('search.max') || 'Max'}</Text>
            <Slider
              style={styles.slider}
              minimumValue={minValue}
              maximumValue={maxValue}
              step={step}
              value={currentMax}
              onValueChange={onMaxChange}
              onSlidingComplete={onMaxChange}
              minimumTrackTintColor={colors.primary}
              maximumTrackTintColor={colors.border}
              thumbTintColor={colors.primary}
            />
          </View>
        </View>
      </View>
    </View>
  );

  const styles = createStyles(colors, isRTL);

  // Show minimal skeleton while screen is getting ready
  if (!isScreenReady) {
    return (
      <View style={[styles.mainContainer, { justifyContent: 'center', alignItems: 'center' }]}>
        <StatusBar style={colors.statusBar as any} />
      </View>
    );
  }

  return (
    <View style={styles.mainContainer}>
      <StatusBar style={colors.statusBar as any} />

      {/* Header */}
      <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton} disabled={isLocked} activeOpacity={isLocked ? 1 : 0.7}>
            <Ionicons
              name={isRTL ? "chevron-forward" : "chevron-back"}
              size={24}
              color={colors.text}
            />
          </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('search.advancedSearch') || 'Advanced Search'}</Text>
        <TouchableOpacity onPress={handleClearAll} style={styles.clearButton} disabled={isLocked} activeOpacity={isLocked ? 1 : 0.7}>
          <Text style={styles.clearButtonText}>{t('search.clearAll') || 'Clear All'}</Text>
        </TouchableOpacity>
      </View>

      {/* Content Container */}
      <View style={styles.contentContainer}>
        <ScrollView style={styles.content} showsVerticalScrollIndicator={false} contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom === 0 ? 70 : 60 + insets.bottom }]}>
          {/* Search Query */}
          <View style={styles.filterSection}>
            <Text style={styles.filterTitle}>{t('search.searchQuery') || 'Search Keywords'}</Text>
            <View style={styles.searchInputContainer}>
              <Ionicons name="search" size={20} color={colors.textMuted} style={styles.searchIcon} />
              <TextInput
                style={styles.searchInput}
                numberOfLines={1}
                placeholder={t('search.enterKeywords') || 'Enter car name, features...'}
                placeholderTextColor={colors.textMuted}
                value={filters.searchQuery}
                onChangeText={(text) => setFilters({ ...filters, searchQuery: text })}
                autoCorrect={false}
                autoCapitalize="none"
              />
            </View>
          </View>

          {/* Brand Selection */}
          <View style={styles.filterSection}>
            <Text style={styles.filterTitle}>{t('search.brand') || 'Brand'}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={[isRTL && styles.rtlFlip]}>
              <TouchableOpacity
                style={[styles.optionButton, !filters.brandId && styles.optionButtonSelected, isRTL && styles.rtlUnflip]}
                onPress={() => setFilters({ ...filters, brandId: '' })}
                disabled={isLocked}
                activeOpacity={isLocked ? 1 : 0.8}
              >
                <Text style={[styles.optionText, !filters.brandId && styles.optionTextSelected]}>
                  {t('search.allBrands') || 'All Brands'}
                </Text>
              </TouchableOpacity>
              {brandsLoading ? (
                <View style={styles.loadingOption}>
                  <ActivityIndicator size="small" color={colors.primary} />
                  <Text style={styles.loadingText}>{t('common.loading') || 'Loading...'}</Text>
                </View>
              ) : (
                brands.map((brand) => (
                  <TouchableOpacity
                    key={brand._id}
                    style={[
                      styles.optionButton,
                      filters.brandId === brand._id && styles.optionButtonSelected,
                      isRTL && styles.rtlUnflip,
                    ]}
                    onPress={() => setFilters({ ...filters, brandId: brand._id })}
                    disabled={isLocked}
                    activeOpacity={isLocked ? 1 : 0.8}
                  >
                    <Text
                      style={[
                        styles.optionText,
                        filters.brandId === brand._id && styles.optionTextSelected,
                      ]}
                    >
                      {brand.name}
                    </Text>
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>
          </View>

          {/* Category Selection */}
          <View style={styles.filterSection}>
            <Text style={styles.filterTitle}>{t('search.category') || 'Category'}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={[isRTL && styles.rtlFlip]}>
              <TouchableOpacity
                style={[styles.optionButton, !filters.categoryId && styles.optionButtonSelected, isRTL && styles.rtlUnflip]}
                onPress={() => setFilters({ ...filters, categoryId: '' })}
                disabled={isLocked}
                activeOpacity={isLocked ? 1 : 0.8}
              >
                <Text style={[styles.optionText, !filters.categoryId && styles.optionTextSelected]}>
                  {t('search.allCategories') || 'All Categories'}
                </Text>
              </TouchableOpacity>
              {categoriesLoading ? (
                <View style={styles.loadingOption}>
                  <ActivityIndicator size="small" color={colors.primary} />
                  <Text style={styles.loadingText}>{t('common.loading') || 'Loading...'}</Text>
                </View>
              ) : (
                categories.map((category) => (
                  <TouchableOpacity
                    key={category._id}
                    style={[
                      styles.optionButton,
                      filters.categoryId === category._id && styles.optionButtonSelected,
                      isRTL && styles.rtlUnflip,
                    ]}
                    onPress={() => setFilters({ ...filters, categoryId: category._id })}
                    disabled={isLocked}
                    activeOpacity={isLocked ? 1 : 0.8}
                  >
                    <Text
                      style={[
                        styles.optionText,
                        filters.categoryId === category._id && styles.optionTextSelected,
                      ]}
                    >
                      {category.name}
                    </Text>
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>
          </View>

          {/* Price Range */}
          {renderRangeSlider(
            t('search.priceRange') || 'Price Range',
            carLimits.minPrice,
            carLimits.maxPrice,
            filters.minPrice,
            filters.maxPrice,
            (value) => setFilters({ ...filters, minPrice: value }),
            (value) => setFilters({ ...filters, maxPrice: value }),
            Math.max(1000, Math.round((carLimits.maxPrice - carLimits.minPrice) / 100)),
            (value) => `$${value.toLocaleString()}`
          )}

          {/* Year Range */}
          {renderRangeSlider(
            t('search.yearRange') || 'Year Range',
            carLimits.minYear,
            carLimits.maxYear,
            filters.minYear,
            filters.maxYear,
            (value) => setFilters({ ...filters, minYear: Math.round(value) }),
            (value) => setFilters({ ...filters, maxYear: Math.round(value) }),
            1
          )}

          {/* Transmission */}
          {renderSelectOption(
            transmissionOptions,
            filters.transmission,
            (value) => setFilters({ ...filters, transmission: value }),
            t('search.transmission') || 'Transmission'
          )}

          {/* Fuel Type */}
          {renderSelectOption(
            fuelTypeOptions,
            filters.fuelType,
            (value) => setFilters({ ...filters, fuelType: value }),
            t('search.fuelType') || 'Fuel Type'
          )}

          {/* Seats Range */}
          {renderRangeSlider(
            t('search.seatsRange') || 'Number of Seats',
            carLimits.minSeats,
            carLimits.maxSeats,
            filters.minSeats,
            filters.maxSeats,
            (value) => setFilters({ ...filters, minSeats: Math.round(value) }),
            (value) => setFilters({ ...filters, maxSeats: Math.round(value) }),
            1
          )}

            {/* Search Button */}
       
          <TouchableOpacity
            style={styles.searchButtonTouchable}
            onPress={handleSearch}
            disabled={isLoading || isLocked}
            activeOpacity={isLoading || isLocked ? 1 : 0.8}
          >
            {isLoading || isLocked ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.searchButtonText}>
                {t('search.searchCars') || 'Search Cars'}
              </Text>
            )}
          </TouchableOpacity>
        
        </ScrollView>
      </View>
    </View>
  );
}

const createStyles = (colors: any, isRTL: boolean = false) =>
  StyleSheet.create({
    mainContainer: {
      flex: 1,
      backgroundColor: colors.background,
    },
    contentContainer: {
      flex: 1,
    },
    header: {
      flexDirection: isRTL ? 'row-reverse' : 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 12,
      paddingTop: 40,
      paddingBottom: 26,
      borderBottomColor: colors.border,
    },
    backButton: {
      padding: 8,
    },
    headerTitle: {
      fontSize: 22,
      fontWeight: '600',
      color: colors.text,
      flex: 1,
      textAlign: 'center',
      left: 20,
    },
    clearButton: {
      padding: 8,
    },
    clearButtonText: {
      color: colors.primary,
      fontSize: 16,
      fontWeight: '400',
    },
    content: {
      flex: 1,
      paddingHorizontal: 16,
      marginBottom: 60,
    },
    scrollContent: {
      paddingBottom: 80, // Space for bottom navigation + footer
    },
    filterSection: {
      marginBottom: 24,
    },
    filterTitle: {
      fontSize: 16,
      fontWeight: '600',
      color: colors.text,
      marginBottom: 12,
      textAlign: isRTL ? 'right' : 'left',
    },
    searchInputContainer: {
      flexDirection: isRTL ? 'row-reverse' : 'row',
      alignItems: 'center',
      backgroundColor: colors.card,
      borderRadius: 12,
      paddingHorizontal: 16,
      height: 48,
      borderWidth: 1,
      borderColor: colors.border,
    },
    searchIcon: {
      marginRight: isRTL ? 0 : 12,
      marginLeft: isRTL ? 12 : 0,
    },
    searchInput: {
      flex: 1,
      fontSize: 16,
      color: colors.text,
      textAlign: isRTL ? 'right' : 'left',
    },
    optionsContent: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingVertical: 2,
    },
    // Flip helpers to start horizontal scroll from right in RTL
    rtlFlip: {
      transform: [{ scaleX: -1 }],
    },
    rtlUnflip: {
      transform: [{ scaleX: -1 }],
    },
    optionButton: {
      backgroundColor: colors.card,
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderRadius: 20,
      marginRight: isRTL ? 0 : 15,
      marginLeft: isRTL ? 15 : 0,
      borderWidth: 1,
      borderColor: colors.border,
    },
    optionButtonSelected: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    optionText: {
      fontSize: 14,
      color: colors.text,
      fontWeight: '500',
    },
    optionTextSelected: {
      color: '#FFFFFF',
    },
    rangeContainer: {
      backgroundColor: colors.card,
      borderRadius: 12,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.border,
    },
    rangeLabels: {
      flexDirection: isRTL ? 'row-reverse' : 'row',
      justifyContent: 'space-between',
      marginBottom: 16,
    },
    rangeLabel: {
      fontSize: 16,
      fontWeight: '600',
      color: colors.primary,
    },
    slidersContainer: {
      gap: 16,
    },
    sliderWrapper: {
      gap: 8,
    },
    sliderLabel: {
      fontSize: 14,
      color: colors.textSecondary,
      fontWeight: '500',
      textAlign: isRTL ? 'right' : 'left',
    },
    slider: {
      height: 40,
    },
   
    searchButtonTouchable: {
      backgroundColor: colors.primary,
      paddingVertical: 16,
      paddingHorizontal: 24,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.2,
      shadowRadius: 4,
      elevation: 4,
    },
    searchButtonText: {
      color: '#FFFFFF',
      fontSize: 16,
      fontWeight: '600',
    },
    loadingOption: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingVertical: 12,
      backgroundColor: colors.card,
      borderRadius: 20,
      marginRight: 8,
      gap: 8,
    },
    loadingText: {
      fontSize: 14,
      color: colors.textSecondary,
    },
  });

// Export memoized version for better performance
export default React.memo(AdvancedSearchScreenComponent);
