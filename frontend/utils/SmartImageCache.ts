import { Image } from 'expo-image';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Image cache metadata interface
 */
interface ImageCacheMetadata {
  url: string;
  timestamp: number;
  expiresAt: number;
  size?: number;
  lastAccessed: number;
  accessCount: number;
  priority: 'low' | 'normal' | 'high';
  tags?: string[];
}

/**
 * Cache statistics interface
 */
interface CacheStatistics {
  totalImages: number;
  totalSize: number;
  hitCount: number;
  missCount: number;
  hitRatio: number;
  lastCleanup: number;
}

/**
 * Smart Image Cache configuration
 */
interface SmartImageCacheConfig {
  maxSize: number; // Maximum cache size in bytes (default: 100MB)
  maxAge: number; // Maximum age in milliseconds (default: 7 days)
  maxItems: number; // Maximum number of cached items (default: 500)
  cleanupInterval: number; // Cleanup interval in milliseconds (default: 1 hour)
  enableStats: boolean; // Enable statistics tracking
  enableDebug: boolean; // Enable debug logging
  enableAutoCleanup?: boolean;
  enableAutoExpiry?: boolean;
}

/**
 * Smart Image Cache System
 * Provides intelligent image caching with prefetching, metadata tracking, and automatic cleanup
 */
export class SmartImageCache {
  private static instance: SmartImageCache;
  private config: SmartImageCacheConfig;
  private metadata: Map<string, ImageCacheMetadata> = new Map();
  private statistics: CacheStatistics;
  private cleanupTimer: ReturnType<typeof setInterval> | null = null;
  private isInitialized = false;

  // Default configuration
  private static DEFAULT_CONFIG: SmartImageCacheConfig = {
    maxSize: 100 * 1024 * 1024, // 100MB
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    maxItems: 500,
    cleanupInterval: 60 * 60 * 1000, // 1 hour
    enableStats: true,
    enableDebug: __DEV__,
    enableAutoCleanup: false,
    enableAutoExpiry: false,
  };

  private constructor(config?: Partial<SmartImageCacheConfig>) {
    this.config = { ...SmartImageCache.DEFAULT_CONFIG, ...config };
    this.statistics = {
      totalImages: 0,
      totalSize: 0,
      hitCount: 0,
      missCount: 0,
      hitRatio: 0,
      lastCleanup: Date.now(),
    };
  }

  /**
   * Get singleton instance
   */
  static getInstance(config?: Partial<SmartImageCacheConfig>): SmartImageCache {
    if (!SmartImageCache.instance) {
      SmartImageCache.instance = new SmartImageCache(config);
    }
    return SmartImageCache.instance;
  }

  /**
   * Initialize the cache system
   */
  async initialize(): Promise<void> {
    if (this.isInitialized) return;

    try {
      // Load metadata from persistent storage
      await this.loadMetadata();
      
      // Start cleanup timer
      this.startCleanupTimer();
      
      this.isInitialized = true;
      this.log('SmartImageCache initialized successfully');
    } catch (error) {
      console.error('Failed to initialize SmartImageCache:', error);
    }
  }

  /**
   * Cache an image with metadata
   */
  async cacheImage(
    url: string, 
    priority: 'low' | 'normal' | 'high' = 'normal',
    tags?: string[]
  ): Promise<boolean> {
    try {
      // Check if already cached and valid
      const existing = this.metadata.get(url);
      if (existing && existing.expiresAt > Date.now()) {
        this.updateAccessMetadata(url);
        this.recordHit();
        return true;
      }

      // Prefetch the image
      await Image.prefetch(url);

      // Create metadata
      const metadata: ImageCacheMetadata = {
        url,
        timestamp: Date.now(),
        expiresAt: this.config.enableAutoExpiry ? (Date.now() + this.config.maxAge) : Number.MAX_SAFE_INTEGER,
        lastAccessed: Date.now(),
        accessCount: 1,
        priority,
        tags,
      };

      // Store metadata
      this.metadata.set(url, metadata);
      await this.saveMetadata();

      // Update statistics
      this.statistics.totalImages = this.metadata.size;
      this.recordMiss(); // First time caching counts as miss

      this.log(`Image cached: ${url}`);
      return true;
    } catch (error) {
      console.error(`Failed to cache image ${url}:`, error);
      this.recordMiss();
      return false;
    }
  }

