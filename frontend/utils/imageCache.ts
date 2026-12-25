import { Image } from 'expo-image';
import { smartImageCache } from './SmartImageCache';

/**
 * Clear all cached images - useful after updating car images
 */
export const clearImageCache = async (): Promise<void> => {
  try {
    // Clear both Expo Image cache and Smart Image Cache
    await Image.clearMemoryCache();
    await Image.clearDiskCache();
    await smartImageCache.clearAll();
    console.log('Image cache cleared successfully');
  } catch (error) {
    console.warn('Failed to clear image cache:', error);
  }
};

/**
 * Clear cache for specific image URLs
 */
export const clearSpecificImageCache = async (imageUrls: string[]): Promise<void> => {
  try {
    // Clear specific images from smart cache
    for (const url of imageUrls) {
      await smartImageCache.clearImage(url);
    }
    console.log(`Cleared ${imageUrls.length} specific images from cache`);
  } catch (error) {
    console.warn('Failed to clear specific image cache:', error);
  }
};

/**
 * Generate cache-busted URL with timestamp
 */
export const addCacheBuster = (url: string, timestamp?: string | number): string => {
  if (!url || !timestamp) return url;
  
  const separator = url.includes('?') ? '&' : '?';
  return `${url}${separator}_cb=${timestamp}`;
};

/**
 * Force refresh image by clearing cache and reloading
 */
export const forceRefreshImage = async (imageUrl: string): Promise<void> => {
  try {
    // Clear from smart cache first
    await smartImageCache.clearImage(imageUrl);
    
    // Clear Expo Image cache
    await Image.clearMemoryCache();
    await Image.clearDiskCache();
    
    // Preload the image to force fresh download
    await Image.prefetch(imageUrl);
    
    // Re-cache in smart cache
    await smartImageCache.cacheImage(imageUrl, 'high', ['force-refresh']);
  } catch (error) {
    console.warn('Failed to force refresh image:', error);
  }
};

/**
 * Initialize the smart image cache system
 */
export const initializeImageCache = async (): Promise<void> => {
  try {
    await smartImageCache.initialize();
  } catch (error) {
    console.warn('Failed to initialize smart image cache:', error);
  }
};

/**
 * Preload critical images
 */
export const preloadImages = async (urls: string[], priority: 'low' | 'normal' | 'high' = 'normal'): Promise<void> => {
  try {
    await smartImageCache.preloadImages(urls, priority);
  } catch (error) {
    console.warn('Failed to preload images:', error);
  }
};

/**
 * Get cache statistics
 */
export const getCacheStatistics = () => {
  return smartImageCache.getStatistics();
};

/**
 * Get cache size information
 */
export const getCacheSize = () => {
  return smartImageCache.getSize();
};

/**
 * Cleanup expired cache items
 */
export const cleanupCache = async (): Promise<void> => {
  try {
    await smartImageCache.cleanup();
  } catch (error) {
    console.warn('Failed to cleanup cache:', error);
  }
};
