const jwt = require('jsonwebtoken');
const User = require('../models/User');
const redis = require('redis');

// Redis client for token blacklisting (optional, will work without Redis)
let redisClient = null;
try {
  if (process.env.REDIS_URL && !process.env.REDIS_URL.includes('your-production-redis-url')) {
    redisClient = redis.createClient({ url: process.env.REDIS_URL });
    redisClient.on('error', (err) => {
      console.error('Redis Client Error:', err.message);
      redisClient = null; // Disable Redis on error
    });
    redisClient.connect().catch(err => {
      console.error('Redis connection failed:', err.message);
      redisClient = null;
    });
  }
} catch (error) {
  console.error('Redis initialization failed:', error.message);
  redisClient = null;
}

// Protect routes - verify JWT token with enhanced security (requires verification)
const protect = async (req, res, next) => {
  let token;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    try {
      // Get token from header
      token = req.headers.authorization.split(' ')[1];

      // Check if token is blacklisted (if Redis is available)
      if (redisClient) {
        try {
          const isBlacklisted = await redisClient.get(`blacklist_${token}`);
          if (isBlacklisted) {
            return res.status(401).json({
              success: false,
              message: 'Token has been revoked'
            });
          }
        } catch (redisError) {
          console.error('Redis blacklist check failed:', redisError.message);
          // Continue without blacklist check if Redis fails
        }
      }

      // Verify token with additional options
      const decoded = jwt.verify(token, process.env.JWT_SECRET, {
        algorithms: ['HS256'], // Specify allowed algorithms
        issuer: process.env.JWT_ISSUER || 'car-dealership-api',
        audience: process.env.JWT_AUDIENCE || 'car-dealership-app'
      });

      // Get user from token
      const user = await User.findById(decoded.id).select('-passwordHash');
      
      if (!user) {
        return res.status(401).json({
          success: false,
          message: 'User not found'
        });
      }

      // Check if user is still verified (security requirement)
      if (!user.isVerified) {
        return res.status(401).json({
          success: false,
          message: 'Account no longer verified'
        });
      }

      // Check if token was issued before password change (if applicable)
      if (user.lastPasswordChange && decoded.iat < Math.floor(user.lastPasswordChange.getTime() / 1000)) {
        return res.status(401).json({
          success: false,
          message: 'Please login again due to password change'
        });
      }

      // Add token to request for potential logout functionality
      req.token = token;
      req.user = user;

      next();
    } catch (error) {
      console.error('Auth middleware error:', error);
      
      // More specific error messages for debugging (only in development)
      let message = 'Not authorized, token failed';
      if (process.env.NODE_ENV === 'development') {
        if (error.name === 'TokenExpiredError') {
          message = 'Token has expired';
        } else if (error.name === 'JsonWebTokenError') {
          message = 'Invalid token';
        } else if (error.name === 'NotBeforeError') {
          message = 'Token not active yet';
        }
      }

      return res.status(401).json({
        success: false,
        message
      });
    }
  }

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Not authorized, no token'
    });
  }
};

// Protect routes for unverified users - allows both verified and unverified users with valid tokens
const protectUnverified = async (req, res, next) => {
  let token;

  // Check if authorization header exists
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    try {
      // Get token from header
      token = req.headers.authorization.split(' ')[1];

      // Check if token is blacklisted (if Redis is available)
      if (redisClient) {
        try {
          const isBlacklisted = await redisClient.get(`blacklist_${token}`);
          if (isBlacklisted) {
            return res.status(401).json({
              success: false,
              message: 'Token has been revoked'
            });
          }
        } catch (redisError) {
          console.error('Redis blacklist check failed:', redisError.message);
        }
      }

      // Verify token
      const decoded = jwt.verify(token, process.env.JWT_SECRET, {
        algorithms: ['HS256'],
        issuer: process.env.JWT_ISSUER || 'car-dealership-api',
        audience: process.env.JWT_AUDIENCE || 'car-dealership-app'
      });

      // Get user from database
      const user = await User.findById(decoded.id).select('-passwordHash');

      if (!user) {
        return res.status(401).json({
          success: false,
          message: 'User not found'
        });
      }

      // Check if token was issued before password change (if applicable)
      if (user.lastPasswordChange && decoded.iat < Math.floor(user.lastPasswordChange.getTime() / 1000)) {
        return res.status(401).json({
          success: false,
          message: 'Please login again due to password change'
        });
      }

      // Set user in request (including unverified users - this is the key difference from protect)
      req.user = user;
      req.token = token;
      console.log(`✅ protectUnverified: User ${user.email} authenticated (verified: ${user.isVerified})`);
      next();
    } catch (error) {
      console.error('protectUnverified authentication error:', error);
      return res.status(401).json({
        success: false,
        message: 'Not authorized, token failed'
      });
    }
  } else {
    // No token provided - this is the key issue to fix
    console.log('⚠️ protectUnverified: No token provided, request denied');
    return res.status(401).json({
      success: false,
      message: 'Not authorized, no token'
    });
  }
};

// Admin access - requires authentication and admin role
const admin = async (req, res, next) => {
  try {
    // User should already be authenticated from protect middleware
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required for admin access'
      });
    }

    if (req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Admin access required'
      });
    }

    next();
  } catch (error) {
    console.error('Admin middleware error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error in admin authentication'
    });
  }
};

// Role-based authorization middleware
const requireRole = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required'
      });
    }

    // Convert single role to array for consistency
    const allowedRoles = Array.isArray(roles) ? roles : [roles];
    
    if (allowedRoles.includes(req.user.role)) {
      next();
    } else {
      res.status(403).json({
        success: false,
        message: `Access denied. Required role(s): ${allowedRoles.join(', ')}`
      });
    }
  };
};

// Generate JWT token with enhanced security
const generateToken = (id, userRole = 'user') => {
  const payload = {
    id,
    role: userRole,
    iat: Math.floor(Date.now() / 1000), // Issued at time
    jti: require('crypto').randomUUID() // JWT ID for tracking
  };

  return jwt.sign(payload, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRE || '7d',
    issuer: process.env.JWT_ISSUER || 'car-dealership-api',
    audience: process.env.JWT_AUDIENCE || 'car-dealership-app',
    algorithm: 'HS256'
  });
};

// Logout function to blacklist token
const logout = async (token) => {
  if (redisClient && token) {
    try {
      const decoded = jwt.decode(token);
      if (decoded && decoded.exp) {
        // Blacklist token until its expiration
        const ttl = decoded.exp - Math.floor(Date.now() / 1000);
        if (ttl > 0) {
          await redisClient.setEx(`blacklist_${token}`, ttl, 'true');
        }
      }
    } catch (error) {
      console.error('Error blacklisting token:', error.message);
      // Don't throw error, just log it - logout can succeed without blacklisting
    }
  }
};

module.exports = { 
  protect, 
  protectUnverified,
  admin, 
  requireRole, 
  generateToken, 
  logout 
};
