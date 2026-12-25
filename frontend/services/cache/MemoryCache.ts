/**
 * Memory Cache Layer
 * Provides fast in-memory caching with LRU eviction and TTL support
 */

import { CacheLayer, CacheItem, CacheOptions, CacheCleanupOptions } from '../../types/cache';
import { CACHE_CONFIG, CACHE_PERFORMANCE } from '../../constants/CacheConfig';

interface MemoryCacheNode<T = any> {
  key: string;
  item: CacheItem<T>;
  prev: MemoryCacheNode<T> | null;
  next: MemoryCacheNode<T> | null;
}

export class MemoryCache implements CacheLayer {
  private cache = new Map<string, MemoryCacheNode>();
  private head: MemoryCacheNode | null = null;
  private tail: MemoryCacheNode | null = null;
  private maxItems: number;
  private currentSize = 0; // Size in bytes
  private maxSize: number; // Max size in bytes
  
  // Statistics
  private stats = {
    hits: 0,
    misses: 0,
    sets: 0,
    deletes: 0,
    evictions: 0,
    totalOperationTime: 0,
    operationCount: 0,
  };

  constructor(maxItems = 1000, maxSizeMB = CACHE_CONFIG.MAX_MEMORY_SIZE_MB) {
    this.maxItems = maxItems;
    this.maxSize = maxSizeMB * 1024 * 1024; // Convert MB to bytes
  }

  async get<T>(key: string): Promise<CacheItem<T> | null> {
    const startTime = Date.now();
    
    try {
      const node = this.cache.get(key);
      
      if (!node) {
        this.stats.misses++;
        return null;
      }

      // Check if item has expired
      const now = Date.now();
      if (node.item.ttl > 0 && now - node.item.timestamp > node.item.ttl) {
        await this.delete(key);
        this.stats.misses++;
        return null;
      }

      // Update access metadata
      if (node.item.metadata) {
        node.item.metadata.accessCount = (node.item.metadata.accessCount || 0) + 1;
        node.item.metadata.lastAccessed = now;
      }

      // Move to front (most recently used)
      this.moveToFront(node);
      
      this.stats.hits++;
      return node.item;
    } finally {
      this.updateOperationTime(startTime);
    }
  }

