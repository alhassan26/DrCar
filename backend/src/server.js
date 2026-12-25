const express = require('express');
const http = require('http');
const socketio = require('socket.io');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const compression = require('compression');
const path = require('path');
const fs = require('fs');
require('dotenv').config();

const connectDB = require('./config/database');
const { initializeEmailService } = require('./config/email');
const { startCleanupJobs, runImmediateCleanup } = require('./utils/cleanupJobs');
const errorHandler = require('./middlewares/errorHandler');
const { initializeRedis } = require('./middleware/cacheMiddleware');

// Route files
const authRoutes = require('./routes/auth');
const carRoutes = require('./routes/cars');
const categoryRoutes = require('./routes/categories');
const brandRoutes = require('./routes/brands');
const notificationRoutes = require('./routes/notifications');
const pushTokenRoutes = require('./routes/pushtokens');
const adminRoutes = require('./routes/admin');
const carSpecsRoutes = require('./routes/carSpecs');

// Connect to database
connectDB();

// Initialize car specifications with defaults
const CarSpecifications = require('./models/CarSpecifications');
CarSpecifications.ensureDefaults().then(() => {
  console.log('✅ Car specifications initialized with defaults');
}).catch(error => {
  console.error('❌ Error initializing car specifications:', error);
});

// Initialize Redis cache
initializeRedis();

// Initialize email service
initializeEmailService();

// Run immediate cleanup and start periodic cleanup jobs
runImmediateCleanup();
startCleanupJobs();

const app = express();
const server = http.createServer(app);
const io = socketio(server, { 
  cors: { 
    origin: "*", // Allow all origins for development
    methods: ['GET', 'POST', 'OPTIONS', 'PUT', 'DELETE'],
    credentials: false, // Disable credentials for development
    allowedHeaders: ['Content-Type', 'Authorization', 'Cache-Control']
  },
  transports: ['polling'], // Use polling only for mobile stability
  allowEIO3: true,
  pingTimeout: 60000,
  pingInterval: 25000,
  maxHttpBufferSize: 1e6,
  cookie: false, // Disable cookies
  serveClient: false // Don't serve client files
});

// Simple map userId -> socketId(s) for real-time notifications
const onlineUsers = new Map();

// Authenticate socket connections via JWT (if provided)
io.use((socket, next) => {
  try {
    const token = socket.handshake.auth?.token || (socket.handshake.headers?.authorization || '').split(' ')[1];
    if (!token) {
      return next(); // Allow connection, client may identify later
    }
    const decoded = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ['HS256'],
      issuer: process.env.JWT_ISSUER || 'car-dealership-api',
      audience: process.env.JWT_AUDIENCE || 'car-dealership-app'
    });
    socket.userId = decoded.id;
    next();
  } catch (e) {
    // Don't block connection; client can still call identify later
    next();
  }
});

// Socket.IO connection handling
io.on('connection', (socket) => {
  console.log(`🔌 New socket connection: ${socket.id}`);
  // If authenticated via handshake, auto-identify and join room
  if (socket.userId) {
    const userId = String(socket.userId);
    const existing = onlineUsers.get(userId) || [];
    // Prevent duplicate socket IDs
    if (!existing.includes(socket.id)) {
      existing.push(socket.id);
      onlineUsers.set(userId, existing);
      socket.join(`user:${userId}`);
      console.log(`👤 (handshake) User ${userId} identified on socket ${socket.id}`);
    }
  }
  
  // Client should emit 'identify' with { userId }
  socket.on('identify', ({ userId }) => {
    if (!userId) {
      console.warn('⚠️ Socket identify without userId');
      return;
    }
    
    const userIdStr = String(userId);
    
    // Skip if already identified (to prevent duplicate registration)
    if (socket.userId && String(socket.userId) === userIdStr) {
      console.log(`ℹ️ Socket ${socket.id} already identified for user ${userIdStr}`);
      return;
    }
    
    console.log(`👤 User ${userIdStr} identified on socket ${socket.id}`);
    socket.userId = userIdStr;
    
    const existing = onlineUsers.get(userIdStr) || [];
    // Prevent duplicate socket IDs
    if (!existing.includes(socket.id)) {
      existing.push(socket.id);
      onlineUsers.set(userIdStr, existing);
      socket.join(`user:${userIdStr}`);
    }
    
    console.log(`📊 Online users: ${onlineUsers.size}, Total connections: ${Array.from(onlineUsers.values()).flat().length}`);
  });
  
  // Handle client requesting notification history
  socket.on('requestNotifications', async ({ userId }) => {
    if (!userId) return;
    
    try {
      const Notification = require('./models/Notification');
      const mongoose = require('mongoose');
      const userObjectId = (() => { try { return new mongoose.Types.ObjectId(userId); } catch { return null; } })();
      // Build visibility like REST route: visible to owner, targeted, or appropriate global
      const visibilityOr = [
        { userId: userId },
        { isGlobal: true, targetUsers: { $exists: false } },
        { isGlobal: true, targetUsers: { $size: 0 } },
        { targetUsers: { $in: [userObjectId || userId] } },
        { isGlobal: true, targetUsers: { $in: [userObjectId || userId] } }
      ];

      // Robust exclude-deleted supporting ObjectId and string user markers
      const excludeDeleted = {
        $or: [
          { deletedBy: { $exists: false } },
          { deletedBy: { $size: 0 } },
          { deletedBy: { $not: { $elemMatch: { $or: [
            ...(userObjectId ? [{ user: userObjectId }] : []),
            { user: userId }
          ] } } } }
        ]
      };

      // Exclude hidden notifications for this user as a robust fallback
      const excludeHidden = {
        $or: [
          { hiddenFor: { $exists: false } },
          { hiddenFor: { $size: 0 } },
          { hiddenFor: { $not: { $elemMatch: { $eq: String(userId) } } } }
        ]
      };

      const query = {
        $and: [
          { $or: visibilityOr },
          excludeDeleted,
          excludeHidden,
          { isActive: { $ne: false } }
        ]
      };

      const notifications = await Notification.find(query)
      .sort({ createdAt: -1 })
      .limit(50);
      
      socket.emit('notificationHistory', notifications);
      console.log(`📋 Sent ${notifications.length} notification history to user ${userId}`);
    } catch (error) {
      console.error('❌ Error fetching notification history:', error);
    }
  });
  
  socket.on('disconnect', () => {
    console.log(`🔌 Socket disconnected: ${socket.id}`);
    
    // Remove socket from all user arrays
    for (const [userId, sockets] of onlineUsers.entries()) {
      const filtered = sockets.filter(sid => sid !== socket.id);
      if (filtered.length === 0) {
        onlineUsers.delete(userId);
        console.log(`👤 User ${userId} went offline`);
      } else {
        onlineUsers.set(userId, filtered);
      }
    }
    
    console.log(`📊 Online users: ${onlineUsers.size}, Total connections: ${Array.from(onlineUsers.values()).flat().length}`);
  });
});

