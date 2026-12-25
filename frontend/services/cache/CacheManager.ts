/**
 * Cache Manager
 * Main cache management system that orchestrates memory and persistent cache layers
 */

import { 
  CacheManager as ICacheManager, 
  CacheOptions, 
  CacheInvalidationOptions, 
  CacheCleanupOptions, 
  CacheStats,
  CacheEventListener,
  CacheEvent,
  CacheEventType
} from '../../types/cache';
import { MemoryCache } from './MemoryCache';
import { PersistentCache } from './PersistentCache';
import { getCacheStrategy, CACHE_CONFIG } from '../../constants/CacheConfig';
import { CacheKeyUtils, CACHE_INVALIDATION_PATTERNS } from '../../constants/CacheKeys';

export class CacheManager implements ICacheManager {
  private memoryCache: MemoryCache;
  private persistentCache: PersistentCache;
  private eventListeners: Map<CacheEventType, CacheEventListener[]> = new Map();
  private cleanupInterval: ReturnType<typeof setInterval> | null = null;
  private isInitialized = false;

  constructor() {
    this.memoryCache = new MemoryCache();
    this.persistentCache = new PersistentCache();
    // Don't setup cleanup interval in constructor to avoid issues in tests
    // It will be setup when initialize() is called
  }

  /**
   * Initialize the cache manager
   */
  async initialize(): Promise<void> {
    if (this.isInitialized) {
      return;
    }

    try {
      // Setup cleanup interval when initializing
      this.setupCleanupInterval();
      
      // Perform initial cleanup only when auto cleanup is enabled
      if (CACHE_CONFIG.ENABLE_AUTO_CLEANUP) {
        await this.cleanup({ force: false });
      }
      this.isInitialized = true;
      
      this.emitEvent('set', undefined, { message: 'Cache manager initialized' });
    } catch (error) {
      this.emitEvent('error', undefined, { error });
      throw error;
    }
  }

  async get<T>(key: string): Promise<T | null> {
    try {
      const strategy = getCacheStrategy(key);
      
      // Try memory cache first if enabled
      if (strategy.useMemoryCache) {
        const memoryItem = await this.memoryCache.get<T>(key);
        if (memoryItem) {
          this.emitEvent('hit', key, { source: 'memory' });
          return memoryItem.data;
        }
      }

      // Try persistent cache if enabled
      if (strategy.usePersistentCache) {
        const persistentItem = await this.persistentCache.get<T>(key);
        if (persistentItem) {
          // Promote to memory cache if enabled
          if (strategy.useMemoryCache) {
            await this.memoryCache.set(key, persistentItem.data, {
              ttl: persistentItem.ttl,
              compress: strategy.compress,
            });
          }
          
          this.emitEvent('hit', key, { source: 'persistent' });
          return persistentItem.data;
        }
      }

      this.emitEvent('miss', key);
      return null;
    } catch (error) {
      this.emitEvent('error', key, { error });
      return null;
    }
  }

  async set<T>(key: string, data: T, options: CacheOptions = {}): Promise<void> {
    try {
      const strategy = getCacheStrategy(key);
      const mergedOptions = {
        ttl: strategy.ttl,
        useMemoryCache: strategy.useMemoryCache,
        usePersistentCache: strategy.usePersistentCache,
        compress: strategy.compress,
        encrypt: strategy.encrypt,
        ...options,
      };

      const promises: Promise<void>[] = [];

      // Set in memory cache if enabled
      if (mergedOptions.useMemoryCache) {
        promises.push(this.memoryCache.set(key, data, mergedOptions));
      }

      // Set in persistent cache if enabled
      if (mergedOptions.usePersistentCache) {
        const persistentOptions = { ...mergedOptions, ttl: -1 };
        promises.push(this.persistentCache.set(key, data, persistentOptions));
      }

      await Promise.all(promises);
      this.emitEvent('set', key, { options: mergedOptions });
    } catch (error) {
      this.emitEvent('error', key, { error });
      throw error;
    }
  }

  async delete(key: string): Promise<boolean> {
    try {
      const promises = [
        this.memoryCache.delete(key),
        this.persistentCache.delete(key),
      ];

      const results = await Promise.all(promises);
      const deleted = results.some(result => result);
      
      if (deleted) {
        this.emitEvent('delete', key);
      }
      
      return deleted;
    } catch (error) {
      this.emitEvent('error', key, { error });
      return false;
    }
  }

  async has(key: string): Promise<boolean> {
    try {
      const strategy = getCacheStrategy(key);
      
      if (strategy.useMemoryCache && await this.memoryCache.has(key)) {
        return true;
      }
      
      if (strategy.usePersistentCache && await this.persistentCache.has(key)) {
        return true;
      }
      
      return false;
    } catch (error) {
      this.emitEvent('error', key, { error });
      return false;
    }
  }

  async invalidate(options: CacheInvalidationOptions): Promise<number> {
    try {
      let invalidatedCount = 0;
      
      // Handle specific keys
      if (options.keys) {
        for (const key of options.keys) {
          const deleted = await this.delete(key);
          if (deleted) {
            invalidatedCount++;
          }
        }
      }
      
      // Handle pattern-based invalidation
      if (options.pattern) {
        const allKeys = await this.getAllKeys();
        const keysToInvalidate = allKeys.filter(key => 
          CacheKeyUtils.matchesPattern(key, options.pattern!)
        );
        
        for (const key of keysToInvalidate) {
          const deleted = await this.delete(key);
          if (deleted) {
            invalidatedCount++;
          }
        }
      }
      
      this.emitEvent('invalidate', undefined, { 
        count: invalidatedCount, 
        options 
      });
      
      return invalidatedCount;
    } catch (error) {
      this.emitEvent('error', undefined, { error });
      return 0;
    }
  }

