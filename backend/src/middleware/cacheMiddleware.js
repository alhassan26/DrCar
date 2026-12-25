const redis = require('redis');
const crypto = require('crypto');

let redisClient = null;

// Initialize Redis client
const initializeRedis = async () => {
  try {
    redisClient = redis.createClient({
      url: process.env.REDIS_URL || 'redis://localhost:6379',
      retry_strategy: (options) => {
        if (options.error && options.error.code === 'ECONNREFUSED') {
          console.log('Redis connection refused, retrying...');
        }
        if (options.total_retry_time > 1000 * 60 * 60) {
          return new Error('Redis retry time exhausted');
        }
        if (options.attempt > 10) {
          return undefined;
        }
        return Math.min(options.attempt * 100, 3000);
      }
    });

    redisClient.on('error', (err) => {
      console.warn('Redis Client Error:', err);
    });

    redisClient.on('connect', () => {
      console.log('Redis connected successfully');
    });

    await redisClient.connect();
    return redisClient;
  } catch (error) {
    console.warn('Redis initialization failed, caching disabled:', error.message);
    return null;
  }
};

// Generate cache key
const generateCacheKey = (prefix, params = {}) => {
  const sortedParams = Object.keys(params)
    .sort()
    .reduce((result, key) => {
      result[key] = params[key];
      return result;
    }, {});
  
  const paramsString = JSON.stringify(sortedParams);
  const hash = crypto.createHash('md5').update(paramsString).digest('hex');
  return `${prefix}:${hash}`;
};

// Generate ETag from data
const generateETag = (data) => {
  const content = typeof data === 'string' ? data : JSON.stringify(data);
  return crypto.createHash('md5').update(content).digest('hex');
};

// Cache middleware with ETag support
const cacheMiddleware = (options = {}) => {
  const {
    ttl = 300, // 5 minutes default
    prefix = 'cache',
    skipCache = false,
    varyBy = [] // Additional fields to vary cache by (e.g., user role)
  } = options;

  return async (req, res, next) => {
    // Skip caching for non-GET requests or if explicitly disabled
    if (req.method !== 'GET' || skipCache || !redisClient) {
      return next();
    }

    try {
      // Generate cache key including query params and vary fields
      const cacheParams = { 
        ...req.query,
        ...req.params,
        url: req.originalUrl
      };
      
      // Add vary fields (e.g., user role for personalized content)
      varyBy.forEach(field => {
        if (req[field] !== undefined) {
          cacheParams[field] = req[field];
        }
      });

      const cacheKey = generateCacheKey(prefix, cacheParams);
      
      // Try to get cached data
      const cachedData = await redisClient.get(cacheKey);
      
      if (cachedData) {
        const parsed = JSON.parse(cachedData);
        const etag = generateETag(parsed.data);
        
        // Check If-None-Match header
        const clientETag = req.headers['if-none-match'];
        if (clientETag && clientETag === etag) {
          return res.status(304).end();
        }
        
        // Return cached data with ETag
        res.set({
          'ETag': etag,
          'Cache-Control': `public, max-age=${ttl}`,
          'X-Cache': 'HIT'
        });
        
        return res.json(parsed.data);
      }

      // Cache miss - continue to route handler
      const originalJson = res.json;
      res.json = function(data) {
        // Cache the response
        const cacheData = {
          data,
          timestamp: Date.now()
        };
        
        // Set cache asynchronously to avoid blocking response
        setImmediate(async () => {
          try {
            await redisClient.setEx(cacheKey, ttl, JSON.stringify(cacheData));
          } catch (error) {
            console.warn('Failed to cache response:', error);
          }
        });
        
        // Generate ETag and set headers
        const etag = generateETag(data);
        res.set({
          'ETag': etag,
          'Cache-Control': `public, max-age=${ttl}`,
          'X-Cache': 'MISS'
        });
        
        return originalJson.call(this, data);
      };

      next();
    } catch (error) {
      console.warn('Cache middleware error:', error);
      next();
    }
  };
};

// Cache invalidation helper
const invalidateCache = async (patterns) => {
  if (!redisClient) return;
  
  try {
    if (typeof patterns === 'string') {
      patterns = [patterns];
    }
    
    for (const pattern of patterns) {
      const keys = await redisClient.keys(pattern);
      if (keys.length > 0) {
        await redisClient.del(keys);
        console.log(`Invalidated ${keys.length} cache keys for pattern: ${pattern}`);
      }
    }
  } catch (error) {
    console.warn('Cache invalidation error:', error);
  }
};

// Warm cache helper
const warmCache = async (key, data, ttl = 300) => {
  if (!redisClient) return;
  
  try {
    const cacheData = {
      data,
      timestamp: Date.now()
    };
    await redisClient.setEx(key, ttl, JSON.stringify(cacheData));
  } catch (error) {
    console.warn('Cache warming error:', error);
  }
};

module.exports = {
  initializeRedis,
  cacheMiddleware,
  invalidateCache,
  warmCache,
  generateCacheKey
};
