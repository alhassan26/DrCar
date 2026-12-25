import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Dimensions, FlatList, LayoutChangeEvent, Animated, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTheme } from '../contexts/ThemeContext';
import { useLanguage } from '../contexts/LanguageContext';
import { Car } from '../store/slices/carSlice';
import SkeletonLoader from './SkeletonLoader';
import CachedImage from './ui/CachedImage';
// Note: Featured images are already preloaded from Home. Avoid duplicating preloads here.
import { useNetworkStatus } from '../utils/offlineUtils';
import { isCarCached } from '../utils/carCacheUtils';
import { useInteractionLock, waitForInteractionOverlay } from '../contexts/InteractionLockContext';

const { width: screenWidth } = Dimensions.get('window');

interface HeroSectionProps {
  featuredCars: Car[];
  isLoading: boolean;
  error: string | null;
  onRetry?: () => void;
  imageRefreshToken?: number;
}

// Offline-aware hero card (mirrors CarCard offline UX)
function FeaturedCarCard({ featuredCar, colors, t, isRTL, styles, onNavigate, imageRefreshToken, cardWidth, isInteractionLocked }: any) {
  const { isOnline } = useNetworkStatus();
  const [isCarCachedOffline, setIsCarCachedOffline] = React.useState(true);

  React.useEffect(() => {
    if (!isOnline && featuredCar?._id) {
      isCarCached(featuredCar._id).then(setIsCarCachedOffline);
    } else {
      setIsCarCachedOffline(true);
    }
  }, [isOnline, featuredCar?._id]);

  const imageUrl = featuredCar.mainImage || featuredCar.image || (featuredCar.images && featuredCar.images[0]?.url);
  const carName = featuredCar.name || featuredCar.title || 'Featured Car';
  const horsepower = featuredCar.specifications?.horsepower || featuredCar.horsepower;
  const transmission = featuredCar.specifications?.transmission || featuredCar.transmission;
  const brandName = featuredCar.brand?.name || featuredCar.brandId?.name;
  const categoryName = featuredCar.category?.name || featuredCar.categoryId?.name;

  const disabled = (!isOnline && !isCarCachedOffline) || isInteractionLocked;

  return (
    <TouchableOpacity
      style={[styles.featuredCar, { width: cardWidth }]}
      onPress={() => (onNavigate ? onNavigate(featuredCar._id) : router.push(`/car/${featuredCar._id}`))}
      activeOpacity={disabled ? 1 : 0.9}
      disabled={disabled}
    >
      {/* Car Image */}
      <View style={styles.imageContainer}>
        {imageUrl ? (
          <>
            <CachedImage
              source={{ uri: imageUrl }}
              style={styles.featuredCarImage}
              cacheBuster={featuredCar?.updatedAt || featuredCar?.lastModified}
              retrySignal={imageRefreshToken}
              priority="high"
              transitionMs={0}
            />
            {/* Subtle overlay for better badge visibility */}
            <View style={styles.imageOverlay} />
          </>
        ) : (
          <View style={[styles.placeholderImage, { backgroundColor: colors.surface }]}>
            <Ionicons name="car-sport" size={48} color={colors.textMuted} />
            <Text style={[styles.placeholderText, { color: colors.textMuted }]}>
              {t('common.noImageAvailable') || 'No Image Available'}
            </Text>
          </View>
        )}

        {/* Featured Badge - Always show */}
        <View style={[styles.featuredBadge, { backgroundColor: colors.primary }]}>
          <Ionicons name="star" size={10} color="#FFFFFF" />
          <Text style={[styles.featuredBadgeText, { color: '#FFFFFF' }]}>
            {t('hero.featured') || 'Featured'}
          </Text>
        </View>

        {/* Offline indicator (same as CarCard) */}
        {!isOnline && !isCarCachedOffline ? (
          <View style={styles.offlineIndicator}>
            <Ionicons name="cloud-offline" size={12} color="#FFFFFF" />
            <Text style={styles.offlineText}>Offline</Text>
          </View>
        ) : null}
      </View>

      {/* Car Information */}
      <View style={styles.featuredCarInfo}>
        <View style={styles.topContent}>
          <View style={styles.carHeader}>
            <Text style={[styles.featuredCarTitle, { color: colors.text }]} numberOfLines={2}>
              {carName}
            </Text>
            <Text style={[styles.featuredCarPrice, { color: colors.primary }]}>
              ${featuredCar.price?.toLocaleString() || 'N/A'} USD
            </Text>
          </View>

          {/* Brand and Category */}
          <View style={styles.carMeta}>
            <View style={styles.metaItem}>
              <Ionicons name="business" size={14} color={colors.primary} />
              <Text style={[styles.metaText, { color: colors.textSecondary }]}>
                {brandName || 'Premium Brand'}
              </Text>
            </View>
            <View style={styles.metaItem}>
              <Ionicons name="pricetag" size={14} color={colors.primary} />
              <Text style={[styles.metaText, { color: colors.textSecondary }]}>
                {categoryName || 'Luxury'}
              </Text>
            </View>
          </View>

          {/* Description */}
          <Text style={[styles.featuredCarDescription, { color: colors.textSecondary }]} numberOfLines={2}>
            {featuredCar.description && featuredCar.description.trim()
              ? featuredCar.description.trim()
              : `The ${carName} ${featuredCar.year ? `(${featuredCar.year})` : ''} is a premium vehicle featuring advanced technologies and exceptional performance.`}
          </Text>
        </View>

        <View style={styles.bottomContent}>
          {/* Specifications */}
          <View style={styles.featuredCarSpecs}>
            <View style={styles.specItem}>
              <Ionicons name="speedometer" size={16} color={colors.primary} />
              <View style={styles.specContent}>
                <Text style={[styles.featuredSpecText, { color: colors.textSecondary }]}>{t('home.horsepower') || 'Horsepower'}</Text>
                <Text style={[styles.featuredSpecValue, { color: colors.text }]}>
                  {horsepower || '335'} hp
                </Text>
              </View>
            </View>
            <View style={styles.specItem}>
              <Ionicons name="car" size={16} color={colors.primary} />
              <View style={styles.specContent}>
                <Text style={[styles.featuredSpecText, { color: colors.textSecondary }]}>{t('home.transmission') || 'Transmission'}</Text>
                <Text style={[styles.featuredSpecValue, { color: colors.text }]}>
                  {transmission || 'Automatic'}
                </Text>
              </View>
            </View>
          </View>

          {/* CTA */}
          <TouchableOpacity
            style={[styles.callUsButton, { backgroundColor: colors.primary }]}
            onPress={() => (onNavigate ? onNavigate(featuredCar._id) : router.push(`/car/${featuredCar._id}`))}
            activeOpacity={disabled ? 1 : 0.8}
            disabled={disabled}
          >
            <Text style={[styles.callUsButtonText, { color: '#FFFFFF' }]}>
              {t('hero.viewDetails') || 'View Details'}
            </Text>
            <Ionicons name={isRTL ? 'arrow-back' : 'arrow-forward'} size={16} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      </View>
    </TouchableOpacity>
  );
}

