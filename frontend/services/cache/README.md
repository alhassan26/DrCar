# Cache Management System

A comprehensive caching solution for the Car Show application with memory and persistent storage layers, TTL support, and intelligent cache invalidation.

## Features

- **Dual-layer caching**: Memory cache for speed, persistent cache for durability
- **TTL support**: Automatic expiration of cached items
- **LRU eviction**: Least Recently Used eviction policy for memory cache
- **Pattern-based invalidation**: Bulk cache invalidation using patterns
- **Compression support**: Optional data compression for storage efficiency
- **Statistics tracking**: Comprehensive cache performance metrics
- **Event system**: Cache operation events for monitoring and debugging

## Quick Start

```typescript
import { cacheManager, CacheUtils, CACHE_KEYS } from '../services/cache';

// Initialize cache on app start
await CacheUtils.initialize();

// Basic usage
await cacheManager.set(CACHE_KEYS.CARS.ALL, carsData);
const cars = await cacheManager.get(CACHE_KEYS.CARS.ALL);

// With custom options
await cacheManager.set('my-key', data, {
  ttl: 30 * 60 * 1000, // 30 minutes
  useMemoryCache: true,
  usePersistentCache: true,
  compress: true
});
```

## Cache Keys

Use predefined cache keys for consistency:

```typescript
import { CACHE_KEYS } from '../services/cache';

// Car-related keys
CACHE_KEYS.CARS.ALL
CACHE_KEYS.CARS.BY_ID('car-id')
CACHE_KEYS.CARS.BY_BRAND('brand-id')
CACHE_KEYS.CARS.FEATURED

// Brand and category keys
CACHE_KEYS.BRANDS.ALL
CACHE_KEYS.CATEGORIES.ALL

// Filter keys
CACHE_KEYS.FILTERS.RESULTS(filterHash)
```

## Cache Invalidation

### Invalidate specific keys
```typescript
await cacheManager.invalidate({
  keys: [CACHE_KEYS.CARS.ALL, CACHE_KEYS.CARS.FEATURED]
});
```

### Pattern-based invalidation
```typescript
await cacheManager.invalidate({
  pattern: 'cars:*' // Invalidates all car-related caches
});
```

### Predefined invalidation patterns
```typescript
import { CacheInvalidation } from '../services/cache';

await CacheInvalidation.invalidateAllCars();
await CacheInvalidation.invalidateAllBrands();
await CacheInvalidation.invalidateCar('car-id');
```

## Cache Strategies

The system automatically applies appropriate caching strategies based on cache keys:

- **Cars**: 30min TTL, memory + persistent, compressed
- **Brands/Categories**: 2hr TTL, memory + persistent
- **User Data**: 15min TTL, memory + persistent, encrypted
- **Filter Results**: 10min TTL, memory only, compressed
- **API Responses**: 5min TTL, memory only

## Advanced Usage

### Function caching decorator
```typescript
import { withCache, CACHE_KEYS } from '../services/cache';

const getCarsWithCache = withCache(
  async (brandId?: string) => {
    // Your API call here
    return await api.get('/cars', { params: { brandId } });
  },
  (brandId) => brandId ? CACHE_KEYS.CARS.BY_BRAND(brandId) : CACHE_KEYS.CARS.ALL,
  { ttl: 30 * 60 * 1000 }
);
```

### Event listeners
```typescript
cacheManager.addEventListener('hit', (event) => {
  console.log('Cache hit:', event.key);
});

cacheManager.addEventListener('miss', (event) => {
  console.log('Cache miss:', event.key);
});
```

### Cache statistics
```typescript
const stats = await cacheManager.getStats();
console.log('Hit ratio:', stats.hitRatio);
console.log('Memory usage:', stats.memoryUsage);
```

## Integration with Redux

The cache system is designed to work seamlessly with Redux:

```typescript
// In your Redux slice
import { cacheManager, CACHE_KEYS } from '../services/cache';

export const fetchCars = createAsyncThunk(
  'cars/fetchCars',
  async (filters: CarFilters) => {
    const cacheKey = CACHE_KEYS.CARS.ALL;
    
    // Try cache first
    const cached = await cacheManager.get(cacheKey);
    if (cached) {
      return cached;
    }
    
    // Fetch from API
    const response = await carService.getCars(filters);
    
    // Cache the result
    await cacheManager.set(cacheKey, response.data);
    
    return response.data;
  }
);
```

## Best Practices

1. **Use predefined cache keys** for consistency
2. **Invalidate related caches** when data changes
3. **Set appropriate TTL values** based on data volatility
4. **Monitor cache statistics** to optimize performance
5. **Use compression** for large data sets
6. **Handle cache failures gracefully** with fallbacks

## Configuration

Cache behavior can be configured in `constants/CacheConfig.ts`:

```typescript
export const CACHE_CONFIG = {
  ENABLED: true,
  MAX_MEMORY_SIZE_MB: 50,
  MAX_PERSISTENT_SIZE_MB: 100,
  CLEANUP_INTERVAL: 5 * 60 * 1000, // 5 minutes
  DEFAULT_COMPRESSION: true,
  ENABLE_STATS: __DEV__,
};
```

## Debugging

Enable debug mode in development:

```typescript
// View cache contents
const cacheData = await cacheManager.export();
console.log('Cache contents:', cacheData);

// View statistics
const stats = await cacheManager.getStats();
console.log('Cache stats:', stats);

// Force cleanup
await cacheManager.cleanup({ force: true });
```

## Performance Considerations

- Memory cache provides ~1ms access time
- Persistent cache provides ~10-50ms access time
- Cache operations are async and non-blocking
- Automatic cleanup prevents memory leaks
- LRU eviction ensures optimal memory usage

## Error Handling

The cache system handles errors gracefully:

- Failed cache operations don't throw errors
- Cache misses return `null`
- Invalid data is automatically cleaned up
- Fallback to API calls when cache fails