  async set<T>(key: string, data: T, options: CacheOptions = {}): Promise<void> {
    const startTime = Date.now();
    
    try {
      const now = Date.now();
      const ttl = options.ttl || -1; // -1 means no expiration
      
      // Calculate item size (rough estimation)
      const itemSize = this.estimateSize(data);
      
      const cacheItem: CacheItem<T> = {
        data,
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

      // Check if item already exists
      const existingNode = this.cache.get(key);
      if (existingNode) {
        // Update existing item
        const oldSize = existingNode.item.metadata?.size || 0;
        existingNode.item = cacheItem;
        this.currentSize = this.currentSize - oldSize + itemSize;
        this.moveToFront(existingNode);
      } else {
        // Add new item
        const newNode: MemoryCacheNode<T> = {
          key,
          item: cacheItem,
          prev: null,
          next: null,
        };

        this.cache.set(key, newNode);
        this.addToFront(newNode);
        this.currentSize += itemSize;
      }

      // Enforce size and item limits
      await this.enforceCapacityLimits();
      
      this.stats.sets++;
    } finally {
      this.updateOperationTime(startTime);
    }
  }

  async delete(key: string): Promise<boolean> {
    const startTime = Date.now();
    
    try {
      const node = this.cache.get(key);
      
      if (!node) {
        return false;
      }

      // Remove from cache and linked list
      this.cache.delete(key);
      this.removeFromList(node);
      
      // Update size
      const itemSize = node.item.metadata?.size || 0;
      this.currentSize -= itemSize;
      
      this.stats.deletes++;
      return true;
    } finally {
      this.updateOperationTime(startTime);
    }
  }

  async has(key: string): Promise<boolean> {
    const item = await this.get(key);
    return item !== null;
  }

  async clear(): Promise<void> {
    const startTime = Date.now();
    
    try {
      this.cache.clear();
      this.head = null;
      this.tail = null;
      this.currentSize = 0;
    } finally {
      this.updateOperationTime(startTime);
    }
  }

  async keys(): Promise<string[]> {
    return Array.from(this.cache.keys());
  }

  async size(): Promise<{ count: number; bytes: number }> {
    return {
      count: this.cache.size,
      bytes: this.currentSize,
    };
  }

  async cleanup(options: CacheCleanupOptions = {}): Promise<number> {
    const startTime = Date.now();
    let cleanedCount = 0;
    
    try {
      const now = Date.now();
      const keysToDelete: string[] = [];
      
      // Find expired items
      for (const [key, node] of this.cache.entries()) {
        const item = node.item;
        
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
      }
      
      // Delete expired items
      for (const key of keysToDelete) {
        await this.delete(key);
        cleanedCount++;
      }
      
      // Enforce capacity limits if needed
      if (options.force || this.shouldCleanup()) {
        cleanedCount += await this.enforceCapacityLimits(options);
      }
      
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
      currentSize: this.currentSize,
      itemCount: this.cache.size,
      maxItems: this.maxItems,
      maxSize: this.maxSize,
    };
  }

  /**
   * Reset statistics
   */
  resetStats() {
    this.stats = {
      hits: 0,
      misses: 0,
      sets: 0,
      deletes: 0,
      evictions: 0,
      totalOperationTime: 0,
      operationCount: 0,
    };
  }

  // Private methods

  private moveToFront(node: MemoryCacheNode) {
    if (node === this.head) {
      return; // Already at front
    }

    // Remove from current position
    this.removeFromList(node);
    
    // Add to front
    this.addToFront(node);
  }

  private addToFront(node: MemoryCacheNode) {
    node.prev = null;
    node.next = this.head;
    
    if (this.head) {
      this.head.prev = node;
    }
    
    this.head = node;
    
    if (!this.tail) {
      this.tail = node;
    }
  }

  private removeFromList(node: MemoryCacheNode) {
    if (node.prev) {
      node.prev.next = node.next;
    } else {
      this.head = node.next;
    }
    
    if (node.next) {
      node.next.prev = node.prev;
    } else {
      this.tail = node.prev;
    }
  }

  private async enforceCapacityLimits(options: CacheCleanupOptions = {}): Promise<number> {
    let evictedCount = 0;
    
    // Enforce item count limit
    while (this.cache.size > this.maxItems) {
      if (this.tail) {
        await this.delete(this.tail.key);
        evictedCount++;
        this.stats.evictions++;
      } else {
        break;
      }
    }
    
    // Enforce size limit
    const targetSize = options.targetMemoryUsage 
      ? this.maxSize * options.targetMemoryUsage 
      : this.maxSize;
    
    while (this.currentSize > targetSize && this.tail) {
      await this.delete(this.tail.key);
      evictedCount++;
      this.stats.evictions++;
    }
    
    return evictedCount;
  }

  private shouldCleanup(): boolean {
    const memoryUsage = this.currentSize / this.maxSize;
    const hitRatio = this.stats.hits + this.stats.misses > 0 
      ? this.stats.hits / (this.stats.hits + this.stats.misses) 
      : 1;
    
    return memoryUsage > CACHE_PERFORMANCE.MAX_MEMORY_USAGE ||
           hitRatio < CACHE_PERFORMANCE.MIN_HIT_RATIO;
  }

  private estimateSize(data: any): number {
    try {
      // Rough estimation of object size in bytes
      const jsonString = JSON.stringify(data);
      return new Blob([jsonString]).size;
    } catch {
      // Fallback estimation
      return 1024; // 1KB default
    }
  }

  private updateOperationTime(startTime: number) {
    const operationTime = Date.now() - startTime;
    this.stats.totalOperationTime += operationTime;
    this.stats.operationCount++;
    
    // Log slow operations in development
    if (__DEV__ && operationTime > CACHE_PERFORMANCE.SLOW_OPERATION_THRESHOLD) {
      console.warn(`Slow cache operation: ${operationTime}ms`);
    }
  }
}