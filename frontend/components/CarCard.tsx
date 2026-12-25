import React, { useState, useCallback, useMemo, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, InteractionManager } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { apiWithCache } from '../services/api';
import { useTheme } from '../contexts/ThemeContext';
import { useLanguage } from '../contexts/LanguageContext';
import CachedImage from './ui/CachedImage';
import { useNetworkStatus } from '../utils/offlineUtils';
import { isCarCached } from '../utils/carCacheUtils';
import { useInteractionLock, waitForInteractionOverlay } from '../contexts/InteractionLockContext';

interface CarCardProps {
  car: any;
  onPress?: () => void;
  style?: any;
  imageRefreshToken?: number; // bump to force image reloads on refresh
}

// Enhanced fallback images with better quality and variety
const FALLBACK_IMAGE = 'https://images.unsplash.com/photo-1494976388531-d1058494cdd8?w=800&h=600&fit=crop&crop=center';
// Remove BMW placeholder - use generic car placeholder instead
const PLACEHOLDER_IMAGE = '';

const CarCard: React.FC<CarCardProps> = ({ car, onPress, style, imageRefreshToken }) => {
  const { colors } = useTheme();
  const { isRTL, t } = useLanguage();
  const queryClient = useQueryClient();
  const [isNavigating, setIsNavigating] = useState(false);
  const [isCarCachedOffline, setIsCarCachedOffline] = useState(true);
  const { isOnline } = useNetworkStatus();
  const { lock, isLocked } = useInteractionLock();
  const lockReleaseRef = useRef<(() => void) | null>(null);

  // Enhanced data validation and extraction with better fallbacks
  const carId = car?._id || car?.id;

  // Check if car is cached for offline access
  React.useEffect(() => {
    if (!isOnline && carId) {
      isCarCached(carId).then(setIsCarCachedOffline);
    } else {
      setIsCarCachedOffline(true);
    }
  }, [isOnline, carId]);
  const carName = car?.name?.trim() || car?.title?.trim() || 'Car Name Not Available';
  
  // Enhanced price formatting with validation
  const getFormattedPrice = () => {
    if (!car?.price || typeof car.price !== 'number' || car.price <= 0) {
      return 'Price Not Available';
    }
    
    try {
      return `$${car.price.toLocaleString()}`;
    } catch (error) {
      return `$${car.price}`;
    }
  };
  
  // Enhanced image URL handling with multiple fallback strategies
  const getImageUrl = () => {
    // Priority: mainImage -> image -> images array -> data quality check -> fallback
    let imageUrl = null;
    
    if (car?.mainImage?.trim()) {
      imageUrl = car.mainImage.trim();
    } else if (car?.image?.trim()) {
      imageUrl = car.image.trim();
    } else if (car?.images && Array.isArray(car.images) && car.images.length > 0) {
      const firstImage = car.images[0];
      imageUrl = (typeof firstImage === 'string' ? firstImage : firstImage?.url)?.trim();
    }
    
    // Validate URL format
    if (imageUrl) {
      try {
        new URL(imageUrl);
        return imageUrl;
      } catch (error) {
        console.warn(`Invalid image URL for car ${carId}: ${imageUrl}`);
      }
    }
    
    // Use data quality indicator if available
    if (car?.dataQuality?.hasValidImage === false) {
      return FALLBACK_IMAGE;
    }
    
    // Final fallback
    return FALLBACK_IMAGE;
  };

  // Enhanced specifications handling with better validation
  const getSpecifications = () => {
    const specs = car?.specifications || {};
    const rootSpecs = car || {}; // Some data might be at root level
    
    return {
      horsepower: specs.horsepower || rootSpecs.horsepower || null,
      transmission: specs.transmission || rootSpecs.transmission || null,
      seats: specs.seats || rootSpecs.seats || null,
      engine: specs.engine || rootSpecs.engine || null,
      fuelType: specs.fuelType || rootSpecs.fuelType || null
    };
  };

  // Enhanced brand and category name handling with validation
  const getBrandName = () => {
    if (car?.brandId?.name?.trim()) return car.brandId.name.trim();
    if (car?.brand?.name?.trim()) return car.brand.name.trim();
    if (typeof car?.brand === 'string' && car.brand.trim()) return car.brand.trim();
    if (car?.brandName?.trim()) return car.brandName.trim();
    return null;
  };

  const getCategoryName = () => {
    if (car?.categoryId?.name?.trim()) return car.categoryId.name.trim();
    if (car?.category?.name?.trim()) return car.category.name.trim();
    if (typeof car?.category === 'string' && car.category.trim()) return car.category.trim();
    if (car?.categoryName?.trim()) return car.categoryName.trim();
    return null;
  };

  // Enhanced press handler with immediate navigation and prefetching
  const handlePress = useCallback(async () => {
    if (isNavigating || isLocked) return; // Prevent double-tap

    if (onPress) {
      onPress();
      return;
    }
    
    if (!carId) return;

    // Check if offline and car is not cached
    if (!isOnline && !isCarCachedOffline) {
      // Don't navigate - user will see the offline indicator
      return;
    }
    
    const releaseLock = lock({
      type: 'loading_details',
      message: t?.('common.loadingCarDetails') || 'Loading car details...'
    });

    if (!releaseLock) {
      return;
    }

    if (lockReleaseRef.current) {
      return;
    }

    lockReleaseRef.current = releaseLock;
    setIsNavigating(true);

    try {
      await waitForInteractionOverlay();
      router.push(`/car/${carId}`);

      // Prefetch car data in background after navigation
      InteractionManager.runAfterInteractions(async () => {
        const response = await apiWithCache.get(`/cars/${carId}`, {
          useCache: true,
          cacheTTL: 5 * 60 * 1000 // 5 minutes
        });
        queryClient.prefetchQuery({
          queryKey: ['car', carId],
          queryFn: () => response.data,
          staleTime: 1000 * 60 * 2, // 2 minutes
        });
      });

      // Reset navigation state after navigation
      setTimeout(() => {
        setIsNavigating(false);
        lockReleaseRef.current?.();
        lockReleaseRef.current = null;
      }, 120);
    } catch (error) {
      console.warn(`Navigation error for car ${carId}:`, error);
      setIsNavigating(false);
      lockReleaseRef.current?.();
      lockReleaseRef.current = null;
    }
  }, [carId, onPress, queryClient, isNavigating, lock, t, isLocked]);

  React.useEffect(() => {
    return () => {
      lockReleaseRef.current?.();
      lockReleaseRef.current = null;
    };
  }, []);

  const imageUrl = getImageUrl();
  const specs = getSpecifications();
  const brandName = getBrandName();
  const categoryName = getCategoryName();
  const formattedPrice = getFormattedPrice();

  // Check if car has minimal required data
  const hasMinimalData = carId && carName !== 'Car Name Not Available';
  const isDataIncomplete = car?.dataQuality?.isComplete === false;

  const styles = useMemo(() => createStyles(colors, isRTL), [colors, isRTL]);

  const cardDisabled = isNavigating || isLocked;

  return (
    <TouchableOpacity
      style={[
        styles.carCard, 
        style,
        !hasMinimalData && styles.incompleteCard,
        cardDisabled && styles.navigatingCard,
      ]}
      onPress={handlePress}
      activeOpacity={cardDisabled ? 1 : 0.8}
      disabled={cardDisabled}
    >
      <View style={styles.imageContainer}>
        <CachedImage 
          source={{ uri: imageUrl }} 
          style={styles.carImage}
          priority="normal"
          cacheBuster={car?.updatedAt || car?.createdAt || car?.lastModified}
          retrySignal={imageRefreshToken}
          transitionMs={0}
        />
        {isDataIncomplete ? (
          <View style={styles.qualityIndicator}>
            <Ionicons name="warning" size={12} color="#FFA500" />
          </View>
        ) : null}
        {!isOnline && !isCarCachedOffline ? (
          <View style={styles.offlineIndicator}>
            <Ionicons name="cloud-offline" size={12} color="#FFFFFF" />
            <Text style={styles.offlineText}>Offline</Text>
          </View>
        ) : null}
      </View>
      
      <View style={styles.carInfo}>
        <Text style={styles.carTitle} numberOfLines={2}>
          {carName}
        </Text>
        
        {(brandName || categoryName) ? (
          <Text style={styles.carBrandCategory} numberOfLines={1}>
            {[brandName, categoryName].filter(Boolean).join(' • ')}
          </Text>
        ) : null}
        
        {/* Show placeholder when brand/category missing */}
        {!brandName && !categoryName ? (
          <Text style={styles.carBrandCategoryPlaceholder} numberOfLines={1}>
{t?.('common.brandCategoryNotSpecified') || 'Brand • Category not specified'}
          </Text>
        ) : null}
        
        <Text style={[
          styles.carPrice,
          formattedPrice === 'Price Not Available' && styles.unavailableText
        ]}>
          {formattedPrice}
        </Text>
        
        <View style={styles.carSpecs}>
          {specs.horsepower ? (
            <View style={styles.specItem}>
              <Ionicons name="speedometer" size={14} color={colors.textMuted} />
              <Text style={styles.specText}>{specs.horsepower} {t?.('common.hp') || 'hp'}</Text>
            </View>
          ) : null}
          {specs.transmission ? (
            <View style={styles.specItem}>
              <Ionicons name="car" size={14} color={colors.textMuted} />
              <Text style={styles.specText}>{specs.transmission}</Text>
            </View>
          ) : null}
          {specs.seats ? (
            <View style={styles.specItem}>
              <Ionicons name="people" size={14} color={colors.textMuted} />
              <Text style={styles.specText}>{specs.seats} {t?.('common.seats') || 'Seats'}</Text>
            </View>
          ) : null}
          {specs.engine && !specs.horsepower ? (
            <View style={styles.specItem}>
              <Ionicons name="build" size={14} color={colors.textMuted} />
              <Text style={styles.specText} numberOfLines={1}>{specs.engine}</Text>
            </View>
          ) : null}
          {specs.fuelType ? (
            <View style={styles.specItem}>
              <Ionicons name="flash" size={14} color={colors.textMuted} />
              <Text style={styles.specText}>{specs.fuelType}</Text>
            </View>
          ) : null}
        </View>

        {/* Enhanced placeholder when no specs available */}
        {!specs.horsepower && !specs.transmission && !specs.seats && !specs.engine && !specs.fuelType ? (
          <View style={styles.specItem}>
            <Ionicons name="information-circle" size={14} color={colors.textMuted} />
            <Text style={styles.specText}>{t?.('common.specsComingSoon') || 'Specifications coming soon'}</Text>
          </View>
        ) : null}

        {/* Data quality indicator */}
        {isDataIncomplete ? (
          <View style={styles.dataQualityWarning}>
            <Ionicons name="alert-circle" size={12} color="#FFA500" />
            <Text style={styles.dataQualityText}>{t?.('common.someDetailsMissing') || 'Some details missing'}</Text>
          </View>
        ) : null}
      </View>
      
    </TouchableOpacity>
  );
}