function HeroSection({ featuredCars, isLoading, error, onRetry, imageRefreshToken }: HeroSectionProps) {
  const { colors } = useTheme();
  const { t, isRTL } = useLanguage();
  const [containerWidth, setContainerWidth] = useState<number>(screenWidth);
  const { lock, isLocked } = useInteractionLock();
  const lockReleaseRef = useRef<(() => void) | null>(null);

  // Calculate dynamic gap based on number of cars (unlimited)
  const calculateGap = (carCount: number) => {
    if (carCount <= 1) return 0;
    if (carCount === 2) return 10;
    if (carCount === 3) return 15;
    if (carCount === 4) return 16;
    if (carCount === 5) return 18;
    // For more than 5 cars, increase gap progressively
    return Math.min(25, 18 + (carCount - 5) * 1.5);
  };

  const dynamicGap = calculateGap(featuredCars?.length || 0);
  const styles = createStyles(colors, isRTL, dynamicGap);
  const flatListRef = useRef<FlatList>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isNavigating, setIsNavigating] = useState(false);
  const dotScales = useRef<Animated.Value[]>([]);

  // Reset list to the first item when direction changes
  useEffect(() => {
    setCurrentIndex(0);
    requestAnimationFrame(() => {
      flatListRef.current?.scrollToIndex?.({ index: 0, animated: false, viewPosition: 0.5 });
    });
  }, [isRTL, featuredCars?.length]);

  // Also reset to first item when width/orientation changes
  useEffect(() => {
    setCurrentIndex(0);
    requestAnimationFrame(() => {
      flatListRef.current?.scrollToIndex?.({ index: 0, animated: false, viewPosition: 0.5 });
    });
  }, [containerWidth]);

  // Clamp index when data length changes (avoid out-of-range)
  useEffect(() => {
    const maxIdx = Math.max(0, featuredCars.length - 1);
    if (currentIndex > maxIdx) {
      setCurrentIndex(0);
      requestAnimationFrame(() => {
        flatListRef.current?.scrollToIndex?.({ index: 0, animated: false, viewPosition: 0.5 });
      });
    }
  }, [featuredCars.length]);

  // Initialize dot scales when count changes
  useEffect(() => {
    dotScales.current = featuredCars.map((_, i) => new Animated.Value(i === currentIndex ? 1.25 : 1));
  }, [featuredCars.length]);

  // Animate active dot scale on index change
  useEffect(() => {
    const scales = dotScales.current;
    scales.forEach((v, i) => {
      Animated.timing(v, {
        toValue: i === currentIndex ? 1.25 : 1,
        duration: 160,
        useNativeDriver: true,
      }).start();
    });
  }, [currentIndex, featuredCars.length]);

  // Avoid duplicate preloading here; Home screen preloads featured images.

  // Navigation handler with loading state
  const handleCarNavigation = useCallback(async (carId: string) => {
    if (isNavigating || !carId || lockReleaseRef.current || isLocked) return;

    const release = lock({
      type: 'loading_details',
      message: t('common.loadingCarDetails'),
    });

    if (!release) {
      return;
    }

    lockReleaseRef.current = release;
    setIsNavigating(true);

    await waitForInteractionOverlay();

    router.push(`/car/${carId}`);
    setTimeout(() => {
      setIsNavigating(false);
      lockReleaseRef.current?.();
      lockReleaseRef.current = null;
    }, 120);
  }, [isNavigating, lock, t, isLocked]);

  React.useEffect(() => () => {
    lockReleaseRef.current?.();
    lockReleaseRef.current = null;
  }, []);

  // Item renderer (defined above conditional returns to keep hooks order stable)
  const renderFeaturedCarItem = useCallback(({ item }: { item: Car }) => (
    <FeaturedCarCard
      featuredCar={item}
      colors={colors}
      t={t}
      isRTL={isRTL}
      styles={styles}
      onNavigate={handleCarNavigation}
      imageRefreshToken={imageRefreshToken}
      isInteractionLocked={isLocked || Boolean(lockReleaseRef.current) || isNavigating}
      cardWidth={Math.round(containerWidth * 0.95)}
    />
  ), [colors, t, isRTL, styles, handleCarNavigation, imageRefreshToken, containerWidth]);

  const normalizedFeaturedCars = React.useMemo(() => featuredCars ?? [], [featuredCars]);
  const cardsCount = normalizedFeaturedCars.length;
  const dataForList = React.useMemo(() => ([...normalizedFeaturedCars]), [normalizedFeaturedCars]);

  const cardWidth = Math.round(containerWidth * 0.95);
  const snapInterval = cardWidth + dynamicGap;
  const disableVirtualizationForList = cardsCount <= 6;
  const maxRenderCount = Math.max(1, cardsCount);
  const windowBatchSize = Math.max(3, cardsCount * 2);

  const getItemLayout = useCallback((_: any, index: number) => ({
    length: snapInterval,
    offset: snapInterval * index,
    index,
  }), [snapInterval]);

  // Loading state with skeleton
  if (isLoading && cardsCount === 0) {
    const loadingStyles = createStyles(colors, isRTL, 0); // Use 0 gap for loading
    return (
      <View style={loadingStyles.heroContainer} testID="hero-loading">
        <View style={[loadingStyles.featuredCar, { marginHorizontal: 20 }]}>
          {/* Skeleton Image */}
          <View style={loadingStyles.imageContainer}>
            <SkeletonLoader height={200} borderRadius={0} />
            <View style={[loadingStyles.featuredBadge, { backgroundColor: colors.surface }]}>
              <SkeletonLoader width={60} height={16} borderRadius={12} />
            </View>
          </View>

          {/* Skeleton Content */}
          <View style={loadingStyles.featuredCarInfo}>
            <View style={loadingStyles.carHeader}>
              <SkeletonLoader width="80%" height={24} style={{ marginBottom: 8 }} />
              <SkeletonLoader width="40%" height={20} />
            </View>

            <View style={[loadingStyles.carMeta, { marginBottom: 12 }]}>
              <SkeletonLoader width={80} height={16} />
              <SkeletonLoader width={70} height={16} />
            </View>

            <View style={{ marginBottom: 16 }}>
              <SkeletonLoader width="100%" height={16} style={{ marginBottom: 4 }} />
              <SkeletonLoader width="100%" height={16} style={{ marginBottom: 4 }} />
              <SkeletonLoader width="60%" height={16} />
            </View>

            <View style={[loadingStyles.featuredCarSpecs, { marginBottom: 16 }]}>
              <SkeletonLoader width={80} height={40} />
              <SkeletonLoader width={80} height={40} />
            </View>

            <SkeletonLoader width="100%" height={44} borderRadius={8} />
          </View>
        </View>
      </View>
    );
  }

  // Error state
  if (error) {
    const errorStyles = createStyles(colors, isRTL, 0); // Use 0 gap for error
    return (
      <View style={errorStyles.heroContainer}>
        <View style={errorStyles.errorContainer}>
          <Ionicons name="alert-circle-outline" size={48} color={colors.error} />
          <Text style={[styles.errorTitle, { color: colors.error }]}>
            {t('hero.failedToLoad') || 'Failed to Load Featured Cars'}
          </Text>
          <Text style={[styles.errorMessage, { color: colors.textSecondary }]}>
            {error}
          </Text>
          {onRetry && (
            <TouchableOpacity
              style={[errorStyles.retryButton, { backgroundColor: colors.primary }]}
              onPress={onRetry}
            >
              <Text style={[errorStyles.retryButtonText, { color: '#FFFFFF' }]}>
                {t('common.tryAgain') || 'Try Again'}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  }

  // Empty state - no cars available
  if (!featuredCars || featuredCars.length === 0) {
    const emptyStyles = createStyles(colors, isRTL, 0); // Use 0 gap for empty
    return (
      <View style={emptyStyles.heroContainer}>
        <View style={emptyStyles.emptyContainer}>
          <Ionicons name="car-sport-outline" size={48} color={colors.textMuted} />
          <Text style={[styles.emptyTitle, { color: colors.text }]}>
            {t('hero.noFeaturedCars') || 'No Featured Cars Available'}
          </Text>
          <Text style={[styles.emptyMessage, { color: colors.textSecondary }]}>
            {t('hero.checkBackLater') || 'Check back later for featured vehicles or browse our full inventory'}
          </Text>
          {onRetry && (
            <TouchableOpacity
              style={[emptyStyles.retryButton, { backgroundColor: colors.primary }]}
              onPress={onRetry}
            >
              <Text style={[emptyStyles.retryButtonText, { color: '#FFFFFF' }]}>
                {t('common.refresh') || 'Refresh'}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  }

  // Single car - display without horizontal scroll
  if (featuredCars.length === 1) {
    return (
      <View style={styles.heroContainer} onLayout={(e: LayoutChangeEvent) => setContainerWidth(e.nativeEvent.layout.width)}>
        <View style={styles.singleCarContainer}>
          <FeaturedCarCard featuredCar={featuredCars[0]} colors={colors} t={t} isRTL={isRTL} styles={styles} onNavigate={handleCarNavigation} imageRefreshToken={imageRefreshToken} cardWidth={Math.round(containerWidth * 0.95)} />
        </View>
      </View>
    );
  }

  // Multiple cars - display with horizontal scroll

  const onViewableItemsChanged = ({ viewableItems }: any) => {
    if (viewableItems.length > 0) {
      const rawIndex = viewableItems[0].index || 0;
      // With inverted list for RTL, rawIndex always matches displayed index
      setCurrentIndex(rawIndex);
    }
  };

  const viewabilityConfig = {
    itemVisiblePercentThreshold: 50,
  };

  return (
    <View style={styles.heroContainer} onLayout={(e: LayoutChangeEvent) => setContainerWidth(e.nativeEvent.layout.width)}>
      <FlatList
        key={isRTL ? 'rtl' : 'ltr'}
        ref={flatListRef}
        data={dataForList}
        renderItem={renderFeaturedCarItem}
        keyExtractor={(item) => item._id}
        horizontal
        pagingEnabled={false} // Disable paging to use custom snap
        showsHorizontalScrollIndicator={false}
        getItemLayout={getItemLayout}
        inverted={isRTL}
        initialScrollIndex={0}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={viewabilityConfig}
        ItemSeparatorComponent={() => <View style={{ width: dynamicGap }} />}
        contentContainerStyle={[
          styles.horizontalScrollContainer,
          { paddingLeft: (containerWidth - cardWidth) / 2, paddingRight: (containerWidth - cardWidth) / 2 }
        ]}
        snapToInterval={snapInterval}
        snapToAlignment="center"
        decelerationRate="fast"
        disableIntervalMomentum
        removeClippedSubviews={false}
        initialNumToRender={maxRenderCount}
        maxToRenderPerBatch={maxRenderCount}
        windowSize={windowBatchSize}
        updateCellsBatchingPeriod={16}
        style={styles.horizontalList}
        extraData={normalizedFeaturedCars}
        disableVirtualization={disableVirtualizationForList}
        onScrollToIndexFailed={() => {
          if (flatListRef.current) {
            const maxIndex = Math.max(0, dataForList.length - 1);
            const safeIndex = Math.max(0, Math.min(currentIndex, maxIndex));
            flatListRef.current.scrollToIndex({ index: safeIndex, animated: true, viewPosition: 0.5 });
          }
        }}
      />
      {/* Pagination Indicators */}
      {featuredCars.length > 1 && (
        <View style={[styles.paginationContainer, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}> 
          {featuredCars.map((_, index) => {
            const isActive = index === currentIndex;
            return (
              <TouchableOpacity
                key={index}
                style={styles.paginationDotWrapper}
                accessibilityRole="button"
                accessibilityLabel={`Pagination dot ${index + 1}${isActive ? ', current' : ''}`}
                testID={`hero-dot-${index}`}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                onPress={() => {
                  flatListRef.current?.scrollToIndex({ index, animated: true, viewPosition: 0.5 });
                  setCurrentIndex(index);
                }}
              >
                <Animated.View
                  style={[
                    styles.paginationDot,
                    {
                      backgroundColor: isActive ? colors.primary : colors.textMuted,
                      opacity: isActive ? 1 : 0.3,
                      transform: [{ scale: dotScales.current[index] || 1 }],
                    }
                  ]}
                />
              </TouchableOpacity>
            );
          })}
        </View>
      )}
      
      {/* Navigation Loading Overlay */}
      {/* Local state keeps card visual feedback; global lock blocks other presses */}
    </View>
  );
}


const createStyles = (colors: any, isRTL: boolean = false, gap: number = 18) => StyleSheet.create({
  heroContainer: {
    marginBottom: 10,
  },
  horizontalList: {
    flexGrow: 0,
    height: 510, // Increased height to fit all content
  },
  horizontalScrollContainer: {
    paddingLeft: 0,
    paddingRight: 0,
    paddingVertical: 0,
  },
  featuredCar: {
    backgroundColor: colors.card,
    borderRadius: 16,
    overflow: 'hidden',
    elevation: 6,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: colors.shadowOpacity || 0.12,
    shadowRadius: 8,
    borderWidth: 0,
    width: screenWidth * 0.95, // Overridden dynamically with container width
    height: Platform.OS === 'ios' ? 480 : 500,
    marginHorizontal: 0,
    marginVertical: 5,
    //marginBottom: Platform.OS === 'ios' ? 0 : 5, // Reduce bottom margin for iOS
  },
  paginationContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: Platform.OS === 'ios' ? 0 : 8,
    marginBottom: 4,
    paddingHorizontal: 20,
  },
  paginationDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    elevation: 1,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.15,
    shadowRadius: 1,
  },
  paginationDotWrapper: {
    marginHorizontal: 4,
  },
  singleCarContainer: {
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  imageContainer: {
    position: 'relative',
    zIndex: 1,
  },
  placeholderImage: {
    width: '100%',
    height: 200,
    justifyContent: 'center',
    alignItems: 'center',
  },
  featuredCarImage: {
    width: '100%',
    height: 200, // Larger image to match design
  },
  imageOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 60,
    zIndex: 1,
  },
  offlineIndicator: {
    position: 'absolute',
    top: 12,
    left: 12,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 110,
  },
  offlineText: {
    fontSize: 10,
    color: '#FFFFFF',
    fontWeight: '500',
    marginLeft: 4,
  },
  placeholderText: {
    fontSize: 12,
    marginTop: 8,
  },
  featuredBadge: {
    position: 'absolute',
    top: 12,
    right: isRTL ? undefined : 12,
    left: isRTL ? 12 : undefined,
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    gap: 6,
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    zIndex: 100,
  },
  featuredBadgeText: {
    fontSize: 10,
    fontWeight: '500',
  },
  featuredCarInfo: {
    padding: 16,
    flex: 1,
    justifyContent: 'flex-start',
  },
  topContent: {
    marginBottom: 12,
  },
  bottomContent: {
    marginTop: 8,
  },
  carHeader: {
    marginBottom: 8,
  },
  featuredCarTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 4,
    textAlign: isRTL ? 'right' : 'left',
    lineHeight: 24,
  },
  featuredCarPrice: {
    fontSize: 16,
    fontWeight: '700',
    textAlign: isRTL ? 'right' : 'left',
  },
  carMeta: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    gap: 16,
    marginBottom: 8,
  },
  metaItem: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaText: {
    fontSize: 12,
  },
  featuredCarDescription: {
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 8,
    textAlign: isRTL ? 'right' : 'left',
  },
  featuredCarSpecs: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  specItem: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  specContent: {
    flex: 1,
  },
  featuredSpecText: {
    fontSize: 12,
    textAlign: isRTL ? 'right' : 'left',
  },
  featuredSpecValue: {
    fontSize: 14,
    fontWeight: '600',
    marginTop: 2,
    textAlign: isRTL ? 'right' : 'left',
  },
  callUsButton: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 12,
    gap: 8,
    elevation: 3,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    marginTop: 8,
  },
  callUsButtonText: {
    fontWeight: '700',
    fontSize: 16,
  },

  // Loading state styles
  loadingContainer: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  loadingText: {
    fontSize: 14,
    marginTop: 12,
  },

  // Error state styles
  errorContainer: {
    backgroundColor: colors.card,
    borderRadius: 20,
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 0.5,
    borderColor: colors.border,
    marginHorizontal: 20,
    elevation: 4,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: colors.shadowOpacity || 0.1,
    shadowRadius: 8,
  },
  errorTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginTop: 12,
    marginBottom: 8,
    textAlign: 'center',
    writingDirection: isRTL ? 'rtl' : 'ltr',
  },
  errorMessage: {
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 16,
    writingDirection: isRTL ? 'rtl' : 'ltr',
  },
  retryButton: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
  },
  retryButtonText: {
    fontSize: 14,
    fontWeight: '600',
  },

  // Empty state styles
  emptyContainer: {
    backgroundColor: colors.card,
    borderRadius: 20,
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 0.5,
    borderColor: colors.border,
    marginHorizontal: 20,
    elevation: 4,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: colors.shadowOpacity || 0.1,
    shadowRadius: 8,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginTop: 12,
    marginBottom: 8,
    textAlign: 'center',
    writingDirection: isRTL ? 'rtl' : 'ltr',
  },
  emptyMessage: {
    fontSize: 14,
    textAlign: 'center',
    writingDirection: isRTL ? 'rtl' : 'ltr',
  },
});

export default React.memo(HeroSection);