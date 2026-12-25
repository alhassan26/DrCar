/**
 * Cache Strategy Configuration
 * Defines caching strategies and policies for different data types
 */

import { CACHE_TTL, CACHE_KEYS } from './CacheKeys';

export interface CacheStrategy {
  /** Time to live in milliseconds */
  ttl: number;
  /** Whether to use memory cache */
  useMemoryCache: boolean;
  /** Whether to use persistent cache */
  usePersistentCache: boolean;
  /** Maximum number of items in memory cache for this strategy */
  maxMemoryItems?: number;
  /** Whether to compress data when storing */
  compress?: boolean;
  /** Whether to encrypt sensitive data */
  encrypt?: boolean;
  /** Custom serialization/deserialization functions */
  serializer?: {
    serialize: (data: any) => string;
    deserialize: (data: string) => any;
  };
}

/**
 * Default cache strategies for different data types
 */
export const CACHE_STRATEGIES: Record<string, CacheStrategy> = {
  // Car data - frequently accessed, medium TTL
  CARS: {
    ttl: CACHE_TTL.CARS,
    useMemoryCache: true,
    usePersistentCache: true,
    maxMemoryItems: 100,
    compress: true,
  },
  
  // Brand data - less frequently updated, long TTL
  BRANDS: {
    ttl: CACHE_TTL.BRANDS,
    useMemoryCache: true,
    usePersistentCache: true,
    maxMemoryItems: 50,
    compress: false,
  },
  
  // Category data - less frequently updated, long TTL
  CATEGORIES: {
    ttl: CACHE_TTL.CATEGORIES,
    useMemoryCache: true,
    usePersistentCache: true,
    maxMemoryItems: 30,
    compress: false,
  },
  
  // User data - sensitive, shorter TTL
  USER_DATA: {
    ttl: CACHE_TTL.USER_DATA,
    useMemoryCache: true,
    usePersistentCache: true,
    maxMemoryItems: 10,
    compress: false,
    encrypt: true,
  },
  
  // Filter results - temporary, memory only
  FILTER_RESULTS: {
    ttl: CACHE_TTL.FILTER_RESULTS,
    useMemoryCache: true,
    usePersistentCache: false,
    maxMemoryItems: 20,
    compress: true,
  },
  
  // API responses - short-lived, memory preferred
  API_RESPONSES: {
    ttl: CACHE_TTL.API_RESPONSES,
    useMemoryCache: true,
    usePersistentCache: false,
    maxMemoryItems: 50,
    compress: true,
  },
  
  // Session data - app lifetime only
  SESSION_DATA: {
    ttl: CACHE_TTL.SESSION,
    useMemoryCache: true,
    usePersistentCache: false,
    maxMemoryItems: 20,
    compress: false,
  },
  
  // Admin data - sensitive, shorter TTL
  ADMIN_DATA: {
    ttl: CACHE_TTL.MEDIUM,
    useMemoryCache: true,
    usePersistentCache: true,
    maxMemoryItems: 20,
    compress: false,
    encrypt: true,
  },
};

/**
 * Cache key to strategy mapping
 */
export const getCacheStrategy = (cacheKey: string): CacheStrategy => {
  // Determine strategy based on cache key patterns
  if (cacheKey.includes(CACHE_KEYS.CARS.ALL) || 
      cacheKey.includes('cars:')) {
    return CACHE_STRATEGIES.CARS;
  }
  
  if (cacheKey.includes(CACHE_KEYS.BRANDS.ALL) || 
      cacheKey.includes('brands:')) {
    return CACHE_STRATEGIES.BRANDS;
  }
  
  if (cacheKey.includes(CACHE_KEYS.CATEGORIES.ALL) || 
      cacheKey.includes('categories:')) {
    return CACHE_STRATEGIES.CATEGORIES;
  }
  
  if (cacheKey.includes(CACHE_KEYS.USER.PROFILE) || 
      cacheKey.includes('user:')) {
    return CACHE_STRATEGIES.USER_DATA;
  }
  
  if (cacheKey.includes(CACHE_KEYS.FILTERS.RESULTS('')) || 
      cacheKey.includes('filters:results:')) {
    return CACHE_STRATEGIES.FILTER_RESULTS;
  }
  
  if (cacheKey.includes(CACHE_KEYS.API.RESPONSE('')) || 
      cacheKey.includes('api:response:')) {
    return CACHE_STRATEGIES.API_RESPONSES;
  }
  
  if (cacheKey.includes('session:')) {
    return CACHE_STRATEGIES.SESSION_DATA;
  }
  
  if (cacheKey.includes(CACHE_KEYS.ADMIN.DASHBOARD) || 
      cacheKey.includes('admin:')) {
    return CACHE_STRATEGIES.ADMIN_DATA;
  }
  
  // Default strategy for unknown keys
  return CACHE_STRATEGIES.API_RESPONSES;
};

/**
 * Cache configuration options
 */
export const CACHE_CONFIG = {
  /** Global cache enabled flag */
  ENABLED: true,
  /** Enable automatic background cleanup (set false to retain cache until manual clear) */
  ENABLE_AUTO_CLEANUP: false,
  
  /** Maximum total memory cache size (in MB) */
  MAX_MEMORY_SIZE_MB: 50,
  
  /** Maximum persistent cache size (in MB) */
  MAX_PERSISTENT_SIZE_MB: 100,
  
  /** Cleanup interval in milliseconds */
  CLEANUP_INTERVAL: 5 * 60 * 1000, // 5 minutes
  
  /** Enable cache compression by default */
  DEFAULT_COMPRESSION: true,
  
  /** Enable cache encryption for sensitive data */
  DEFAULT_ENCRYPTION: false,
  
  /** Cache version for invalidation on app updates */
  CACHE_VERSION: '1.0.0',
  
  /** Enable cache statistics collection */
  ENABLE_STATS: __DEV__,
  
  /** Enable cache debugging in development */
  ENABLE_DEBUG: __DEV__,
} as const;

/**
 * Cache performance thresholds
 */
export const CACHE_PERFORMANCE = {
  /** Maximum time to wait for cache operation (ms) */
  MAX_OPERATION_TIME: 100,
  
  /** Warning threshold for cache operation time (ms) */
  SLOW_OPERATION_THRESHOLD: 50,
  
  /** Maximum cache hit ratio before cleanup (0-1) */
  MIN_HIT_RATIO: 0.7,
  
  /** Maximum memory usage before cleanup (0-1) */
  MAX_MEMORY_USAGE: 0.8,
} as const;