const createStyles = (colors: any, isRTL: boolean = false) => StyleSheet.create({
    carCard: {
      flex: 1,
      backgroundColor: colors.card,
      borderRadius: 16,
      overflow: 'hidden',
      marginHorizontal: 6,
      marginBottom: 12,
      minHeight: 220,
      borderWidth: 1,
      borderColor: colors.border,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: colors.shadowOpacity || 0.1,
      shadowRadius: 4,
      elevation: 4,
    },
    incompleteCard: {
      borderWidth: 1,
      borderColor: colors.border,
      opacity: 0.9,
    },
    lowQualityCard: {
      borderWidth: 1,
      borderColor: '#FFA500',
      borderStyle: 'dashed',
    },
    navigatingCard: {
      opacity: 0.7,
      transform: [{ scale: 0.98 }],
    },
    imageContainer: {
      position: 'relative',
      width: '100%',
      height: 120,
    },
    carImage: {
      width: '100%',
      height: '100%',
      backgroundColor: colors.background,
    },
    imageLoadingOverlay: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: `${colors.background}CC`,
      justifyContent: 'center',
      alignItems: 'center',
    },
    imageErrorOverlay: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: colors.background,
      justifyContent: 'center',
      alignItems: 'center',
    },
    imageErrorText: {
      fontSize: 10,
      color: colors.textMuted,
      marginTop: 4,
    },
    qualityIndicator: {
      position: 'absolute',
      top: 8,
      right: isRTL ? undefined : 8,
      left: isRTL ? 8 : undefined,
      backgroundColor: 'rgba(255, 165, 0, 0.2)',
      borderRadius: 10,
      padding: 4,
    },
    offlineIndicator: {
      position: 'absolute',
      top: 8,
      left: isRTL ? undefined : 8,
      right: isRTL ? 8 : undefined,
      backgroundColor: 'rgba(0, 0, 0, 0.7)',
      borderRadius: 12,
      paddingHorizontal: 8,
      paddingVertical: 4,
      flexDirection: isRTL ? 'row-reverse' : 'row',
      alignItems: 'center',
    },
    offlineText: {
      fontSize: 10,
      color: '#FFFFFF',
      fontWeight: '500',
      marginLeft: isRTL ? 0 : 4,
      marginRight: isRTL ? 4 : 0,
    },
    carInfo: {
      padding: 12,
      flex: 1,
    },
    carTitle: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.text,
      marginBottom: 4,
      minHeight: 20,
      textAlign: isRTL ? 'right' : 'left',
    },
    carBrandCategory: {
      fontSize: 12,
      color: colors.textSecondary,
      marginBottom: 4,
      textAlign: isRTL ? 'right' : 'left',
    },
    carBrandCategoryPlaceholder: {
      fontSize: 12,
      color: colors.textMuted,
      fontStyle: 'italic',
      marginBottom: 4,
      textAlign: isRTL ? 'right' : 'left',
    },
    carPrice: {
      fontSize: 12,
      color: colors.primary,
      fontWeight: '600',
      marginBottom: 8,
      minHeight: 16,
      textAlign: isRTL ? 'right' : 'left',
    },
    unavailableText: {
      color: colors.textMuted,
      fontStyle: 'italic',
    },
    carSpecs: {
      gap: 4,
      flex: 1,
    },
    specItem: {
      flexDirection: isRTL ? 'row-reverse' : 'row',
      alignItems: 'center',
      gap: 4,
    },
    specText: {
      fontSize: 10,
      color: colors.textMuted,
      flex: 1,
      textAlign: isRTL ? 'right' : 'left',
    },
    dataQualityWarning: {
      flexDirection: isRTL ? 'row-reverse' : 'row',
      alignItems: 'center',
      gap: 4,
      marginTop: 4,
      paddingTop: 4,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    dataQualityText: {
      fontSize: 9,
      color: '#FFA500',
      fontStyle: 'italic',
      textAlign: isRTL ? 'right' : 'left',
    },
  });