  /**
   * Get cached image metadata
   */
  getImageMetadata(url: string): ImageCacheMetadata | null {
    return this.metadata.get(url) || null;
  }

  /**
   * Check if image is cached and valid
   */
  isImageCached(url: string): boolean {
    const metadata = this.metadata.get(url);
    if (!metadata) return false;
    
    if (this.config.enableAutoExpiry && metadata.expiresAt <= Date.now()) {
      this.metadata.delete(url);
      return false;
    }
    
    return true;
  }

  /**
   * Preload critical images
   */
  async preloadImages(urls: string[], priority: 'low' | 'normal' | 'high' = 'high'): Promise<void> {
    this.log(`Preloading ${urls.length} critical images`);
    
    const preloadPromises = urls.map(url => 
      this.cacheImage(url, priority, ['preloaded'])
    );
    
    try {
      await Promise.allSettled(preloadPromises);
      this.log('Critical images preloaded');
    } catch (error) {
      console.error('Failed to preload some images:', error);
    }
  }

  /**
   * Clear specific image from cache
   */
  async clearImage(url: string): Promise<void> {
    try {
      this.metadata.delete(url);
      await this.saveMetadata();
      this.log(`Image removed from cache: ${url}`);
    } catch (error) {
      console.error(`Failed to clear image ${url}:`, error);
    }
  }

  /**
   * Clear images by tags
   */
  async clearImagesByTags(tags: string[]): Promise<void> {
    try {
      const toDelete: string[] = [];
      
      for (const [url, metadata] of this.metadata.entries()) {
        if (metadata.tags && metadata.tags.some(tag => tags.includes(tag))) {
          toDelete.push(url);
        }
      }
      
      toDelete.forEach(url => this.metadata.delete(url));
      await this.saveMetadata();
      
      this.log(`Cleared ${toDelete.length} images with tags: ${tags.join(', ')}`);
    } catch (error) {
      console.error('Failed to clear images by tags:', error);
    }
  }

  /**
   * Clear all cached images
   */
  async clearAll(): Promise<void> {
    try {
      // Clear Expo Image cache
      await Image.clearMemoryCache();
      await Image.clearDiskCache();
      
      // Clear metadata
      this.metadata.clear();
      await this.saveMetadata();
      
      // Reset statistics
      this.statistics = {
        totalImages: 0,
        totalSize: 0,
        hitCount: 0,
        missCount: 0,
        hitRatio: 0,
        lastCleanup: Date.now(),
      };
      
      this.log('All cached images cleared');
    } catch (error) {
      console.error('Failed to clear all cached images:', error);
    }
  }

  /**
   * Get cache statistics
   */
  getStatistics(): CacheStatistics {
    this.updateStatistics();
    return { ...this.statistics };
  }

  /**
   * Get cache size estimation
   */
  getCacheSize(): { items: number; estimatedSize: string } {
    const items = this.metadata.size;
    const estimatedBytes = items * 50 * 1024; // Rough estimate: 50KB per image
    const estimatedSize = this.formatBytes(estimatedBytes);
    
    return { items, estimatedSize };
  }

  /**
   * Get cache size information (alias for getCacheSize)
   */
  getSize(): { items: number; estimatedSize: string } {
    return this.getCacheSize();
  }

  /**
   * Cleanup expired and least used images
   */
  async cleanup(): Promise<void> {
    try {
      const now = Date.now();
      const expired: string[] = [];
      
      // Find expired images
      for (const [url, metadata] of this.metadata.entries()) {
        if (metadata.expiresAt <= now) {
          expired.push(url);
        }
      }
      
      // Remove expired images
      expired.forEach(url => this.metadata.delete(url));
      
      // If still over limits, remove least used images
      if (this.metadata.size > this.config.maxItems) {
        const sortedByUsage = Array.from(this.metadata.entries())
          .sort(([, a], [, b]) => {
            // Sort by priority first, then by last accessed time
            const priorityWeight = { high: 3, normal: 2, low: 1 };
            const priorityDiff = priorityWeight[b.priority] - priorityWeight[a.priority];
            
            if (priorityDiff !== 0) return priorityDiff;
            return b.lastAccessed - a.lastAccessed;
          });
        
        const toRemove = sortedByUsage.slice(this.config.maxItems);
        toRemove.forEach(([url]) => this.metadata.delete(url));
      }
      
      // Save updated metadata
      await this.saveMetadata();
      
      // Update statistics
      this.statistics.lastCleanup = now;
      this.statistics.totalImages = this.metadata.size;
      
      this.log(`Cleanup completed. Removed ${expired.length} expired images. Cache size: ${this.metadata.size}`);
    } catch (error) {
      console.error('Failed to cleanup cache:', error);
    }
  }

