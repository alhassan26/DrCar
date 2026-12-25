/**
 * Cache Module Exports
 * Centralized exports for all cache-related functionality
 */

// Main cache manager
export { CacheManager, cacheManager } from './CacheManager';

// Cache layers
export { MemoryCache } from './MemoryCache';
export { PersistentCache } from './PersistentCache';

// Import for local use
import { cacheManager } from './CacheManager';
import { CACHE_KEYS, CACHE_TTL, CACHE_PREFIXES, CACHE_INVALIDATION_PATTERNS, CacheKeyUtils } from '../../constants/CacheKeys';

// Constants and configuration
export { CACHE_KEYS, CACHE_TTL, CACHE_PREFIXES, CACHE_INVALIDATION_PATTERNS, CacheKeyUtils } from '../../constants/CacheKeys';
export { CACHE_STRATEGIES, CACHE_CONFIG, CACHE_PERFORMANCE, getCacheStrategy } from '../../constants/CacheConfig';

// Types
export * from '../../types/cache';

// Utility functions and hooks
export const CacheUtils = {
  /**
   * Initialize the cache manager (should be called on app start)
   */
  async initialize() {
    await cacheManager.initialize();
  },

  /**
   * Get cache statistics for debugging
   */
  async getStats() {
    return await cacheManager.getStats();
  },

  /**
   * Clear all cache data
   */
  async clearAll() {
    await cacheManager.clear();
  },

  /**
   * Perform cache cleanup
   */
  async cleanup(force = false) {
    return await cacheManager.cleanup({ force });
  },

  /**
   * Invalidate cache by pattern
   */
  async invalidatePattern(pattern: string) {
    return await cacheManager.invalidate({ pattern });
  },

  /**
   * Invalidate specific cache keys
   */
  async invalidateKeys(keys: string[]) {
    return await cacheManager.invalidate({ keys });
  },

  /**
   * Export cache data for debugging
   */
  async exportCache() {
    return await cacheManager.export();
  },

  /**
   * Import cache data
   */
  async importCache(data: Record<string, any>) {
    await cacheManager.import(data);
  },

  /**
   * Warm up cache with initial data
   */
  async warmUp(data: Record<string, any>) {
    await cacheManager.warmUp(data);
  },
};

// Cache decorators and higher-order functions
export const withCache = <T extends (...args: any[]) => Promise<any>>(
  fn: T,
  keyGenerator: (...args: Parameters<T>) => string,
  options?: { ttl?: number; useMemoryCache?: boolean; usePersistentCache?: boolean }
) => {
  return async (...args: Parameters<T>): Promise<Awaited<ReturnType<T>>> => {
    const cacheKey = keyGenerator(...args);
    
    // Try to get from cache first
    const cachedResult = await cacheManager.get<Awaited<ReturnType<T>>>(cacheKey);
    if (cachedResult !== null) {
      return cachedResult;
    }
    
    // Execute function and cache result
    const result = await fn(...args);
    await cacheManager.set(cacheKey, result, options);
    
    return result;
  };
};

// Cache invalidation helpers for production-ready cache management
export const CacheInvalidation = {
  /**
   * Invalidate all car-related caches
   */
  async invalidateAllCars() {
    try {
      await cacheManager.invalidateByPattern('ALL_CARS');
      // Also clear any car-specific caches by clearing all cache
      await cacheManager.clear();
      console.log('✅ Car caches invalidated');
    } catch (error) {
      console.warn('⚠️ Failed to invalidate car caches:', error);
    }
  },

  /**
   * Invalidate all brand-related caches
   */
  async invalidateAllBrands() {
    try {
      await cacheManager.invalidateByPattern('ALL_BRANDS');
      console.log('✅ Brand caches invalidated');
    } catch (error) {
      console.warn('⚠️ Failed to invalidate brand caches:', error);
    }
  },

  /**
   * Invalidate all category-related caches
   */
  async invalidateAllCategories() {
    return await cacheManager.invalidateByPattern('ALL_CATEGORIES');
  },

  /**
   * Invalidate all filter-related caches
   */
  async invalidateAllFilters() {
    return await cacheManager.invalidateByPattern('ALL_FILTERS');
  },

  /**
   * Invalidate all car specifications caches
   */
  async invalidateAllCarSpecs() {
    return await cacheManager.invalidateByPattern('ALL_CAR_SPECS');
  },

  /**
   * Invalidate all user-related caches
   */
  async invalidateAllUser() {
    return await cacheManager.invalidateByPattern('ALL_USER');
  },

  /**
   * Invalidate specific car cache
   */
  async invalidateCar(carId: string) {
    const keys = [
      CACHE_KEYS.CARS.BY_ID(carId),
      CACHE_KEYS.CARS.ALL,
      CACHE_KEYS.CARS.FILTERED,
      CACHE_KEYS.CARS.FEATURED,
    ];
    return await cacheManager.invalidate({ keys });
  },

  /**
   * Invalidate brand-specific caches
   */
  async invalidateBrand(brandId: string) {
    const keys = [
      CACHE_KEYS.BRANDS.BY_ID(brandId),
      CACHE_KEYS.BRANDS.ALL,
      CACHE_KEYS.CARS.BY_BRAND(brandId),
    ];
    return await cacheManager.invalidate({ keys });
  },

  /**
   * Invalidate category-specific caches
   */
  async invalidateCategory(categoryId: string) {
    const keys = [
      CACHE_KEYS.CATEGORIES.BY_ID(categoryId),
      CACHE_KEYS.CATEGORIES.ALL,
      CACHE_KEYS.CARS.BY_CATEGORY(categoryId),
    ];
    return await cacheManager.invalidate({ keys });
  },
};