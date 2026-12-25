import { smartImageCache } from '../utils/SmartImageCache';

/**
 * Image Preloading Service
 * Handles critical image preloading for better user experience
 */
export class ImagePreloadService {
  private static instance: ImagePreloadService;
  private isInitialized = false;

  private constructor() {}

  static getInstance(): ImagePreloadService {
    if (!ImagePreloadService.instance) {
      ImagePreloadService.instance = new ImagePreloadService();
    }
    return ImagePreloadService.instance;
  }

  /**
   * Initialize the preload service
   */
  async initialize(): Promise<void> {
    if (this.isInitialized) return;

    try {
      await smartImageCache.initialize();
      this.isInitialized = true;
      console.log('[ImagePreloadService] Initialized successfully');
    } catch (error) {
      console.error('[ImagePreloadService] Failed to initialize:', error);
    }
  }

  /**
   * Preload featured car images (high priority)
   */
  async preloadFeaturedCarImages(cars: any[]): Promise<void> {
    if (!this.isInitialized) {
      await this.initialize();
    }

    const imageUrls = cars
      .map(car => car.mainImage || car.image)
      .filter(Boolean)
      .slice(0, 5); // Limit to first 5 featured cars

    if (imageUrls.length === 0) return;

    try {
      await smartImageCache.preloadImages(imageUrls, 'high');
      console.log(`[ImagePreloadService] Preloaded ${imageUrls.length} featured car images`);
    } catch (error) {
      console.error('[ImagePreloadService] Failed to preload featured car images:', error);
    }
  }

  /**
   * Preload car gallery images (normal priority)
   */
  async preloadCarGallery(car: any): Promise<void> {
    if (!this.isInitialized) {
      await this.initialize();
    }

    const galleryImages = car.gallery || [];
    if (galleryImages.length === 0) return;

    try {
      await smartImageCache.preloadImages(galleryImages, 'normal');
      console.log(`[ImagePreloadService] Preloaded ${galleryImages.length} gallery images for car ${car._id}`);
    } catch (error) {
      console.error('[ImagePreloadService] Failed to preload gallery images:', error);
    }
  }

  /**
   * Preload brand logos (normal priority)
   */
  async preloadBrandLogos(brands: any[]): Promise<void> {
    if (!this.isInitialized) {
      await this.initialize();
    }

    const logoUrls = brands
      .map(brand => brand.logo)
      .filter(Boolean);

    if (logoUrls.length === 0) return;

    try {
      await smartImageCache.preloadImages(logoUrls, 'normal');
      console.log(`[ImagePreloadService] Preloaded ${logoUrls.length} brand logos`);
    } catch (error) {
      console.error('[ImagePreloadService] Failed to preload brand logos:', error);
    }
  }

  /**
   * Preload category images (normal priority)
   */
  async preloadCategoryImages(categories: any[]): Promise<void> {
    if (!this.isInitialized) {
      await this.initialize();
    }

    const imageUrls = categories
      .map(category => category.image)
      .filter(Boolean);

    if (imageUrls.length === 0) return;

    try {
      await smartImageCache.preloadImages(imageUrls, 'normal');
      console.log(`[ImagePreloadService] Preloaded ${imageUrls.length} category images`);
    } catch (error) {
      console.error('[ImagePreloadService] Failed to preload category images:', error);
    }
  }

  /**
   * Preload car listing images (low priority)
   */
  async preloadCarListingImages(cars: any[]): Promise<void> {
    if (!this.isInitialized) {
      await this.initialize();
    }

    const imageUrls = cars
      .map(car => car.mainImage || car.image)
      .filter(Boolean)
      .slice(0, 20); // Limit to first 20 cars

    if (imageUrls.length === 0) return;

    try {
      await smartImageCache.preloadImages(imageUrls, 'low');
      console.log(`[ImagePreloadService] Preloaded ${imageUrls.length} car listing images`);
    } catch (error) {
      console.error('[ImagePreloadService] Failed to preload car listing images:', error);
    }
  }

  /**
   * Clear preloaded images by tags
   */
  async clearPreloadedImages(tags: string[]): Promise<void> {
    if (!this.isInitialized) {
      await this.initialize();
    }

    try {
      await smartImageCache.clearImagesByTags(tags);
      console.log(`[ImagePreloadService] Cleared preloaded images with tags: ${tags.join(', ')}`);
    } catch (error) {
      console.error('[ImagePreloadService] Failed to clear preloaded images:', error);
    }
  }

  /**
   * Get cache statistics
   */
  getCacheStatistics() {
    return smartImageCache.getStatistics();
  }

  /**
   * Get cache size information
   */
  getCacheSize() {
    return smartImageCache.getSize();
  }
}

// Export singleton instance
export const imagePreloadService = ImagePreloadService.getInstance();
