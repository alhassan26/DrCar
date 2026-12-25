/**
 * Persistent Cache Layer
 * Provides persistent storage caching using Expo SecureStore with compression and encryption support
 */

import safeSecureStore from '../../utils/safeSecureStore';
import { Platform } from 'react-native';
import { CacheLayer, CacheItem, CacheOptions, CacheCleanupOptions } from '../../types/cache';
import { CACHE_CONFIG } from '../../constants/CacheConfig';

const SecureStore = safeSecureStore;

interface PersistentCacheMetadata {
  keys: string[];
  totalSize: number;
  lastCleanup: number;
  version: string;
}

export class PersistentCache implements CacheLayer {
  private readonly METADATA_KEY = 'cache_metadata';
  private readonly KEY_PREFIX = 'cache_';
  private metadata: PersistentCacheMetadata;
  
  // Statistics
  private stats = {
    hits: 0,
    misses: 0,
    sets: 0,
    deletes: 0,
    totalOperationTime: 0,
    operationCount: 0,
  };

  constructor() {
    this.metadata = {
      keys: [],
      totalSize: 0,
      lastCleanup: Date.now(),
      version: CACHE_CONFIG.CACHE_VERSION,
    };
    
    this.initializeMetadata();
  }

  async get<T>(key: string): Promise<CacheItem<T> | null> {
    const startTime = Date.now();
    
    try {
      const storageKey = this.getStorageKey(key);
      const rawData = await SecureStore.getItemAsync(storageKey);
      
      if (!rawData) {
        this.stats.misses++;
        return null;
      }

      const cacheItem = this.deserialize<T>(rawData);
      
      if (!cacheItem) {
        this.stats.misses++;
        return null;
      }

      // Check if item has expired
      const now = Date.now();
      if (cacheItem.ttl > 0 && now - cacheItem.timestamp > cacheItem.ttl) {
        await this.delete(key);
        this.stats.misses++;
        return null;
      }

      // Update access metadata
      if (cacheItem.metadata) {
        cacheItem.metadata.accessCount = (cacheItem.metadata.accessCount || 0) + 1;
        cacheItem.metadata.lastAccessed = now;
        
        // Save updated metadata back to storage
        await this.saveItem(key, cacheItem);
      }

      this.stats.hits++;
      return cacheItem;
    } catch (error) {
      if (__DEV__) {
        console.error('PersistentCache get error:', error);
      }
      this.stats.misses++;
      return null;
    } finally {
      this.updateOperationTime(startTime);
    }
  }

  async set<T>(key: string, data: T, options: CacheOptions = {}): Promise<void> {
    const startTime = Date.now();
    
    try {
      const now = Date.now();
      const ttl = options.ttl || -1;
      
      // Prepare data for storage
      let processedData = data;
      
      // Apply compression if requested
      if (options.compress && CACHE_CONFIG.DEFAULT_COMPRESSION) {
        processedData = await this.compress(processedData);
      }
      
      // Calculate item size
      const itemSize = this.estimateSize(processedData);
      
      const cacheItem: CacheItem<T> = {
        data: processedData,
        timestamp: now,
        ttl,
        metadata: {
          size: itemSize,
          accessCount: 0,
          lastAccessed: now,
          compressed: options.compress || false,
          encrypted: options.encrypt || false,
        },
      };

      await this.saveItem(key, cacheItem);
      await this.updateMetadata(key, itemSize);
      
      this.stats.sets++;
    } catch (error) {
      if (__DEV__) {
        console.error('PersistentCache set error:', error);
      }
      throw error;
    } finally {
      this.updateOperationTime(startTime);
    }
  }

  async delete(key: string): Promise<boolean> {
    const startTime = Date.now();
    
    try {
      const storageKey = this.getStorageKey(key);
      
      // Get item size before deletion
      const existingItem = await this.get(key);
      const itemSize = existingItem?.metadata?.size || 0;
      
      await SecureStore.deleteItemAsync(storageKey);
      await this.removeFromMetadata(key, itemSize);
      
      this.stats.deletes++;
      return true;
    } catch (error) {
      if (__DEV__) {
        console.error('PersistentCache delete error:', error);
      }
      return false;
    } finally {
      this.updateOperationTime(startTime);
    }
  }

  async has(key: string): Promise<boolean> {
    try {
      const storageKey = this.getStorageKey(key);
      const item = await SecureStore.getItemAsync(storageKey);
      return item !== null;
    } catch {
      return false;
    }
  }