  async clear(): Promise<void> {
    try {
      await Promise.all([
        this.memoryCache.clear(),
        this.persistentCache.clear(),
      ]);
      
      this.emitEvent('invalidate', undefined, { type: 'clear' });
    } catch (error) {
      this.emitEvent('error', undefined, { error });
      throw error;
    }
  }

  async getStats(): Promise<CacheStats> {
    try {
      const memoryStats = this.memoryCache.getStats();
      const persistentStats = this.persistentCache.getStats();
      
      return {
        hits: memoryStats.hits + persistentStats.hits,
        misses: memoryStats.misses + persistentStats.misses,
        sets: memoryStats.sets + persistentStats.sets,
        deletes: memoryStats.deletes + persistentStats.deletes,
        invalidations: 0, // Tracked separately
        memoryUsage: memoryStats.currentSize,
        persistentUsage: persistentStats.currentSize,
        memoryItemCount: memoryStats.itemCount,
        persistentItemCount: persistentStats.itemCount,
        hitRatio: (memoryStats.hits + persistentStats.hits) / 
                 Math.max(1, memoryStats.hits + persistentStats.hits + memoryStats.misses + persistentStats.misses),
        averageOperationTime: (memoryStats.averageOperationTime + persistentStats.averageOperationTime) / 2,
      };
    } catch (error) {
      this.emitEvent('error', undefined, { error });
      throw error;
    }
  }

  async cleanup(options: CacheCleanupOptions = {}): Promise<number> {
    try {
      const promises = [
        this.memoryCache.cleanup(options),
        this.persistentCache.cleanup(options),
      ];

      const results = await Promise.all(promises);
      const totalCleaned = results.reduce((sum, count) => sum + count, 0);
      
      this.emitEvent('cleanup', undefined, { 
        cleaned: totalCleaned, 
        options 
      });
      
      return totalCleaned;
    } catch (error) {
      this.emitEvent('error', undefined, { error });
      return 0;
    }
  }

  async warmUp(data: Record<string, any>): Promise<void> {
    try {
      const promises = Object.entries(data).map(([key, value]) => 
        this.set(key, value)
      );
      
      await Promise.all(promises);
      
      this.emitEvent('set', undefined, { 
        type: 'warmup', 
        count: Object.keys(data).length 
      });
    } catch (error) {
      this.emitEvent('error', undefined, { error });
      throw error;
    }
  }

  async export(): Promise<Record<string, any>> {
    try {
      const allKeys = await this.getAllKeys();
      const exportData: Record<string, any> = {};
      
      for (const key of allKeys) {
        const value = await this.get(key);
        if (value !== null) {
          exportData[key] = value;
        }
      }
      
      return exportData;
    } catch (error) {
      this.emitEvent('error', undefined, { error });
      throw error;
    }
  }

  async import(data: Record<string, any>): Promise<void> {
    try {
      await this.warmUp(data);
    } catch (error) {
      this.emitEvent('error', undefined, { error });
      throw error;
    }
  }

  /**
   * Invalidate cache using predefined patterns
   */
  async invalidateByPattern(patternName: keyof typeof CACHE_INVALIDATION_PATTERNS): Promise<number> {
    const patterns = CACHE_INVALIDATION_PATTERNS[patternName];
    return await this.invalidate({ keys: [...patterns] });
  }

  /**
   * Event listener management
   */
  addEventListener(eventType: CacheEventType, listener: CacheEventListener): void {
    if (!this.eventListeners.has(eventType)) {
      this.eventListeners.set(eventType, []);
    }
    this.eventListeners.get(eventType)!.push(listener);
  }

  removeEventListener(eventType: CacheEventType, listener: CacheEventListener): void {
    const listeners = this.eventListeners.get(eventType);
    if (listeners) {
      const index = listeners.indexOf(listener);
      if (index !== -1) {
        listeners.splice(index, 1);
      }
    }
  }

  /**
   * Destroy the cache manager and cleanup resources
   */
  destroy(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
    
    this.eventListeners.clear();
    this.isInitialized = false;
  }

  // Private methods

  private async getAllKeys(): Promise<string[]> {
    const [memoryKeys, persistentKeys] = await Promise.all([
      this.memoryCache.keys(),
      this.persistentCache.keys(),
    ]);
    
    // Combine and deduplicate keys
    const allKeys = new Set([...memoryKeys, ...persistentKeys]);
    return Array.from(allKeys);
  }

  private emitEvent(type: CacheEventType, key?: string, metadata?: any): void {
    const event: CacheEvent = {
      type,
      key,
      timestamp: Date.now(),
      metadata,
    };
    
    const listeners = this.eventListeners.get(type);
    if (listeners) {
      listeners.forEach(listener => {
        try {
          listener(event);
        } catch (error) {
          if (__DEV__) {
            console.error('Cache event listener error:', error);
          }
        }
      });
    }
    
    // Log events in development
    if (__DEV__ && type === 'error') {
      console.error('Cache error:', event);
    }
  }

  private setupCleanupInterval(): void {
    if (!CACHE_CONFIG.ENABLE_AUTO_CLEANUP) {
      return;
    }
    const interval = CACHE_CONFIG.CLEANUP_INTERVAL;
    this.cleanupInterval = setInterval(async () => {
      try {
        await this.cleanup();
      } catch (error) {
        if (__DEV__) {
          console.error('Scheduled cleanup failed:', error);
        }
      }
    }, interval);
  }
}

// Export singleton instance
export const cacheManager = new CacheManager();