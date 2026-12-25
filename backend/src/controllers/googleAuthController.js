const User = require('../models/User');
const { generateToken } = require('../middlewares/authMiddleware');
const { body, validationResult } = require('express-validator');
const googleOAuthConfig = require('../config/googleOAuth');
const RefreshToken = require('../models/RefreshToken');
const crypto = require('crypto');

// Refresh token helpers (duplicated to avoid cross-controller coupling)
const hashRefreshToken = (token) => crypto.createHash('sha256').update(token).digest('hex');
const getRefreshTokenExpiry = () => {
  const days = parseInt(process.env.REFRESH_TOKEN_TTL_DAYS || '30', 10);
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
};
const createRefreshToken = async (userId, ip) => {
  const plain = crypto.randomBytes(64).toString('hex');
  const tokenHash = hashRefreshToken(plain);
  const expiresAt = getRefreshTokenExpiry();
  await RefreshToken.create({ user: userId, tokenHash, expiresAt, createdByIp: ip });
  return plain;
};

const buildValidationErrorResponse = (errors) => ({
  success: false,
  message: 'Validation failed',
  errorCode: 'VALIDATION_ERROR',
  errors: errors.array()
});

const createGoogleAuthError = (statusCode, errorCode, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.errorCode = errorCode;
  error.isGoogleAuthError = true;
  return error;
};

const findOrCreateGoogleUser = async ({ googleId, email, name, picture, emailVerified }) => {
  const lookupConditions = [];
  if (googleId) {
    lookupConditions.push({ googleId });
  }
  if (email) {
    lookupConditions.push({ email, authProvider: 'google' });
  }

  if (!lookupConditions.length) {
    throw createGoogleAuthError(400, 'INVALID_GOOGLE_PROFILE', 'Invalid Google profile data received. Please try again.');
  }

  let user = await User.findOne({ $or: lookupConditions });
  let wasCreated = false;

  if (!user) {
    if (email) {
      const localUser = await User.findOne({ email, authProvider: 'local' });
      if (localUser) {
        throw createGoogleAuthError(
          400,
          'EMAIL_EXISTS_LOCAL',
          'An account with this email already exists. Please sign in with your password or contact support to link accounts.'
        );
      }
    }

    user = await User.create({
      name,
      email,
      googleId,
      authProvider: 'google',
      isVerified: emailVerified || true,
      profilePicture: picture
    });
    wasCreated = true;
  } else {
    if (!user.googleId && googleId) {
      user.googleId = googleId;
    }
    if (name) {
      user.name = name;
    }
    if (picture) {
      user.profilePicture = picture;
    }
    user.lastLoginAt = new Date();
    await user.save();
  }

  return { user, wasCreated };
};

const respondWithTokens = async (res, user, req, wasCreated) => {
  const token = generateToken(user._id);
  const refreshToken = await createRefreshToken(user._id, req.ip);

  return res.status(wasCreated ? 201 : 200).json({
    success: true,
    message: wasCreated
      ? 'Google account created successfully and signed in'
      : 'Google sign in successful',
    status: wasCreated ? 'created' : 'existing',
    token,
    refreshToken,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      isVerified: user.isVerified,
      authProvider: user.authProvider,
      profilePicture: user.profilePicture
    }
  });
};

const handleGoogleAuth = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json(buildValidationErrorResponse(errors));
    }

    const { user, wasCreated } = await findOrCreateGoogleUser(req.googleUser || {});

    await respondWithTokens(res, user, req, wasCreated);
  } catch (error) {
    if (error.isGoogleAuthError) {
      return res.status(error.statusCode || 400).json({
        success: false,
        message: error.message,
        errorCode: error.errorCode
      });
    }

    console.error('Google auth error:', error);
    next(error);
  }
};

/**
 * @desc    Google OAuth sign up (auto-creates or signs in existing users)
 * @route   POST /api/auth/google/signup
 * @access  Public
 */
const googleSignUp = handleGoogleAuth;

/**
 * @desc    Google OAuth sign in (auto-creates new users if needed)
 * @route   POST /api/auth/google/signin
 * @access  Public
 */
const googleSignIn = handleGoogleAuth;

/**
 * @desc    Get Google OAuth URL for authentication
 * @route   GET /api/auth/google/url
 * @access  Public
 */
