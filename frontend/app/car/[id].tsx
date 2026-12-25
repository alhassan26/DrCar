import React, { useState, useRef, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Image, Linking, Dimensions, FlatList, RefreshControl, Share, I18nManager, SafeAreaView, Platform, NativeSyntheticEvent, NativeScrollEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import CachedImage from '../../components/ui/CachedImage';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useDispatch, useSelector } from 'react-redux';
import { RootState, AppDispatch } from '../../store';
import { fetchCar } from '../../store/slices/carSlice';
import { useTheme } from '../../contexts/ThemeContext';
import { useLanguage } from '../../contexts/LanguageContext';
import FullscreenGallery from '../../components/FullscreenGallery';
import { imagePreloadService } from '../../services/ImagePreloadService';
import CarDetailsSkeleton from '../../components/skeletons/CarDetailsSkeleton';
import { APP_CONFIG } from '../../config/appConfig';
import { useNetworkStatus, checkNetworkConnectivity } from '../../utils/offlineUtils';
import { cacheCarData, getCachedCarData, isCarCached } from '../../utils/carCacheUtils';
import { CustomAlert } from '../../components/CustomAlert';

const DEALERSHIP_PHONE = APP_CONFIG.DEALERSHIP_PHONE; // Default phone number

const { width } = Dimensions.get('window');

