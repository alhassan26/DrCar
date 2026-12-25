/**
 * Cache-related type definitions
 */

export interface CacheItem<T = any> {
  /** The cached data */
  data: T;
  /** Timestamp when the item was cached */
  timestamp: number;
  /** Time to live in milliseconds */
  ttl: number;
  /** Optional metadata */
  metadata?: {
    /** Size of the cached item in bytes */
    size?: number;
    /** Number of times this item has been accessed */
    accessCount?: number;
    /** Last access timestamp */
    lastAccessed?: number;
    /** Whether the item is compressed */
    compressed?: boolean;
    /** Whether the item is encrypted */
    encrypted?: boolean;
  };
}

export interface CacheStats {
  /** Total number of cache hits */
  hits: number;
  /** Total number of cache misses */
  misses: number;
  /** Total number of cache sets */
  sets: number;
  /** Total number of cache deletes */
  deletes: number;
  /** Total number of cache invalidations */
  invalidations: number;
  /** Current memory usage in bytes */
  memoryUsage: number;
  /** Current persistent storage usage in bytes */
  persistentUsage: number;
  /** Number of items in memory cache */
  memoryItemCount: number;
  /** Number of items in persistent cache */
  persistentItemCount: number;
  /** Cache hit ratio (0-1) */
  hitRatio: number;
  /** Average operation time in milliseconds */
  averageOperationTime: number;
}

export interface CacheOptions {
  /** Time to live in milliseconds */
  ttl?: number;
  /** Whether to use memory cache */
  useMemoryCache?: boolean;
  /** Whether to use persistent cache */
  usePersistentCache?: boolean;
  /** Whether to compress the data */
  compress?: boolean;
  /** Whether to encrypt the data */
  encrypt?: boolean;
  /** Custom serializer */
  serializer?: {
    serialize: (data: any) => string;
    deserialize: (data: string) => any;
  };
}

export interface CacheInvalidationOptions {
  /** Whether to invalidate memory cache */
  invalidateMemory?: boolean;
  /** Whether to invalidate persistent cache */
  invalidatePersistent?: boolean;
  /** Pattern matching for bulk invalidation */
  pattern?: string;
  /** Specific keys to invalidate */
  keys?: readonly string[] | string[];
}

export interface CacheCleanupOptions {
  /** Force cleanup even if thresholds aren't met */
  force?: boolean;
  /** Maximum age of items to keep (in milliseconds) */
  maxAge?: number;
  /** Maximum number of items to keep */
  maxItems?: number;
  /** Target memory usage after cleanup (0-1) */
  targetMemoryUsage?: number;
}

export interface CacheLayer {
  /** Get an item from the cache */
  get<T>(key: string): Promise<CacheItem<T> | null>;
  
  /** Set an item in the cache */
  set<T>(key: string, data: T, options?: CacheOptions): Promise<void>;
  
  /** Delete an item from the cache */
  delete(key: string): Promise<boolean>;
  
  /** Check if an item exists in the cache */
  has(key: string): Promise<boolean>;
  
  /** Clear all items from the cache */
  clear(): Promise<void>;
  
  /** Get all cache keys */
  keys(): Promise<string[]>;
  
  /** Get cache size information */
  size(): Promise<{ count: number; bytes: number }>;
  
  /** Cleanup expired items */
  cleanup(options?: CacheCleanupOptions): Promise<number>;
}

export interface CacheManager {
  /** Get an item from cache (checks memory first, then persistent) */
  get<T>(key: string): Promise<T | null>;
  
  /** Set an item in cache */
  set<T>(key: string, data: T, options?: CacheOptions): Promise<void>;
  
  /** Delete an item from cache */
  delete(key: string): Promise<boolean>;
  
  /** Check if an item exists in cache */
  has(key: string): Promise<boolean>;
  
  /** Invalidate cache items */
  invalidate(options: CacheInvalidationOptions): Promise<number>;
  
  /** Clear all cache */
  clear(): Promise<void>;
  
  /** Get cache statistics */
  getStats(): Promise<CacheStats>;
  
  /** Cleanup expired items */
  cleanup(options?: CacheCleanupOptions): Promise<number>;
  
  /** Warm up cache with initial data */
  warmUp(data: Record<string, any>): Promise<void>;
  
  /** Export cache data for debugging */
  export(): Promise<Record<string, any>>;
  
  /** Import cache data */
  import(data: Record<string, any>): Promise<void>;
}

export type CacheEventType = 
  | 'hit' 
  | 'miss' 
  | 'set' 
  | 'delete' 
  | 'invalidate' 
  | 'cleanup' 
  | 'error';

export interface CacheEvent {
  type: CacheEventType;
  key?: string;
  timestamp: number;
  metadata?: any;
}

export interface CacheEventListener {
  (event: CacheEvent): void;
}