const getGoogleAuthUrl = async (req, res, next) => {
  try {
    if (!googleOAuthConfig.isEnabled()) {
      return res.status(500).json({
        success: false,
        message: 'Google OAuth is not configured on the server'
      });
    }

    const authUrl = googleOAuthConfig.getAuthUrl();

    res.json({
      success: true,
      authUrl
    });

  } catch (error) {
    console.error('Get Google auth URL error:', error);
    next(error);
  }
};

/**
 * @desc    Handle Google OAuth callback (for web-based flows)
 * @route   GET /api/auth/google/callback
 * @access  Public
 */
const googleCallback = async (req, res, next) => {
  try {
    const { code, error } = req.query;

    if (error) {
      return res.status(400).json({
        success: false,
        message: `Google OAuth error: ${error}`
      });
    }

    if (!code) {
      return res.status(400).json({
        success: false,
        message: 'Authorization code not provided'
      });
    }

    if (!googleOAuthConfig.isEnabled()) {
      return res.status(500).json({
        success: false,
        message: 'Google OAuth is not configured on the server'
      });
    }

    const client = googleOAuthConfig.getClient();
    
    // Exchange authorization code for tokens
    const { tokens } = await client.getToken(code);
    
    // Verify the ID token
    const ticket = await client.verifyIdToken({
      idToken: tokens.id_token,
      audience: googleOAuthConfig.clientId
    });

    const payload = ticket.getPayload();
    
    const googleUserData = {
      googleId: payload.sub,
      email: payload.email,
      name: payload.name,
      picture: payload.picture,
      emailVerified: payload.email_verified
    };

    // Check if user exists
    let user = await User.findOne({
      $or: [
        { googleId: googleUserData.googleId },
        { email: googleUserData.email, authProvider: 'google' }
      ]
    });

    if (!user) {
      // Create new user
      user = await User.create({
        name: googleUserData.name,
        email: googleUserData.email,
        googleId: googleUserData.googleId,
        authProvider: 'google',
        isVerified: googleUserData.emailVerified || true,
        profilePicture: googleUserData.picture
      });
    } else {
      // Update existing user
      user.name = googleUserData.name;
      user.profilePicture = googleUserData.picture;
      user.lastLoginAt = new Date();
      await user.save();
    }

    // Generate tokens
    const token = generateToken(user._id);
    const refreshToken = await createRefreshToken(user._id, req.ip);

    // For web callback, you might want to redirect to frontend with token
    // For now, return JSON response
    res.json({
      success: true,
      message: 'Google authentication successful',
      token,
      refreshToken,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        isVerified: user.isVerified,
        authProvider: user.authProvider,
        profilePicture: user.profilePicture
      }
    });

  } catch (error) {
    console.error('Google callback error:', error);
    res.status(500).json({
      success: false,
      message: 'Google authentication failed'
    });
  }
};

/**
 * @desc    Link Google account to existing user
 * @route   POST /api/auth/google/link
 * @access  Private
 */
const linkGoogleAccount = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const { googleId, email, name, picture } = req.googleUser;
    const userId = req.user.id;

    // Get current user
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Check if Google account is already linked to another user
    const existingGoogleUser = await User.findOne({ 
      googleId: googleId,
      _id: { $ne: userId }
    });

    if (existingGoogleUser) {
      return res.status(400).json({
        success: false,
        message: 'This Google account is already linked to another user'
      });
    }

    // Check if the email matches
    if (user.email !== email) {
      return res.status(400).json({
        success: false,
        message: 'Google account email does not match your current account email'
      });
    }

    // Link Google account
    user.googleId = googleId;
    user.profilePicture = picture || user.profilePicture;
    await user.save();

    res.json({
      success: true,
      message: 'Google account linked successfully',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        isVerified: user.isVerified,
        authProvider: user.authProvider,
        profilePicture: user.profilePicture,
        googleLinked: !!user.googleId
      }
    });

  } catch (error) {
    console.error('Link Google account error:', error);
    next(error);
  }
};

// Validation rules
const googleTokenValidation = [
  body('token').notEmpty().withMessage('Google token is required')
];

const googleCodeValidation = [
  body('code').notEmpty().withMessage('Google authorization code is required')
];

module.exports = {
  googleSignUp,
  googleSignIn,
  getGoogleAuthUrl,
  googleCallback,
  linkGoogleAccount,
  googleTokenValidation,
  googleCodeValidation
};