export default function CarDetailScreen() {
  const dispatch = useDispatch<AppDispatch>();
  const { colors } = useTheme();
  const { t, isRTL } = useLanguage();
  const { id } = useLocalSearchParams();
  const [showFullscreenGallery, setShowFullscreenGallery] = useState(false);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [cachedCar, setCachedCar] = useState<any>(null);
  const [isOffline, setIsOffline] = useState(false);
  const imageScrollRef = useRef<FlatList>(null);
  const { isOnline } = useNetworkStatus();

  // Use Redux for consistent caching across the app
  const { selectedCar: car, isLoading, error } = useSelector((state: RootState) => state.cars);

  const onRefresh = useCallback(() => {
    if (id) {
      dispatch(fetchCar(id as string));
    }
  }, [dispatch, id]);

  // Load car data with offline handling
  useEffect(() => {
    const loadCarData = async () => {
      if (!id) return;

      const carId = id as string;
      setIsOffline(!isOnline);

      if (isOnline) {
        // Online: fetch from API and cache the result
        dispatch(fetchCar(carId));
      } else {
        // Offline: try to load from cache
        const cachedData = await getCachedCarData(carId);
        if (cachedData) {
          setCachedCar(cachedData);
        } else {
          // No cached data available for this car
          setCachedCar(null);
        }
      }
    };

    loadCarData();
  }, [dispatch, id, isOnline]);

  // Cache car data when successfully loaded from API
  useEffect(() => {
    if (car && id && isOnline) {
      cacheCarData(id as string, car);
    }
  }, [car, id, isOnline]);

  const insets = useSafeAreaInsets();
  const bottomPadding = Platform.OS === 'android'
    ? (insets.bottom > 0 ? 20 + insets.bottom : 20)
    : 20 + insets.bottom;

  const styles = createStyles(colors, isRTL, bottomPadding);

  // Use either the live car data or cached car data
  const displayCar = car || cachedCar;
  const carImages = getCarImages();

  // Preload images for the current car to improve gallery performance
  useEffect(() => {
    if (!displayCar) return;
    // Prefer preloading gallery if available; fallback to main image
    if (Array.isArray(displayCar?.gallery) && displayCar.gallery.length > 0) {
      imagePreloadService.preloadCarGallery(displayCar);
    } else {
      imagePreloadService.preloadCarListingImages([displayCar]);
    }
  }, [displayCar?._id, displayCar?.updatedAt]);
  const imageCount = carImages.length;

  const handleHeroMomentumScrollEnd = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offsetX = event.nativeEvent?.contentOffset?.x ?? 0;
    const index = Math.round(offsetX / width);

    if (Number.isNaN(index) || index < 0) {
      return;
    }

    const clampedIndex = Math.min(index, Math.max(imageCount - 1, 0));
    setCurrentImageIndex(clampedIndex);
  }, [imageCount]);

  const goToImage = useCallback((index: number, animated: boolean = true) => {
    if (!imageCount) return;
    const safeIndex = Math.min(Math.max(index, 0), imageCount - 1);
    setCurrentImageIndex(safeIndex);
    try {
      imageScrollRef.current?.scrollToIndex({ index: safeIndex, animated });
    } catch {}
  }, [imageCount]);

  // Keep hero FlatList scrolled to the correct item whenever RTL toggles or images/current index change
  useEffect(() => {
    if (!imageCount) return;
    // Defer to ensure FlatList is mounted
    requestAnimationFrame(() => {
      try { 
        imageScrollRef.current?.scrollToIndex({ index: currentImageIndex, animated: false }); 
      } catch {}
    });
  }, [isRTL, currentImageIndex, car?.updatedAt, cachedCar?.updatedAt]);

  // Show skeleton immediately while loading
  if (isLoading) {
    return (
      <View style={styles.container}>
        <StatusBar style={colors.statusBar as any} />
        <CarDetailsSkeleton />
      </View>
    );
  }

  // Handle offline scenarios
  if (isOffline && !displayCar) {
    return (
      <View style={styles.container}>
        <StatusBar style={colors.statusBar as any} />
        <View style={styles.loadingContainer}>
          <Ionicons name="cloud-offline" size={64} color={colors.textMuted} />
          <Text style={styles.emptyTitle}>
            {t('carDetail.offline') || 'You\'re Offline'}
          </Text>
          <Text style={styles.emptySubtitle}>
            {t('carDetail.offlineDesc') || 'This car is not available offline. Connect to the internet or try a previously viewed displayCar.'}
          </Text>
          <TouchableOpacity 
            style={styles.retryButton}
            onPress={() => router.back()}
          >
            <Text style={styles.retryButtonText}>{t('carDetail.goBack') || 'Go Back'}</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // Handle general error cases
  if (!displayCar) {
    return (
      <View style={styles.container}>
        <StatusBar style={colors.statusBar as any} />
        <View style={styles.loadingContainer}>
          <Ionicons name="car-sport" size={64} color={colors.textMuted} />
          <Text style={styles.emptyTitle}>{t('carDetail.carNotFound') || 'Car Not Found'}</Text>
          <Text style={styles.emptySubtitle}>{t('carDetail.carNotFoundDesc') || 'Unable to load car details'}</Text>
          <TouchableOpacity 
            style={styles.retryButton}
            onPress={() => router.back()}
          >
            <Text style={styles.retryButtonText}>{t('carDetail.goBack') || 'Go Back'}</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar style={colors.statusBar as any} />

      <ScrollView 
        style={styles.content} 
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isLoading}
            onRefresh={onRefresh}
            colors={[colors.primary]}
            tintColor={colors.primary}
          />
        }
      >
        {/* Car Images with Swipe */}
        <View style={styles.imageContainer}>
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
              <Ionicons name={isRTL ? "arrow-forward" : "arrow-back"} size={24} color={colors.text} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.shareButton} onPress={handleShare}>
              <Ionicons name="share" size={24} color={colors.text} />
            </TouchableOpacity>
          </View>
          <FlatList
            ref={imageScrollRef}
            data={carImages}
            renderItem={({ item, index }: { item: string; index: number }) => (
              <TouchableOpacity onPress={() => { goToImage(index, false); setShowFullscreenGallery(true); }}>
                <CachedImage 
                  source={{ uri: item }} 
                  style={styles.carImage}
                  cacheBuster={car?.updatedAt || car?.lastModified}
                  priority="high"
                />
              </TouchableOpacity>
            )}
            keyExtractor={(item: string) => item}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            key={isRTL ? 'rtl-main' : 'ltr-main'}
            initialScrollIndex={imageCount ? currentImageIndex : 0}
            getItemLayout={(data, index) => ({ length: width, offset: width * index, index })}
            onMomentumScrollEnd={handleHeroMomentumScrollEnd}
          />
          
          {/* Swipe Indicator */}
          {carImages.length > 1 ? (
            <View style={styles.imageIndicator}>
              <View style={styles.indicatorContainer}>
                {carImages.map((_, index) => (
                  <View
                    key={index}
                    style={[
                      styles.indicatorDot,
                      currentImageIndex === index && styles.indicatorDotActive
                    ]}
                  />
                ))}
              </View>
              <View style={styles.swipeHint}>
                <Ionicons name={isRTL ? "chevron-forward" : "chevron-back"} size={16} color="rgba(255,255,255,0.7)" />
                <Text style={styles.swipeText}>{t('carDetail.swipe')}</Text>
                <Ionicons name={isRTL ? "chevron-back" : "chevron-forward"} size={16} color="rgba(255,255,255,0.7)" />
              </View>
            </View>
          ) : null}
        </View>

        {/* Car Info */}
        <View style={styles.infoContainer}>
          <Text style={styles.carTitle}>{displayCar.name || displayCar.title}</Text>
          <Text style={styles.carPrice}>${displayCar.price?.toLocaleString() || 'N/A'} {t('common.usd')}</Text>
          
          {displayCar.description && displayCar.description.trim() ? (
            <Text style={styles.description}>
              {displayCar.description.trim()}
            </Text>
          ) : (
            <Text style={styles.description}>
              {`The ${displayCar.name || displayCar.title} is a premium vehicle with exceptional performance and luxury features. Contact us for more detailed information about this displayCar.`}
            </Text>
          )}

          {/* Specifications */}
          <View style={styles.specsContainer}>
            <Text style={styles.specsTitle}>{t('carDetail.specifications')}</Text>
            
            <View style={styles.specRow}>
              <View style={styles.specItem}>
                <Ionicons name="speedometer" size={20} color={colors.primary} />
                <Text style={styles.specLabel}>{t('carDetail.horsepower')}</Text>
                <Text style={styles.specValue}>{displayCar.specifications?.horsepower || displayCar.horsepower} {t('common.hp')}</Text>
              </View>
              
              <View style={styles.specItem}>
                <Ionicons name="car" size={20} color={colors.primary} />
                <Text style={styles.specLabel}>{t('carDetail.transmission')}</Text>
                <Text style={styles.specValue}>{displayCar.specifications?.transmission || displayCar.transmission}</Text>
              </View>
            </View>

            {/* Torque and Mileage Row */}
            {(displayCar.specifications?.torque || 
              (displayCar.specifications?.hasOwnProperty('mileage') || displayCar.specifications?.mileage === 0)) ? (
              <View style={styles.specRow}>
                {displayCar.specifications?.torque ? (
                  <View style={styles.specItem}>
                    <Ionicons name="cog" size={20} color={colors.primary} />
                    <Text style={styles.specLabel}>{t('carDetail.torque')}</Text>
                    <Text style={styles.specValue}>{displayCar.specifications.torque} {t('common.nm')}</Text>
                  </View>
                ) : null}
                
                {/* Always show mileage if the field exists in specifications, even if 0 or null */}
                {displayCar.specifications?.hasOwnProperty('mileage') || displayCar.specifications?.mileage === 0 ? (
                  <View style={styles.specItem}>
                    <Ionicons name="speedometer-outline" size={20} color={colors.primary} />
                    <Text style={styles.specLabel}>{t('carDetail.mileage')}</Text>
                    <Text style={styles.specValue}>
                      {displayCar.specifications.mileage !== null && displayCar.specifications.mileage !== undefined
                        ? `${displayCar.specifications.mileage} ${t('common.kmPerLiter')}`
                        : t('carDetail.notSpecified') || 'Not specified'
                      }
                    </Text>
                  </View>
                ) : null}
                
                {/* Fill empty space if only one spec is available */}
                {(displayCar.specifications?.torque && 
                  !(displayCar.specifications?.hasOwnProperty('mileage') || displayCar.specifications?.mileage === 0)) ? (
                  <View style={styles.specItem} />
                ) : null}
                {(!displayCar.specifications?.torque && 
                  (displayCar.specifications?.hasOwnProperty('mileage') || displayCar.specifications?.mileage === 0)) ? (
                  <View style={styles.specItem} />
                ) : null}
              </View>
            ) : null}

            <View style={styles.specRow}>
              <View style={styles.specItem}>
                <Ionicons name="people" size={20} color={colors.primary} />
                <Text style={styles.specLabel}>{t('carDetail.seats')}</Text>
                <Text style={styles.specValue}>{displayCar.specifications?.seats || displayCar.seats} {t('common.seats')}</Text>
              </View>
              
              <View style={styles.specItem}>
                <Ionicons name="business" size={20} color={colors.primary} />
                <Text style={styles.specLabel}>{t('carDetail.brand')}</Text>
                <Text style={styles.specValue}>{displayCar.brandId?.name || displayCar.brand?.name || 'N/A'}</Text>
              </View>
            </View>

            {/* Year and Category */}
            <View style={styles.specRow}>
              {displayCar.year ? (
                <View style={styles.specItem}>
                  <Ionicons name="calendar" size={20} color={colors.primary} />
                  <Text style={styles.specLabel}>{t('carDetail.year')}</Text>
                  <Text style={styles.specValue}>{displayCar.year}</Text>
                </View>
              ) : null}
              
              <View style={styles.specItem}>
                <Ionicons name="location" size={20} color={colors.primary} />
                <Text style={styles.specLabel}>{t('carDetail.category')}</Text>
                <Text style={styles.specValue}>{displayCar.categoryId?.name || displayCar.category?.name || 'N/A'}</Text>
              </View>
            </View>

            {displayCar.specifications ? (
              <>
                {displayCar.specifications.engine ? (
                  <View style={styles.specRow}>
                    <View style={styles.specItem}>
                      <Ionicons name="build" size={20} color={colors.primary} />
                      <Text style={styles.specLabel}>{t('carDetail.engine')}</Text>
                      <Text style={styles.specValue}>{displayCar.specifications.engine}</Text>
                    </View>
                    {displayCar.specifications.fuelType ? (
                      <View style={styles.specItem}>
                        <Ionicons name="flash" size={20} color={colors.primary} />
                        <Text style={styles.specLabel}>{t('carDetail.fuelType')}</Text>
                        <Text style={styles.specValue}>{displayCar.specifications.fuelType}</Text>
                      </View>
                    ) : null}
                  </View>
                ) : null}
                
                {displayCar.specifications.drivetrain ? (
                  <View style={styles.specRow}>
                    <View style={styles.specItem}>
                      <Ionicons name="settings" size={20} color={colors.primary} />
                      <Text style={styles.specLabel}>{t('carDetail.drivetrain')}</Text>
                      <Text style={styles.specValue}>{displayCar.specifications.drivetrain}</Text>
                    </View>
                    {displayCar.specifications.topSpeed ? (
                      <View style={styles.specItem}>
                        <Ionicons name="rocket" size={20} color={colors.primary} />
                        <Text style={styles.specLabel}>{t('carDetail.topSpeed')}</Text>
                        <Text style={styles.specValue}>{displayCar.specifications.topSpeed} {t('carDetail.mph')}</Text>
                      </View>
                    ) : null}
                  </View>
                ) : null}
                
                {displayCar.specifications.acceleration ? (
                  <View style={styles.specRow}>
                    <View style={styles.specItem}>
                      <Ionicons name="timer" size={20} color={colors.primary} />
                      <Text style={styles.specLabel}>{t('carDetail.acceleration')}</Text>
                      <Text style={styles.specValue}>{displayCar.specifications.acceleration}</Text>
                    </View>
                    {displayCar.specifications.fuelEconomy ? (
                      <View style={styles.specItem}>
                        <Ionicons name="leaf" size={20} color={colors.primary} />
                        <Text style={styles.specLabel}>{t('carDetail.fuelEconomy')}</Text>
                        <Text style={styles.specValue}>{displayCar.specifications.fuelEconomy}</Text>
                      </View>
                    ) : null}
                  </View>
                ) : null}
              </>
            ) : null}
      </View>


            {/* Color Options */}
            {displayCar.specifications?.colorOptions && displayCar.specifications.colorOptions.length > 0 ? (
              <View style={styles.featuresContainer}>
                  <Text style={styles.featuresTitle}>{t('carDetail.colorOptions')}</Text>
                  <View style={styles.featuresList}>
                    {displayCar.specifications.colorOptions.map((color: any, index: any) => (
                      <View key={index} style={styles.featureItem}>
                        <Ionicons name="checkmark-circle" size={16} color={colors.primary} />
                        <Text style={styles.featureText}>{color}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              ) : null}
           

          {/* Features */}
          {displayCar.features && displayCar.features.length > 0 ? (
            <View style={styles.featuresContainer}>
              <Text style={styles.featuresTitle}>{t('carDetail.features')}</Text>
              <View style={styles.featuresList}>
                {displayCar.features.map((feature: any, index: any) => (
                  <View key={index} style={styles.featureItem}>
                    <Ionicons name="checkmark-circle" size={16} color={colors.primary} />
                    <Text style={styles.featureText}>{feature}</Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          {/* Additional Images (RTL-aware) */}
          {carImages.length > 1 ? (
            <View style={styles.galleryContainer}>
              <Text style={styles.galleryTitle}>{t('carDetail.moreImages')}</Text>
              <FlatList
                data={carImages}
                renderItem={({ item, index }: { item: string; index: number }) => (
                  <TouchableOpacity 
                    style={[
                      styles.galleryImage,
                      currentImageIndex === index && styles.galleryImageActive
                    ]}
                    onPress={() => goToImage(index, true)}
                  >
                    <CachedImage 
                      source={{ uri: item }} 
                      style={styles.galleryImageContent}
                      cacheBuster={car?.updatedAt || car?.lastModified}
                      priority="normal"
                    />
                  </TouchableOpacity>
                )}
                keyExtractor={(_: string, index: number) => index.toString()}
                horizontal
                showsHorizontalScrollIndicator={false}
                key={isRTL ? 'rtl-thumbs' : 'ltr-thumbs'}
              />
            </View>
          ) : null}
        </View>
      </ScrollView>

      {/* Bottom Action */}
      <View style={styles.bottomContainer}>
        <TouchableOpacity style={styles.callButton} onPress={handleCallUs}>
          <Ionicons name="call" size={20} color="#FFFFFF" />
          <Text style={styles.callButtonText}>{t('home.callUs')}</Text>
        </TouchableOpacity>
      </View>

      {/* Fullscreen Gallery */}
      <FullscreenGallery
        key={`fs-${isRTL ? 'rtl' : 'ltr'}`}
        visible={showFullscreenGallery}
        images={carImages}
        initialIndex={currentImageIndex}
        onClose={() => setShowFullscreenGallery(false)}
        cacheBuster={car?.updatedAt || car?.lastModified}
      />

    </View>
  );

  function getCarImages(): string[] {
    if (!displayCar) return [];
    const images = [];
    
    // Add main image
    if (displayCar.mainImage) {
      images.push(displayCar.mainImage);
    } else if (displayCar.image) {
      images.push(displayCar.image);
    }
    
    // Add gallery images
    if (displayCar.gallery && displayCar.gallery.length > 0) {
      images.push(...displayCar.gallery);
    } else if (displayCar.images && displayCar.images.length > 0) {
      images.push(...displayCar.images.map((img: any) => typeof img === 'string' ? img : img.url));
    }
    
    return images.filter(Boolean); // Remove any null/undefined values
  }



  async function handleShare() {
    if (!displayCar) return;
    try {
      await Share.share({
        message: `Check out this amazing ${displayCar.name || displayCar.title} for $${displayCar.price?.toLocaleString() || 'N/A'}! ${displayCar.description && displayCar.description.trim() ? displayCar.description.trim() : 'A fantastic car with great features.'}`,
        title: displayCar.name || displayCar.title,
      });
    } catch (error) {
      console.error('Error sharing:', error);
    }
  }

  function handleCallUs() {
    CustomAlert.alert(
      t('carDetail.callDealership'),
      `${t('carDetail.wouldYouLikeToCall')} ${DEALERSHIP_PHONE}?`,
      [
        { text: t('common.cancel'), role: 'cancel' },
        {
          text: t('carDetail.call'),
          onPress: () => {
            Linking.openURL(`tel:${DEALERSHIP_PHONE}`);
          },
        },
      ]
    );
  }
}

const createStyles = (colors: any, isRTL: boolean, bottomPadding: number) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: colors.text,
    fontSize: 16,
  },
  header: {
    position: 'absolute',
    top: 60,
    left: 0,
    right: 0,
    flexDirection: isRTL ? 'row-reverse' : 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    zIndex: 10,
    elevation: 12,
    shadowColor: colors.shadow,
    shadowOpacity: colors.shadowOpacity || 0.15,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 6,
  },
  backButton: {
    width: 40,
    height: 40,
    backgroundColor: `${colors.background}CC`,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareButton: {
    width: 40,
    height: 40,
    backgroundColor: `${colors.background}CC`,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    paddingBottom: bottomPadding,
  },
  imageContainer: {
    height: 300,
    backgroundColor: colors.card,
    position: 'relative',
  },
  carImage: {
    width: width,
    height: 300,
    resizeMode: 'cover',
  },
  imageIndicator: {
    position: 'absolute',
    bottom: 16,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  indicatorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  indicatorDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.4)',
    marginHorizontal: 4,
  },
  indicatorDotActive: {
    backgroundColor: colors.primary,
    width: 12,
    height: 8,
    borderRadius: 4,
  },
  swipeHint: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    marginBottom: 10,
  },
  swipeText: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 12,
    marginHorizontal: 4,
  },
  infoContainer: {
    flex: 1,
    backgroundColor: colors.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    marginTop: -24,
    paddingHorizontal: 14,
    paddingTop: 32,
    paddingBottom: 100,
  },
  carTitle: {
    fontSize: 28,
    fontWeight: 'bold',
    color: colors.text,
    marginBottom: 8,
    textAlign: isRTL ? 'right' : 'left',
  },
  carPrice: {
    fontSize: 20,
    fontWeight: '600',
    color: colors.primary,
    marginBottom: 20,
    textAlign: isRTL ? 'right' : 'left',
  },
  description: {
    fontSize: 16,
    color: colors.textSecondary,
    lineHeight: 24,
    marginBottom: 32,
    textAlign: isRTL ? 'right' : 'left',
  },
  specsContainer: {
    marginBottom: 20,
  },
  specsTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 20,
    textAlign: isRTL ? 'right' : 'left',
  },
  specRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  specItem: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: 16,
    marginHorizontal: 8,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: colors.shadowOpacity || 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  specLabel: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 8,
    marginBottom: 4,
    textAlign: 'center',
  },
  specValue: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
    textAlign: 'center',
  },
  specItemFull: {
    flex: 1,
    alignItems: 'center',
    padding: 16,
    backgroundColor: colors.card,
    borderRadius: 12,
    marginHorizontal: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  galleryContainer: {
    marginBottom: 20,
    marginTop: 20,
  },
  galleryImage: {
    width: 80,
    height: 60,
    borderRadius: 8,
    marginRight: 12,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  galleryImageActive: {
    borderColor: '#4F46E5',
  },
  galleryImageContent: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  bottomContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.background,
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: bottomPadding,
  },
  callButton: {
    backgroundColor: colors.primary,
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    borderRadius: 12,
    gap: 8,
  },
  callButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  imageOverlay: {
    position: 'absolute',
    top: 16,
    right: 16,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    borderRadius: 20,
    padding: 8,
  },
  featuresContainer: {
    marginBottom: 24,
  },
  featuresTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 16,
    textAlign: isRTL ? 'right' : 'left',
  },
  featuresList: {
    gap: 12,
  },
  featureItem: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    gap: 8,
  },
  featureText: {
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: isRTL ? 'right' : 'left',
  },
  galleryTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 16,
    textAlign: isRTL ? 'right' : 'left',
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
    paddingHorizontal: 32,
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
