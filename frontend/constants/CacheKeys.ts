/**
 * Cache Keys Constants
 * Centralized cache key definitions for consistent cache management
 */

export const CACHE_KEYS = {
  // Car-related cache keys (SecureStore compatible)
  CARS: {
    ALL: 'cars_all',
    FILTERED: 'cars_filtered',
    FEATURED: 'cars_featured',
    BY_BRAND: (brandId: string) => `cars_brand_${brandId.replace(/[^a-zA-Z0-9\.\-_]/g, '_')}`,
    BY_CATEGORY: (categoryId: string) => `cars_category_${categoryId.replace(/[^a-zA-Z0-9\.\-_]/g, '_')}`,
    BY_ID: (carId: string) => `cars_id_${carId.replace(/[^a-zA-Z0-9\.\-_]/g, '_')}`,
    SEARCH: (query: string) => `cars_search_${query.replace(/[^a-zA-Z0-9\.\-_]/g, '_')}`,
  },
  
  // Brand-related cache keys (SecureStore compatible)
  BRANDS: {
    ALL: 'brands_all',
    BY_ID: (brandId: string) => `brands_id_${brandId.replace(/[^a-zA-Z0-9\.\-_]/g, '_')}`,
    WITH_CARS: 'brands_with_cars',
  },
  
  // Category-related cache keys (SecureStore compatible)
  CATEGORIES: {
    ALL: 'categories_all',
    BY_ID: (categoryId: string) => `categories_id_${categoryId.replace(/[^a-zA-Z0-9\.\-_]/g, '_')}`,
    WITH_CARS: 'categories_with_cars',
  },
  
  // User-related cache keys (SecureStore compatible)
  USER: {
    PROFILE: 'user_profile',
    PREFERENCES: 'user_preferences',
    NOTIFICATIONS: 'user_notifications',
  },
  
  // Admin-related cache keys (SecureStore compatible)
  ADMIN: {
    DASHBOARD: 'admin_dashboard',
    STATS: 'admin_stats',
    NOTIFICATIONS: 'admin_notifications',
  },
  
  // Filter-related cache keys (SecureStore compatible)
  FILTERS: {
    STATE: 'filters_state',
    APPLIED: 'filters_applied',
    RESULTS: (filterHash: string) => `filters_results_${filterHash.replace(/[^a-zA-Z0-9\.\-_]/g, '_')}`,
  },
  
  // Car specifications cache keys (SecureStore compatible)
  CAR_SPECS: {
    ALL: 'car_specs_all',
    TRANSMISSION_TYPES: 'car_specs_transmission_types',
    FUEL_TYPES: 'car_specs_fuel_types',
  },
  
  // API response cache keys (SecureStore compatible)
  API: {
    RESPONSE: (endpoint: string, params?: string) => {
      // Sanitize for SecureStore compatibility (only alphanumeric, dots, hyphens, underscores)
      const sanitizedEndpoint = endpoint.replace(/[^a-zA-Z0-9\.\-_]/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
      const sanitizedParams = params ? params.replace(/[^a-zA-Z0-9\.\-_]/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '') : '';
      return `api_response_${sanitizedEndpoint}${sanitizedParams ? `_${sanitizedParams}` : ''}`;
    },
  },
} as const;

/**
 * Cache key prefixes for different cache layers (SecureStore compatible)
 */
export const CACHE_PREFIXES = {
  MEMORY: 'mem_',
  PERSISTENT: 'persist_',
  SESSION: 'session_',
} as const;

/**
 * Cache TTL (Time To Live) configurations in milliseconds
 */
export const CACHE_TTL = {
  // Short-lived cache (5 minutes)
  SHORT: 5 * 60 * 1000,
  
  // Medium-lived cache (30 minutes)
  MEDIUM: 30 * 60 * 1000,
  
  // Long-lived cache (2 hours)
  LONG: 2 * 60 * 60 * 1000,
  
  // Very long-lived cache (24 hours)
  VERY_LONG: 24 * 60 * 60 * 1000,
  
  // Session-based cache (until app restart)
  SESSION: -1,
  
  // Specific TTL for different data types
  CARS: 30 * 60 * 1000, // 30 minutes
  BRANDS: 2 * 60 * 60 * 1000, // 2 hours
  CATEGORIES: 2 * 60 * 60 * 1000, // 2 hours
  USER_DATA: 15 * 60 * 1000, // 15 minutes
  FILTER_RESULTS: 10 * 60 * 1000, // 10 minutes
  API_RESPONSES: 5 * 60 * 1000, // 5 minutes
} as const;

/**
 * Cache invalidation patterns (SecureStore compatible)
 */
export const CACHE_INVALIDATION_PATTERNS = {
  // Invalidate all car-related caches
  ALL_CARS: [
    CACHE_KEYS.CARS.ALL,
    CACHE_KEYS.CARS.FILTERED,
    CACHE_KEYS.CARS.FEATURED,
  ],
  
  // Invalidate brand-related caches
  ALL_BRANDS: [
    CACHE_KEYS.BRANDS.ALL,
    CACHE_KEYS.BRANDS.WITH_CARS,
  ],
  
  // Invalidate category-related caches
  ALL_CATEGORIES: [
    CACHE_KEYS.CATEGORIES.ALL,
    CACHE_KEYS.CATEGORIES.WITH_CARS,
  ],
  
  // Invalidate filter-related caches
  ALL_FILTERS: [
    CACHE_KEYS.FILTERS.STATE,
    CACHE_KEYS.FILTERS.APPLIED,
  ],
  
  // Invalidate car specifications caches
  ALL_CAR_SPECS: [
    CACHE_KEYS.CAR_SPECS.ALL,
    CACHE_KEYS.CAR_SPECS.TRANSMISSION_TYPES,
    CACHE_KEYS.CAR_SPECS.FUEL_TYPES,
  ],
  
  // Invalidate user-related caches
  ALL_USER: [
    CACHE_KEYS.USER.PROFILE,
    CACHE_KEYS.USER.PREFERENCES,
    CACHE_KEYS.USER.NOTIFICATIONS,
  ],
} as const;

/**
 * Utility functions for cache key management
 */
export const CacheKeyUtils = {
  /**
   * Generate a hash for filter parameters to create consistent cache keys (SecureStore compatible)
   */
  generateFilterHash: (filters: Record<string, any>): string => {
    const sortedKeys = Object.keys(filters).sort();
    const hashString = sortedKeys
      .map(key => `${key}_${filters[key]}`)
      .join('_');
    
    // Simple hash function for consistent key generation
    let hash = 0;
    for (let i = 0; i < hashString.length; i++) {
      const char = hashString.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    
    return Math.abs(hash).toString(36);
  },
  
  /**
   * Check if a cache key matches a pattern
   */
  matchesPattern: (key: string, pattern: string): boolean => {
    // Convert pattern to regex (simple wildcard support)
    const regexPattern = pattern
      .replace(/\*/g, '.*')
      .replace(/\?/g, '.');
    
    return new RegExp(`^${regexPattern}$`).test(key);
  },
  
  /**
   * Extract cache keys that match invalidation patterns
   */
  getKeysToInvalidate: (allKeys: string[], patterns: string[]): string[] => {
    return allKeys.filter(key => 
      patterns.some(pattern => 
        CacheKeyUtils.matchesPattern(key, pattern)
      )
    );
  },
  
  /**
   * Add prefix to cache key
   */
  withPrefix: (key: string, prefix: string): string => {
    return `${prefix}${key}`;
  },
  
  /**
   * Remove prefix from cache key
   */
  withoutPrefix: (key: string, prefix: string): string => {
    return key.startsWith(prefix) ? key.slice(prefix.length) : key;
  },
};