// Make io and onlineUsers available to routes
app.set('io', io);
app.set('onlineUsers', onlineUsers);

// Trust proxy for deployment behind reverse proxy (Render, Heroku, etc.)
// Use '1' to trust only the first proxy (Render's reverse proxy)
// This prevents IP spoofing attacks while allowing proper rate limiting
if (process.env.NODE_ENV === 'production' && process.env.DEPLOY_ENV === 'cloud') {
  app.set('trust proxy', 1); // Trust only the first proxy hop (Render's proxy)
}

// Security middleware
app.use(helmet());

// Enable gzip compression for faster API responses
app.use(compression({
  filter: (req, res) => {
    if (req.headers['x-no-compression']) {
      return false;
    }
    return compression.filter(req, res);
  },
  threshold: 0, // Compress all responses
  level: 6 // Balance between speed and compression ratio
}));

// Rate limiting - simple configuration for local development
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
  legacyHeaders: false, // Disable the `X-RateLimit-*` headers
  // Skip rate limiting for local development entirely
  skip: () => process.env.NODE_ENV !== 'production'
});
app.use(limiter);

// CORS - local dev origins plus any extra origins set in CORS_ORIGINS
const devOrigins = [
  'http://localhost:3000',
  'http://localhost:19006',  // Expo development
  'http://localhost:8081',   // Alternative Expo port
  'http://10.0.2.2:5000',    // Android emulator
  'exp://',
  'exps://',
  ...(process.env.CORS_ORIGINS || '').split(',').map((origin) => origin.trim()).filter(Boolean),
];

const prodAllowedOrigins = [
  process.env.FRONTEND_URL,
  process.env.EXPO_WEB_URL,
].filter(Boolean);

const expoHostedPattern = process.env.EXPO_HOSTED_PATTERN
  ? new RegExp(process.env.EXPO_HOSTED_PATTERN, 'i')
  : null;

const corsOptions = process.env.NODE_ENV === 'production'
  ? {
      origin: (origin, callback) => {
        if (!origin) {
          return callback(null, true); // allow mobile app / curl with no origin
        }

        if (prodAllowedOrigins.includes(origin) || (expoHostedPattern && expoHostedPattern.test(origin))) {
          return callback(null, true);
        }

        callback(new Error(`Not allowed by CORS: ${origin}`));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
      allowedHeaders: ['Content-Type', 'Authorization', 'Cache-Control', 'X-Requested-With', 'X-Request-ID'],
    }
  : {
      origin: devOrigins,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
      allowedHeaders: ['Content-Type', 'Authorization', 'Cache-Control', 'X-Requested-With', 'X-Request-ID'],
    };

app.use(cors(corsOptions));

// Body parser
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Add caching headers for better performance
app.use((req, res, next) => {
  // Enable caching for GET requests to specific endpoints
  if (req.method === 'GET') {
    if (req.path.includes('/uploads/') || req.path.includes('/public/')) {
      // Cache static assets for 1 year
      res.set('Cache-Control', 'public, max-age=31536000, immutable');
    } else if (req.path.includes('/api/cars') || req.path.includes('/api/brands') || req.path.includes('/api/categories')) {
      // Cache API responses for 30 seconds with revalidation
      res.set('Cache-Control', 'public, max-age=30, must-revalidate');
      res.set('ETag', `W/"${Date.now()}"`);
    } else if (req.path.includes('/api/notifications')) {
      // Don't cache notifications
      res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
    }
  }
  next();
});

// Create uploads directory if it doesn't exist
const uploadsDir = path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Static files
app.use('/uploads', express.static(uploadsDir));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/cars', carRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/brands', brandRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/pushtokens', pushTokenRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/car-specs', carSpecsRoutes);