  /**
   * Update access metadata for an image
   */
  private updateAccessMetadata(url: string): void {
    const metadata = this.metadata.get(url);
    if (metadata) {
      metadata.lastAccessed = Date.now();
      metadata.accessCount++;
    }
  }

  /**
   * Record cache hit
   */
  private recordHit(): void {
    if (this.config.enableStats) {
      this.statistics.hitCount++;
      this.updateHitRatio();
    }
  }

  /**
   * Record cache miss
   */
  private recordMiss(): void {
    if (this.config.enableStats) {
      this.statistics.missCount++;
      this.updateHitRatio();
    }
  }

  /**
   * Update hit ratio
   */
  private updateHitRatio(): void {
    const total = this.statistics.hitCount + this.statistics.missCount;
    this.statistics.hitRatio = total > 0 ? this.statistics.hitCount / total : 0;
  }

  /**
   * Update statistics
   */
  private updateStatistics(): void {
    this.statistics.totalImages = this.metadata.size;
  }

  /**
   * Load metadata from persistent storage
   */
  private async loadMetadata(): Promise<void> {
    try {
      const data = await AsyncStorage.getItem('smart_image_cache_metadata');
      if (data) {
        const parsed = JSON.parse(data);
        this.metadata = new Map(parsed);
        this.log(`Loaded ${this.metadata.size} cached image metadata`);
      }
    } catch (error) {
      console.error('Failed to load metadata:', error);
    }
  }

  /**
   * Save metadata to persistent storage
   */
  private async saveMetadata(): Promise<void> {
    try {
      const data = JSON.stringify(Array.from(this.metadata.entries()));
      await AsyncStorage.setItem('smart_image_cache_metadata', data);
    } catch (error) {
      console.error('Failed to save metadata:', error);
    }
  }

  /**
   * Start cleanup timer
   */
  private startCleanupTimer(): void {
    if (!this.config.enableAutoCleanup) {
      return;
    }
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }

    this.cleanupTimer = setInterval(() => {
      this.cleanup();
    }, this.config.cleanupInterval);
  }

  /**
   * Format bytes to human readable string
   */
  private formatBytes(bytes: number): string {
    if (bytes === 0) return '0 Bytes';
    
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  /**
   * Log debug messages
   */
  private log(message: string): void {
    if (this.config.enableDebug) {
      console.log(`[SmartImageCache] ${message}`);
    }
  }

  /**
   * Destroy cache instance (for cleanup)
   */
  destroy(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }
    this.isInitialized = false;
  }
}

// Export singleton instance
export const smartImageCache = SmartImageCache.getInstance();

// Export utility functions
export const imageCache = {
  /**
   * Initialize the cache system
   */
  initialize: () => smartImageCache.initialize(),

  /**
   * Cache an image
   */
  cache: (url: string, priority?: 'low' | 'normal' | 'high', tags?: string[]) =>
    smartImageCache.cacheImage(url, priority, tags),

  /**
   * Check if image is cached
   */
  isCached: (url: string) => smartImageCache.isImageCached(url),

  /**
   * Preload critical images
   */
  preload: (urls: string[]) => smartImageCache.preloadImages(urls),

  /**
   * Clear specific image
   */
  clear: (url: string) => smartImageCache.clearImage(url),

  /**
   * Clear all images
   */
  clearAll: () => smartImageCache.clearAll(),

  /**
   * Get statistics
   */
  getStats: () => smartImageCache.getStatistics(),

  /**
   * Get cache size
   */
  getSize: () => smartImageCache.getCacheSize(),

  /**
   * Manual cleanup
   */
  cleanup: () => smartImageCache.cleanup(),
};