  async clear(): Promise<void> {
    const startTime = Date.now();
    
    try {
      // Delete all cached items
      for (const key of this.metadata.keys) {
        const storageKey = this.getStorageKey(key);
        try {
          await SecureStore.deleteItemAsync(storageKey);
        } catch {
          // Continue with other items if one fails
        }
      }
      
      // Reset metadata
      this.metadata = {
        keys: [],
        totalSize: 0,
        lastCleanup: Date.now(),
        version: CACHE_CONFIG.CACHE_VERSION,
      };
      
      await this.saveMetadata();
    } finally {
      this.updateOperationTime(startTime);
    }
  }

  async keys(): Promise<string[]> {
    return [...this.metadata.keys];
  }

  async size(): Promise<{ count: number; bytes: number }> {
    return {
      count: this.metadata.keys.length,
      bytes: this.metadata.totalSize,
    };
  }

  async cleanup(options: CacheCleanupOptions = {}): Promise<number> {
    const startTime = Date.now();
    let cleanedCount = 0;
    
    try {
      const now = Date.now();
      const keysToDelete: string[] = [];
      
      // Check each cached item
      for (const key of this.metadata.keys) {
        try {
          const item = await this.get(key);
          
          if (!item) {
            // Item doesn't exist or failed to load
            keysToDelete.push(key);
            continue;
          }
          
          // Check expiration
          if (item.ttl > 0 && now - item.timestamp > item.ttl) {
            keysToDelete.push(key);
            continue;
          }
          
          // Check max age if specified
          if (options.maxAge && now - item.timestamp > options.maxAge) {
            keysToDelete.push(key);
            continue;
          }
        } catch {
          // If we can't read the item, mark it for deletion
          keysToDelete.push(key);
        }
      }
      
      // Delete expired/invalid items
      for (const key of keysToDelete) {
        await this.delete(key);
        cleanedCount++;
      }
      
      // Enforce size limits if needed
      if (options.force || this.shouldCleanup()) {
        cleanedCount += await this.enforceCapacityLimits(options);
      }
      
      // Update cleanup timestamp
      this.metadata.lastCleanup = now;
      await this.saveMetadata();
      
      return cleanedCount;
    } finally {
      this.updateOperationTime(startTime);
    }
  }

  /**
   * Get cache statistics
   */
  getStats() {
    const hitRatio = this.stats.hits + this.stats.misses > 0 
      ? this.stats.hits / (this.stats.hits + this.stats.misses) 
      : 0;
    
    const avgOperationTime = this.stats.operationCount > 0 
      ? this.stats.totalOperationTime / this.stats.operationCount 
      : 0;

    return {
      ...this.stats,
      hitRatio,
      averageOperationTime: avgOperationTime,
      currentSize: this.metadata.totalSize,
      itemCount: this.metadata.keys.length,
      maxSize: CACHE_CONFIG.MAX_PERSISTENT_SIZE_MB * 1024 * 1024,
    };
  }

  // Private methods

  private async initializeMetadata() {
    // Skip cache initialization on web platform (mobile-only app)
    if (Platform.OS === 'web') {
      if (__DEV__) {
        console.log('Persistent cache disabled on web platform');
      }
      return;
    }

    try {
      const rawMetadata = await SecureStore.getItemAsync(this.METADATA_KEY);
      
      if (rawMetadata) {
        const metadata = JSON.parse(rawMetadata) as PersistentCacheMetadata;
        
        // Check version compatibility
        if (metadata.version === CACHE_CONFIG.CACHE_VERSION) {
          this.metadata = metadata;
        } else {
          // Version mismatch, clear cache
          await this.clear();
        }
      }
    } catch (error) {
      if (__DEV__) {
        console.error('Failed to initialize cache metadata:', error);
      }
      // Start with fresh metadata
      await this.saveMetadata();
    }
  }

  private async saveMetadata() {
    // Skip metadata saving on web platform (mobile-only app)
    if (Platform.OS === 'web') {
      return;
    }

    try {
      const rawMetadata = JSON.stringify(this.metadata);
      await SecureStore.setItemAsync(this.METADATA_KEY, rawMetadata);
    } catch (error) {
      if (__DEV__) {
        console.error('Failed to save cache metadata:', error);
      }
    }
  }