// Health check endpoint
app.get('/api/health', (req, res) => {
  const googleOAuthConfig = require('./config/googleOAuth');
  
  res.json({
    success: true,
    message: 'Car Dealership API is running',
    timestamp: new Date().toISOString(),
    services: {
      database: 'connected',
      email: 'configured',
      googleOAuth: googleOAuthConfig.isEnabled() ? 'configured' : 'not configured'
    }
  });
});

// Test endpoint to check user data
app.get('/api/auth/test-users', async (req, res) => {
  try {
    const User = require('./models/User');
    const users = await User.find({}, 'name email role isVerified').limit(5);
    res.json({
      success: true,
      message: 'Users found in database',
      users: users,
      totalUsers: await User.countDocuments()
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching users',
      error: error.message
    });
  }
});

// Test endpoint for email service
app.get('/api/auth/test-email', async (req, res) => {
  try {
    const { isEmailConfigured } = require('./config/email');
    const verificationService = require('./utils/verificationService');
    
    if (!isEmailConfigured()) {
      return res.json({
        success: false,
        message: 'Email service not configured. Please set EMAIL_USER, EMAIL_PASS, and EMAIL_FROM in environment variables.'
      });
    }

    const testCode = verificationService.generateVerificationCode();
    
    res.json({
      success: true,
      message: 'Email service is configured and ready',
      testCode: testCode,
      codeExpiration: verificationService.generateCodeExpiration(),
      emailConfigured: true
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error testing email service',
      error: error.message
    });
  }
});

// Test endpoint for Google OAuth service
app.get('/api/auth/test-google', async (req, res) => {
  try {
    const googleOAuthConfig = require('./config/googleOAuth');
    const GoogleOAuthService = require('./utils/googleOAuthService');
    
    if (!GoogleOAuthService.isConfigured()) {
      return res.json({
        success: false,
        message: 'Google OAuth not configured. Please set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in environment variables.',
        configured: false
      });
    }

    const authUrl = GoogleOAuthService.getAuthUrl();
    
    res.json({
      success: true,
      message: 'Google OAuth is configured and ready',
      configured: true,
      authUrl: authUrl,
      clientId: process.env.GOOGLE_CLIENT_ID ? 'Set' : 'Not set',
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ? 'Set' : 'Not set'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error testing Google OAuth service',
      error: error.message
    });
  }
});

// Hosted Google OAuth redirect shim for native apps
app.get('/oauth/google/redirect', (req, res) => {
  const queryString = req.url.includes('?') ? req.url.substring(req.url.indexOf('?')) : '';
  const deepLinkBase = 'drcar://auth/google';
  const deepLinkUrl = `${deepLinkBase}${queryString}`;

  res.setHeader('Content-Type', 'text/html');
  res.send(`<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Redirecting…</title>
    <meta http-equiv="refresh" content="0; url=${deepLinkUrl}">
    <style>
      body { font-family: sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; background: #111; color: #fff; }
      a { color: #4fd1c5; }
    </style>
  </head>
  <body>
    <div>
      <p>Redirecting you back to the app…</p>
      <p>If nothing happens, <a id="deep-link" href="${deepLinkUrl}">tap here</a>.</p>
    </div>
    <script>
      (function(){
        var target = document.getElementById('deep-link');
        var deepLink = target ? target.href : '${deepLinkUrl}';

        function notify(url) {
          var payload = JSON.stringify({ type: 'expo-auth-session', url: url });
          try { window.ReactNativeWebView && window.ReactNativeWebView.postMessage(payload); } catch (e) {}
          try { window.opener && window.opener.postMessage(payload, '*'); } catch (e) {}
        }

        notify(deepLink);
        setTimeout(function(){ window.location.replace(deepLink); }, 50);
      })();
    </script>
  </body>
</html>`);
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    message: 'Route not found'
  });
});

// Error handler
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
  console.log(`🚗 Car Dealership API running on port ${PORT}`);
  console.log(`📍 Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`🔌 Socket.IO server initialized`);
  console.log(`📡 Real-time notifications enabled`);
});