// Memoized export to reduce unnecessary re-renders in large lists
function areEqual(prev: Readonly<CarCardProps>, next: Readonly<CarCardProps>): boolean {
  if (prev.imageRefreshToken !== next.imageRefreshToken) return false;
  const prevCar = prev.car || {} as any;
  const nextCar = next.car || {} as any;
  const prevId = prevCar._id || prevCar.id;
  const nextId = nextCar._id || nextCar.id;
  if (prevId !== nextId) return false;
  const getLastModified = (c: any) => c?.updatedAt || c?.lastModified || c?.createdAt || '';
  if (getLastModified(prevCar) !== getLastModified(nextCar)) return false;
  const getPrimaryImage = (c: any) => c?.mainImage || c?.image || (Array.isArray(c?.images) && (typeof c.images[0] === 'string' ? c.images[0] : c.images[0]?.url)) || '';
  if (getPrimaryImage(prevCar) !== getPrimaryImage(nextCar)) return false;
  if ((prevCar.price || null) !== (nextCar.price || null)) return false;
  const prevName = (prevCar.name || prevCar.title || '').trim();
  const nextName = (nextCar.name || nextCar.title || '').trim();
  if (prevName !== nextName) return false;
  // If onPress or style references change, it could affect rendering
  if (prev.onPress !== next.onPress) return false;
  if (prev.style !== next.style) return false;
  return true;
}

export default React.memo(CarCard, areEqual);