  private async updateMetadata(key: string, itemSize: number) {
    // Remove existing key if present
    const existingIndex = this.metadata.keys.indexOf(key);
    if (existingIndex !== -1) {
      this.metadata.keys.splice(existingIndex, 1);
    }
    
    // Add key to the beginning (most recently used)
    this.metadata.keys.unshift(key);
    this.metadata.totalSize += itemSize;
    
    await this.saveMetadata();
  }

  private async removeFromMetadata(key: string, itemSize: number) {
    const index = this.metadata.keys.indexOf(key);
    if (index !== -1) {
      this.metadata.keys.splice(index, 1);
      this.metadata.totalSize -= itemSize;
      await this.saveMetadata();
    }
  }

  private async saveItem<T>(key: string, cacheItem: CacheItem<T>) {
    const storageKey = this.getStorageKey(key);
    const serializedData = this.serialize(cacheItem);
    await SecureStore.setItemAsync(storageKey, serializedData);
  }

  private getStorageKey(key: string): string {
    // Validate input
    if (!key || typeof key !== 'string') {
      if (__DEV__) {
        console.warn('PersistentCache: Invalid key provided:', key);
      }
      return `${this.KEY_PREFIX}default`;
    }
    
    // Ensure key is SecureStore compatible by sanitizing invalid characters
    // SecureStore only allows alphanumeric characters, ".", "-", and "_"
    const sanitizedKey = key.replace(/[^a-zA-Z0-9\.\_\-]/g, '_')
                            .replace(/_+/g, '_') // Replace multiple underscores with single
                            .replace(/^_|_$/g, ''); // Remove leading/trailing underscores
    
    // Ensure key is not empty after sanitization
    const finalKey = sanitizedKey || 'default';
    
    // Validate final key format for SecureStore
    if (!/^[a-zA-Z0-9\.\_\-]+$/.test(finalKey)) {
      if (__DEV__) {
        console.warn('PersistentCache: Key still invalid after sanitization:', finalKey, 'from original:', key);
      }
      return `${this.KEY_PREFIX}fallback_${Date.now()}`;
    }
    
    return `${this.KEY_PREFIX}${finalKey}`;
  }

  private serialize<T>(cacheItem: CacheItem<T>): string {
    try {
      return JSON.stringify(cacheItem);
    } catch (error) {
      throw new Error(`Failed to serialize cache item: ${error}`);
    }
  }

  private deserialize<T>(rawData: string): CacheItem<T> | null {
    try {
      const cacheItem = JSON.parse(rawData) as CacheItem<T>;
      
      // Decompress if needed
      if (cacheItem.metadata?.compressed) {
        cacheItem.data = this.decompress(cacheItem.data);
      }
      
      return cacheItem;
    } catch (error) {
      if (__DEV__) {
        console.error('Failed to deserialize cache item:', error);
      }
      return null;
    }
  }

  private async compress<T>(data: T): Promise<T> {
    // Simple compression simulation - in a real implementation,
    // you might use a compression library like pako
    try {
      if (typeof data === 'string') {
        // For strings, we could implement actual compression
        return data as T;
      }
      return data;
    } catch {
      return data;
    }
  }

  private decompress<T>(data: T): T {
    // Decompression counterpart
    return data;
  }

  private estimateSize(data: any): number {
    try {
      const jsonString = JSON.stringify(data);
      return new Blob([jsonString]).size;
    } catch {
      return 1024; // 1KB fallback
    }
  }

  private shouldCleanup(): boolean {
    const maxSize = CACHE_CONFIG.MAX_PERSISTENT_SIZE_MB * 1024 * 1024;
    const sizeUsage = this.metadata.totalSize / maxSize;
    
    return sizeUsage > 0.8; // Cleanup when 80% full
  }

  private async enforceCapacityLimits(options: CacheCleanupOptions = {}): Promise<number> {
    let evictedCount = 0;
    const maxSize = CACHE_CONFIG.MAX_PERSISTENT_SIZE_MB * 1024 * 1024;
    const targetSize = options.targetMemoryUsage 
      ? maxSize * options.targetMemoryUsage 
      : maxSize * 0.7; // Target 70% usage
    
    // Remove least recently used items until we're under the target size
    while (this.metadata.totalSize > targetSize && this.metadata.keys.length > 0) {
      const lruKey = this.metadata.keys[this.metadata.keys.length - 1];
      await this.delete(lruKey);
      evictedCount++;
    }
    
    return evictedCount;
  }

  private updateOperationTime(startTime: number) {
    const operationTime = Date.now() - startTime;
    this.stats.totalOperationTime += operationTime;
    this.stats.operationCount++;
  }
}